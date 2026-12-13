import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector2, Vector3 } from 'three';
import { LakeScene } from '../src/scene.js';
import { queryMapFeatures, suSixBridges } from '../src/su-campaign-data.js';
import { flightBounds, meters } from '../src/world.js';

function sceneStub({ x = 0, z = 0, clock = 0, route = null } = {}) {
  const scene = Object.create(LakeScene.prototype);
  Object.assign(scene, {
    modern: true,
    world: { sites: new Map(), state: {} },
    lookMode: 'cursor',
    clock,
    route,
    cursorMotion: Boolean(route),
    keys: new Set(),
    mouseDelta: new Vector2(),
    gazeElapsed: 0,
    aimHit: null,
    aimAt: -Infinity,
    camera: { position: new Vector3(x, meters(20), z) },
    velocity: new Vector3(),
    handlers: { controlsEnabled: () => true, onLookMode() {} },
    floor: () => 0,
    clearMemory() {},
    applyLakeLight() {},
    clearCameraPosition() {},
    pointCamera() {},
    updateView() {},
    reportNavigation() {},
    structures: { move(_from, to, position) { position.copy(to); return false; } },
  });
  return scene;
}

test('选点飞抵、路线到达和停滞恢复游标模式并清除路线', () => {
  const direct = sceneStub();
  direct.flyToPoint(4, 6, '测试选点');
  assert.equal(direct.route, null);
  assert.equal(direct.lookMode, 'idle');

  const arrival = sceneStub({ route: { site: { name: '桥点', position: [0, 0] }, point: [0, 0], lookTarget: [0, 0] } });
  arrival.updateCamera(.016);
  assert.equal(arrival.route, null);
  assert.equal(arrival.lookMode, 'idle');

  const stuck = sceneStub({ x: flightBounds.west, clock: 2, route: {
    site: { name: '边界点', position: [flightBounds.west - 20, 0] },
    point: [flightBounds.west - .5, 0], lookTarget: [flightBounds.west - 20, 0],
    progressAt: 0, progressPos: [flightBounds.west, 0],
  } });
  stuck.updateCamera(.016);
  assert.equal(stuck.route, null);
  assert.equal(stuck.lookMode, 'idle');
});

test('路线目标限位于飞行边界内，同时保留真实观测目标', () => {
  const scene = sceneStub();
  scene.flyToPoint(-116.08, -6.57, '北高峰', true, { preserveEpoch: true });
  assert.ok(scene.route.point[0] >= flightBounds.west + .5 && scene.route.point[0] <= flightBounds.east - .5);
  assert.ok(scene.route.point[1] >= flightBounds.north + .5 && scene.route.point[1] <= flightBounds.south - .5);
  assert.deepEqual(scene.route.lookTarget, [-116.08, -6.57]);
  assert.equal(scene.lookMode, 'idle');
});

test('苏堤六桥按南至北排序并支持分期、类别与关键词筛选', () => {
  assert.equal(suSixBridges.length, 6);
  assert.deepEqual(suSixBridges.map(bridge => bridge.order), [1, 2, 3, 4, 5, 6]);
  assert.deepEqual(suSixBridges.map(bridge => bridge.pos), [
    [-7.71, 33.91], [-13.12, 23.19], [-16.73, 11.09],
    [-20.10, -2.37], [-23.45, -13.82], [-24.95, -19.68],
  ]);
  for (const worldStage of ['W3', 'W4']) {
    assert.equal(queryMapFeatures(suSixBridges, { category: '桥梁', belong: '苏堤', worldStage }).length, 6);
  }
  assert.deepEqual(queryMapFeatures(suSixBridges, { keyword: '压堤桥' }).map(bridge => bridge.id), ['bridge-压堤桥']);
  assert.deepEqual(queryMapFeatures(suSixBridges, { keyword: '不存在的桥' }), []);
  assert.deepEqual(queryMapFeatures(suSixBridges, { worldStage: 'W1' }), []);
});
