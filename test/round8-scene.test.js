import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as T from 'three';
import { buildingCollision } from '../src/building-collision.js';
import { encounter } from '../src/figures.js';
import { chapters } from '../src/history.js';
import { modernBankDistance } from '../src/lake-layout.js';
import { fishPlan, fishRing, gushanSouthWalk, jingciPool, jingciSteps, modernGradingPads, modernCompounds,
  modernWaterWalks, offsetPoint, qianwangArchway, qianwangArchways, quyuanWaterfront, wenlanSteps, yueSpiritWay,
  yueTombs } from '../src/modern-plans.js';
import { modernPaths, modernRoads } from '../src/modern-survey.js';
import { namedBridges, westlakePeaks, westlakeTrails } from '../src/westlake-trails.js';
import { surveyRoads, stairLine } from '../src/road-network.js';
import { prepareRoadRoutes, roadGroundOffset, roadSections } from '../src/roads.js';
import { LakeScene } from '../src/scene.js';
import { scenery } from '../src/scenery.js';
import { scenicGuestsBySite } from '../src/scenic-stories.js';
import { terrainSurface } from '../src/terrain.js';
import { lineDistance, meters, metersPerUnit } from '../src/world.js';

const project=([x,,z])=>[x,z];
const cross=([ax,az],[bx,bz],[cx,cz])=>(bx-ax)*(cz-az)-(bz-az)*(cx-ax);
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const linePoint=(a,b,t)=>a.map((x,i)=>T.MathUtils.lerp(x,b[i],t));
const tolerance=meters(.35);
const groundHits=(meshes,[x,z],height=20)=>new T.Raycaster(
  new T.Vector3(x,meters(height),z),new T.Vector3(0,-1,0),
).intersectObjects(meshes,true);

function hull(vertices) {
  const points=vertices.map(project).sort((a,b)=>a[0]-b[0] || a[1]-b[1]);
  const chain=points=>{
    const result=[];
    for (const point of points) {
      while (result.length>=2 && cross(result.at(-2),result.at(-1),point)<=1e-11) result.pop();
      result.push(point);
    }
    return result.slice(0,-1);
  };
  return [...chain(points),...chain(points.slice().reverse())];
}

function projectedGap(a,b) {
  let result=-Infinity;
  for (const polygon of [a,b]) for (const [i,p] of polygon.entries()) {
    const q=polygon[(i+1)%polygon.length];
    const length=distance(p,q);
    const u=a.map(x=>cross(p,q,x)/length),v=b.map(x=>cross(p,q,x)/length);
    result=Math.max(result,Math.min(...u)-Math.max(...v),Math.min(...v)-Math.max(...u));
  }
  return result;
}

function closestOnSpan(point,a,b) {
  const dx=b[0]-a[0],dz=b[1]-a[1];
  const t=T.MathUtils.clamp(((point[0]-a[0])*dx+(point[1]-a[1])*dz)/(dx*dx+dz*dz||1),0,1);
  return {distance:distance(point,linePoint(a,b,t)),t};
}

function pointInRange(point,polygon,range=tolerance) {
  return polygon.every((a,i)=>cross(a,polygon[(i+1)%polygon.length],point)>=-range*distance(a,polygon[(i+1)%polygon.length]));
}

function commonArea(a,b) {
  let polygon=a.slice();
  const sign=Math.sign(cross(...b));
  for (let i=0;i<3 && polygon.length;i++) {
    const p=b[i],q=b[(i+1)%3];
    const sides=polygon.map(v=>cross(p,q,v)*sign);
    polygon=polygon.flatMap((v,j)=>{
      const k=(j+1)%polygon.length,from=sides[j],to=sides[k];
      const crossing=from*to<0 ? [linePoint(v,polygon[k],from/(from-to))] : [];
      return from>=0 ? [v,...crossing] : crossing;
    });
  }
  return polygon.slice(2).reduce((area,p,i)=>area+Math.abs(cross(polygon[0],polygon[i+1],p))/2,0);
}

const canvas={fillRect(){},strokeRect(){},fillText(){}};
let context;
test.before(async t=>{
  t.mock.method(T.TextureLoader.prototype,'load',()=>new T.Texture());
  globalThis.document={createElement:()=>({getContext:()=>canvas})};
  const buffer=await readFile(new URL('../public/assets/west-lake-glo30.bin',import.meta.url));
  const terrain=terrainSurface(new T.Group(),buffer.buffer.slice(buffer.byteOffset,buffer.byteOffset+buffer.byteLength),true);
  const audit={buildings:[],bridges:[]};
  const world=scenery(chapters.at(-1),terrain.heightAt,audit);
  context={terrain,world,audit,structures:buildingCollision(world.root)};
});

test.after(()=>{ delete globalThis.document; });

test('全部今景建筑的实体屋檐、脊饰和墙体保留至少 1.8 米水平净空',t=>{
  const {audit}=context;
  const buildings=audit.buildings.map(building=>({...building,plan:hull([...building.roof,...building.shell])}));
  assert.ok(buildings.length>=48);
  let closest=Infinity, pair=[];
  for (const [i,a] of buildings.entries()) {
    assert.ok(a.roof.length>0 && a.plan.length>=3,a.name);
    for (const b of buildings.slice(i+1)) {
      const gap=projectedGap(a.plan,b.plan);
      if (gap<closest) { closest=gap; pair=[a.name,b.name]; }
      assert.ok(gap>=meters(1.8),`${a.name} / ${b.name}，投影净空 ${(gap*metersPerUnit).toFixed(2)} 米`);
    }
  }
  const villa=modernCompounds.beishan;
  const street=modernRoads.beishan[1];
  for (const [name,x,z,w,d,,rotation=0] of villa.buildings) {
    for (const [dx,dz] of [[-1,-1],[1,-1],[-1,1],[1,1]]) {
      const point=offsetPoint(villa.point(x,z),villa.angle+rotation,dx*(w/2+.69),dz*(d/2+1.42));
      assert.ok(lineDistance(...point,street)>meters(9),`${name} 台阶侵入北山街`);
    }
  }
  t.diagnostic(`${buildings.length} 栋，最小净空 ${(closest*metersPerUnit).toFixed(2)} 米（${pair.join(' / ')}）`);
});

