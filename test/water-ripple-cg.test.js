import test from 'node:test';
import assert from 'node:assert/strict';
import { createWaterRippleCG, sampleWaterRipple, waterRippleDuration } from '../src/water-ripple-cg.js';

const kinds = ['opening', 'release', 'dike'];
const sample = (kind, t, options) => sampleWaterRipple(kind, waterRippleDuration(kind) * t, options);

test('三段演出各有时长，开场同心、放生双落点、筑堤沿六桥依次起波', () => {
  assert.deepEqual(kinds.map(waterRippleDuration), [3000, 1950, 3450]);
  const opening = sample('opening', .42);
  assert.equal(opening.rings.length, 5);
  assert.ok(opening.rings.every(r => r.x === .5 && r.y === .59));
  assert.ok(opening.rings.slice(1).every((r, i) => r.radius < opening.rings[i].radius));
  assert.equal(sample('release', .05).plumes.length, 1);
  const [left, right] = sample('release', .3, { x: .25, y: .7 }).plumes;
  assert.ok(left.x < .25 && right.x > .25 && left.radius > right.radius);
  assert.equal(sample('dike', .15).plumes.length, 2);
  const plumes = sample('dike', .5).plumes;
  assert.equal(plumes.length, 6);
  assert.ok(plumes.slice(1).every((p, i) => p.x > plumes[i].x && p.y < plumes[i].y));
});

test('纯函数可重放，波纹持续向外扩散，末帧完全透明', () => {
  for (const kind of kinds) {
    const radii = new Map();
    for (let i = 0; i <= 100; i++) {
      const frame = sample(kind, i / 100);
      assert.deepEqual(frame, sample(kind, i / 100));
      assert.ok(frame.rings.length <= 18);
      for (const r of frame.rings) {
        assert.ok(r.radius > (radii.get(r.id) ?? 0));
        radii.set(r.id, r.radius);
        assert.ok(r.opacity > 0 && r.opacity <= 1);
      }
    }
    for (const t of [-1, 0, 1, 2]) {
      const frame = sample(kind, t);
      assert.equal(frame.done, t >= 1);
      assert.deepEqual(frame.rings, []);
      assert.deepEqual(frame.plumes, []);
    }
  }
});

test('可在 Node 无 DOM 环境导入，非法参数回退至默认开场', async () => {
  const cg = createWaterRippleCG();
  assert.equal(await cg.play(), 'unavailable');
  assert.equal(cg.state, 'idle');
  assert.deepEqual(sampleWaterRipple('toString', NaN, { mode: 'unknown' }), sample('opening', 0));
  const frame = sample('opening', .3, { x: -1, y: 5, mode: 'realistic' });
  assert.deepEqual([frame.mode, frame.rings[0].x, frame.rings[0].y], ['realistic', 0, 1]);
  cg.skip();
  cg.dispose();
  assert.equal(await cg.play(), 'disposed');
});

// Drive the frame clock and the watchdog independently, including stale callbacks.
function fixture() {
  const timers = new Map(), frames = new Map(), layers = new Set();
  const calls = [];
  let next = 0;
  const ctx = {
    save() {}, restore() {}, scale() {}, setTransform() {}, resetTransform() {}, clearRect() {},
    beginPath() {}, closePath() {}, lineTo() { calls.push('brush'); },
    ellipse() { calls.push('ellipse'); }, stroke() { calls.push(this.strokeStyle); },
    fillRect() { calls.push('wash'); }, createRadialGradient: () => ({ addColorStop() {} }),
  };
  const view = {
    performance: { now: () => 1500 }, devicePixelRatio: 3,
    requestAnimationFrame(fn) { frames.set(next, fn); return next++; },
    cancelAnimationFrame(id) { frames.delete(id); },
    setTimeout(fn, delay) { timers.set(next, { fn, delay }); return next++; },
    clearTimeout(id) { timers.delete(id); },
  };
  const container = {
    clientWidth: 3840, clientHeight: 2160,
    ownerDocument: {
      defaultView: view,
      createElement(tag) {
        assert.equal(tag, 'canvas');
        return {
          style: {}, setAttribute(k, v) { this[k] = v; },
          getContext: type => type === '2d' ? ctx : null,
          remove() { layers.delete(this); },
        };
      },
    },
    appendChild(layer) { layers.add(layer); },
  };
  const cg = createWaterRippleCG({ container, mode: 'ink' });
  function tick(elapsed) {
    const pending = [...frames.values()];
    frames.clear();
    for (const fn of pending) fn(1500 + elapsed);
  }
  function clean() {
    assert.deepEqual([timers.size, frames.size, layers.size], [0, 0, 0]);
    assert.notEqual(cg.state, 'playing');
  }
  return { cg, container, view, timers, frames, layers, ctx, calls, tick, clean };
}

