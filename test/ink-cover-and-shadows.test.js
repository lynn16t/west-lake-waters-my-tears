import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { isHorizontalEnterSwipe, shouldEraseTitle } from '../src/ink-cover.js';
import { canopyShadowBounds, createCanopyShadeField, inCanopyShadowRange } from '../src/canopy-shadow.js';
import { createSceneLoader } from '../src/scene-loader.js';
import { LakeScene, lakeSun } from '../src/scene.js';
import { flightBounds, meters } from '../src/world.js';

test('封面两段交互：首次擦拭散题，赏画态须自左至右贯穿全幅才切换，短划或中段划仅玩墨', () => {
  // Short accidental nudge does not erase title
  assert.equal(shouldEraseTitle({ travel: 25, titleTravel: 20 }), false);
  // Drag across title or broader stroke erases title
  assert.equal(shouldEraseTitle({ travel: 90, titleTravel: 80 }), true);
  assert.equal(shouldEraseTitle({ travel: 150, titleTravel: 0 }), true);

  // Casual mid-screen or short swipes stay in appreciate mode for playful ink interaction
  assert.equal(isHorizontalEnterSwipe({ startX: 460, endX: 980, dx: 520, dy: 15, travel: 525, dtMs: 360, width: 1440 }), false);
  assert.equal(isHorizontalEnterSwipe({ startX: 120, endX: 720, dx: 600, dy: 20, travel: 610, dtMs: 420, width: 1440 }), false);
  assert.equal(isHorizontalEnterSwipe({ startX: 120, endX: 1020, dx: 900, dy: 15, travel: 905, dtMs: 520, width: 1440 }), false);
  // Slow drift, vertical drag, meandering scribble, or right-to-left swipe do not enter
  assert.equal(isHorizontalEnterSwipe({ startX: 100, endX: 1240, dx: 1140, dy: 10, travel: 1145, dtMs: 3600, width: 1440 }), false);
  assert.equal(isHorizontalEnterSwipe({ startX: 100, endX: 1240, dx: 1140, dy: 620, travel: 1300, dtMs: 700, width: 1440 }), false);
  assert.equal(isHorizontalEnterSwipe({ startX: 100, endX: 1240, dx: 1140, dy: 30, travel: 2200, dtMs: 700, width: 1440 }), false);
  assert.equal(isHorizontalEnterSwipe({ startX: 1280, endX: 120, dx: -1160, dy: 10, travel: 1165, dtMs: 600, width: 1440 }), false);
  // Full left-to-right sweep across the viewport enters 3D world
  assert.equal(isHorizontalEnterSwipe({ startX: 120, endX: 1180, dx: 1060, dy: 45, travel: 1080, dtMs: 780, width: 1440 }), true);
  assert.equal(isHorizontalEnterSwipe({ startX: 110, endX: 1310, dx: 1200, dy: 35, travel: 1220, dtMs: 680, width: 1440, live: true }), true);
});

test('后台标签页隐藏时场景加载仍可推进并向封面回报状态', async () => {
  const stages = [];
  const fakeRenderer = {
    info: { render: { calls: 12, triangles: 5000 }, memory: { geometries: 4, textures: 3 }, autoReset: true },
    compile() {},
    render() {},
  };
  const loader = createSceneLoader({
    renderer: fakeRenderer,
    scene: new T.Scene(),
    camera: new T.PerspectiveCamera(),
    container: null,
    suppressOverlay: () => true,
    onStage: (label, state) => stages.push([label, state.ready]),
  });
  const result = await loader.load('modern_full', {
    loadAssets: async () => ({ ok: true }),
    rebuildCollider: async () => {},
  });
  assert.equal(result.assets.ok, true);
  assert.deepEqual(stages, [
    ['载入湖山', false],
    ['生成地形', false],
    ['编译着色', false],
    ['湖山已备', true],
  ]);
});

