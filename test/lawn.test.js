import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { lakesideLawn } from '../src/lawn.js';
import { inkMaterial } from '../src/ink-flora.js';
import { meters as m } from '../src/world.js';

const data=await readFile(new URL('../public/assets/models/grass/meadow.glb',import.meta.url));
const {scene}=await new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'');
const kinds=['carpet','arch','foxtail','sedge','clover'];

function draw(lawn,height,x=0,speed=0) {
  const cam=new T.PerspectiveCamera(55,1.6,.001,120);
  cam.position.set(m(x),m(height),0);
  cam.lookAt(m(x),m(1),m(-9));
  cam.updateMatrixWorld();
  for (let i=0;i<22;i++) lawn.update(cam,speed,900);
  const sites=new Map(),matrix=new T.Matrix4(),tint=new T.Color();
  for (const batch of lawn.mesh.children) for (let i=0;i<batch.count;i++) {
    batch.getMatrixAt(i,matrix);
    batch.getColorAt(i,tint);
    const [x,y,z]=matrix.elements.slice(12,15);
    sites.set([x,y,z].join('/'),[batch.name,...matrix.elements,...tint.toArray()]);
  }
  return sites;
}

test('Blender 草丛采用带叶色和根部的五种独立网格，风摆包络覆盖所有顶点',async()=>{
  const lawn=lakesideLawn(scene);
  await lawn.ready;
  assert.deepEqual(lawn.mesh.children.map(o=>o.name),kinds);
  for (const batch of lawn.mesh.children) {
    const original=scene.getObjectByName(batch.name).geometry;
    const g=batch.geometry;
    assert.ok(original.index.count>900 && g.index.count===original.index.count);
    assert.equal(batch.material,inkMaterial);
    const {color,position,plantFlex}=g.attributes;
    assert.equal(color.count,position.count);
    assert.equal(plantFlex.count,position.count);
    const p=new T.Vector3();
    for (let i=0;i<position.count;i++) {
      p.fromBufferAttribute(position,i);
      const margin=1.33*plantFlex.getX(i)+plantFlex.getY(i);
      if (p.y<=0) assert.equal(margin,0);
      for (const sign of [-1,1]) assert.ok(g.boundingBox.containsPoint(p.clone().add(new T.Vector3(sign*margin,0,sign*margin))));
    }
    assert.ok(g.boundingBox.min.y<0 && g.boundingBox.max.y>.1);
  }
});

test('草根贴合坡面，完整草丛与道路、建筑和水面保持净空',async()=>{
  const lawn=lakesideLawn(scene);
  await lawn.ready;
  const ground=x=>m(1.4)+x*.09;
  const bank=x=>m(4)-x;
  const road=new T.Box3(new T.Vector3(m(-2),-1,-1),new T.Vector3(m(-.3),1,1));
  const building=new T.Box3(new T.Vector3(m(.1),-1,m(-6)),new T.Vector3(m(2.6),1,m(-2)));
  const clear=box=>!road.intersectsBox(box) && !building.intersectsBox(box);
  lawn.setGround(ground,bank,clear,'spring');
  const sites=draw(lawn,2.7);
  assert.ok(sites.size>500 && sites.size<=6800);
  const pose=new T.Matrix4(),box=new T.Box3();
  const heights=new Set();
  for (const batch of lawn.mesh.children) {
    assert.ok(batch.count>0,batch.name);
    for (let i=0;i<batch.count;i++) {
      batch.getMatrixAt(i,pose);
      box.copy(batch.geometry.boundingBox).applyMatrix4(pose);
      assert.ok(clear(box));
      assert.ok(bank(box.max.x)>=0);
      assert.ok(Math.abs(ground(pose.elements[12])-m(.006)-pose.elements[13])<1e-7);
      heights.add(Math.round((box.max.y-box.min.y)/m(.01)));
    }
  }
  assert.ok(heights.size>20);
  lawn.setGround(ground,bank,()=>false,'winter');
  assert.equal(draw(lawn,2.7).size,0);
});

test('升高、快速移动和折返均保留同株草的几何、位置与叶色',async()=>{
  const lawn=lakesideLawn(scene);
  await lawn.ready;
  lawn.setGround(()=>m(1),x=>m(4)-x,()=>true,'present');
  const geometries=lawn.mesh.children.map(b=>b.geometry);
  const near=draw(lawn,2),far=draw(lawn,30);
  assert.ok(far.size>50 && far.size<near.size);
  const shared=[...far.keys()].filter(k=>near.has(k));
  assert.ok(shared.length>50);
  for (const key of shared) assert.deepEqual(far.get(key),near.get(key));
  assert.ok(draw(lawn,2,-120,30).size>500);
  assert.deepEqual(draw(lawn,2),near);
  lawn.mesh.children.forEach((b,i)=>assert.equal(b.geometry,geometries[i]));
});
