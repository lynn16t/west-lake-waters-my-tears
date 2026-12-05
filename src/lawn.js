import * as T from 'three';
import { inkBounds, inkGeometry, lawnMaterial } from './ink-flora.js';
import { meters } from './world.js';

const spacing=meters(.36);
const cells=16;
const tileSize=cells*spacing;
const range=meters(26);
const budget=11500;
const noise=(x,z)=>{
  const n=Math.imul(x,0x9e3779b1)^Math.imul(z,0x85ebca6b);
  return (Math.imul(n^(n>>>16),0x21f0aaad)>>>0)/4294967296;
};
const {lerp,smoothstep}=T.MathUtils;

function patchNoise(x,z) {
  const i=Math.floor(x),j=Math.floor(z);
  const u=smoothstep(x-i,0,1),v=smoothstep(z-j,0,1);
  return lerp(lerp(noise(i,j),noise(i+1,j),u),lerp(noise(i,j+1),noise(i+1,j+1),u),v);
}

export function lakesideLawn() {
  const geometry=inkGeometry('shortGrass',0);
  const mesh=new T.InstancedMesh(geometry,lawnMaterial,budget);
  mesh.receiveShadow=true;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.count=0;
  mesh.userData.plantKind='shortGrass';
  mesh.userData.plantGround=true;
  const pose=new T.Object3D(), tint=new T.Color();
  const envelope=new T.Box3();
  const footprint=inkBounds('shortGrass');
  const previous=new T.Vector2(Infinity,Infinity);
  const tiles=new Map();
  let heightAt,shore,clear,season;

  function patch(ix,iz) {
    const key=ix+','+iz;
    if (tiles.has(key)) {
      const hit=tiles.get(key);
      tiles.delete(key);
      tiles.set(key,hit);
      return hit;
    }
    const entries=[];
    for (let i=0;i<cells;i++) for (let j=0;j<cells;j++) {
      const a=ix*cells+i,b=iz*cells+j;
      const seed=noise(a,b);
      const x=(a+seed)*spacing,z=(b+noise(b,-a))*spacing;
      const y=heightAt(x,z);
      if (y<meters(.13)) continue;
      const tuft=patchNoise(x/meters(3.9)+31,z/meters(3.9)+7);
      const field=patchNoise(x/meters(12),z/meters(12));
      const bank=shore(x,z);
      if (bank<meters(.10) && y<meters(.56)) continue;
      const damp=(1-smoothstep(bank,meters(1.2),meters(11)))*(1-smoothstep(y,meters(.8),meters(2.6)));
      const frost=season==='snow' ? .42 : season==='winter' ? .76 : 1;
      const density=Math.min(.98,(.44+.56*smoothstep(tuft+field*.32,.14,.92)+damp*.26)*frost);
      const variation=noise(a+441,b-935);
      if (variation>density) continue;
      const dx=heightAt(x+meters(.66),z)-y,dz=heightAt(x,z+meters(.66))-y;
      if (Math.hypot(dx,dz)>meters(.72)) continue;
      const high=smoothstep(noise(a-21,b+91),.32,.90);
      const height=meters((.13+seed*.17+high*(.30+damp*.36))*(.78+tuft*.44));
      const width=meters(.28+seed*.38+high*.18);
      pose.position.set(x,y-meters(.024),z);
      pose.rotation.set(dz/meters(3.7),seed*2*Math.PI,-dx/meters(3.7),'YXZ');
      pose.scale.set(width,height,width*(.68+variation*.72));
      pose.updateMatrix();
      envelope.copy(footprint).applyMatrix4(pose.matrix).expandByScalar(meters(.035));
      if (!clear(envelope,envelope)) continue;
      const light=.83+.40*seed+.10*field;
      entries.push({x,z,matrix:pose.matrix.clone(),color:tint.setRGB(
        light*(.85+high*.19-damp*.09),light*(.96+damp*.10),light*(.78+seed*.25+damp*.07)).clone()});
    }
    tiles.set(key,entries);
    if (tiles.size>100) tiles.delete(tiles.keys().next().value);
    return entries;
  }

  return {
    mesh,
    setGround(sample,bankDistance,clearance,theme) {
      heightAt=sample;
      shore=bankDistance;
      clear=clearance;
      season=theme;
      previous.set(Infinity,Infinity);
      tiles.clear();
    },
    update(camera) {
      const {x,z}=camera;
      if (camera.y-heightAt(x,z)>meters(26)) {
        mesh.visible=false;
        return;
      }
      mesh.visible=true;
      if ((x-previous.x)**2+(z-previous.y)**2<meters(3.7)**2) return;
      previous.set(x,z);
      const entries=[];
      for (let a=Math.floor((x-range)/tileSize);a<=Math.floor((x+range)/tileSize);a++) {
        for (let b=Math.floor((z-range)/tileSize);b<=Math.floor((z+range)/tileSize);b++) {
          for (const item of patch(a,b)) {
            const distance=(item.x-x)**2+(item.z-z)**2;
            if (distance<range**2) entries.push({item,distance});
          }
        }
      }
      if (entries.length>budget) entries.sort((a,b)=>a.distance-b.distance);
      mesh.count=Math.min(entries.length,budget);
      for (let i=0;i<mesh.count;i++) {
        const {matrix,color}=entries[i].item;
        mesh.setMatrixAt(i,matrix);
        mesh.setColorAt(i,color);
      }
      mesh.instanceMatrix.needsUpdate=true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate=true;
      mesh.computeBoundingSphere();
    },
  };
}
