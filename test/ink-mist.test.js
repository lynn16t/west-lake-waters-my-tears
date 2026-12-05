import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import { ambientPoems, createInkCalligraphy, parseCalligraphyColumns, renderCalligraphyTexture } from '../src/ink-calligraphy.js';
import { buildMistCloudSpecs, createInkMistSystem } from '../src/ink-mist.js';
import { createInkPostPipeline, inkPostShaderSources } from '../src/ink-post.js';
import { meters } from '../src/world.js';

test('三维软混合云海单次 InstancedMesh 合批覆盖湖面、山腰与远山三层', () => {
  const heightAt = (x, z) => meters(Math.max(0, Math.hypot(x, z) * 0.6));
  const specs = buildMistCloudSpecs(heightAt);
  const layers = new Set(specs.map(s => s.layer));
  assert.deepEqual([...layers].sort(), [0, 1, 2], '应包含湖面(0)、山腰(1)、远山(2)三层云海');
  assert.ok(specs.length >= 140 && specs.length <= 240, `云海片数量应在合理区间，当前 ${specs.length}`);
  for (const s of specs) {
    assert.ok(Number.isFinite(s.x) && Number.isFinite(s.y) && Number.isFinite(s.z));
    assert.ok(s.width > meters(80) && s.height > meters(15));
    assert.ok(s.opacity > 0.1 && s.opacity < 0.7);
  }
  const system = createInkMistSystem(heightAt);
  assert.equal(system.scene.children.length, 1, '全部云海必须合批为单个 InstancedMesh draw call');
  assert.equal(system.mesh.count, specs.length);
  assert.ok(system.mesh.geometry.attributes.aMistParam, '必须挂载实例化云海参数属性');
  assert.match(system.material.fragmentShader, /uSceneDepth/, '云海着色器必须读取场景深度执行 Soft Particles 软混合');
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

  // 实景 3D 模式下隐藏空中题诗
  calligraphy.update(5, cam, 0, 1);
  assert.equal(calligraphy.root.visible, false);

  // 水墨烟岚模式下显示并朝向镜头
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

test('水墨烟岚后处理在实景模式 (inkMix=0) 下零开销直通渲染并保留完整着色管线', () => {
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

  // 实景 3D 直通：一次 render 到屏幕 null target，不建中间缓冲
  pipeline.render(stage, camera, { inkMix: 0, time: 1 });
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[0], ['target', null]);
  assert.equal(calls[1][0], 'render');
  assert.equal(calls[1][1], stage);

  // 着色器关键特征完整检查
  assert.match(inkPostShaderSources.inkCompositeFragment, /songYuanRamp/);
  assert.match(inkPostShaderSources.inkCompositeFragment, /xuanPaperGrain/);
  assert.match(inkPostShaderSources.inkCompositeFragment, /reconstructWorld/);
  assert.match(inkPostShaderSources.inkCompositeFragment, /tMist/);
  assert.match(inkPostShaderSources.inkCompositeFragment, /tBloom/);
  assert.match(inkPostShaderSources.fxaaFragment, /lumaRange/);
  pipeline.dispose();
});
