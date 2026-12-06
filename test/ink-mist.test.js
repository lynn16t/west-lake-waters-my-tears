import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import { encounter } from '../src/figures.js';
import { ezTreeLevels, ezWoodlandSpecies, farMountainGeometry, farMountainMaterial, isEzWoodland } from '../src/ez-woodland.js';
import { chapters } from '../src/history.js';
import { ambientPoems, createInkCalligraphy, parseCalligraphyColumns, renderCalligraphyTexture } from '../src/ink-calligraphy.js';
import { createInkTree, inkBounds, inkCanopyBounds, inkGeometry, updateTreeLOD } from '../src/ink-flora.js';
import { isNativeUnderstory, nativeUnderstorySpecies, understoryMaterial } from '../src/native-understory.js';
import { buildMistCloudSpecs, createInkMistSystem } from '../src/ink-mist.js';
import { createInkPostPipeline, inkPostShaderSources } from '../src/ink-post.js';
import { modernSites } from '../src/modern-sites.js';
import { clampFlight, flightBounds, flightClearance, innerForestBounds, isAtFlightBoundary, meters, metersPerUnit } from '../src/world.js';

test('高空三维塑形水墨流云单次 InstancedMesh 合批，无超低空贴图云且与视线旋转无关', () => {
  const heightAt = (x, z) => meters(Math.max(0, Math.hypot(x, z) * 0.6));
  const specs = buildMistCloudSpecs(heightAt);
  const layers = new Set(specs.map(s => s.layer));
  assert.deepEqual([...layers].sort(), [0, 1, 2], '应包含中空、高空、远天三层高空流云');
  assert.ok(specs.length >= 64 && specs.length <= 140, `三维多瓣流云群数量应在合理区间，当前 ${specs.length}`);
  for (const s of specs) {
    assert.ok(Number.isFinite(s.x) && Number.isFinite(s.y) && Number.isFinite(s.z));
    // 西湖周边群山不高，流云必须严格悬浮于山脊之上（>= 82m），绝无超低空贴地云
    assert.ok(s.y * metersPerUnit >= 82, `流云高度偏低: ${(s.y * metersPerUnit).toFixed(1)}m`);
    assert.ok(s.width > meters(60) && s.height > meters(10));
    assert.ok(s.opacity > 0.15 && s.opacity < 0.9);
  }
  const system = createInkMistSystem(heightAt);
  assert.equal(system.scene.children.length, 1, '全部三维流云必须合批为单个 InstancedMesh draw call');
  assert.equal(system.mesh.count, specs.length);
  assert.ok(system.mesh.geometry.attributes.aMistParam, '必须挂载实例化流云参数属性');
  assert.match(system.material.fragmentShader, /uSceneDepth/, '流云着色器必须读取场景深度执行软混合');
  assert.match(system.material.fragmentShader, /reconstructSceneWorld/, '流云深度软消隐必须基于欧氏世界距离（旋转不变）');
  assert.match(system.material.fragmentShader, /inkRim/, '流云必须包含棕黑墨韵勾边与内外晕染');
  const cam = new T.PerspectiveCamera(55, 16 / 9, meters(0.1), 320);
  cam.position.set(0, meters(50), 20);
  system.update(12.5, cam.position, 0.85);
  assert.equal(system.material.uniforms.uTime.value, 12.5);
  assert.equal(system.material.uniforms.uOpacity.value, 0.85);
  system.dispose();
});

test('空间悬浮竖排题诗与朱印生成与动态展演更新正常', () => {
  const cols = parseCalligraphyColumns(['天欲雪，云满湖，', '楼台明灭山有无。'], '苏轼');
  assert.equal(cols.length, 3);
  assert.equal(cols[0].kind, 'verse');
  assert.equal(cols[2].kind, 'signature');

  const texResult = renderCalligraphyTexture(['接天莲叶无穷碧，', '映日荷花别样红。'], '杨万里', '诚斋');
  assert.ok(texResult.texture instanceof T.Texture);
  assert.ok(texResult.aspect > 0.2 && texResult.aspect < 2.0);

  const calligraphy = createInkCalligraphy(() => meters(2));
  assert.equal(calligraphy.ambientItems.length, ambientPoems.length);
  assert.ok(calligraphy.ambientItems.length >= 8, '应覆盖主要西湖诗意地标');
  for (const item of calligraphy.ambientItems) {
    assert.equal(item.mesh.userData.gazePass, true, '空中题诗不得遮挡视线检测');
  }

  const cam = new T.PerspectiveCamera(55, 16 / 9, meters(0.1), 320);
  cam.position.set(0, meters(30), 20);

  calligraphy.update(5, cam, 0, 1);
  assert.equal(calligraphy.root.visible, false);

  calligraphy.setActivePoem({
    text: '天与云、与山、与水，\n上下一白。',
    signature: '张岱',
    seal: '陶庵',
    position: [10, meters(12), 10],
    heightM: 8.5,
  });
  assert.ok(calligraphy.getActiveHero(), '触发历史/景点诗句应生成主悬浮题诗');
  calligraphy.update(6, cam, 1, 0.5);
  assert.equal(calligraphy.root.visible, true);
  assert.ok(calligraphy.getActiveHero().material.uniforms.uReveal.value > 0.5);

  calligraphy.setActivePoem(null);
  assert.equal(calligraphy.getActiveHero(), null);
  calligraphy.dispose();
});

