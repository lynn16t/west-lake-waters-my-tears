import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { Box3, BoxGeometry, Group, InstancedMesh, Matrix4, MeshBasicMaterial, Raycaster, Triangle, Vector2, Vector3 } from 'three';
import { buildingCollision, keepSceneryPlants } from '../src/building-collision.js';
import { actorFooting } from '../src/figures.js';
import { chapters } from '../src/history.js';
import { shoreLandings } from '../src/modern-sites.js';
import { batchMasonry, box, modelPalette, removeTree, scenery } from '../src/scenery.js';
import { LakeScene } from '../src/scene.js';
import { loadTerrain } from '../src/terrain.js';
import { meters } from '../src/world.js';
import { buildFolkCourts } from '../src/folk-courts.js';
import { suFolkInterviews } from '../src/su-campaign-data.js';
import { historicBankDistance } from '../src/lake-layout.js';

test('湖畔五户有实体建筑，沈家四面合围，院中人物和房屋远离水面',t=>{
  const elevation=()=>meters(.75);
  const root=new Group();
  t.after(()=>removeTree(root));
  const buildings=buildFolkCourts(root,modelPalette({id:'causeway'}),elevation,suFolkInterviews);
  const collision=buildingCollision(root);
  for(const {id,pos:[x,z]} of suFolkInterviews){
    assert.ok(buildings.filter(b=>b.userData.household===id).length>=2);
    assert.ok(collision.isClear(new Vector3(x,meters(2.43),z)),id);
  }
  const pavilion=buildings.find(b=>b.userData.structure==='南屏 · 放生亭');
  const boundsInPavilion=(name,finish)=>{
    const result=new Box3();
    buildings.find(b=>b.userData.structure===name).traverse(part=>{
      if(!part.isMesh || part.material.userData.finish!==finish) return;
      const vertices=part.geometry.attributes.position;
      const transform=pavilion.matrixWorld.clone().invert().multiply(part.matrixWorld);
      for(let i=0;i<vertices.count;i++)
        result.expandByPoint(new Vector3().fromBufferAttribute(vertices,i).applyMatrix4(transform));
    });
    return result;
  };
  const hall=boundsInPavilion('南屏 · 临湖佛堂','roof-tile');
  const roof=boundsInPavilion('南屏 · 放生亭','roof-tile');
  assert.ok(!hall.isEmpty() && !roof.isEmpty() && roof.min.z-hall.max.z>3,'两座屋檐间留足三米');
  const seam=boundsInPavilion('南屏 · 亭前石阶','stone-masonry').min.z-boundsInPavilion('南屏 · 放生亭','stone-masonry').max.z;
  assert.ok(seam>=0 && seam<.01,'石阶与亭基相接，留缝小于一厘米');
  const home=buildings.find(b=>b.userData.structure==='沈家 · 正屋');
  const origin=home.localToWorld(new Vector3(0,1.5,0));
  for(const direction of [[1,0,0],[-1,0,0],[0,0,1],[0,0,-1],[0,1,0]]){
    const ray=new Raycaster(origin,new Vector3(...direction).transformDirection(home.matrixWorld));
    const hit=ray.intersectObject(home,true)[0];
    assert.ok(hit && hit.distance>meters(1) && hit.distance<meters(5),direction);
  }
  for(const root of buildings) root.traverse(part=>{
    if(!part.isMesh) return;
    const vertices=part.geometry.attributes.position;
    const point=new Vector3();
    for(let i=0;i<vertices.count;i++){
      point.fromBufferAttribute(vertices,i).applyMatrix4(part.matrixWorld);
      assert.ok(historicBankDistance(point.x,point.z)>0,root.userData.structure);
    }
  });
});

function setGlobal(t,key,value) {
  const original=Object.getOwnPropertyDescriptor(globalThis,key);
  Object.defineProperty(globalThis,key,{configurable:true,writable:true,value});
  t.after(()=>original ? Object.defineProperty(globalThis,key,original) : delete globalThis[key]);
}

