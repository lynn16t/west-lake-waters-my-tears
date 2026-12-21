// Timings are in milliseconds. Centres are fractions of the viewport from
// the top left. Radii use min(width, 1.8 * height) to preserve perspective.
// Each source gives [offsetX, offsetY, start, reach, ringCount, interval].
const scenes = {
  opening: {
    duration: 3000, center: [.5, .59], aspect: .31,
    sources: [[0, 0, 0, .76, 5, .086]],
  },
  release: {
    duration: 1950, center: [.5, .68], aspect: .235,
    sources: [[-.023, .006, 0, .32, 4, .085], [.023, -.006, .075, .226, 3, .09]],
  },
  dike: {
    duration: 3450, center: [.5, .62], aspect: .205,
    // Six bridge openings recede towards the far bank.
    sources: Array.from({ length: 6 }, (_, i) =>
      [i * .106 - .265, .08 - i * .032, i * .09, .30 - i * .018, 3, .055]),
  },
};
const tau = 2 * Math.PI;
const clamp = x => Math.max(0, Math.min(1, x));
const style = mode => mode === 'realistic' ? 'realistic' : 'ink';
const sceneFor = kind => Object.hasOwn(scenes, kind) ? scenes[kind] : scenes.opening;
const smooth = x => clamp(x) ** 2 * (3 - 2 * clamp(x));

export function waterRippleDuration(kind = 'opening') {
  return sceneFor(kind).duration;
}

/** Pure, seekable frame data for an external render loop or WebGL uniforms.
 * Each ring has a stable id, normalised centre, horizontal radius, age and
 * opacity. Multiply radius by aspect for its vertical radius in pixels.
 */
export function sampleWaterRipple(kind, elapsedMs, { mode, x, y } = {}) {
  const { duration, center, aspect, sources } = sceneFor(kind);
  const progress = clamp(elapsedMs / duration || 0);
  const cx = Number.isFinite(x) ? clamp(x) : center[0];
  const cy = Number.isFinite(y) ? clamp(y) : center[1];
  const rings = [];
  const plumes = [];
  for (const [i, [dx, dy, at, reach, count, gap]] of sources.entries()) {
    const origin = { x: cx + dx, y: cy + dy };
    // A wave train shares one propagation speed. The global fade cuts off
    // its last faint echoes, even after a long gap between browser frames.
    const life = kind === 'dike' ? .55 : .82;
    const local = (progress - at) / life;
    if (local > 0 && local < 1 && progress < 1) {
      plumes.push({ ...origin, id: i, age: local, radius: reach * Math.sqrt(local) * .81,
        opacity: smooth(local * 12) * (1 - smooth(local)) });
    }
    for (let j = 0; j < count; j++) {
      const age = local - j * gap / life;
      if (age <= 0 || age >= 1 || progress === 1) continue;
      const radius = reach * age * (1.52 - .52 * age);
      const opacity = smooth(age * 18) * (1 - age) ** 1.3 * (1 - j * .125)
        * smooth((1 - progress) * 6);
      rings.push({ ...origin, id: i * 8 + j, age, radius, opacity });
    }
  }
  return { mode: style(mode), aspect, progress, done: progress === 1, rings, plumes };
}

function wash(ctx, plume, radius, aspect, ink) {
  ctx.save();
  ctx.scale(1, aspect);
  const bloom = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
  bloom.addColorStop(0, ink ? '#183f46' : '#fff9da');
  bloom.addColorStop(.46, ink ? '#33695e9a' : '#6ac6bd75');
  bloom.addColorStop(1, '#a2cbb600');
  ctx.fillStyle = bloom;
  ctx.globalAlpha = plume.opacity * (ink ? .48 : .21);
  ctx.fillRect(-radius, -radius, 2 * radius, 2 * radius);
  ctx.restore();
}