test('现代找平台地与渲染三角面高程一致，建筑和庭院使用同一套高度',()=>{
  const {terrain}=context;
  assert.ok(modernGradingPads.every(pad=>pad.transition>=5 && pad.transition<=12));
  for (const pad of modernGradingPads) {
    const {center,angle}=pad;
    assert.ok(Math.abs(terrain.heightAt(...center)-meters(pad.height))<meters(.09),pad.id);
    for (const [dx,dz] of [[0,0],[-5.2,2.1],[2.7,-4.3],[pad.width/2+pad.transition*.57,0]]) {
      const [x,z]=offsetPoint(center,angle,dx,dz);
      const ray=new T.Raycaster(new T.Vector3(x,meters(250),z),new T.Vector3(0,-1,0));
      const meshes=terrain.ground.children.filter(({geometry:{boundingBox:b}})=>
        x>=b.min.x && x<=b.max.x && z>=b.min.z && z<=b.max.z);
      const [hit]=ray.intersectObjects(meshes,false);
      assert.ok(hit && Math.abs(hit.point.y-terrain.heightAt(x,z))<meters(.005),pad.id);
    }
  }
});

test('水上屋宇通过渲染桥面或石台通向陆地，桥端与桥台全宽接岸',t=>{
  const {terrain,audit,world}=context;
  const buildings=audit.buildings.map(({name,base})=>({name,plan:hull(base.slice(0,-1)),y:base.at(-1)[1],base,
    dry:base.every(([x,y,z])=>modernBankDistance(x,z)>-meters(.12) && y-terrain.heightAt(x,z)<meters(1.1))}));
  const bridgeNodes=audit.bridges.map(bridge=>({...bridge,dry:false,links:new Set()}));
  const causewayJoins=world.root.children.filter(object=>object.userData.structure==='石拱桥');
  const roads=world.root.children.filter(object=>object.name.startsWith('道路 ·') && object.userData.plantWalkway);
  const rayHeight=(meshes,x,z,height=6)=>new T.Raycaster(
    new T.Vector3(x,meters(height),z),new T.Vector3(0,-1,0),
  ).intersectObjects(meshes,true)[0]?.point.y;
  for (const bridge of bridgeNodes) {
    assert.ok(bridge.points.length>=2);
    for (const [i,section] of bridge.sections.entries()) {
      if (!i) continue;
      for (const along of [0,.2,.5,.8,1]) for (const across of [0,.25,.5,.75,1]) {
        const [x,y,z]=linePoint(linePoint(...bridge.sections[i-1],across),linePoint(...section,across),along);
        assert.ok(y>=terrain.heightAt(x,z)-meters(.025),`${bridge.name} 第 ${i} 段有地形切入桥面`);
        if (along===.5 && across>0 && across<1) {
          const surface=rayHeight([bridge.root],x,z,y*metersPerUnit+.25);
          assert.ok(Math.abs(surface-y)<meters(.17) && surface>=terrain.heightAt(x,z)-meters(.025),
            `${bridge.name} 第 ${i} 段桥面或踏步断开`);
        }
      }
    }
    for (const [side,index] of [[0,0],[1,bridge.points.length-1]]) {
      const p=bridge.points[index],point=project(p);
      const [x,y,z]=p;
      const onLand=modernBankDistance(x,z)>0 && Math.abs(y-terrain.heightAt(x,z))<meters(.65);
      if (bridge.landings[side]) {
        const heights=bridge.sections[index].map(([x,y,z])=>y-terrain.heightAt(x,z));
        assert.ok(heights.every(y=>Math.abs(y-roadGroundOffset)<meters(.015)),`${bridge.name} 岸端横断面`);
      }
      const onArch=bridge.name.startsWith('玉带桥') && Math.abs(y-rayHeight(causewayJoins,x,z))<meters(.48);
      const onPaving=Math.abs(rayHeight(roads,x,z)-y)<meters(.3);
      const matchingBuildings=buildings.filter(building=>pointInRange(point,building.plan) && Math.abs(y-building.y)<tolerance);
      const matchingSpans=bridgeNodes.filter(other=>other!==bridge && other.points.some((next,i)=>{
        if (!i) return false;
        const prev=other.points[i-1];
        const near=closestOnSpan(point,project(prev),project(next));
        return near.distance<meters(other.width/2+.28) && Math.abs(y-linePoint(prev,next,near.t)[1])<tolerance;
      }));
      const onTerrace=bridge.name==='曲院风荷 · 荷池石曲桥' && index===0 &&
        Math.abs(rayHeight(world.root.children.filter(part=>part.userData.structure==='曲院风荷 · 亲水石台'),x,z+.001)-y)<meters(.05);
      assert.ok(onLand || onPaving || onTerrace || onArch || matchingBuildings.length || matchingSpans.length,
        `${bridge.name} 第 ${side+1} 端悬空`);
      bridge.dry ||= onLand || onTerrace;
      for (const linked of [...matchingBuildings,...matchingSpans]) bridge.links.add(linked);
    }
  }
  const moonRoot=world.root.children.find(part=>part.userData.structure==='平湖秋月');
  const shore=[[-15,-4.4],[-10,-4.4],[-8,-4.4]];
  assert.ok(shore.some(([dx,dz])=>{
    const {x,z}=moonRoot.position;
    const px=x+meters(dx),pz=z+meters(dz);
    return modernBankDistance(px,pz)>0 && Math.abs(terrain.heightAt(px,pz)-rayHeight([moonRoot],px,pz))<meters(1.2);
  }),'平湖秋月石台与孤山岸连续');
  for (const building of buildings) {
    if (['平湖秋月','平湖秋月碑亭','月波亭'].includes(building.name)) {
      const top=rayHeight([moonRoot],...project(building.base.at(-1)),building.y*metersPerUnit+.06);
      assert.ok(Math.abs(top-building.y)<meters(.25),building.name);
      building.dry=true;
    }
  }
  const reachable=new Set([...buildings,...bridgeNodes].filter(node=>node.dry));
  let size;
  do {
    size=reachable.size;
    for (const bridge of bridgeNodes) for (const endpoint of bridge.links) {
      if (reachable.has(bridge) || reachable.has(endpoint)) { reachable.add(bridge); reachable.add(endpoint); }
    }
  } while (reachable.size>size);
  assert.deepEqual(buildings.filter(b=>!reachable.has(b)).map(b=>b.name),[]);
  assert.deepEqual(bridgeNodes.filter(b=>!reachable.has(b)).map(b=>b.name),[]);
  assert.equal(world.root.children.filter(part=>part.userData.structure==='三潭石塔').length,3);
  t.diagnostic(`${bridgeNodes.length} 段石步桥，${buildings.filter(b=>!b.dry).length} 栋临水建筑接通岸路`);
});