test('两种画风可在播放中切换，覆盖层自适应并透传输入', async () => {
  const { cg, container, layers, calls, tick, clean } = fixture();
  for (const kind of kinds) {
    container.clientWidth = 3840;
    container.clientHeight = 2160;
    cg.setMode('ink');
    const done = cg.play(kind);
    assert.equal(cg.state, 'playing');
    const [canvas] = layers;
    assert.equal(canvas.style.pointerEvents, 'none');
    assert.equal(canvas['aria-hidden'], 'true');
    tick(420);
    assert.deepEqual([canvas.width, canvas.height], [1600, 900]);
    assert.ok(calls.includes('brush') && calls.includes('wash') && calls.includes('#f5f1cc'));
    calls.length = 0;
    container.clientWidth = 640;
    container.clientHeight = 360;
    cg.setMode('realistic');
    tick(790);
    assert.deepEqual([canvas.width, canvas.height], [960, 540]);
    assert.ok(calls.includes('ellipse') && calls.includes('#fffde5') && !calls.includes('brush'));
    tick(waterRippleDuration(kind));
    assert.equal(await done, 'completed');
    clean();
  }
});

test('动画帧停发时独立超时收尾，迟到的帧不会复活画布', async () => {
  const { cg, timers, frames, clean } = fixture();
  const done = cg.play('dike');
  const [timer] = timers.values();
  const [late] = frames.values();
  assert.equal(timer.delay, waterRippleDuration('dike') + 250);
  timer.fn();
  assert.equal(await done, 'timeout');
  late(1900);
  clean();
});

test('重播时旧回调无法干扰新演出，多次跳过和销毁均安全', async () => {
  const { cg, timers, frames, layers, clean } = fixture();
  const first = cg.play('opening');
  const [oldTimer] = timers.values();
  const [oldFrame] = frames.values();
  const second = cg.play('release');
  assert.equal(await first, 'replaced');
  oldTimer.fn();
  oldFrame(9500);
  assert.deepEqual([timers.size, frames.size, layers.size], [1, 1, 1]);
  cg.skip();
  cg.skip();
  assert.equal(await second, 'skipped');
  clean();
  const third = cg.play();
  cg.dispose();
  cg.dispose();
  assert.equal(await third, 'disposed');
  assert.equal(cg.state, 'disposed');
  assert.equal(await cg.play(), 'disposed');
  clean();
});

test('减少动态效果、缺少上下文与绘制异常均能退出并清理', async () => {
  const { view, container, cg, ctx, tick, clean } = fixture();
  view.matchMedia = () => ({ matches: true });
  assert.equal(await cg.play(), 'reduced');
  clean();
  view.matchMedia = () => ({ matches: false });
  ctx.stroke = () => { throw new Error('绘制中断'); };
  const done = cg.play();
  tick(220);
  assert.equal(await done, 'unavailable');
  clean();
  const create = container.ownerDocument.createElement;
  container.ownerDocument.createElement = tag => ({ ...create(tag), getContext: () => null });
  assert.equal(await cg.play(), 'unavailable');
  clean();
});
