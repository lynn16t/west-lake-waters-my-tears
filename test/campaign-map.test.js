import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector2, Vector3 } from 'three';
import { LakeScene } from '../src/scene.js';
import { historicBankDistance, modernBankDistance } from '../src/lake-layout.js';
import { flightBounds, historicSuBridgeFractions, meters, widths } from '../src/world.js';
import { roadAlignment } from '../src/roads.js';
import {
  buildQueryableFeatures, queryMapFeatures, historicYadi, yadiMidpoint, suBridgesAtStage, suFolkInterviews,
  suSixBridges, suSurveyPoints,
} from '../src/su-campaign-data.js';
import {
  awakenToModern, checkBridgeGap, collectFolkInterview, completeConstructionAndWillow,
  createInitialCampaignState, deliverEngineeringPlan, deserializeCampaignState, finishConstruction,
  measureDepthSpot, recordCampaignFeature, serializeCampaignState, visiblePeopleAtStage, visitBridge,
} from '../src/su-campaign.js';
import { chapters, geography, landmarksAt } from '../src/history.js';
import { modernSites } from '../src/modern-sites.js';
import { namedBridges } from '../src/westlake-trails.js';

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

test('拟建留口和宋代桥位对齐三维桥心，今景沿用实测坐标', () => {
  const path = roadAlignment(geography.su, widths.su);
  for (const worldStage of ['W1', 'W2', 'W3', 'W4']) {
    const features = buildQueryableFeatures({ worldStage, namedBridges });
    const category = ['W1', 'W2'].includes(worldStage) ? '拟建留口' : '桥梁';
    const bridges = queryMapFeatures(features, { worldStage, belong: '苏堤', category });
    assert.equal(bridges.length, 6);
    for (const [index, bridge] of bridges.entries()) {
      const { name } = suSixBridges[index];
      assert.ok(bridge.name.startsWith(name));
      if (worldStage === 'W4') {
        assert.deepEqual(bridge.pos, namedBridges.find(item => item.name === name).pos);
      } else {
        const { x, z } = path.getPointAt(historicSuBridgeFractions.at(-1 - index));
        assert.ok(modernBankDistance(...bridge.pos)<-meters(3),name+'应在水口内');
        assert.ok(bridge.note && !/实测|待考|点击/.test(bridge.note));
        assert.ok(Math.hypot(bridge.pos[0] - x, bridge.pos[1] - z) < meters(.3), name);
      }
    }
  }
});

test('压堤桥锁定镜头同时覆盖历史与今景桥位，切换分期保持机位', () => {
  const scene = campaignScene();
  scene.pointCamera = LakeScene.prototype.pointCamera;
  const [x, z] = yadiMidpoint;
  assert.deepEqual(suBridgesAtStage('W1')[3].pos, historicYadi);
  assert.notDeepEqual(historicYadi, suSixBridges[3].pos);
  for (const narrow of [false, true]) {
    scene.narrow = narrow;
    scene.frameBridgeComparison(yadiMidpoint);
    const position = scene.camera.position.clone();
    const { yaw, pitch } = scene;
    const halfWidth = Math.hypot(position.x - x, position.z - z)
      * Math.tan((narrow ? 62 : 55) * Math.PI / 360) * (narrow ? 390 / 844 : 1440 / 900);
    for (const stage of ['W1', 'W3', 'W4']) {
      scene.applyCampaignStage(stage, { keepCamera: true });
      const [bx, bz] = suBridgesAtStage(stage)[3].pos;
      assert.ok(Math.hypot(bx - x, bz - z) + meters(14) < halfWidth);
      assert.deepEqual(scene.camera.position, position);
      assert.equal(scene.yaw, yaw);
      assert.equal(scene.pitch, pitch);
    }
  }
});

test('buildQueryableFeatures 按世界分期组织桥梁、测深和民情要素', () => {
  for (const worldStage of ['W3', 'W4']) {
    const features = buildQueryableFeatures({ worldStage, modernSites, chapters, namedBridges });
    assert.equal(queryMapFeatures(features, { category: '桥梁', belong: '苏堤', worldStage }).length, 6);
    assert.deepEqual(queryMapFeatures(features, { category: '桥梁', belong: '苏堤', keyword: '压堤桥', worldStage }).map(item => item.id), ['bridge-压堤桥']);
    assert.equal(queryMapFeatures(features, { category: '桥梁', belong: '苏堤', keyword: '不存在的桥', worldStage }).length, 0);
    assert.equal(queryMapFeatures(features, { category: '测深点', worldStage }).length, 2);
    assert.equal(queryMapFeatures(features, { category: '民情点', worldStage }).length, 5);
  }
  const before = buildQueryableFeatures({ worldStage: 'W1', modernSites, chapters, namedBridges });
  assert.equal(queryMapFeatures(before, { category: '桥梁', belong: '苏堤', worldStage: 'W1' }).length, 0);
});