test('水墨烟岚后处理保持世界空间独立烟雾与远树墨韵晕染区分建筑', () => {
  const calls = [];
  const mockRenderer = {
    capabilities: { isWebGL2: true },
    toneMappingExposure: 0.96,
    autoClear: true,
    setRenderTarget(target) { calls.push(['target', target]); },
    render(scene, camera) { calls.push(['render', scene, camera]); },
    getDrawingBufferSize(out) { return out.set(1280, 720); },
    getClearColor(out) { return out.setHex(0xffffff); },
    getClearAlpha() { return 1; },
    setClearColor() {},
    clear() {},
  };

  const pipeline = createInkPostPipeline(mockRenderer);
  const stage = new T.Scene();
  const camera = new T.PerspectiveCamera(55, 16 / 9, meters(0.1), 320);

  pipeline.render(stage, camera, { inkMix: 0, time: 1 });
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[0], ['target', null]);
  assert.equal(calls[1][0], 'render');
  assert.equal(calls[1][1], stage);

  assert.match(inkPostShaderSources.inkCompositeFragment, /songYuanRamp/);
  assert.match(inkPostShaderSources.inkCompositeFragment, /xuanPaperGrain/);
  assert.match(inkPostShaderSources.inkCompositeFragment, /reconstructWorld/);
  assert.match(inkPostShaderSources.inkCompositeFragment, /euclidDistM/, '雾气与空气透视须采用旋转不变的欧氏距离');
  assert.match(inkPostShaderSources.inkCompositeFragment, /distTreeWash/, '远树须应用墨色晕染模糊并加深色阶');
  assert.match(inkPostShaderSources.inkCompositeFragment, /archMask/, '建筑与桥梁须与远树保持明度及轮廓分离');
  assert.match(inkPostShaderSources.inkCompositeFragment, /tMist/);
  assert.match(inkPostShaderSources.inkCompositeFragment, /tBloom/);
  assert.match(inkPostShaderSources.fxaaFragment, /lumaRange/);
  assert.match(inkPostShaderSources.fxaaFragment, /compositeCalligraphy/, '浮空诗句须在 FXAA 之后叠加，防止笔画被抗锯齿抹糊');
  pipeline.dispose();
});