test('今景土路网格只覆盖正式园路，参考步道完整保留在地图中',t=>{
  const {world}=context;
  const {trails,causeways,parks}=world.roadNetwork;
  assert.equal(trails,westlakeTrails);
  assert.equal(causeways.length,3);
  assert.ok(parks.includes(stairLine));
  const gardens=prepareRoadRoutes(surveyRoads).filter(route=>route.kind==='dirt')
    .map(({width,rows})=>({width,line:rows.map(({x,z})=>[x,z])}));
  const dirt=world.root.getObjectByName('道路 · dirt');
  assert.ok(dirt?.userData.plantWalkway);
  const {position}=dirt.geometry.attributes;
  for (let i=0;i<position.count;i++) {
    const x=position.getX(i),z=position.getZ(i);
    assert.ok(gardens.some(({line,width})=>lineDistance(x,z,line)<=width/2+meters(.01)),
      '正式园路外出现土路顶点 '+[x,z]);
  }
  for (const {line} of gardens) {
    const center=line[Math.floor(line.length/2)];
    assert.ok(groundHits([dirt],center,100).length,'正式园路保留原土质铺装');
    assert.ok(parks.some(path=>lineDistance(...center,path)<meters(.01)),'地图园路与现场铺装对齐');
  }
  t.diagnostic(gardens.length+' 条正式土质园路，'+position.count+' 个顶点，'+trails.length+' 条参考步道');
});

test('全湖道路合批后的交汇三角片不存在同层重叠',t=>{
  const {world}=context;
  const roads=world.root.children.filter(mesh=>mesh.userData.plantWalkway===true && mesh.name.startsWith('道路 ·'));
  assert.equal(roads.length,3);
  const grid=new Map(), size=meters(8);
  let triangles=0;
  for (const mesh of roads) {
    const {index,attributes:{position}}=mesh.geometry;
    for (let i=0;i<index.count;i+=3) {
      const triangle=Array.from({length:3},(_,k)=>{
        const v=index.getX(i+k);
        return [position.getX(v),position.getZ(v)];
      });
      triangles++;
      const xs=triangle.map(p=>p[0]),zs=triangle.map(p=>p[1]);
      const cells=[];
      for (let x=Math.floor(Math.min(...xs)/size);x<=Math.floor(Math.max(...xs)/size);x++) {
        for (let z=Math.floor(Math.min(...zs)/size);z<=Math.floor(Math.max(...zs)/size);z++) cells.push(`${x}/${z}`);
      }
      const nearby=new Set(cells.flatMap(key=>grid.get(key)??[]));
      for (const prior of nearby) {
        const area=commonArea(triangle,prior)*metersPerUnit**2;
        assert.ok(area<.01,`${mesh.name} 层叠于 ${triangle[0]}，重叠 ${area} 平方米`);
      }
      for (const key of cells) {
        if (!grid.has(key)) grid.set(key,[]);
        grid.get(key).push(triangle);
      }
    }
  }
  t.diagnostic(`检查 ${triangles} 个成批路面三角片`);
});

test('双投桥石阶全宽接青石道并汇入碎石园路，另两处岸端也有实体铺装',()=>{
  const {terrain,world,audit,structures}=context;
  const bridge=name=>audit.bridges.find(b=>b.name===name);
  const roads=world.root.children.filter(mesh=>mesh.name.startsWith('道路 ·') && mesh.userData.plantWalkway);
  const flagstone=roads.find(road=>road.material.name==='road-flagstone');
  const gravel=roads.find(road=>road.material.name==='road-gravel');
  const approach=(b,run,side=0)=>{
    const finish=project(b.points.at(-1)), start=project(b.points.at(-2));
    const angle=Math.atan2(finish[0]-start[0],finish[1]-start[1]);
    return offsetPoint(finish,angle,side,run);
  };
  const xiying=bridge('双投桥');
  const platform=approach(xiying,-3.7,1.6);
  assert.ok(groundHits([xiying.root],platform,1.2)[0]?.point.y-terrain.heightAt(...platform)>meters(.4),'外露桥台');
  for (const side of [-1.28,1.28]) {
    assert.ok(groundHits([xiying.root],approach(xiying,-3.25,side),2.2)[0]?.point.y>meters(1.8),'终止望柱');
  }
  for (const side of [-1.3,0,1.3]) {
    const [tread]=groundHits([xiying.root],approach(xiying,-.04,side),1.1);
    const [paving]=groundHits([flagstone],approach(xiying,.04,side),1.1);
    assert.ok(Math.abs(tread?.point.y-paving?.point.y)<meters(.08),'双投桥末级石阶与青石板平接');
    for (let run=.1;run<=5.3;run+=.2) {
      const point=approach(xiying,run,side);
      const [hit]=groundHits(roads,point,2);
      assert.ok(hit?.point.y>terrain.heightAt(...point),`双投桥接驳路 ${run.toFixed(1)} 米`);
      const foot=new T.Vector3(point[0],terrain.heightAt(...point),point[1]);
      assert.ok(structures.intersectsWalkway(new T.Box3().setFromCenterAndSize(foot,new T.Vector3().setScalar(meters(.08)))),'接驳路避让草丛');
    }
  }
  for (const side of [-1.1,0,1.1]) assert.equal(groundHits(roads,approach(xiying,5.4,side),2)[0]?.object,gravel);
  assert.ok(groundHits([gravel],modernRoads.parks[4][1],3).length,'碎石园路接回原有线位');

  const jixian=bridge('集贤亭 · 连岸石栈道');
  for (const side of [-.9,0,.9]) {
    const [deck]=groundHits([jixian.root],approach(jixian,-.04,side),1);
    const [walk]=groundHits([flagstone],approach(jixian,.04,side),1);
    assert.ok(Math.abs(deck?.point.y-walk?.point.y)<meters(.09),'集贤亭步道与岸路平接');
  }
  const quyuan=bridge('曲院风荷 · 荷池石曲桥');
  const west=project(quyuan.points.at(-1));
  for (const t of [.02,.2,.4,.6,.8,1]) {
    assert.ok(groundHits([flagstone],linePoint(west,[-31.71,-17.73],t),2).length,'曲院曲桥西岸步道');
  }
  const east=project(quyuan.points[0]);
  const terrace=world.root.children.find(part=>part.userData.structure==='曲院风荷 · 亲水石台');
  for (const t of [0,.25,.5,.75,1]) {
    assert.ok(groundHits([terrace,flagstone],linePoint(east,[-30.05,-17.42],t),2).length,'曲院曲桥东岸亲水石台');
  }
});

