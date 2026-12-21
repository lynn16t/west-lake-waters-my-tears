import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import {
  MAP_MARKER_LEGEND,
  createMapNavTargetController,
  drawMapMarker,
  renderMapMarkerLegend,
} from '../src/game-map.js';

test('图例、Canvas 点位与 HUD 配色使用同一组形状和颜色', async () => {
  const expected = {
    mainGoal: ['主线目标', 'star', '#f0c94a'],
    sight: ['寻访 / 古迹', 'circle', '#a84434'],
    event: ['随机临时事件', 'diamond', '#43b8aa'],
    navigation: ['导航目标', 'ring', '#d7a337'],
  };
  const markup = renderMapMarkerLegend();
  const hud = await readFile(new URL('../src/hud.css', import.meta.url), 'utf8');
  const styles = await readFile(new URL('../src/style.css', import.meta.url), 'utf8');
  for (const [key, [label, shape, color]] of Object.entries(expected)) {
    assert.deepEqual(MAP_MARKER_LEGEND[key], { label, shape, color });
    assert.match(markup, new RegExp('data-marker="' + key + '"'));
    assert.match(markup, new RegExp('gm-marker-symbol--' + shape));
    assert.ok(markup.includes('style="--marker-color:' + color + '"'));
  }
  assert.match(hud, /--map-marker-goal:\s*#f0c94a/i);
  assert.match(hud, /--map-marker-sight:\s*#a84434/i);
  assert.match(hud, /--map-marker-event:\s*#43b8aa/i);
  assert.match(hud, /--map-marker-navigation:\s*#d7a337/i);
  for (const shape of ['star', 'circle', 'diamond', 'ring']) {
    assert.ok(styles.includes('.gm-marker-symbol--' + shape), '图例缺少 ' + shape + ' 样式');
  }

  const fills = [];
  const strokes = [];
  const context = {
    fillStyle: '', strokeStyle: '', lineWidth: 1, globalAlpha: 1,
    save() {}, restore() {}, translate() {}, rotate() {}, beginPath() {}, moveTo() {}, lineTo() {},
    closePath() {}, arc() {}, stroke() { strokes.push(this.strokeStyle); },
    fillRect() { fills.push(this.fillStyle); }, strokeRect() {},
    fill() { fills.push(this.fillStyle); },
  };
  for (const key of Object.keys(expected)) assert.equal(drawMapMarker(context, key, 10, 20), true);
  assert.deepEqual(fills, [expected.mainGoal[2], expected.sight[2], expected.event[2]]);
  assert.ok(strokes.includes(expected.navigation[2]));
});

test('右键命中点位设置导航目标，再次右键同一点取消并通知回调', () => {
  const changes = [];
  const controller = createMapNavTargetController(target => changes.push(target));
  let prevented = 0;
  const event = { preventDefault() { prevented += 1; } };
  const target = {
    id: 'site-west-lake', name: '西湖', category: MAP_MARKER_LEGEND.sight.label,
    x: 12.5, z: -4, sx: 80, sy: 40, radius: 14, sceneBucket: 'modern',
  };

  const first = controller.handleContextMenu(event, [target], 82, 42);
  assert.deepEqual(first, {
    id: 'site-west-lake', name: '西湖', category: '寻访 / 古迹', color: '#a84434',
    pos: [12.5, -4], sceneBucket: 'modern',
  });
  assert.deepEqual(controller.getActiveNavTarget(), first);
  assert.equal(prevented, 1);
  assert.equal(changes.length, 1);

  assert.equal(controller.handleContextMenu(event, [target], 82, 42), null);
  assert.equal(controller.getActiveNavTarget(), null);
  assert.equal(changes.length, 2);
  assert.equal(changes[1], null);
  assert.equal(prevented, 2);
});

test('右键未命中会阻止浏览器菜单且不改变当前目标', () => {
  const changes = [];
  const controller = createMapNavTargetController(target => changes.push(target));
  let prevented = false;
  const event = { preventDefault() { prevented = true; } };
  const target = {
    id: 'history-point', name: '历史人物', x: 1, z: 2, sx: 20, sy: 30, radius: 10,
  };
  const active = controller.handleContextMenu(event, [target], 20, 30);
  const callbackCount = changes.length;
  prevented = false;
  assert.equal(controller.handleContextMenu(event, [target], 100, 100), null);
  assert.equal(prevented, true);
  assert.deepEqual(controller.getActiveNavTarget(), active);
  assert.equal(changes.length, callbackCount);
});

test('外部设置、清除与事件目标保留点位信息', () => {
  const changes = [];
  const controller = createMapNavTargetController(target => changes.push(target));
  const target = controller.setActiveNavTarget({
    id: 'event-1', name: '湖畔偶遇', category: MAP_MARKER_LEGEND.event.label,
    pos: [-3, 8], sceneBucket: 'W4',
  });
  assert.equal(target.color, MAP_MARKER_LEGEND.event.color);
  assert.deepEqual(target.pos, [-3, 8]);
  assert.equal(target.sceneBucket, 'W4');
  controller.clearActiveNavTarget();
  assert.equal(changes.at(-1), null);
});