test('快速飞行停在薄墙之前，飞入敞开的亭口仍可通行',()=>{
  const world=new Group();
  const hall=new Group();
  hall.userData.structure='测试亭';
  world.add(hall);
  const stone=new MeshBasicMaterial();
  box(hall,stone,meters(2),meters(1.6),0,meters(.12),meters(3.2),meters(6));
  box(hall,stone,0,meters(3.2),0,meters(4),meters(.12),meters(6));
  batchMasonry(hall);
  const bounds=buildingCollision(world);
  const start=new Vector3(0,meters(1.6),meters(-4));
  const through=new Vector3(0,meters(1.6),meters(2));
  const out=new Vector3();
  assert.equal(bounds.move(start,through,out),false);
  assert.ok(out.distanceTo(through)<1e-8);
  assert.equal(bounds.move(through,new Vector3(meters(19),through.y,through.z),out),true);
  assert.ok(out.x<=meters(1.55));
  assert.equal(bounds.move(through,new Vector3(through.x,meters(20),through.z),out),true);
  assert.ok(out.y<=meters(2.75));
  assert.ok(bounds.isClear(out));
  assert.equal(bounds.intersectsPlant(new Box3(
    new Vector3(meters(1.5),meters(2.8),0),
    new Vector3(meters(2.5),meters(3.6),meters(.8)),
  )),true);
});

test('闭合实体内部的取景点会被拒绝，包括合批后的高台',()=>{
  const platform=new Group();
  platform.userData.structure='塔基';
  const stone=new MeshBasicMaterial();
  box(platform,stone,0,meters(5),0,meters(20),meters(10),meters(20));
  box(platform,stone,0,meters(10),0,meters(18),meters(1),meters(18));
  batchMasonry(platform);
  const bounds=buildingCollision(platform);
  assert.equal(bounds.isClear(new Vector3(0,meters(5),0)),false);
  assert.equal(bounds.isClear(new Vector3(meters(12),meters(5),0)),true);
  const scene=Object.create(LakeScene.prototype);
  scene.camera={position:new Vector3(0,meters(5),0)};
  scene.structures=bounds;
  scene.floor=()=>0;
  scene.clearCameraPosition();
  assert.ok(bounds.isClear(scene.camera.position));
  assert.ok(scene.camera.position.distanceTo(new Vector3(0,meters(5),0))<meters(35));
});

test('人物接地扫描覆盖立绘斜向边缘，并读取合批后的桥面和石台',()=>{
  const world=new Group();
  const deck=new Group();
  deck.userData.structure='测试步桥';
  deck.scale.setScalar(meters(1));
  world.add(deck);
  const material=new MeshBasicMaterial();
  const tread=box(deck,material,.72,.45,.72,.50,.60,.50);
  tread.userData.footing=true;
  box(deck,material,.72,2.70,.72,.20,.70,.20); // Rail stays out of the footing query.
  batchMasonry(deck);
  const structures=buildingCollision(world);
  const scene=Object.create(LakeScene.prototype);
  Object.assign(scene,{world:{state:{}},terrainHeight:x=>meters(.26)+x*.12,construction:0,structures});
  assert.equal(structures.footingHeight(0,0),-Infinity);
  assert.ok(Math.abs(structures.footingHeight(meters(.72),meters(.72))-meters(.75))<1e-8);
  assert.ok(Math.abs(actorFooting(0,0,(x,z)=>scene.floor(x,z,true),2.16)-meters(.75))<1e-8);
  assert.ok(scene.floor(meters(3),0,true)>meters(.60));
});