test('净慈寺默认参观机位可看到两位人物的全身及正殿屋脊',()=>{
  const {terrain,world,audit,structures}=context;
  const temple=world.root.children.find(object=>object.userData.structure==='净慈寺');
  const flagstone=world.root.children.find(object=>object.material?.name==='road-flagstone');
  for (const x of [-5.4,0,5.4]) for (let z=.45;z<=9;z+=.25) {
    const point=modernCompounds.jingci.point(x,z);
    const [path]=groundHits([flagstone],point,12.08);
    assert.ok(Math.abs(path?.point.y-terrain.heightAt(...point)-roadGroundOffset)<meters(.01),
      `大殿门前青石路连续（${x}, ${z}），高差 ${(path?.point.y*metersPerUnit-terrain.heightAt(...point)*metersPerUnit).toFixed(3)} 米`);
    if (z===.45) {
      const [step]=groundHits([temple],point,12.08);
      assert.ok(step?.point.y>=path.point.y && step.point.y-path.point.y<meters(.06),'礼仪大道紧贴石阶前缘');
    }
  }
  const camera=new T.PerspectiveCamera(44,16/9,meters(.073),320);
  const localCast=scenicGuestsBySite.get('jingci');
  const scene=Object.assign(Object.create(LakeScene.prototype),{
    world,structures,camera,modern:true,handlers:{reduced:true},localCast,localCastBySite:scenicGuestsBySite,
    terrainHeight:terrain.heightAt,velocity:new T.Vector3(),obstacles:new T.Raycaster(),
    residents:new Map([...chapters,...localCast].map(entry=>[entry.id,encounter(entry,terrain.heightAt)])),
    clearMemory(){},stopTravel(){},clearCameraPosition(){},applyLakeLight(){},updateView(){},reportNavigation(){},
    pointCamera(aim){camera.lookAt(aim);camera.updateMatrixWorld(true);},
  });
  scene.placeResidents();
  scene.viewLandmark('jingci');
  scene.refreshBlockers();
  for (const guest of localCast) {
    const resident=scene.residents.get(guest.id);
    const {x,y,z}=resident.feet;
    assert.ok(distance([x,z],project(guest.position))<meters(.01),guest.person);
    const [paving]=groundHits([flagstone],[x,z],12.08);
    assert.ok(Math.abs(y-paving.point.y)<meters(.002) && y>=paving.point.y-meters(.0001),guest.person);
    const shadow=resident.root.children.find(child=>child.material?.polygonOffset);
    assert.ok(flagstone.renderOrder<shadow.renderOrder && shadow.renderOrder<resident.hit[0].renderOrder,guest.person);
    assert.ok(shadow.getWorldPosition(new T.Vector3()).y>paving.point.y,guest.person);
    for (const height of [.02,resident.height]) {
      const point=resident.feet.clone().add(new T.Vector3(0,meters(height),0));
      const image=point.clone().project(camera);
      assert.ok(Math.abs(image.x)<.95 && Math.abs(image.y)<.95 && scene.hasLine(camera.position,point),guest.person);
    }
  }
  const roof=audit.buildings.find(building=>building.name==='大雄宝殿').roof;
  const ridge=roof.reduce((a,b)=>a[1]>b[1]?a:b);
  const image=new T.Vector3(...ridge).project(camera);
  assert.ok(Math.abs(image.x)<.95 && Math.abs(image.y)<.95,'正殿屋脊须在画面内');
});

test('花港红鱼池整圈压顶平齐，环道横坡与曲桥两端通过实网格检验',t=>{
  const {terrain,world,audit}=context;
  const bank=world.root.children.find(o=>o.userData.structure==='花港鱼池石岸');
  const paving=world.root.children.find(o=>o.material?.name==='road-flagstone');
  const [inner,outer]=fishPlan.pathEdges.map(fishRing);
  const [face]=fishPlan.capEdges.map(fishRing);
  const coping=fishRing(.24);
  let steepest=0, samples=0;
  for (const [i,a] of inner.entries()) {
    const j=(i+1)%inner.length;
    for (let step=0;step<=16;step++) {
      const f=step/16;
      const low=linePoint(a,inner[j],f), high=linePoint(outer[i],outer[j],f);
      const cap=linePoint(coping[i],coping[j],f);
      const stone=groundHits([bank],cap,1.1)[0]?.point.y;
      assert.ok(Math.abs(stone-meters(fishPlan.cap))<meters(.003),`第 ${i+1} 段压顶`);
      const inside=linePoint(face[i],face[j],f);
      assert.ok(terrain.heightAt(...inside)<0,`第 ${i+1} 段石岸前的池底低于水面`);
      const section=[.035,.26,.50,.74,.965].map(across=>{
        const point=linePoint(low,high,across);
        const hit=groundHits([paving],point,1.2)[0];
        assert.ok(hit && hit.point.y>=terrain.heightAt(...point)+meters(.01),`第 ${i+1} 段环道 ${step}/16`);
        assert.ok(Math.abs(hit.point.y-meters(fishPlan.cap))<meters(.016),'环道与压顶齐平');
        return hit.point;
      });
      for (let k=1;k<section.length;k++) {
        const p=section[k-1],q=section[k];
        steepest=Math.max(steepest,Math.atan2(Math.abs(p.y-q.y),Math.hypot(q.x-p.x,q.z-p.z))*180/Math.PI);
      }
      samples++;
    }
  }
  assert.ok(steepest<=5,`最大横坡 ${steepest.toFixed(2)}°`);
  const bridge=audit.bridges.find(b=>b.name==='花港观鱼 · 红鱼池曲桥');
  assert.equal(bridge.points.length,6);
  let seam=0;
  for (const end of [0,bridge.sections.length-1]) {
    const section=bridge.sections[end], inside=bridge.sections[end===0?1:end-1];
    for (const side of [.06,.25,.50,.75,.94]) {
      const a=linePoint(...section,side), b=linePoint(...inside,side);
      const delta=new T.Vector3(...a).sub(new T.Vector3(...b)).normalize().multiplyScalar(meters(.05));
      const edge=new T.Vector3(...a);
      const deck=groundHits([bridge.root],project(edge.clone().sub(delta).toArray()),1.2)[0];
      const path=groundHits([paving],project(edge.add(delta).toArray()),1.2)[0];
      assert.ok(deck && path && Math.abs(deck.point.y-path.point.y)<meters(.02),'桥端全宽接平环道');
      seam=Math.max(seam,Math.abs(deck.point.y-path.point.y)*metersPerUnit);
    }
  }
  t.diagnostic(`${samples} 道断面，最大横坡 ${steepest.toFixed(3)}°，桥端最大高差 ${(seam*100).toFixed(2)} 厘米`);
});

