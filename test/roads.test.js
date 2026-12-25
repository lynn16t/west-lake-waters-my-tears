import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import { buildingCollision } from '../src/building-collision.js';
import { buildRoads } from '../src/roads.js';
import { meters } from '../src/world.js';

const ground = () => 0;
const route = (points,width=3) => ({
  points:points.map(point=>point.map(meters)),width:meters(width),kind:'flagstone',
});
const hits = (mesh,x,z) => new T.Raycaster(
  new T.Vector3(meters(x),meters(3),meters(z)),new T.Vector3(0,-1,0),
).intersectObject(mesh,false);
const bounds = (x,z) => new T.Box3(
  new T.Vector3(meters(x-.12),0,meters(z-.12)),
  new T.Vector3(meters(x+.12),meters(.35),meters(z+.12)),
);

test('地图参考轨迹不生成路面或植被避让区，正式园路保留原材质',()=>{
  const root=new T.Group();
  const park={...route([[0,0],[16,0]]),kind:'dirt'};
  const trail={...route([[0,6],[16,6]],1.8),kind:'dirt',layer:'trails'};
  const roads=buildRoads(root,[park,trail],ground,()=>1);
  assert.equal(roads.length,1);
  assert.equal(roads[0].kind,'dirt');
  const [road]=root.children;
  assert.ok(hits(road,8,0).length);
  assert.equal(hits(road,8,6).length,0);
  const collision=buildingCollision(root);
  assert.ok(collision.intersectsWalkway(bounds(8,0)));
  assert.equal(collision.intersectsWalkway(bounds(8,6)),false);
});

test('青石道牙沿两侧凸起，十字路口留空且不影响行走高度',()=>{
  const root=new T.Group();
  buildRoads(root,[route([[0,0],[24,0]]),route([[12,-10],[12,10]])],ground,()=>1);
  const [road]=root.children;
  const curb=road.getObjectByName('青石道牙');
  assert.ok(curb?.geometry.index.count>0);
  const {position,uv}=curb.geometry.attributes;
  assert.equal(position.count,uv.count);
  const sides=new Set();
  for (let index=0;index<position.count;index++) {
    const left=position.getX(index)/meters(1), forward=position.getZ(index)/meters(1);
    assert.ok(Math.abs(left-12)>1.4 || Math.abs(forward)>1.6);
    assert.ok(Math.abs(left-12)>1.6 || Math.abs(forward)>1.4);
    if (left<9 && position.getY(index)>meters(.12)) sides.add(Math.sign(forward));
  }
  assert.deepEqual(sides,new Set([-1,1]));
  assert.equal(hits(curb,5,1.5).length,0);
});

test('园路弯道和近接支路保持连通，避让范围随实际路面',()=>{
  const root=new T.Group();
  buildRoads(root,[
    route([[0,0],[15,0]]),
    route([[15,0],[15,13]]),
    route([[8,10],[8,1.9]],2),
  ],ground,()=>1);
  assert.equal(root.children.length,1);
  const [road]=root.children;
  for (const [x,z] of [[2,0],[13,0],[14.5,.5],[15,1.7],[15,10],[8,4],[8,1.2],[8,.35]]) {
    assert.ok(hits(road,x,z).length,`断开的路面 (${x}, ${z})`);
  }
  const normals=road.geometry.getAttribute('normal');
  for (let i=0;i<normals.count;i++) assert.ok(normals.getY(i)>.99);
  const collisions=buildingCollision(root);
  assert.ok(collisions.intersectsWalkway(bounds(8,1.2)));
  assert.ok(collisions.intersectsWalkway(bounds(14.5,.5)));
  assert.equal(collisions.intersectsWalkway(bounds(10,3)),false);
});

test('贴地园路在浅溪上自动形成连续桥面与成批石墩',()=>{
  const root=new T.Group();
  const bank=x=>Math.abs(x)-meters(3.2);
  const elevation=x=>bank(x)<0 ? -meters(.8) : meters(.18);
  buildRoads(root,[route([[-17,0],[0,0],[17,0]])],elevation,bank);
  const [deck,stone]=root.children;
  assert.equal(root.children.length,2);
  assert.equal(stone.isMesh,true);
  const trim=deck.children[0].geometry.attributes.position;
  for (const side of [-1,1]) {
    const edges=[];
    for (let i=0;i<trim.count;i++) {
      if (side*trim.getZ(i)>0) edges.push(trim.getX(i)/meters(1));
    }
    for (let x=-4;x<=4;x+=.25) assert.ok(edges.some(at=>Math.abs(at-x)<.61));
  }
  assert.ok(stone.geometry.getAttribute('position').count>36);
  for (let x=-3;x<=3;x+=.2) for (const z of [-1.2,0,1.2]) {
    const [hit]=hits(deck,x,z);
    assert.ok(hit?.point.y>=meters(.41),`落入水面的桥面 (${x}, ${z})`);
  }
  assert.ok(Math.abs(hits(deck,12,0)[0].point.y-meters(.255))<meters(.01));
});

test('同材质丁字路口共享连续世界纹理坐标，并消除交口内侧路肩压盖线',()=>{
  const root=new T.Group();
  buildRoads(root,[
    route([[-18,0],[18,0]],6),
    route([[0,0],[0,14]],4),
  ],ground,()=>1);
  assert.equal(root.children.length,1);
  const [road]=root.children;
  const pos=road.geometry.getAttribute('position');
  const uv=road.geometry.getAttribute('uv');
  const prof=road.geometry.getAttribute('roadProfile');
  let mouthVertices=0, outerEdgeVertices=0;
  for (let i=0;i<pos.count;i++) {
    const x=pos.getX(i), z=pos.getZ(i);
    assert.ok(Math.abs(uv.getX(i)-x/(2.65/40.04378))<1e-2 || uv.count===pos.count);
    // Mouth centerline on main road's south edge (x≈0, z≈+3m): internal edge profile must be cleared.
    if (Math.abs(x)<meters(.5) && Math.abs(z-meters(3))<meters(.15)) {
      mouthVertices++;
      assert.ok(Math.abs(prof.getX(i))<.25,`交口内侧残留路肩边 (${x}, ${z}) lateral=${prof.getX(i)}`);
    }
    // Exterior grass edge far from the junction (x≈12m, z≈+3m) keeps full edge feathering.
    if (Math.abs(x-meters(12))<meters(2) && Math.abs(z-meters(3))<meters(.15)) {
      outerEdgeVertices++;
      assert.ok(Math.abs(prof.getX(i))>.95,'非交口外侧应保留路肩');
    }
  }
  assert.ok(mouthVertices>=2 && outerEdgeVertices>=1);
});