test('避让建筑的树木实例保留净空，树干和人物也会挡住镜头',()=>{
  const world=new Group();
  const building=new Group();
  world.add(building);
  building.userData.structure='测试殿';
  const material=new MeshBasicMaterial();
  box(building,material,0,meters(2),0,meters(4),meters(4),meters(4));
  const plant=new InstancedMesh(new BoxGeometry(.30,1,.30),material,2);
  plant.geometry.translate(0,.5,0);
  plant.userData.plantLevels=true;
  const transform=new Matrix4().makeScale(meters(4),meters(4),meters(4));
  plant.setMatrixAt(0,transform.setPosition(meters(1.8),0,meters(1.45)));
  plant.setMatrixAt(1,transform.setPosition(meters(8),0,0));
  world.add(plant);
  const collisions=buildingCollision(world);
  keepSceneryPlants(world,bounds=>!collisions.intersectsPlant(bounds),collisions.addBody);
  assert.equal(plant.count,1);
  assert.equal(collisions.isClear(new Vector3(meters(8),meters(1.6),0)),false);
  assert.equal(collisions.isClear(new Vector3(meters(8),meters(5.5),0)),true);
  collisions.addBody(new Box3(
    new Vector3(meters(10.5),0,meters(-.5)),
    new Vector3(meters(11.5),meters(1.78),meters(.5)),
  ));
  const to=new Vector3();
  assert.equal(collisions.move(new Vector3(meters(20),meters(1.6),0),new Vector3(meters(4),meters(1.6),0),to),true);
  assert.ok(to.x>meters(11.5));
});

test('各年代的建筑、塔、亭和桥各自具有可检测的表面',async t=>{
  setGlobal(t,'document',{
    createElement:()=>({getContext:()=>({fillRect(){},strokeRect(){},fillText(){}})}),
    createElementNS:()=>({addEventListener(){},removeEventListener(){}}),
  });
  t.mock.method(globalThis,'fetch',async url=>{
    const file=await readFile(new URL(`../public${url}`,import.meta.url));
    return new Response(file);
  });
  const terrain=await loadTerrain(new Group());
  let audits=0;
  for (const chapter of chapters) {
    const model=scenery(chapter,(chapter.id==='today'?terrain.modern:terrain.historic).heightAt);
    const index=buildingCollision(model.root);
    model.update(1,1);
    model.root.updateMatrixWorld(true);
    for (const entry of index.entries) {
      assert.ok(entry.root.visible);
      assert.ok(entry.meshes.length>0,entry.root.userData.structure);
      const {geometry,transform}=entry.meshes[0];
      const vertices=geometry.attributes.position;
      const vertex=i=>new Vector3().fromBufferAttribute(vertices,geometry.index?.getX(i)??i).applyMatrix4(transform);
      const triangle=new Triangle(vertex(0),vertex(1),vertex(2));
      const sample=triangle.getMidpoint(new Vector3()).applyMatrix4(entry.root.matrixWorld);
      assert.equal(index.isClear(sample),false,`${chapter.id} · ${entry.root.userData.structure}`);
      audits++;
    }
    if (chapter.id==='causeway') {
      const bridge=index.entries.find(entry=>entry.root.userData.structure==='石拱桥').root;
      const ownIndex=buildingCollision(bridge);
      const probe=new Box3().setFromObject(bridge).getCenter(new Vector3());
      model.update(0,0);
      assert.equal(ownIndex.isNear(probe,meters(8)),false);
      model.update(1,1);
      assert.equal(ownIndex.isNear(probe,meters(8)),true);
    }
    if (chapter.id==='today') {
      const structure=name=>index.entries.find(entry=>entry.root.userData.structure===name).root;
      const hall=structure('先贤祠');
      const finishes=new Set();
      hall.traverse(part=>{
        if (!part.material?.userData.finish) return;
        finishes.add(part.material.userData.finish);
        assert.equal(part.geometry.attributes.uv.count,part.geometry.attributes.position.count);
      });
      assert.deepEqual(finishes,new Set(['stone-masonry','wood-timber','plaster','roof-tile','paper']));
      const gate=structure('我心相印亭');
      const across=(x,y)=>{
        const origin=gate.localToWorld(new Vector3(x,y,2.55));
        const direction=new Vector3(0,0,-1).transformDirection(gate.matrixWorld);
        return new Raycaster(origin,direction,0,meters(.82)).intersectObject(gate);
      };
      assert.equal(across(0,1.65).length,0,'月洞门应保持贯通');
      assert.ok(across(1.83,1.65).length>0,'月洞门两侧应为实体粉墙');
      const surface=(part,x,z)=>{
        const ray=new Raycaster(new Vector3(x,meters(1.5),z),new Vector3(0,-1,0));
        return ray.intersectObject(part)[0]?.point.y;
      };
      for (const [id,name] of [['xiying','双投桥'],['jixian','集贤亭 · 连岸石栈道']]) {
        const bridge=structure(name);
        const [x,z]=model.sites.get(id).position;
        const [lx,lz]=shoreLandings[id];
        const halfway=surface(bridge,(x+lx)/2,(z+lz)/2);
        assert.ok(halfway>meters(.5),name);
        assert.ok(Math.abs(index.footingHeight((x+lx)/2,(z+lz)/2)-halfway)<meters(.025),name);
        // Sample inside the final tread rather than exactly on its end face.
        const nearLand=surface(bridge,x+(lx-x)*.997,z+(lz-z)*.997);
        assert.ok(Math.abs(nearLand-terrain.modern.heightAt(lx,lz))<meters(.32),name);
      }
      const islandPavilions=index.entries.filter(({root})=>['开网亭','西池亭','中池亭','折桥亭']
        .some(name=>root.userData.structure===`小瀛洲 · ${name}`));
      assert.equal(islandPavilions.length,4);
      for (const entry of islandPavilions) {
        const {x,z}=entry.root.position;
        const bed=terrain.modern.heightAt(x,z);
        const fromBelow=new Raycaster(new Vector3(x,bed-meters(5),z),new Vector3(0,1,0));
        const underside=fromBelow.intersectObject(entry.root)[0]?.point.y;
        assert.ok(underside<bed,entry.root.userData.structure);
      }
    }
    removeTree(model.root);
  }
  assert.ok(audits>=80,`已检查 ${audits} 个分期建筑实例`);
  t.diagnostic(`已检查 ${audits} 个分期建筑实例`);
});