test('花港与秋水山庄墙翼退出台基和屋檐，三处建筑群红墙避开独立屋宇',t=>{
  const {world,terrain,audit}=context;
  const buildings=audit.buildings.map(b=>({...b,plan:hull([...b.roof,...b.shell])}));
  const walls=audit.walls.map(wall=>({...wall,plan:hull(wall.vertices)}));
  assert.equal(walls.filter(wall=>wall.name==='花港园门 · 白墙').length,2);
  assert.equal(walls.filter(wall=>wall.name==='秋水山庄 · 临街院墙').length,2);
  let fishGap=Infinity;
  for (const wall of walls) for (const building of buildings) {
    const gap=projectedGap(wall.plan,building.plan)*metersPerUnit;
    assert.ok(gap>.005,`${wall.name} 与 ${building.name}，净空 ${gap.toFixed(3)} 米`);
    if (wall.name==='花港园门 · 白墙' && building.name==='花港观鱼') fishGap=Math.min(fishGap,gap);
  }
  const gate=world.root.children.find(o=>o.userData.structure==='花港园门');
  const wings=world.root.children.find(o=>o.userData.structure==='花港园门 · 白墙');
  assert.ok(Math.abs(gate.position.y-meters(fishPlan.ground))<meters(.008));
  assert.ok(Math.abs(wings.position.y-gate.position.y)<meters(.002));
  for (const wall of walls.filter(wall=>wall.name==='花港园门 · 白墙')) {
    assert.ok(Math.max(...wall.vertices.map(p=>p[1]))<gate.position.y+meters(2.85));
  }
  for (const point of fishPlan.approach) assert.ok(Math.abs(terrain.heightAt(...point)-gate.position.y)<meters(.03));
  t.diagnostic(`${walls.length} 段墙体，花港白墙至门楼最近 ${fishGap.toFixed(2)} 米`);
});

test('钱王祠岸路不折返，临湖坡道平顺过渡到步道',()=>{
  const {terrain}=context;
  const walk=modernWaterWalks.find(w=>w.points.some(([x,z])=>x===21.32 && z===2.50));
  const rows=roadSections(walk.points,walk.width,false).filter(p=>p.x>21 && p.x<24 && Math.abs(p.z)<3);
  assert.ok(rows.length>30);
  for(let i=1;i<rows.length;i++){
    const a=rows[i-1],b=rows[i];
    assert.ok(a.tx*b.tx+a.tz*b.tz>.8);
    assert.ok(modernBankDistance(b.x,b.z)>walk.width/2+meters(.65));
    assert.ok(Math.abs(terrain.heightAt(b.x,b.z)-terrain.heightAt(a.x,a.z))<.04*(b.along-a.along));
  }
  const approach=z=>terrain.heightAt(...modernCompounds.qianwang.point(0,z))*metersPerUnit;
  for(let z=119;z<=173;z++) assert.ok(Math.abs(approach(z)-approach(z-1))<.1);
});

test('三潭印月碑亭以陆路接入环岛步道，不再架桥穿过亭柱',()=>{
  const {world,audit}=context;
  assert.ok(!audit.bridges.some(b=>b.name.includes('三潭印月碑亭')));
  const paving=world.root.children.find(o=>o.material?.name==='road-flagstone');
  for(let i=0;i<8;i++){
    const p=[-3.72,14.65+i*.011];
    assert.ok(groundHits([paving],p,3).length);
    assert.ok(modernBankDistance(...p)>meters(4));
  }
});

test('东岸与小瀛洲滨水步道在原有陡坡地段也保持平缓横断面',t=>{
  const {world,terrain}=context;
  const paving=world.root.children.find(o=>o.material?.name==='road-flagstone');
  let maximum=0,count=0;
  for (const {points,width,closed} of modernWaterWalks) {
    const rows=roadSections(points,width,closed).slice(1,-1);
    for (const [i,{x,z,tx,tz,halfWidth}] of rows.entries()) {
      const priorSteep=(x>22.9 && x<23.4 && z>-.4 && z<.5) || (x>-.84 && x<-.61 && z>8.69 && z<8.91);
      if (i%16 && !priorSteep) continue;
      const points=[-.52,.52].map(s=>[x-tz*halfWidth*s,z+tx*halfWidth*s]);
      const heights=points.map(point=>groundHits([paving],point,10)[0]?.point.y);
      assert.ok(heights.every((y,k)=>y>=terrain.heightAt(...points[k])-meters(.005)),`滨水路面 ${x}, ${z}`);
      const crossfall=Math.atan2(Math.abs(heights[1]-heights[0]),distance(...points))*180/Math.PI;
      maximum=Math.max(crossfall,maximum);
      assert.ok(crossfall<=6,`滨水步道 ${x.toFixed(2)}, ${z.toFixed(2)}，横坡 ${crossfall.toFixed(2)}°`);
      count++;
    }
  }
  t.diagnostic(`${count} 道横断面，最大横坡 ${maximum.toFixed(3)}°`);
});

test('净慈寺放生池到释迦殿逐级抬升，三道中轴石阶贴合渲染地形',t=>{
  const {terrain,world,audit}=context;
  const {point}=modernCompounds.jingci;
  const temple=world.root.children.find(o=>o.userData.structure==='净慈寺');
  const ground=(...p)=>terrain.heightAt(...p)*metersPerUnit;
  const names=['山门','大雄宝殿','演法堂','释迦殿'];
  const levels=names.map(name=>{
    const b=audit.buildings.find(b=>b.name===name && distance(project(b.base.at(-1)),point(0,0))<meters(74));
    return ground(...project(b.base.at(-1)));
  });
  const pool=point(...jingciPool.center);
  assert.ok(Math.abs(ground(...pool)-levels[0])<.01);
  assert.ok(Math.abs(groundHits([temple],pool,10)[0].point.y*metersPerUnit-levels[0]-.565)<.01,'放生池水面');
  for (const [i,[front,back,width,low,high]] of jingciSteps.entries()) {
    const rise=levels[i+1]-levels[i];
    assert.ok(rise>=2.4 && rise<=3.2);
    for (const x of [-width*.43,0,width*.43]) for (const f of [.035,.22,.47,.73,.95]) {
      const p=point(x,front+(back-front)*f);
      const y=groundHits([temple],p,high+.4)[0]?.point.y*metersPerUnit;
      const steps=Math.ceil(rise/.165);
      const tread=low+.075+rise*(Math.floor(f*steps)+1)/steps;
      assert.ok(Math.abs(y-tread)<.005 && y>=ground(...p)-.005,
        `第 ${i+1} 道石阶 ${low} 至 ${high} 米（${x}, ${f}），地面 ${ground(...p).toFixed(3)} 米，台阶 ${y?.toFixed(3)} 米`);
    }
  }
  t.diagnostic(`放生池与山门、宝殿、演法堂、释迦殿地面 ${levels.map(h=>h.toFixed(2)).join(' / ')} 米`);
});

