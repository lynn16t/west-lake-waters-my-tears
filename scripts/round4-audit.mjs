import * as T from 'three';
import { chapters } from '../src/history.js';
import { createInkTree, inkBounds, inkCanopyBounds, inkTreeLevels, updateTreeLOD } from '../src/ink-flora.js';
import { trunkBounds } from '../src/building-collision.js';
import { meters as m } from '../src/world.js';

const v=(x,y,z)=>new T.Vector3(x,y,z);

export function audit(s) {
  const cast=[];
  for(const [id,resident] of s.residents) {
    if(!s.modern && !chapters.some(chapter=>chapter.id===id)) continue;
    for(const person of [resident,resident.support]) if(person) {
      const {x,y,z}=person.feet;
      cast.push(new T.Box3(v(x-m(1.51),y-m(.26),z-m(1.51)),v(x+m(1.51),y+m(person.height+.12),z+m(1.51))));
    }
  }
  const box=new T.Box3(),band=new T.Box3(),trunk=new T.Box3(),localMatrix=new T.Matrix4(),worldMatrix=new T.Matrix4();
  const plantPos=new T.Vector3(),stone=[],shrubs=[];
  const result={checked:0,scenery:0,walkway:0,feet:0,stoneShrub:0,people:cast.length,examples:[]};
  const moon=s.world.sites?.get('moon');
  if(moon) result.moonSpecimenWillows=0;
  const check=(object,index)=>{
    const {plantKind:kind,plantGround:ground}=object.userData;
    const bounds=kind==='stone' ? object.geometry.boundingBox : inkBounds(kind);
    if(object.isInstancedMesh){object.getMatrixAt(index,localMatrix);worldMatrix.multiplyMatrices(object.matrixWorld,localMatrix);}
    else worldMatrix.copy(object.matrixWorld);
    box.copy(bounds).applyMatrix4(worldMatrix);
    plantPos.setFromMatrixPosition(worldMatrix);
    const {x,y,z}=plantPos;
    const trunkBox=ground ? box : trunk.copy(trunkBounds(x,y,z,
      Math.hypot(worldMatrix.elements[4],worldMatrix.elements[5],worldMatrix.elements[6])));
    const path=s.structures.intersectsWalkway(trunkBox);
    const intersects=predicate=>ground ? predicate(box) : inkCanopyBounds(kind)
      .some(part=>predicate(band.copy(part).applyMatrix4(worldMatrix)));
    const building=intersects(bounds=>s.structures.intersectsPlant(bounds));
    const actor=intersects(bounds=>cast.some(foot=>foot.intersectsBox(bounds)));
    if(moon && !object.isInstancedMesh && kind==='willow' &&
       Math.hypot(x-moon.position[0],z-moon.position[1])<m(40)) result.moonSpecimenWillows++;
    result.checked++;
    result.scenery+=Number(building);
    result.walkway+=Number(path);
    result.feet+=Number(actor);
    if((building||path||actor)&&result.examples.length<8) result.examples.push({kind,x,y,z,building,path,actor});
    if(kind==='shrub') shrubs.push(box.clone());
    if(kind==='stone') stone.push(box.clone());
  };
  for(const root of [s.world.root,s.vegetation.root,s.lawn.mesh]){
    root.updateMatrixWorld(true);
    root.traverse(object=>{
      if(!object.userData.plantKind) return;
      for(let i=0;i<(object.isInstancedMesh ? object.count : 1);i++) check(object,i);
    });
  }
  for(const rock of stone) for(const shrub of shrubs) if(rock.intersectsBox(shrub)) result.stoneShrub++;
  return result;
}

export function silhouette(scene) {
  const camera=new T.PerspectiveCamera(64,scene.camera.aspect,m(.1),m(1000));
  const samples={};
  const point=new T.Vector3();
  const project=(geometry,crownBase,height)=>{
    const positions=geometry.attributes.position;
    let left=Infinity,right=-Infinity,bottom=Infinity,top=-Infinity;
    for(let i=0;i<positions.count;i++){
      if(positions.getY(i)<crownBase)continue;
      point.fromBufferAttribute(positions,i).multiplyScalar(m(height)).project(camera);
      left=Math.min(left,point.x);right=Math.max(right,point.x);
      bottom=Math.min(bottom,point.y);top=Math.max(top,point.y);
    }
    return {area:(right-left)*(top-bottom),width:right-left,height:top-bottom,centerY:(top+bottom)/2};
  };
  for(const kind of ['broad','pine','willow','plum','shrub']){
    const levels=inkTreeLevels(kind);
    const plant=createInkTree(kind);
    const height=kind==='shrub' ? 2.8 : 8;
    const crownBase=kind==='shrub' ? .14 : kind==='willow' ? .20 : .28;
    samples[kind]=[];
    for(const azimuth of [0,.73,1.64,3.11,4.62,5.29]){
      updateTreeLOD(plant,m(425));
      for(let distance=420;distance>=20;distance-=.25){
        const prior=plant.userData.treeDetail;
        updateTreeLOD(plant,m(distance));
        const next=plant.userData.treeDetail;
        if(prior===next) continue;
        camera.position.set(m(Math.sin(azimuth)*distance),m(3),m(Math.cos(azimuth)*distance));
        camera.lookAt(0,m(height*.54),0);
        camera.updateMatrixWorld();
        const a=project(levels[prior].foliage,crownBase,height),b=project(levels[next].foliage,crownBase,height);
        const pixelHeight=scene.renderer.domElement.height*.5;
        samples[kind].push({distance,from:prior,to:next,
          screenAreaPct:+(100*Math.abs(b.area/a.area-1)).toFixed(3),
          screenHeightPx:+(pixelHeight*Math.abs(b.height-a.height)).toFixed(3),
          centerPx:+(pixelHeight*Math.abs(b.centerY-a.centerY)).toFixed(3)});
      }
    }
  }
  return samples;
}

