import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import * as T from 'three';
import { encounter } from '../src/figures.js';
import { ezTreeLevels, ezWoodlandSpecies, isEzWoodland, variantCount } from '../src/ez-woodland.js';
import { chapters } from '../src/history.js';
import { ambientPoems, createInkCalligraphy, parseCalligraphyColumns, renderCalligraphyTexture } from '../src/ink-calligraphy.js';
import { createInkTree, inkBounds, inkCanopyBounds, inkGeometry, setInkWind, updateTreeLOD } from '../src/ink-flora.js';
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
  assert.match(inkPostShaderSources.inkCompositeFragment, /distTreeWash/, '远树晕染应独立于建筑调色');
  assert.match(inkPostShaderSources.inkCompositeFragment, /archMask/, '建筑与桥梁须与远树保持明度及轮廓分离');
  assert.match(inkPostShaderSources.inkCompositeFragment, /tMist/);
  assert.match(inkPostShaderSources.inkCompositeFragment, /tBloom/);
  assert.match(inkPostShaderSources.fxaaFragment, /lumaRange/);
  assert.match(inkPostShaderSources.fxaaFragment, /compositeCalligraphy/, '浮空诗句须在 FXAA 之后叠加，防止笔画被抗锯齿抹糊');
  pipeline.dispose();
});

test('11 种乔木与竹丛均有完整的树干、叶片和 Blender 变体', async () => {
  const trees = ['ezCamphor','ezShoreWillow','ezShorePterocarya','ezMetasequoia','ezPine',
    'ezMaple','ezOsmanthus','ezAsh','ezAspen','ezBamboo','ezGinkgo'];
  assert.deepEqual(new Set(ezWoodlandSpecies),new Set(trees));
  for (const kind of trees) {
    assert.equal(isEzWoodland(kind),true);
    assert.equal(variantCount(kind),['ezCamphor','ezShoreWillow'].includes(kind) ? 3 : 2);
    for (let i=1;i<=variantCount(kind);i++) {
      const file=new URL('../public/assets/models/trees/'+kind+'_v'+i+'.glb',import.meta.url);
      const bytes=await readFile(file);
      assert.equal(bytes.readUInt32LE(8),bytes.length,kind);
      const gltf=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)));
      for (const name of ['trunk','foliage']) {
        const node=gltf.nodes.find(n=>n.name===name);
        const prim=gltf.meshes[node.mesh].primitives[0];
        assert.ok(gltf.accessors[prim.indices].count>=300,kind+' '+name);
        assert.ok(gltf.accessors[prim.attributes.TEXCOORD_0],kind+' '+name);
      }
    }
    const {bark,foliage}=ezTreeLevels(kind)[2];
    assert.ok(bark.attributes.position.count>=400 && foliage.index.count>=1200,kind);
    const top=Math.max(bark.boundingBox.max.y,foliage.boundingBox.max.y);
    assert.ok(bark.boundingBox.min.y<0 && top>.85 && top<=1.06,kind);
  }
});

test('树干、叶簇和颜色在近景、对岸与远山之间保持一致', () => {
  for (const kind of ezWoodlandSpecies) {
    const tree=createInkTree(kind,2), crown=tree.children[0];
    assert.ok(tree.isInstancedMesh && crown.isInstancedMesh);
    assert.equal(tree.instanceMatrix,crown.instanceMatrix);
    const wood=tree.material, leaf=crown.material, map=leaf.map, tint=leaf.color.clone();
    const {bark,foliage}=ezTreeLevels(kind)[2];
    for (const distance of [3,60,115,200,440,1500,4500,120,5]) {
      updateTreeLOD(tree,meters(distance));
      assert.equal(tree.geometry,bark,kind);
      assert.equal(crown.geometry,foliage,kind);
      assert.equal(tree.material,wood,kind);
      assert.equal(crown.material,leaf,kind);
      assert.equal(leaf.map,map,kind);
      assert.ok(leaf.color.equals(tint),kind);
      assert.equal(tree.userData.treeDetail,2);
    }
  }
});

test('树冠随风摆动时仍在净空分层内，枝叶与投影保留相同的透明度覆盖', () => {
  const p=new T.Vector3();
  for (const kind of ezWoodlandSpecies) {
    const bounds=inkBounds(kind), canopy=inkCanopyBounds(kind);
    assert.ok(canopy.length>=2 && canopy.every(b=>!b.isEmpty() && bounds.containsBox(b)),kind);
    const tree=createInkTree(kind,1), crown=tree.children[0];
    for (const part of [tree,crown]) {
      const {position,plantFlex}=part.geometry.attributes;
      assert.equal(plantFlex.count,position.count,kind);
      for (let i=0;i<position.count;i++) for (const sign of [-1,1]) {
        p.fromBufferAttribute(position,i);
        p.x+=sign*(1.3*plantFlex.getX(i)+plantFlex.getY(i));
        p.z+=sign*.42*(plantFlex.getX(i)+plantFlex.getY(i));
        assert.ok(canopy.some(box=>box.containsPoint(p)),kind);
      }
    }
    const shader={...T.ShaderLib.lambert,uniforms:{}};
    const shadow={...T.ShaderLib.depth,uniforms:{}};
    crown.material.onBeforeCompile(shader);
    crown.customDepthMaterial.onBeforeCompile(shadow);
    assert.equal(crown.customDepthMaterial.map,crown.material.map);
    assert.equal(crown.customDepthMaterial.alphaTest,crown.material.alphaTest);
    assert.equal(shader.uniforms.uPlantTime,shadow.uniforms.uPlantTime);
    setInkWind(9.5,new T.Vector3());
    for (const pass of [shader,shadow]) {
      assert.equal(pass.uniforms.uPlantTime.value,9.5);
      assert.match(pass.vertexShader,/ezBend \* plantFlex\.x/);
      assert.doesNotMatch(pass.vertexShader,/plantPivot|ezGrowth|vEzFarLobe/);
      assert.match(pass.fragmentShader,/dFdx\(texel\)[\s\S]*leafSample\.a = min[\s\S]*<alphatest_fragment>/);
    }
  }
});

test('水杉、香樟、枫杨与垂柳保留各自的冠幅和湖侧倾角', () => {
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
});

test('九种林下植物的完整叶片、株色和风动属性按种类共用', () => {
  assert.deepEqual(new Set(nativeUnderstorySpecies),new Set([
    'fernCyrtomium','fernWoodwardia','fernBracken','herbOphiopogon','herbHosta','herbIris',
    'shrubAzalea','shrubShore','shrubBamboo',
  ]));
  assert.equal(understoryMaterial.vertexColors, true);
  assert.equal(understoryMaterial.side, T.DoubleSide);
  for (const kind of nativeUnderstorySpecies) {
    assert.equal(isNativeUnderstory(kind), true);
    const geom=inkGeometry(kind);
    assert.equal(inkGeometry(kind,0),geom);
    assert.equal(inkGeometry(kind,2),geom);
    assert.ok(geom.index.count>=900,kind);
    assert.equal(geom.attributes.color.count, geom.attributes.position.count);
    assert.equal(geom.attributes.plantFlex.count, geom.attributes.position.count);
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

test('飞行边界包围西湖景点，外围林带延伸至边界外', () => {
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
    '林带应向外覆盖飞行边界');
  const fragment=inkPostShaderSources.inkCompositeFragment;
  assert.match(fragment,/farMountainWash/);
  assert.match(fragment,/opticalDepth\s*=\s*pow\(euclidDistM/, '空气透视按欧氏距离连续变化');
});
