import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { distantPlantGeometry } from '../src/distant-plants.js';
import { LakeScene, lakeSun } from '../src/scene.js';
import { vegetation } from '../src/vegetation.js';
import { meters } from '../src/world.js';

test('向前移动复用植被列表，镜头转向后更新整批树木',()=>{
  const plants=vegetation((x,z)=>Math.abs(x)<5 && z < -3 && z > -10 ? meters(4) : 0,
    {waterAt:()=>false,bankDistance:()=>1});
  const trunks=[];
  plants.setClearance(()=>true,box=>trunks.push(box));
  assert.ok(trunks.length && trunks.every(box=>box.isBox3 && !box.isEmpty()));
  const camera=new T.PerspectiveCamera(55,1.6,meters(.1),300);
  const update=()=>{
    camera.updateMatrixWorld();
    plants.update(camera.position,camera);
    return plants.root.children.filter(b=>b.visible).map(b=>[b.count,b.instanceMatrix.version]);
  };
  camera.position.y=meters(6);
  const initial=update();
  assert.ok(initial.length);
  camera.position.z-=meters(1);
  assert.deepEqual(update(),initial);
  camera.rotation.y=Math.PI;
  assert.deepEqual(update(),[]);
});

test('远树按完整叶片减面，保留近树原网格和纹理坐标',()=>{
  const source=new T.BufferGeometry(),xyz=[],indices=[],uv=[];
  for(let n=0;n<120;n++){
    const a=n*4;
    xyz.push(n,0,0,n+1,0,0,n+1,1,0,n,1,0);
    indices.push(a,a+1,a+2);
    uv.push(0,0,1,0,1,1,0,1);
  }
  for(let a=476;a>=0;a-=4) indices.push(a,a+2,a+3);
  source.setIndex(indices);
  source.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  source.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  const far=distantPlantGeometry(source,true);
  assert.equal(distantPlantGeometry(source,true),far);
  assert.ok(far.index.count>0 && far.index.count<source.index.count*.3);
  assert.deepEqual([...source.attributes.position.array],xyz);
  assert.deepEqual([...far.attributes.uv.array],uv);
  for(let i=0;i<far.index.count;i+=6)
    assert.equal(new Set(far.index.array.slice(i,i+6)).size,4);
});

test('同尺寸布局通知不重置画布，尺寸变化后立即重绘',t=>{
  const original=Object.getOwnPropertyDescriptor(globalThis,'devicePixelRatio');
  t.after(()=>original ? Object.defineProperty(globalThis,'devicePixelRatio',original) : delete globalThis.devicePixelRatio);
  globalThis.devicePixelRatio=1;
  const events=[];
  const scene={container:{clientWidth:1440,clientHeight:900},camera:new T.PerspectiveCamera(),world:{},
    renderer:{getPixelRatio:()=>1,setDrawingBufferSize:()=>events.push('resize')},
    drawScene:()=>events.push('draw')};
  for(let i=0;i<10;i++) LakeScene.prototype.fit.call(scene);
  scene.container.clientWidth=1200;
  LakeScene.prototype.fit.call(scene);
  assert.deepEqual(events,['resize','draw','resize','draw']);
});

test('日光东升西落，周而复始，移动镜头不改变方位',()=>{
  assert.ok(lakeSun(0).x>0 && lakeSun(300).x<0);
  assert.ok(lakeSun(84).y>.8);
  assert.deepEqual(lakeSun(0),lakeSun(660));
  const scene={camera:{position:new T.Vector3()},floor:()=>0,clock:60,handlers:{},chapter:{},
    light:new T.DirectionalLight(),ambient:{},sunDirection:new T.Vector3(),shadowAnchor:new T.Vector3(),
    water:{uniforms:{uSun:{value:new T.Vector3()}}},sky:{uniforms:{sunDir:{value:new T.Vector3()}}},
    renderer:{shadowMap:{}},lastShadowAnchor:new T.Vector3(),yaw:0};
  for(const height of [3,120,825]){
    scene.camera.position.set(height/22,meters(height),height/38);
    LakeScene.prototype.updateLocalShadow.call(scene);
    assert.deepEqual(scene.water.uniforms.uSun.value,lakeSun(60));
    assert.deepEqual(scene.sky.uniforms.sunDir.value,lakeSun(60));
  }
});

test('高空仅保留方位角遮挡剔除与远景简模，不抽稀也不生成绿球批次',()=>{
  const forest=vegetation((x,z)=>Math.abs(x)<4 && z<0 && z>-8 ? meters(3) : 0,
    {waterAt:()=>false,bankDistance:()=>1});
  const camera=new T.PerspectiveCamera(55,1.6,meters(.1),300);
  camera.position.set(0,meters(825),0);
  camera.lookAt(0,0,-4);
  camera.updateMatrixWorld();
  forest.update(camera.position,camera);
  assert.equal(forest.root.children.filter(b=>b.userData.canopy || b.userData.impostor).length,0);
  const trees=forest.root.children.filter(b=>b.userData.treeDetail!==undefined && b.visible);
  assert.ok(trees.reduce((n,b)=>n+b.count,0)>500);
});