test('苏堤主线状态机完成调查、勘线、施工、植柳与梦醒闭环', () => {
  let state = createInitialCampaignState();
  let measured = measureDepthSpot(state, suSurveyPoints[0].id, '模拟读数', '2026-12-13T00:00:00Z');
  assert.equal(measured.measuredCount, 1);
  assert.equal(measured.complete, false);
  measured = measureDepthSpot(measured.state, suSurveyPoints[0].id, '重测', '2026-12-13T00:01:00Z');
  assert.equal(measured.measuredCount, 1);
  assert.equal(measured.state.measurements[suSurveyPoints[0].id].reading, '重测');
  state = measureDepthSpot(measured.state, suSurveyPoints[1].id).state;
  assert.equal(state.node, 'M2');
  for (const folk of [...suFolkInterviews].reverse()) state = collectFolkInterview(state, folk.id).state;
  assert.equal(Object.keys(state.interviews).length, 5);
  for (const bridge of suSixBridges) state = checkBridgeGap(state, bridge.id).state;
  state = deliverEngineeringPlan(state);
  assert.equal(state.worldStage, 'W2');
  assert.throws(() => completeConstructionAndWillow(state), /六桥合拢/);
  state = finishConstruction(state);
  assert.equal(state.node, 'M5');
  assert.equal(state.willowPlanted, false);
  const spot = { x: 1, z: 2, yaw: 3, pitch: -.1 };
  state = completeConstructionAndWillow(state, spot);
  assert.equal(state.worldStage, 'W3');
  assert.equal(state.bridgeCrossed, true);
  state = awakenToModern(state);
  assert.equal(state.worldStage, 'W4');
  assert.equal(state.awakened, true);
  assert.deepEqual(state.willowSpot, spot);
  assert.deepEqual(deserializeCampaignState(serializeCampaignState(state)), state);
});

test('白堤与孤山的景点、桥名归属准确', () => {
  const features = buildQueryableFeatures({ modernSites, chapters, namedBridges });
  const names = belong => queryMapFeatures(features, { belong }).map(item => item.name).sort();
  assert.deepEqual(names('白堤'), ['断桥', '锦带桥', '断桥残雪'].sort());
  assert.deepEqual(names('孤山'), ['西泠桥', '平湖秋月', '孤山 · 文澜阁'].sort());
  assert.ok(names('苏堤').includes('苏堤春晓'));
});

test('北宋分期排除后世人物并保留约年记录，今景恢复全部人物', () => {
  for (const stage of ['W1', 'W2', 'W3']) {
    assert.deepEqual(visiblePeopleAtStage(chapters, stage).map(item => item.id),
      ['wells', 'spring', 'relic', 'plum', 'causeway']);
  }
  assert.deepEqual(visiblePeopleAtStage(chapters, 'W4'), chapters);
});

test('越级记录返回失败，六处留口必须逐一核验，重测不回退', () => {
  let state = createInitialCampaignState();
  const failure = recordCampaignFeature(state, suFolkInterviews[0]);
  assert.equal(failure.ok, false);
  assert.match(failure.message, /请先完成两处测深/);
  assert.deepEqual(state, createInitialCampaignState());
  for (const feature of [...suSurveyPoints, ...suFolkInterviews]) {
    state = recordCampaignFeature(state, feature).state;
  }
  for (const worldStage of ['W1', 'W2']) {
    const features = buildQueryableFeatures({ worldStage, modernSites, chapters, namedBridges });
    const filters = { worldStage, belong: '苏堤' };
    assert.equal(queryMapFeatures(features, { ...filters, category: '桥梁' }).length, 0);
    const gaps = queryMapFeatures(features, { ...filters, category: '拟建留口' });
    assert.equal(gaps.length, 6);
    if (worldStage !== 'W1') continue;
    for (const gap of gaps) {
      assert.throws(() => deliverEngineeringPlan(state), /六处/);
      const result = recordCampaignFeature(state, gap);
      assert.equal(result.ok, true);
      state = recordCampaignFeature(result.state, gap).state;
    }
  }
  state = measureDepthSpot(state, suSurveyPoints[0].id).state;
  assert.equal(state.node, 'M4');
  assert.equal(state.checkedGapIds.length, 6);
  assert.equal(deliverEngineeringPlan(state).worldStage, 'W2');
});