test('林下阴影仅按活动范围与太阳方向投影，不依赖人物距离且忽略远山树林', () => {
  assert.ok(canopyShadowBounds.west <= flightBounds.west);
  assert.ok(canopyShadowBounds.east >= flightBounds.east);
  assert.ok(canopyShadowBounds.north <= flightBounds.north);
  assert.ok(canopyShadowBounds.south >= flightBounds.south);
  assert.equal(inCanopyShadowRange(0, 0), true);
  assert.equal(inCanopyShadowRange(-120, 0), false);

  const field = createCanopyShadeField();
  // One tall tree inside playable range at (0, 0)
  const nearTree = new T.Box3(
    new T.Vector3(-meters(2), 0, -meters(2)),
    new T.Vector3(meters(2), meters(12), meters(2)),
  );
  // One distant tree far outside playable range
  const farTree = new T.Box3(
    new T.Vector3(-95, 0, -95),
    new T.Vector3(-94.8, meters(14), -94.8),
  );
  field.add(nearTree);
  field.add(farTree);
  assert.equal(field.stats.treeCount, 1);
  assert.equal(field.stats.skippedFarCount, 1);

  // Morning sun in East (+X): shadow stretches to West (-X)
  const morningSun = new T.Vector3(0.82, 0.52, 0.0).normalize();
  const westOfTree = field.shadowAt(-meters(11), 0, morningSun, 1.0);
  const eastOfTree = field.shadowAt(meters(11), 0, morningSun, 1.0);
  assert.ok(westOfTree > eastOfTree + 0.15, `朝东太阳应向西投射林影: west=${westOfTree}, east=${eastOfTree}`);

  // Afternoon sun in West (-X): shadow flips to East (+X)
  const afternoonSun = new T.Vector3(-0.82, 0.52, 0.0).normalize();
  const westAfternoon = field.shadowAt(-meters(11), 0, afternoonSun, 1.0);
  const eastAfternoon = field.shadowAt(meters(11), 0, afternoonSun, 1.0);
  assert.ok(eastAfternoon > westAfternoon + 0.15, `朝西太阳应向东投射林影: east=${eastAfternoon}, west=${westAfternoon}`);
});

test('主光源阴影锚定于西湖活动范围而非人物镜头，移动或高飞不重算阴影贴图', () => {
  const light = new T.DirectionalLight();
  light.shadow.mapSize.set(2048, 2048);
  const shadowMap = { needsUpdate: false };
  const scene = {
    camera: { position: new T.Vector3(0, meters(5), 0) },
    floor: () => 0,
    clock: 60,
    handlers: {},
    chapter: { id: 'today' },
    light,
    ambient: {},
    sunDirection: new T.Vector3(),
    shadowAnchor: new T.Vector3(),
    lastShadowAnchor: new T.Vector3(),
    lastShadowSunDir: new T.Vector3(Infinity, Infinity, Infinity),
    shadowDirty: true,
    water: { uniforms: { uSun: { value: new T.Vector3() } } },
    sky: { uniforms: { sunDir: { value: new T.Vector3() } } },
    renderer: { shadowMap },
    yaw: 0,
  };
  LakeScene.prototype.updateLocalShadow.call(scene);
  assert.equal(shadowMap.needsUpdate, true);
  const anchorLow = light.target.position.clone();
  const intensityLow = light.shadow.intensity;

  // Move player far away & fly up to 600 m at the same sun clock: anchor & intensity stay invariant, no shadow re-bake!
  shadowMap.needsUpdate = false;
  scene.camera.position.set(25, meters(600), -30);
  scene.yaw = 2.1;
  LakeScene.prototype.updateLocalShadow.call(scene);
  assert.deepEqual(light.target.position, anchorLow);
  assert.equal(light.shadow.intensity, intensityLow);
  assert.equal(shadowMap.needsUpdate, false);

  // Advance sun clock significantly: shadow map refreshes for the new sun angle
  scene.clock = 95;
  LakeScene.prototype.updateLocalShadow.call(scene);
  assert.equal(shadowMap.needsUpdate, true);
  assert.deepEqual(scene.water.uniforms.uSun.value, lakeSun(95));
});