test('西湖本土多树种 ez-tree 具备错落冠型与亲水向湖倾斜饱满树冠', () => {
  assert.ok(ezWoodlandSpecies.length >= 9, `应包含全部 9 类西湖本土树种，当前 ${ezWoodlandSpecies.length}`);
  for (const kind of ezWoodlandSpecies) {
    assert.equal(isEzWoodland(kind), true);
    const levels = ezTreeLevels(kind);
    assert.equal(levels.length, 3, `${kind} 应包含 3 档 LOD`);
    let prevLeaves = 0;
    for (const [lodIdx, { bark, foliage }] of levels.entries()) {
      assert.ok(bark.attributes.position.count >= 16, `${kind} 树干顶点数`);
      assert.ok(bark.attributes.plantPivot && bark.attributes.plantPivot.count === bark.attributes.position.count,
        `${kind} LOD ${lodIdx} 树干须携带 plantPivot 生长枢轴属性`);
      assert.ok(foliage.attributes.plantPivot && foliage.attributes.plantPivot.count === foliage.attributes.position.count,
        `${kind} LOD ${lodIdx} 枝叶须携带 plantPivot 生长枢轴属性`);
      assert.ok(bark.attributes.plantDetail && bark.attributes.plantDetail.count === bark.attributes.position.count,
        `${kind} LOD ${lodIdx} 树干须携带 plantDetail 渐进层级属性`);
      assert.ok(foliage.attributes.plantDetail && foliage.attributes.plantDetail.count === foliage.attributes.position.count,
        `${kind} LOD ${lodIdx} 枝叶须携带 plantDetail 渐进层级属性`);
      const leafTiers = new Set();
      for (let i = 0; i < foliage.attributes.plantDetail.count; i++) leafTiers.add(foliage.attributes.plantDetail.getX(i));
      assert.ok(leafTiers.has(-1), `${kind} LOD ${lodIdx} 须保留远景柔和叶团 (-1) 用于无缝渐进生长`);
      if (lodIdx >= 1) assert.ok(leafTiers.has(1), `${kind} LOD ${lodIdx} 须包含中景渐进叶簇 (+1)`);
      if (lodIdx === 2) assert.ok(leafTiers.has(2), `${kind} LOD 2 须包含近景繁茂立体叶簇 (+2)`);
      if (lodIdx === 0) assert.ok(bark.index.count / 3 <= 100, `${kind} LOD 0 树干面数须保持轻量 (${bark.index.count / 3} tris)`);
      assert.ok(foliage.attributes.position.count > prevLeaves, `${kind} 枝叶随 LOD 递增`);
      prevLeaves = foliage.attributes.position.count;
      assert.ok(bark.boundingBox.min.y < 0 && foliage.boundingBox.max.y <= 1.06, `${kind} 单位高归一化与入土根基`);
    }
    const bounds = inkBounds(kind);
    const canopy = inkCanopyBounds(kind);
    assert.ok(!bounds.isEmpty() && canopy.length >= 2);
    const inst = createInkTree(kind, 8);
    assert.equal(inst.isInstancedMesh, true);
    assert.equal(inst.children[0].isInstancedMesh, true);
    updateTreeLOD(inst, meters(60));
    assert.equal(inst.userData.treeDetail, 2, `${kind} 在 60m 内应保持满细节近景档`);
    updateTreeLOD(inst, meters(140));
    assert.equal(inst.userData.treeDetail, 1, `${kind} 在 140m 应处于中景渐进档`);
    updateTreeLOD(inst, meters(220));
    assert.equal(inst.userData.treeDetail, 0, `${kind} 在 220m 应处于远景柔边墨团档`);
  }

  // 水杉尖塔冠幅须显著窄于香樟阔冠，形成错落天际线
  const camphorW = inkBounds('ezCamphor').max.x - inkBounds('ezCamphor').min.x;
  const spireW = inkBounds('ezMetasequoia').max.x - inkBounds('ezMetasequoia').min.x;
  assert.ok(spireW < camphorW * 0.78, `水杉冠幅 (${spireW.toFixed(2)}) 应明显窄于香樟 (${camphorW.toFixed(2)})`);

  // 亲水滨湖枫杨/垂柳树冠须向 +Z 湖侧前探且低垂遮蔽裸干
  for (const shoreKind of ['ezShorePterocarya', 'ezShoreWillow']) {
    const foliageBox = ezTreeLevels(shoreKind)[2].foliage.boundingBox;
    assert.ok(foliageBox.max.z > Math.abs(foliageBox.min.z) * 1.15, `${shoreKind} 树冠应明显朝 +Z 湖侧饱满探出`);
    assert.ok(foliageBox.min.y < 0.25, `${shoreKind} 湖侧叶幕应低垂遮蔽主干，当前 minY=${foliageBox.min.y.toFixed(2)}`);
  }

  // 单骨架零跳变 LOD 检验：全部 9 类树种三档 LOD 树高、冠心与宽度必须严格同包络，贴近时无形态突变
  const sizeA = new T.Vector3(), sizeB = new T.Vector3();
  const ctrA = new T.Vector3(), ctrB = new T.Vector3();
  for (const kind of ezWoodlandSpecies) {
    const levels = ezTreeLevels(kind);
    const box2 = new T.Box3().copy(levels[2].bark.boundingBox).union(levels[2].foliage.boundingBox);
    box2.getSize(sizeB);
    box2.getCenter(ctrB);
    for (const detail of [0, 1]) {
      const box = new T.Box3().copy(levels[detail].bark.boundingBox).union(levels[detail].foliage.boundingBox);
      box.getSize(sizeA);
      box.getCenter(ctrA);
      assert.ok(Math.abs(sizeA.y - sizeB.y) <= 0.12, `${kind} LOD ${detail} 与 LOD 2 高度差过大: ${sizeA.y.toFixed(2)} vs ${sizeB.y.toFixed(2)}`);
      assert.ok(ctrA.distanceTo(ctrB) <= 0.12, `${kind} LOD ${detail} 与 LOD 2 质心偏移过大: ${ctrA.distanceTo(ctrB).toFixed(2)}`);
      if (detail === 1) {
        assert.ok(Math.abs(sizeA.x - sizeB.x) / sizeB.x <= 0.08 && Math.abs(sizeA.z - sizeB.z) / sizeB.z <= 0.08,
          `${kind} LOD 1 与 LOD 2 冠幅必须高度一致`);
      }
    }
  }
});

