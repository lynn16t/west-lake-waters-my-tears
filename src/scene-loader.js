const sceneNames = Object.freeze({
  modern_full: '西湖今景',
  song_sushi: '北宋 · 苏轼治湖',
});

/** @typedef {keyof typeof sceneNames} SceneBucket */
/** @typedef {{ calls: number, triangles: number }} FrameStats */
/** @typedef {{ sceneBucket: SceneBucket, assetLoadMs: number, bvhBuildMs: number | null, compileMs: number }} Timings */
/** @typedef {import('three').WebGLRenderer} Renderer */

/**
 * Capture renderer-wide allocations and one frame's draw counters by value.
 * For a multipass pipeline, supply the main pass counters (e.g. inkPost.lastStats).
 * @param {Renderer} renderer
 * @param {Timings} timings
 * @param {FrameStats} [frame]
 */
export function auditScenePerformance(renderer, timings, frame = renderer.info.render) {
  const { geometries, textures } = renderer.info.memory;
  return { ...timings, drawCalls: frame.calls, triangles: frame.triangles, geometries, textures };
}

/** @param {HTMLElement} container */
function createOverlay(container) {
  const element = container.ownerDocument.createElement('div');
  element.className = 'scene-loading-overlay';
  element.setAttribute('role', 'status');
  element.innerHTML = `
    <div class="scene-loading-overlay__panel">
      <p class="scene-loading-overlay__title"></p>
      <p class="scene-loading-overlay__status"></p>
      <div class="scene-loading-progress" data-indeterminate="true" aria-hidden="true"><span></span></div>
    </div>`;
  container.append(element);
  return element;
}

// The first frame presents the overlay. Heavy synchronous work starts on the next.
// In background tabs, requestAnimationFrame is throttled/paused by browsers, so race
// with setTimeout so initial 3D scene preloading completes even when the tab is hidden.
function nextFrame() {
  if (typeof document !== 'undefined' && document.hidden) {
    return new Promise(resolve => setTimeout(resolve, 16));
  }
  return new Promise(resolve => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(done);
    setTimeout(done, 48);
  });
}

/**
 * Bind one loader per scene. By default it mounts a temporary overlay beside
 * the canvas and draws a warm-up frame after compiling the loaded scene.
 * @param {object} options
 * @param {Renderer} options.renderer
 * @param {import('three').Scene} options.scene
 * @param {import('three').Camera} options.camera
 * @param {HTMLElement | null} [options.container]
 * @param {HTMLElement | null} [options.overlay] Existing overlay, hidden after each load.
 * @param {() => FrameStats | void} [options.renderFrame] Synchronous warm-up with optional main pass stats.
 * @param {(report: ReturnType<typeof auditScenePerformance>) => void} [options.onAudit]
 */
export function createSceneLoader({
  renderer, scene, camera, container = renderer.domElement?.parentElement,
  overlay = container?.querySelector('.scene-loading-overlay'),
  suppressOverlay = () => false,
  onStage,
  renderFrame = () => renderer.render(scene, camera), onAudit,
}) {
  let loading = false;

  /**
   * loadAssets must finish attaching the assets, lights and environment before
   * it resolves. Its return value can be the input for walker.rebuildCollider.
   * All timings exclude the two animation frames yielded before each stage.
   * @template Assets
   * @param {SceneBucket} sceneBucket
   * @param {object} tasks
   * @param {(bucket: SceneBucket) => Assets | Promise<Assets>} tasks.loadAssets
   * @param {number} [tasks.setupMs] Synchronous scene setup before loading.
   * @param {(assets: Assets) => unknown} [tasks.rebuildCollider]
   */
  async function load(sceneBucket, { loadAssets, rebuildCollider, setupMs = 0 }) {
    if (typeof sceneBucket !== 'string' || !Object.hasOwn(sceneNames, sceneBucket)) {
      throw new RangeError('未知场景 ' + sceneBucket);
    }
    if (loading) throw new Error('场景正在加载中');
    loading = true;
    const quiet = typeof suppressOverlay === 'function' ? suppressOverlay() : Boolean(suppressOverlay);
    let panel = quiet ? null : overlay;
    try {
      if (!quiet && !panel && container) panel = createOverlay(container);
      if (panel) panel.hidden = false;
      const title = panel?.querySelector('.scene-loading-overlay__title');
      const status = panel?.querySelector('.scene-loading-overlay__status');
      if (title) title.textContent = sceneNames[sceneBucket];

      /** @param {string} label @param {string} shortLabel */
      async function showStage(label, shortLabel = label) {
        if (status) status.textContent = label;
        onStage?.(shortLabel, { bucket: sceneBucket, ready: false });
        await nextFrame();
        await nextFrame();
      }

      await showStage('正在载入湖山', '载入湖山');
      const assetStart = performance.now();
      const assets = await loadAssets(sceneBucket);
      const assetLoadMs = performance.now() - assetStart + setupMs;

      let bvhBuildMs = null;
      if (rebuildCollider) {
        await showStage('正在生成通行区域', '生成地形');
        const buildStart = performance.now();
        await rebuildCollider(assets);
        bvhBuildMs = performance.now() - buildStart;
      }

      await showStage('正在预编译着色器', '编译着色');
      const compileStart = performance.now();
      if (renderer.compileAsync) await renderer.compileAsync(scene, camera);
      else renderer.compile(scene, camera);
      const compileMs = performance.now() - compileStart;

      // compile() issues no scene draws. Measure a real render without resetting
      // a host renderer that accumulates its own counters across multiple passes.
      const { render, autoReset } = renderer.info;
      const { calls, triangles } = render;
      const frame = renderFrame() || (autoReset === false
        ? { calls: render.calls - calls, triangles: render.triangles - triangles }
        : render);
      const audit = auditScenePerformance(renderer, { sceneBucket, assetLoadMs, bvhBuildMs, compileMs }, frame);
      onStage?.('湖山已备', { bucket: sceneBucket, ready: true });
      onAudit?.(audit);
      return { assets, audit };
    } finally {
      loading = false;
      if (overlay) overlay.hidden = true;
      else panel?.remove();
    }
  }

  return { load };
}