function campaignScene() {
  const scene = sceneStub({ x: -20.1, z: -2.37 });
  delete scene.floor;
  Object.assign(scene, {
    present: chapters.at(-1),
    yaw: 1.4,
    pitch: -.3,
    terrainHeight: () => 0,
    loadWorld(chapter) {
      this.chapter = chapter;
      this.world.state = landmarksAt(chapter.id);
    },
    enter(chapter, frameActor) {
      this.episode = chapter;
      this.loadWorld(chapter);
      this.framed = frameActor;
    },
    leave() {
      this.episode = null;
      this.loadWorld(this.present);
      this.camera.position.setScalar(0);
      this.yaw = this.pitch = 0;
    },
    refreshBlockers() {},
    play() { this.played = true; },
    setState(state) { this.state = state; },
  });
  scene.handlers.onEpisode = () => {};
  scene.world.update = (...values) => { scene.progress = values; };
  return scene;
}

test('三维分期控制堤面通行、施工进度和压堤桥取景', () => {
  const scene = campaignScene();
  const point = geography.su[4];
  scene.applyCampaignStage('W1');
  assert.equal(scene.construction, 0);
  assert.deepEqual(scene.progress, [0, 0]);
  assert.equal(scene.floor(...point), 0);
  scene.applyCampaignStage('W2');
  assert.deepEqual(scene.progress, [.48, .48 - .2]);
  scene.applyCampaignStage('W2', { playAnimation: true });
  assert.equal(scene.played, true);
  const targetPos = suBridgesAtStage('W3').find(bridge => bridge.name === '压堤桥').pos;
  let target;
  scene.pointCamera = point => { target = point.clone(); };
  scene.applyCampaignStage('W3', { targetPos });
  assert.deepEqual([target.x, target.z], targetPos);
  assert.equal(scene.framed, false);
  assert.equal(scene.construction, 1);
  assert.deepEqual(scene.progress, [1, 1]);
  assert.ok(scene.floor(...point) > 0);
});

test('原位回看 W1、W3 后恢复今景镜头，导航回调不写主线存档', () => {
  const scene = campaignScene();
  const state = createInitialCampaignState();
  const saved = serializeCampaignState(state);
  const position = scene.camera.position.clone();
  scene.handlers.getCampaignState = () => state;
  for (const stage of ['W1', 'W3', 'W4']) {
    scene.applyCampaignStage(stage, { keepCamera: true });
    assert.deepEqual(scene.camera.position, position);
    assert.equal(scene.yaw, 1.4);
    assert.equal(scene.pitch, -.3);
    assert.equal(serializeCampaignState(state), saved);
  }
  assert.equal(scene.chapter.id, 'today');
});

test('验桥只记录施工后近距离的不同桥位，存档恢复打卡及放鹤状态',()=>{
  const initial=createInitialCampaignState();
  const id=suSixBridges[3].id;
  assert.throws(()=>visitBridge(initial,id,1));
  const built={...initial,constructionDone:true,worldStage:'W3',node:'M5'};
  assert.throws(()=>visitBridge(built,id,46));
  const first=visitBridge(built,id,45);
  assert.equal(visitBridge(first,id,3),first);
  const saved=deserializeCampaignState(serializeCampaignState({...first,craneReleased:true}));
  assert.deepEqual(saved.visitedBridges,[id]);
  assert.ok(saved.craneReleased);
});

test('抵达目标后平滑落位，方向键接管时取消落位',()=>{
  const s=sceneStub();
  s.flyToPoint(4,6,'试验桥');
  const y=s.camera.position.y;
  s.updateCamera(.25);
  assert.ok(s.camera.position.y<y && s.camera.position.y>s.arrival.end.y);
  s.keys.add('KeyW');
  s.updateCamera(.01);
  assert.equal(s.arrival,null);
});

test('两处测深点及测船在历史水域与今景湖岸以内',()=>{
  for(const {pos:[x,z]} of suSurveyPoints) for(const bank of [historicBankDistance,modernBankDistance])
    assert.ok(bank(x,z)<-meters(12));
});
