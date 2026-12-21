import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import { createLakeReflection, projectReflection } from '../src/lake-reflection.js';
import { createInkPostPipeline } from '../src/ink-post.js';
import { loadModel } from '../src/model-assets.js';

function lakeCamera() {
  const camera=new T.PerspectiveCamera(55,1.6,.01,320);
  camera.position.set(2,3,6);
  camera.lookAt(0,0,0);
  return camera;
}

test('镜像相机沿湖面翻转，斜截面保留塔身并剔除水下地形',()=>{
  const camera=lakeCamera(), mirror=new T.PerspectiveCamera(), projection=new T.Matrix4();
  const original=camera.projectionMatrix.clone();
  assert.ok(projectReflection(camera,mirror,projection));
  assert.deepEqual(mirror.position.toArray(),[2,-3,6]);
  const depth=height=>new T.Vector3(0,height,0).applyMatrix4(projection).z;
  assert.ok(depth(-1)<-1);
  assert.ok(Math.abs(depth(0)+1)<1e-6);
  assert.ok(depth(1)>-1 && depth(1)<1);
  assert.ok(original.equals(camera.projectionMatrix));
});

test('倒影按帧预算缩放并复用静帧，渲染异常时恢复场景状态',()=>{
  const camera=lakeCamera(), stage=new T.Scene(), original=new T.WebGLRenderTarget(4,4);
  const uniforms={reflectionReady:{value:0},reflectionProjection:{value:new T.Matrix4()},tReflection:{value:null}};
  const water={mesh:new T.Group(),uniforms}, lawn={mesh:new T.Group()}, sky={mesh:new T.Group()};
  const lake={stage,camera,water,lawn,sky,inkWeight:0,world:{}};
  sky.mesh.position.copy(camera.position);
  let target=original, renders=0;
  const renderer={
    autoClear:true,extensions:{has:()=>false},shadowMap:{needsUpdate:true},
    getDrawingBufferSize:out=>out.set(1440,900),
    getRenderTarget:()=>target,setRenderTarget:next=>{target=next;},
    render(scene,mirror) {
      assert.equal(scene,stage);
      assert.equal(water.mesh.visible,false);
      assert.equal(lawn.mesh.visible,false);
      assert.ok(mirror.position.equals(sky.mesh.position));
      assert.equal(this.shadowMap.needsUpdate,false);
      renders++;
    },
  };
  const reflection=createLakeReflection(renderer);
  const buffer=reflection.reflectionTarget;
  reflection.render(lake,0);
  assert.deepEqual([buffer.width,buffer.height],[720,450]);
  assert.equal(uniforms.tReflection.value,buffer.texture);
  reflection.render(lake,16);
  assert.equal(renders,1);
  reflection.adapt(.024);
  reflection.render(lake,32);
  assert.deepEqual([buffer.width,buffer.height],[1440*.30,900*.30]);
  assert.equal(renders,2);
  for(const [i,dx] of [.005,.01,-.01,-.005].entries()) {
    camera.position.x=2+dx;
    sky.mesh.position.copy(camera.position);
    reflection.render(lake,35+i*3);
    assert.equal(renders,3+i);
    assert.equal(reflection.reflectionCamera.position.x,camera.position.x);
  }
  lawn.mesh.visible=false;
  renderer.render=()=>{throw new Error('测试中断');};
  lake.inkWeight=1;
  assert.throws(()=>reflection.render(lake,48),/测试中断/);
  assert.equal(target,original);
  assert.equal(renderer.shadowMap.needsUpdate,true);
  assert.ok(sky.mesh.position.equals(camera.position));
  assert.equal(water.mesh.visible,true);
  assert.equal(lawn.mesh.visible,false);
  camera.position.y=-1;
  reflection.render(lake,64);
  assert.equal(uniforms.reflectionReady.value,0);
  reflection.dispose();
  original.dispose();
});

test('写实与水墨合成都读取半分辨率遮蔽，窗口变化时同步更新采样间隔',()=>{
  let width=1440;
  const renderer={
    autoClear:true,toneMappingExposure:1,render(){},setRenderTarget(){},clear(){},setClearColor(){},
    getDrawingBufferSize:out=>out.set(width,900),getClearColor:out=>out.set(0),getClearAlpha:()=>1,
  };
  const pipeline=createInkPostPipeline(renderer);
  for (const inkMix of [0,1]) {
    pipeline.render(new T.Scene(),lakeCamera(),{inkMix,enhanceRealistic:true});
    const {tOcclusion,uAOTexel}=pipeline.uniforms;
    assert.equal(tOcclusion.value.image.width,width/2);
    assert.deepEqual(uAOTexel.value.toArray(),[2/width,2/900]);
    width=1200;
  }
  pipeline.dispose();
});

test('无 DOM 时模型加载器保留程序化几何',async()=>{
  assert.equal(await loadModel('offline-check'),null);
});

test('水墨切回写实后跳过两个图层，清除旧采样并兼容无浮点附件的设备',()=>{
  const targets=[];
  const renderer={
    extensions:{has:()=>false},autoClear:false,toneMappingExposure:1,
    setRenderTarget(target){targets.push(target)},render(){},setClearColor(){},
    getDrawingBufferSize:out=>out.set(800,600),getClearColor:out=>out.set(0),getClearAlpha:()=>1,
  };
  const pipeline=createInkPostPipeline(renderer);
  const layer={scene:new T.Scene(),root:{visible:true},setDepthContext(){}};
  const options={mistSystem:layer,calligraphySystem:layer,enhanceRealistic:true};
  const stage=new T.Scene(),camera=lakeCamera();
  pipeline.render(stage,camera,{...options,inkMix:1});
  const count=targets.length;
  assert.equal(targets[0].texture.type,T.UnsignedByteType);
  assert.ok(pipeline.uniforms.tMist.value);
  assert.ok(pipeline.uniforms.tCalligraphy.value);
  targets.length=0;
  pipeline.render(stage,camera,{...options,inkMix:0});
  assert.equal(targets.length,count-2);
  assert.equal(pipeline.uniforms.tMist.value,null);
  assert.equal(pipeline.uniforms.tCalligraphy.value,null);
  assert.equal(renderer.autoClear,false);
  pipeline.dispose();
});