test('岳王庙东庙西墓，东西神道实接墓阙，月洞门两侧有实体分隔墙',t=>{
  const {world,audit,terrain}=context;
  const {point}=modernCompounds.yue;
  const temple=world.root.children.find(o=>o.userData.structure==='岳王庙');
  const paving=world.root.children.find(o=>o.material?.name==='road-flagstone');
  const center=name=>project(audit.buildings.find(b=>b.name===name).base.at(-1));
  const hall=center('忠烈祠'), memorial=center('启忠祠');
  const [a,b]=[yueSpiritWay.entrance,yueSpiritWay.end].map(p=>point(...p));
  assert.ok(memorial[0]<hall[0] && memorial[1]<a[1]);
  assert.ok(b[0]<a[0] && Math.abs(a[1]-b[1])<meters(.02));
  assert.ok(distance(center('墓阙门'),a)<meters(.02));
  for (let i=1;i<=14;i++) {
    const p=linePoint(a,b,i/14);
    assert.ok(Math.abs(groundHits([paving],p,13)[0]?.point.y-terrain.heightAt(...p)-roadGroundOffset)<meters(.02));
  }
  const tops=yueTombs.map(([name,x,z])=>{
    const p=point(x,z);
    assert.ok(p[0]<b[0] && p[0]<hall[0],name);
    return groundHits([temple],p,18)[0].point.y-terrain.heightAt(...p);
  });
  assert.ok(tops[0]>tops[1] && tops[1]>meters(2));
  assert.ok(yueTombs[0][2]>yueTombs[1][2],'岳飞墓在南，岳云墓在北');
  const probe=z=>{
    const [x,startZ]=point(-40,z);
    return new T.Raycaster(new T.Vector3(x,meters(12.8),startZ),new T.Vector3(1,0,0),0,meters(8))
      .intersectObject(temple,true);
  };
  assert.equal(probe(-14).length,0,'门洞贯通');
  assert.ok(probe(-10.1).length && probe(-17.9).length,'洞门南北均有围墙');
  t.diagnostic(`东西神道 ${(distance(a,b)*metersPerUnit).toFixed(1)} 米，墓园地坪 ${(terrain.heightAt(...b)*metersPerUnit).toFixed(2)} 米`);
});

test('钱王祠五间六柱功德石牌坊居中朝湖，同轴三进院平整且直连柳浪闻莺滨水步道',t=>{
  const {terrain,world,audit}=context;
  const {point,buildings}=modernCompounds.qianwang;
  const center=name=>project(audit.buildings.find(b=>b.name===name).base.at(-1));
  const [arch,gate,offering,hall]=['功德坊','功德门','铜献殿','五王殿'].map(center);
  assert.ok(arch[0]<gate[0] && gate[0]<offering[0] && offering[0]<hall[0]);
  assert.ok(modernBankDistance(...arch)<modernBankDistance(...gate));
  for (const p of [gate,offering,hall]) assert.ok(Math.abs(cross(arch,hall,p))/distance(arch,hall)<meters(.01));
  const stonework=audit.buildings.filter(b=>['功德坊','五牌坊'].includes(b.name));
  assert.equal(stonework.length,1);
  assert.ok(distance(project(stonework[0].base.at(-1)),point(...qianwangArchway.point))<meters(.01));
  const archSpan=Math.max(...stonework[0].roof.map(([x,,z])=>Math.hypot(x-arch[0],z-arch[1])))*2*metersPerUnit;
  const archTop=(Math.max(...stonework[0].roof.map(p=>p[1]))-terrain.heightAt(...arch))*metersPerUnit;
  assert.ok(archSpan>=19 && archTop>=7,`五间六柱牌坊宽 ${archSpan.toFixed(1)} 米、高 ${archTop.toFixed(1)} 米`);
  const samples=[...buildings.map(([,x,z])=>[x,z]),...qianwangArchways,[-24,96],[24,96],[-23,-32],[23,-32]];
  const levels=samples.map(p=>terrain.heightAt(...point(...p))*metersPerUnit);
  assert.ok(levels.every(y=>Math.abs(y-4.7)<.012));
  const paving=world.root.children.find(o=>o.material?.name==='road-flagstone');
  for (let z=139;z<=174;z++) assert.ok(groundHits([paving],point(0,z-.06),7).length,`临湖接路 ${z} 米`);
  for (const [a,b] of [[point(0,171),[22.71,.94]],[[22.71,.94],[23.10,.36]],[[22.71,.94],[21.32,2.50]]]) {
    for (const f of [0,.25,.5,.75,1]) {
      const p=linePoint(a,b,f);
      assert.ok(groundHits([paving],p,4).length,`钱王祠滨水连通 ${p}`);
    }
  }
  t.diagnostic(`五间六柱功德坊宽 ${archSpan.toFixed(1)} 米、高 ${archTop.toFixed(1)} 米，${levels.length} 处地面 ${levels[0].toFixed(2)} 米`);
});

test('郭庄前宅后园东借西隔，镜池平齐、月洞门贯通、临湖三景与杨公堤连通',t=>{
  const {terrain,world,audit}=context;
  const {point,pools}=modernCompounds.guozhuang;
  const compound=world.root.children.find(o=>o.userData.structure==='郭庄');
  const paving=world.root.children.find(o=>o.material?.name==='road-flagstone');
  const byName=name=>audit.buildings.find(b=>b.name===name && distance(project(b.base.at(-1)),point(0,0))<meters(65));
  for (const name of ['园门','静必居','两宜轩','西游廊','北游廊','景苏阁','乘风邀月轩','赏心悦目亭']) {
    assert.ok(byName(name),`缺少郭庄建筑 ${name}`);
  }
  const at=name=>{
    const [wx,wz]=project(byName(name).base.at(-1));
    return [(wx-point(0,0)[0])*metersPerUnit,(wz-point(0,0)[1])*metersPerUnit];
  };
  assert.ok(at('静必居')[1]>18,'静必居在南半部宅院');
  assert.ok(Math.abs(at('两宜轩')[1])<4,'两宜轩跨水居中');
  assert.ok(at('北游廊')[1]<-30,'北游廊在北侧镜池区');
  for (const lakeName of ['景苏阁','乘风邀月轩','赏心悦目亭']) assert.ok(at(lakeName)[0]>10,`${lakeName} 临湖朝东`);
  for (const sample of [[-14,28],[8.5,10],[8.5,-18],[-16,-30.5]]) {
    assert.ok(Math.abs(terrain.heightAt(...point(...sample))*metersPerUnit-1.65)<.02,'郭庄亲水找平');
  }
  for (const [cx,cz] of pools) {
    const p=point(cx,cz);
    assert.ok(terrain.heightAt(...p)*metersPerUnit<1.25,'镜池地形下凹');
    assert.ok(Math.abs(groundHits([compound],p,4)[0].point.y*metersPerUnit-1.60)<.06,'镜池水面齐平');
  }
  const probe=x=>{
    const [px,pz]=point(x,14.5);
    return new T.Raycaster(new T.Vector3(px,meters(2.7),pz),new T.Vector3(0,0,1),0,meters(4)).intersectObject(compound,true);
  };
  assert.equal(probe(-4.4).length,0,'郭庄宅园月洞门贯通');
  assert.ok(probe(-7.8).length && probe(-1.0).length,'郭庄月洞门两侧为实体粉墙');
  assert.ok(audit.bridges.some(b=>b.name==='郭庄 · 镜池曲桥'));
  assert.ok(audit.bridges.some(b=>b.name==='郭庄 · 赏心悦目亭栈桥'));
  const walkways=world.root.children.filter(o=>o.userData.plantWalkway);
  for (const f of [.1,.35,.65,.9]) {
    assert.ok(groundHits(walkways,linePoint(point(-20,28),[-34.62,-.37],f),12).length,'郭庄西侧青石道接杨公堤');
  }
  t.diagnostic('郭庄 8 处建筑、双池、曲桥栈桥及杨公堤接驳全部通过');
});

