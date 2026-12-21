import assert from 'node:assert/strict';
import test from 'node:test';
import { PerspectiveCamera, Scene } from 'three';
import { auditScenePerformance, createSceneLoader } from '../src/scene-loader.js';

function fixture() {
  const scene = new Scene(), camera = new PerspectiveCamera();
  const title = { textContent: '' }, status = { textContent: '' };
  const overlay = {
    hidden: true,
    querySelector(selector) {
      if (selector === '.scene-loading-overlay__title') return title;
      if (selector === '.scene-loading-overlay__status') return status;
      return null;
    },
  };
  const events = [];
  const renderer = {
    info: {
      autoReset: true,
      render: { calls: 91, triangles: 1024 },
      memory: { geometries: 2, textures: 1 },
    },
    compile(stage, eye) {
      assert.equal(stage, scene);
      assert.equal(eye, camera);
      events.push('compile');
    },
    render(stage, eye) {
      assert.equal(stage, scene);
      assert.equal(eye, camera);
      if (this.info.autoReset) this.info.render.calls = this.info.render.triangles = 0;
      this.info.render.calls += 7;
      this.info.render.triangles += 800;
      this.info.memory.textures = 5;
      events.push('render');
    },
  };
  return { scene, camera, overlay, renderer, title, status, events };
}

test('遮罩先绘制两帧，再载入资产、构建碰撞树、预编译并统计首帧', async t => {
  const ctx = fixture();
  const { overlay, events, title, status, renderer } = ctx;
  let now = 0;
  t.mock.method(performance, 'now', () => now);
  const raf = globalThis.requestAnimationFrame;
  t.after(() => {
    if (raf) globalThis.requestAnimationFrame = raf;
    else delete globalThis.requestAnimationFrame;
  });
  globalThis.requestAnimationFrame = callback => {
    assert.equal(overlay.hidden, false);
    events.push(status.textContent);
    now += 16;
    queueMicrotask(() => callback(now));
  };
  const layers = { walkable: [], blockers: [] };
  const reports = [];
  const loader = createSceneLoader({ ...ctx, onAudit: report => reports.push(report) });
  const pending = loader.load('song_sushi', {
    async loadAssets(bucket) {
      assert.equal(bucket, 'song_sushi');
      await Promise.resolve();
      events.push('assets');
      now += 22;
      return layers;
    },
    async rebuildCollider(assets) {
      assert.equal(assets, layers);
      await Promise.resolve();
      events.push('build');
      now += 8;
    },
  });
  assert.equal(overlay.hidden, false);
  assert.match(title.textContent, /苏轼/);
  assert.equal(events.includes('assets'), false);
  await assert.rejects(loader.load('modern_full', { loadAssets: assert.fail }), /加载中/);
  const { assets, audit } = await pending;
  assert.equal(assets, layers);
  assert.equal(overlay.hidden, true);
  assert.deepEqual(events, [
    '正在载入湖山', '正在载入湖山', 'assets',
    '正在生成通行区域', '正在生成通行区域', 'build',
    '正在预编译着色器', '正在预编译着色器', 'compile', 'render',
  ]);
  renderer.info.render.calls = 0;
  renderer.info.memory.textures = 0;
  assert.deepEqual(reports, [audit]);
  assert.deepEqual(audit, {
    sceneBucket: 'song_sushi', assetLoadMs: 22, bvhBuildMs: 8, compileMs: 0,
    drawCalls: 7, triangles: 800, geometries: 2, textures: 5,
  });
});

test('拒绝其他场景，不触发加载或渲染', async () => {
  const ctx = fixture();
  const loader = createSceneLoader(ctx);
  for (const bucket of ['other', 'constructor', '__proto__', null]) {
    await assert.rejects(loader.load(bucket, { loadAssets: assert.fail }), RangeError);
  }
  assert.equal(ctx.overlay.hidden, true);
  assert.deepEqual(ctx.events, []);
});

test('资产、碰撞或编译失败时隐藏遮罩，允许下次重试', async () => {
  const ctx = fixture();
  const loader = createSceneLoader(ctx);
  const fail = () => { throw new Error('加载中断'); };
  const tasks = { loadAssets: () => ({}) };
  await assert.rejects(loader.load('modern_full', { loadAssets: fail }), /加载中断/);
  assert.equal(ctx.overlay.hidden, true);
  await assert.rejects(loader.load('modern_full', { ...tasks, rebuildCollider: fail }), /加载中断/);
  assert.equal(ctx.overlay.hidden, true);
  const compile = ctx.renderer.compile;
  ctx.renderer.compile = fail;
  await assert.rejects(loader.load('modern_full', tasks), /加载中断/);
  assert.equal(ctx.overlay.hidden, true);
  ctx.renderer.compile = compile;
  const { audit } = await loader.load('modern_full', tasks);
  assert.equal(audit.bvhBuildMs, null);
  assert.match(ctx.title.textContent, /今景/);
  assert.deepEqual(ctx.events, ['compile', 'render']);
});

test('无现成遮罩时创建临时节点，结束后移除，累计模式只统计本帧增量', async () => {
  const { scene, camera, renderer, overlay } = fixture();
  renderer.info.autoReset = false;
  let mounted = false;
  const panel = {
    ...overlay, setAttribute() {}, remove() { mounted = false; },
  };
  const container = {
    ownerDocument: { createElement: () => panel },
    querySelector: () => null,
    append(element) {
      assert.equal(element.className, 'scene-loading-overlay');
      assert.match(element.innerHTML, /scene-loading-progress/);
      mounted = true;
    },
  };
  const loader = createSceneLoader({ scene, camera, renderer, container });
  const { audit } = await loader.load('modern_full', { loadAssets() { assert.ok(mounted); } });
  assert.equal(mounted, false);
  assert.equal(audit.drawCalls, 7);
  assert.equal(audit.triangles, 800);
  assert.equal(renderer.info.render.calls, 98);
  assert.equal(renderer.info.autoReset, false);
});

test('多遍渲染时采用主画面统计，也能独立读取当前绘制结果', async () => {
  const { scene, camera, renderer } = fixture();
  const loader = createSceneLoader({
    renderer, scene, camera,
    renderFrame() {
      renderer.info.render = { calls: 1, triangles: 2 };
      return { calls: 42, triangles: 1500 };
    },
  });
  const { audit } = await loader.load('song_sushi', { loadAssets() {} });
  assert.equal(audit.drawCalls, 42);
  assert.equal(audit.triangles, 1500);
  const lastPass = auditScenePerformance(renderer, audit);
  assert.equal(lastPass.drawCalls, 1);
  assert.equal(lastPass.triangles, 2);
});