test('中国本土山坡蕨类（贯众/狗脊蕨/芒萁）、草本（麦冬）与滨水灌丛多档几何完备', () => {
  assert.equal(nativeUnderstorySpecies.length, 6);
  assert.equal(understoryMaterial.vertexColors, true);
  assert.equal(understoryMaterial.side, T.DoubleSide);
  for (const kind of nativeUnderstorySpecies) {
    assert.equal(isNativeUnderstory(kind), true);
    let prevTris = 0;
    for (const detail of [0, 1, 2]) {
      const geom = inkGeometry(kind, detail);
      assert.ok(geom.index.count > prevTris, `${kind} LOD ${detail} 三角面数应递增`);
      prevTris = geom.index.count;
      assert.equal(geom.attributes.color.count, geom.attributes.position.count);
      assert.equal(geom.attributes.plantFlex.count, geom.attributes.position.count);
    }
    const b = inkBounds(kind);
    assert.ok(!b.isEmpty() && b.max.y > 0.3);
  }
  const shoreShrubBox = inkBounds('shrubShore');
  assert.ok(shoreShrubBox.max.z > Math.abs(shoreShrubBox.min.z) * 1.25, '滨水灌丛应向 +Z 湖侧丰满低垂');
});

test('历史人物写入真实深度避免地平线上遮头，且站立视线高度与古代名人平齐', () => {
  assert.ok(Math.abs(flightClearance - meters(1.68)) < 1e-6, `地平面眼高应为 1.68m，当前 ${(flightClearance * metersPerUnit).toFixed(2)}m`);
  const figure = encounter(chapters[0], () => meters(1.0));
  const portraitMesh = figure.hit[0];
  assert.equal(portraitMesh.material.depthWrite, true, '人物立绘必须写入深度缓冲，防止地平线之上头部被误判为天空遮罩');
  assert.match(portraitMesh.material.fragmentShader, /if\s*\(\s*c\.a\s*<\s*\.16\s*\)\s*discard/, '透明边缘须剔除后再写入深度');
});

test('场景空气墙完整包络西湖全景点并拦截外围空山，远山剪影仅 6 三角面且具重度晕染', () => {
  for (const site of modernSites) {
    const [x, z] = site.position;
    assert.ok(x > flightBounds.west && x < flightBounds.east && z > flightBounds.north && z < flightBounds.south,
      `景点 ${site.name} (${x.toFixed(1)}, ${z.toFixed(1)}) 须位于空气墙内`);
  }
  for (const ch of chapters) {
    const [x, , z] = ch.position;
    assert.ok(x > flightBounds.west && x < flightBounds.east && z > flightBounds.north && z < flightBounds.south,
      `历史人物 ${ch.person} 须位于空气墙内`);
  }
  const clamped = clampFlight(-90, meters(50), 80, () => 0);
  assert.equal(clamped[0], flightBounds.west);
  assert.equal(clamped[2], flightBounds.south);
  assert.equal(isAtFlightBoundary(clamped[0], clamped[2]), true);
  assert.equal(isAtFlightBoundary(0, 0), false);
  assert.ok(innerForestBounds.west < flightBounds.west && innerForestBounds.east > flightBounds.east &&
    innerForestBounds.north < flightBounds.north && innerForestBounds.south > flightBounds.south,
    '内林真三维树群须外扩包覆空气墙至少 200 米，防止近距离贴脸看到远山剪影卡片');

  // 远山超轻量剪影每株严格 6 三角面 (18 索引)，单材质渲染
  for (const farKind of ['farBroad', 'farPine']) {
    const geom = farMountainGeometry(farKind);
    assert.equal(geom.index.count, 18, `${farKind} 应为 6 三角面超轻量剪影`);
    assert.equal(farMountainMaterial(farKind).alphaTest > 0.2, true);
  }
  // 近景精细化香樟 LOD 2 具备丰富枝干与三向立体叶簇
  const camphorHero = ezTreeLevels('ezCamphor')[2];
  assert.ok(camphorHero.bark.attributes.position.count >= 400, '近景香樟主干与多级枝杈顶点数应显著精细化');
  assert.ok(camphorHero.foliage.index.count >= 1200, '近景香樟三向立体叶簇面数应充实饱满');
  assert.match(inkPostShaderSources.inkCompositeFragment, /farMountainWash/, '远端不可达山体须应用更强水墨晕染');
  assert.match(inkPostShaderSources.inkCompositeFragment, /float rPx = distTreeWash \*/, '远树晕染半径须从 0px 随距离连续展开，不得硬起跳');
  assert.match(inkPostShaderSources.inkCompositeFragment, /pow\(euclidDistM \/ 1180\.0/, '空气透视与远山晕染须采用无折点连续幂指数曲线');
});