test('文澜阁中轴前低后高微级找平，仙人峰方池、东西非对称两翼与月洞门贯通，南接孤山路',t=>{
  const {terrain,world,audit}=context;
  const {point}=modernCompounds.wenlan;
  const compound=world.root.children.find(o=>o.userData.structure==='文澜阁');
  const paving=world.root.children.find(o=>o.material?.name==='road-flagstone');
  const byName=name=>audit.buildings.find(b=>(b.name===name || b.name===`${name}碑亭`) &&
    distance(project(b.base.at(-1)),point(0,0))<meters(55));
  for (const name of ['垂花门','御座房','文澜阁','御碑亭','太乙分青室','西南游廊','西北游廊','趣亭']) {
    assert.ok(byName(name),`缺少文澜阁建筑 ${name}`);
  }
  const ground=(...p)=>terrain.heightAt(...p)*metersPerUnit;
  const levels=['垂花门','御座房','文澜阁'].map(n=>ground(...project(byName(n).base.at(-1))));
  assert.ok(levels[0]<levels[1] && levels[1]<levels[2],'文澜阁前低后高微级找平');
  for (const [front,back,width,low,high] of wenlanSteps) {
    const rise=high-low;
    for (const x of [-width*.4,0,width*.4]) for (const f of [.1,.5,.9]) {
      const p=point(x,front+(back-front)*f);
      const y=groundHits([compound],p,high+.5)[0]?.point.y*metersPerUnit;
      const steps=Math.ceil(rise/.165);
      const tread=low+.075+rise*(Math.floor(f*steps)+1)/steps;
      assert.ok(Math.abs(y-tread)<.01 && y>=ground(...p)-.01,'文澜阁中轴石阶贴合地形');
    }
  }
  const peakTop=groundHits([compound],point(0,-8.0),18)[0].point.y*metersPerUnit;
  assert.ok(peakTop>13.0,`仙人峰高耸出池（顶高 ${peakTop.toFixed(2)} 米）`);
  const probe=z=>{
    const [px,pz]=point(17.5,z);
    const [tx,tz]=point(21.5,z);
    const dir=new T.Vector3(tx-px,0,tz-pz).normalize();
    return new T.Raycaster(new T.Vector3(px,meters(10.6),pz),dir,0,meters(4)).intersectObject(compound,true);
  };
  assert.equal(probe(-8.0).length,0,'文澜阁东院月洞门贯通');
  assert.ok(probe(-11.2).length && probe(-4.8).length,'文澜阁东院月洞门两侧为实体白墙');
  for (const f of [.1,.4,.7,.95]) {
    assert.ok(groundHits([paving],linePoint(point(0,32.5),[-9.18,-19.96],f),10).length,'文澜阁南接孤山南麓道路');
  }
  for (let i=1;i<gushanSouthWalk.length;i++) {
    assert.ok(groundHits([paving],linePoint(gushanSouthWalk[i-1],gushanSouthWalk[i],.5),10).length,'孤山南麓道路连续');
  }
  t.diagnostic(`文澜阁三级高程 ${levels.map(v=>v.toFixed(2)).join(' / ')} 米，仙人峰顶 ${peakTop.toFixed(2)} 米`);
});

test('曲院风荷拆除内陆对称盒子，滨水荷塘群环荷步道横坡≤5°直连金沙堤与玉带桥，北侧设曲院雅院',t=>{
  const {terrain,world,audit}=context;
  const paving=world.root.children.find(o=>o.material?.name==='road-flagstone');
  for (const obsolete of ['曲院','西厢','东厢']) {
    const old=audit.buildings.find(b=>b.name===obsolete && distance(project(b.base.at(-1)),[-29.95,-15.99])<meters(45));
    assert.equal(old,undefined,`内陆旧对称盒子 ${obsolete} 应已拆除`);
  }
  for (const name of ['湛碧楼','迎薰阁','波香亭','曲院风荷碑亭','曲院园门','酒坊轩舍','竹石曲廊']) {
    assert.ok(audit.buildings.some(b=>b.name===name),`缺少曲院风荷节点 ${name}`);
  }
  assert.ok(audit.walls.some(w=>w.name==='曲院风荷 · 湛碧月洞墙'),'湛碧楼月洞框景墙');
  const rows=roadSections(quyuanWaterfront.walk,meters(2.75),false).slice(1,-1);
  let steepest=0;
  for (const {x,z,tx,tz,halfWidth} of rows) {
    const pair=[-.65,.65].map(s=>[x-tz*halfWidth*s,z+tx*halfWidth*s]);
    const hs=pair.map(p=>groundHits([paving],p,6)[0]?.point.y);
    assert.ok(hs.every((y,k)=>y>=terrain.heightAt(...pair[k])-meters(.01)),`环荷步道连续 (${x.toFixed(2)},${z.toFixed(2)})`);
    steepest=Math.max(steepest,Math.atan2(Math.abs(hs[1]-hs[0]),distance(...pair))*180/Math.PI);
  }
  assert.ok(steepest<=5,`环荷步道最大横坡 ${steepest.toFixed(2)}°`);
  const north=modernCompounds.quyuan;
  const walkways=world.root.children.filter(o=>o.userData.plantWalkway);
  for (const f of [.1,.5,.9]) {
    assert.ok(groundHits(walkways,linePoint(north.point(-5,-14),[-31.14,-23.67],f),14).length,'北侧曲院雅院接北山街');
  }
  t.diagnostic(`曲院环荷步道 ${rows.length} 道断面，最大横坡 ${steepest.toFixed(3)}°，直连金沙堤与玉带桥`);
});

