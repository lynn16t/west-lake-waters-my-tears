import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { distantPlantGeometry } from '../src/distant-plants.js';
import { LakeScene } from '../src/scene.js';
import { vegetation } from '../src/vegetation.js';
import { meters } from '../src/world.js';

test('向前移动复用植被列表，镜头转向后更新整批树木',()=>{
  const plants=vegetation((x,z)=>Math.abs(x)<5 && z < -3 && z > -10 ? meters(4) : 0,
    {waterAt:()=>false,bankDistance:()=>1});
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