function crest(ctx, ring, radius, aspect, ink, unit) {
  const { id, age, opacity } = ring;
  const phase = id * 2.4 + age * 1.8;
  const height = radius * aspect;
  // A broad trough, a fine reflected rim, then short broken highlights.
  const pen = unit * (1.35 + .55 * (1 - age));
  ctx.beginPath();
  if (ink) {
    // Closed path with a slowly changing brush edge. Fixed angular workload.
    for (let i = 0; i <= 96; i++) {
      const a = tau * i / 96;
      const r = radius * (1 + .017 * Math.sin(5*a + phase) + .009 * Math.sin(13*a - phase));
      ctx.lineTo(r * Math.cos(a), r * aspect * Math.sin(a));
    }
    ctx.closePath();
  } else {
    ctx.ellipse(0, 0, radius, height, 0, 0, tau);
  }
  ctx.strokeStyle = ink ? '#16484a' : '#184853';
  ctx.lineWidth = pen * (ink ? 5 : 3);
  ctx.globalAlpha = opacity * (ink ? .14 : .12);
  ctx.stroke();
  ctx.lineWidth = pen * (ink ? 1.35 : .85);
  ctx.globalAlpha = opacity * (ink ? .75 : .45);
  ctx.stroke();
  ctx.strokeStyle = ink ? '#f5f1cc' : '#fffde5';
  ctx.lineWidth = pen * .72;
  ctx.globalAlpha = opacity * (ink ? .45 : .72);
  ctx.beginPath();
  ctx.ellipse(0, -pen, radius, height, 0, 0, tau);
  ctx.stroke();
  ctx.lineCap = 'round';
  for (let i = 0; i < 7; i++) {
    const angle = phase * .16 + i * 2.4;
    const shimmer = .5 + .5 * Math.cos(26 * age + 17 * i + id);
    ctx.globalAlpha = opacity * (.21 + .79 * shimmer);
    ctx.lineWidth = pen * (.6 + shimmer * (ink ? .69 : .95));
    ctx.beginPath();
    ctx.ellipse(0, -pen, radius, height, 0, angle, angle + .05 + shimmer * .33);
    ctx.stroke();
  }
}

function paint(ctx, canvas, frame) {
  const { width, height } = canvas;
  const span = Math.min(width, height * 1.8);
  const unit = Math.max(.7, span / 960);
  const ink = frame.mode === 'ink';
  ctx.clearRect(0, 0, width, height);
  for (const plume of frame.plumes) {
    ctx.setTransform(1, 0, 0, 1, width * plume.x, height * plume.y);
    wash(ctx, plume, plume.radius * span, frame.aspect, ink);
  }
  for (const ring of frame.rings) {
    ctx.setTransform(1, 0, 0, 1, width * ring.x, height * ring.y);
    crest(ctx, ring, ring.radius * span, frame.aspect, ink, unit);
  }
  ctx.resetTransform();
}

/**
 * Mount on a positioned scene container that may already contain a WebGL
 * canvas. The transparent overlay never takes control of the game's context.
 * play('release', {x, y}) resolves with a reason string on every exit path.
 * No DOM, timers, or canvas allocations until play().
 */
export function createWaterRippleCG({ container, mode = 'ink' } = {}) {
  let current = null;
  let disposed = false;
  let activeMode = style(mode);

  function finish(reason) {
    const run = current;
    if (!run) return;
    current = null;
    run.view.clearTimeout(run.timer);
    if (run.frame != null) run.view.cancelAnimationFrame(run.frame);
    run.canvas.remove();
    run.resolve(reason);
  }

  function play(kind = 'opening', { x, y } = {}) {
    if (disposed) return Promise.resolve('disposed');
    finish('replaced');
    const doc = container?.ownerDocument;
    const view = doc?.defaultView;
    if (!view?.requestAnimationFrame || !container?.appendChild) return Promise.resolve('unavailable');
    if (view.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return Promise.resolve('reduced');
    if (!Object.hasOwn(scenes, kind)) kind = 'opening';
    const duration = waterRippleDuration(kind);
    const canvas = doc.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    Object.assign(canvas.style, {
      position: 'absolute', inset: '0', width: '100%', height: '100%', pointerEvents: 'none',
    });
    return new Promise(resolve => {
      const run = { view, canvas, resolve };
      current = run;
      const start = view.performance.now();
      let ctx;
      function render(now) {
        if (run !== current) return;
        run.frame = null;
        try {
          const elapsed = Math.max(0, now - start);
          if (elapsed >= duration) return finish('completed');
          const w = container.clientWidth, h = container.clientHeight;
          if (w > 0 && h > 0) {
            // Limit the backing store even for full-screen high-DPI scenes.
            const scale = Math.min(view.devicePixelRatio || 1, 1.5, 1600 / Math.max(w, h));
            const width = Math.max(1, Math.round(w * scale));
            const height = Math.max(1, Math.round(h * scale));
            if (canvas.width !== width) canvas.width = width;
            if (canvas.height !== height) canvas.height = height;
            paint(ctx, canvas, sampleWaterRipple(kind, elapsed, { mode: activeMode, x, y }));
          }
          run.frame = view.requestAnimationFrame(render);
        } catch {
          finish('unavailable');
        }
      }
      try {
        ctx = canvas.getContext('2d');
        if (!ctx) return finish('unavailable');
        container.appendChild(canvas);
        run.timer = view.setTimeout(() => {
          if (run === current) finish('timeout');
        }, duration + 250);
        run.frame = view.requestAnimationFrame(render);
      } catch {
        finish('unavailable');
      }
    });
  }

  return {
    play,
    get state() { return disposed ? 'disposed' : current ? 'playing' : 'idle'; },
    setMode(next) { activeMode = style(next); },
    skip() { finish('skipped'); },
    dispose() {
      disposed = true;
      finish('disposed');
    },
  };
}