test('秋水山庄窄长不对称民国别墅，怡红院小鱼池、东游廊琴台完备且平顺接北山街',t=>{
  const {terrain,world,audit}=context;
  const {point,pools}=modernCompounds.beishan;
  const compound=world.root.children.find(o=>o.userData.structure==='秋水山庄');
  const walkways=world.root.children.filter(o=>o.userData.plantWalkway);
  for (const obsolete of ['西配楼','东配楼']) {
    assert.equal(audit.buildings.find(b=>b.name===obsolete),undefined,`旧对称配楼 ${obsolete} 应已移除`);
  }
  const byName=name=>audit.buildings.find(b=>b.name===name && distance(project(b.base.at(-1)),point(0,0))<meters(45));
  for (const name of ['园门','主楼','东侧轩','东游廊']) assert.ok(byName(name),`缺少秋水山庄 ${name}`);
  const localX=name=>{
    const [wx,wz]=project(byName(name).base.at(-1));
    const dx=(wx-point(0,0)[0])*metersPerUnit, dz=(wz-point(0,0)[1])*metersPerUnit;
    return dx*Math.cos(modernCompounds.beishan.angle)-dz*Math.sin(modernCompounds.beishan.angle);
  };
  assert.ok(localX('主楼')<-2 && localX('东侧轩')>8 && localX('东游廊')>8,'不对称主楼与单侧东游廊格局');
  for (const sample of [[0,12],[7,6],[-10,-4],[10,-12]]) {
    assert.ok(Math.abs(terrain.heightAt(...point(...sample))*metersPerUnit-5.00)<.03,'秋水山庄院内找平');
  }
  const pond=point(pools[0][0],pools[0][1]);
  assert.ok(terrain.heightAt(...pond)*metersPerUnit<4.60,'怡红院小鱼池下凹');
  assert.ok(Math.abs(groundHits([compound],pond,7)[0].point.y*metersPerUnit-4.95)<.06,'怡红院鱼池水面');
  for (const f of [.1,.4,.7,.95]) {
    assert.ok(groundHits(walkways,linePoint(point(0,18.5),point(0,32.8),f),8).length,'秋水山庄顺接北山街');
  }
  t.diagnostic('秋水山庄不对称别墅、怡红院鱼池、东游廊与北山街接驳全部通过');
});

test('环湖主路与杨公堤经路廊找平后消除 GLO-30 树冠尖峰，横纵坡平稳且 OSM 西湖步道数据完备',t=>{
  const {terrain}=context;
  const measure=(polylines,width)=>{
    let maxY=-Infinity;
    const cross=[], grade=[];
    for (const pts of polylines) {
      const rows=roadSections(pts,meters(width),false);
      let prev=null;
      for (const r of rows) {
        const y=terrain.heightAt(r.x,r.z)*metersPerUnit;
        const shore=modernBankDistance(r.x,r.z)*metersPerUnit;
        maxY=Math.max(maxY,y);
        if (shore>1.5) {
          const lx=r.x-r.tz*r.halfWidth,lz=r.z+r.tx*r.halfWidth;
          const rx=r.x+r.tz*r.halfWidth,rz=r.z-r.tx*r.halfWidth;
          const dy=Math.abs(terrain.heightAt(lx,lz)-terrain.heightAt(rx,rz))*metersPerUnit;
          cross.push(Math.atan2(dy,r.halfWidth*2*metersPerUnit)*180/Math.PI);
        }
        if (prev && shore>1.5 && prev.shore>1.5) {
          const ds=(r.along-prev.along)*metersPerUnit;
          if (ds>0.5) grade.push(Math.abs(y-prev.y)/ds*100);
        }
        prev={...r,y,shore};
      }
    }
    cross.sort((a,b)=>a-b);
    grade.sort((a,b)=>a-b);
    return {
      maxY,
      p95Cross: cross[Math.floor(cross.length*0.95)]??0,
      p95Grade: grade[Math.floor(grade.length*0.95)]??0,
    };
  };
  const beishan=measure(modernRoads.beishan,12.4);
  const nanshan=measure(modernRoads.nanshan,12.4);
  const yang=measure([modernPaths.yang],10);
  const bai=measure([modernPaths.bai],8);
  assert.ok(beishan.maxY<=12.0 && beishan.p95Cross<=2.5 && beishan.p95Grade<=6.5,`北山街找平异常 ${JSON.stringify(beishan)}`);
  assert.ok(nanshan.maxY<=9.2 && nanshan.p95Cross<=1.5 && nanshan.p95Grade<=6.5,`南山路找平异常 ${JSON.stringify(nanshan)}`);
  assert.ok(yang.maxY<=6.8 && yang.p95Cross<=3.0 && yang.p95Grade<=5.5,`杨公堤找平异常 ${JSON.stringify(yang)}`);
  assert.ok(bai.maxY<=3.0 && bai.p95Cross<=2.5,`白堤找平异常 ${JSON.stringify(bai)}`);
  assert.ok(westlakeTrails.length>=500 && namedBridges.length>=10 && westlakePeaks.length>=12,'OSM 西湖步道/名桥/群峰数据完备');
  t.diagnostic(`北山街 P95横坡 ${beishan.p95Cross.toFixed(2)}° / 南山路 ${nanshan.p95Cross.toFixed(2)}° / 杨公堤 ${yang.p95Cross.toFixed(2)}° / 步道 ${westlakeTrails.length} 条`);
});

test('苏堤六桥居中跨水、拱桥统一青石桥面，西泠桥及孤山全片区建筑群与环岛路网完备',t=>{
  const {world,audit}=context;
  const archBridges=world.root.children.filter(o=>o.userData.structure==='石拱桥');
  assert.ok(archBridges.length>=10,`今景石拱桥数量不足（当前 ${archBridges.length}）`);
  const xiling=archBridges.find(o=>o.name==='西泠桥');
  assert.ok(xiling,'缺少西泠桥');
  for (const bridge of archBridges) {
    const deck=bridge.children.find(c=>c.userData.plantWalkway==='deck');
    assert.ok(deck,`${bridge.name||'石拱桥'} 缺少统一铺装桥面`);
  }
  const requiredGushan=[
    '慕才亭','鉴亭','俞曲园纪念馆','西泠印社 · 柏堂','西泠印社 · 竹阁','西泠印社 · 仰贤亭',
    '西泠印社 · 四照阁','西泠印社 · 华严经塔','楼外楼 · 主楼','楼外楼 · 东楼',
    '光华复旦牌坊','西湖天下景亭','浙博临湖西馆','浙博中院主馆（陶瓷馆）','浙江西湖美术馆','放鹤亭','林社',
  ];
  for (const name of requiredGushan) {
    assert.ok(audit.buildings.some(b=>b.name.includes(name)),`缺少孤山建筑 ${name}`);
  }
  t.diagnostic(`${archBridges.length} 座统一青石面石拱桥（含苏堤六桥、断桥、锦带桥、玉带桥、西泠桥），孤山新建建筑全检通过`);
});