test('右键按下即清空镜头移动，物理抬键后才还原鼠标',async t=>{
  const document=new EventTarget(), window=new EventTarget();
  setGlobal(t,'document',document);
  setGlobal(t,'window',window);
  const theater=new EventTarget(), target=new EventTarget();
  target.closest=()=>theater;
  const scene=Object.create(LakeScene.prototype);
  Object.assign(scene,{
    container:target,lookMode:'locked',keys:new Set(['KeyW']),
    velocity:new Vector3(1,0,0),mouseDelta:new Vector2(4,8),
    handlers:{onAim(){},onLookMode(){},onTarget(){},onSupportTarget(){},controlsEnabled:()=>true},
  });
  let exits=0;
  document.pointerLockElement=target;
  document.exitPointerLock=()=>{exits++; document.pointerLockElement=null;};
  scene.bindInput();
  const send=(receiver,type,buttons)=>{
    const event=new Event(type,{cancelable:true});
    Object.assign(event,{button:2,buttons,movementX:230,movementY:110});
    receiver.dispatchEvent(event);
    return event;
  };
  send(theater,'mousedown',2);
  send(document,'mousemove',2);
  assert.equal(scene.lookMode,'cursor');
  assert.equal(scene.mouseDelta.lengthSq(),0);
  assert.equal(scene.velocity.lengthSq(),0);
  assert.equal(exits,0);
  assert.ok(send(theater,'contextmenu',2).defaultPrevented);
  send(window,'mouseup',0);
  assert.equal(exits,0);
  await new Promise(resolve=>setTimeout(resolve,0));
  assert.equal(exits,1);
  send(theater,'mousedown',2);
  assert.equal(send(theater,'contextmenu',2).defaultPrevented,false);
});
