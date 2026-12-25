import * as T from 'three';
import { inkGeometry, inkMaterial } from './ink-flora.js';
import { loadModel } from './model-assets.js';
import { meters } from './world.js';

const spacing=meters(.31), cells=18, tileSize=cells*spacing;
const budget=6800;
const noise=(x,z)=>{
  const n=Math.imul(x,0x9e3779b1)^Math.imul(z,0x85ebca6b);
  return (Math.imul(n^(n>>>16),0x21f0aaad)>>>0)/4294967296;
};
const {clamp,lerp,smoothstep}=T.MathUtils;

function patchNoise(x,z) {
  const i=Math.floor(x),j=Math.floor(z);
  const u=smoothstep(x-i,0,1),v=smoothstep(z-j,0,1);
  return lerp(lerp(noise(i,j),noise(i+1,j),u),lerp(noise(i,j+1),noise(i+1,j+1),u),v);
}

// Blender exports metres, Y up. Bake the wind envelope used by inkMaterial
// into the bounds before testing the rotated, tilted and scaled clump.
function meadowBatch(model,kind) {
  const source=model?.getObjectByName(kind);
  const g=source ? source.geometry.clone() : inkGeometry('shortGrass',2).clone().scale(.39,.26,.39);
  const {position,normal}=g.attributes;
  const flex=new Float32Array(position.count*2);
  const bounds=new T.Box3(),point=new T.Vector3();
  for (let i=0;i<position.count;i++) {
    const x=position.getX(i),y=position.getY(i),z=position.getZ(i);
    flex[i*2]=Math.max(0,y)**2*.16;
    flex[i*2+1]=Math.max(0,y)*.012;
    const margin=1.33*flex[i*2]+flex[i*2+1];
    bounds.expandByPoint(point.set(x-margin,y,z-margin));
    bounds.expandByPoint(point.set(x+margin,y,z+margin));
    // Smooth lighting across the narrow folded edges while retaining the ribs.
    normal.setXYZ(i,normal.getX(i)*.55,.81+normal.getY(i)*.35,normal.getZ(i)*.55);
  }
  g.normalizeNormals();
  g.setAttribute('plantFlex',new T.BufferAttribute(flex,2));
  g.boundingBox=bounds;
  g.boundingSphere=bounds.getBoundingSphere(new T.Sphere());
  const batch=new T.InstancedMesh(g,inkMaterial,budget);
  batch.name=kind;
  batch.userData.plantKind='shortGrass';
  batch.userData.plantGround=true;
  batch.receiveShadow=true;
  batch.frustumCulled=false; // Visible tiles are selected before copying the instance buffers.
  batch.instanceMatrix.setUsage(T.DynamicDrawUsage);
  batch.instanceColor=new T.InstancedBufferAttribute(new Float32Array(3*budget),3).setUsage(T.DynamicDrawUsage);
  batch.count=0;
  return batch;
}

export function lakesideLawn(source=loadModel('grass/meadow')) {
  const mesh=new T.Group(),batches={};
  const ready=Promise.resolve(source).then(model=>{
    for (const kind of ['carpet','arch','foxtail','sedge','clover']) {
      batches[kind]=meadowBatch(model,kind);
      mesh.add(batches[kind]);
    }
  });
  const pose=new T.Object3D(),up=new T.Vector3(0,1,0),normal=new T.Vector3();
  const envelope=new T.Box3(),previous=new T.Vector3(Infinity,Infinity,Infinity);
  const projection=new T.Matrix4(),previousProjection=new T.Matrix4(),rotation=new T.Quaternion();
  const frustum=new T.Frustum(),sphere=new T.Sphere();
  const tiles=new Map();
  let heightAt,shore,clear,shadeField,season,pending=true,lastHeight;

  function plant(a,b,x,z) {
    const y=heightAt(x,z);
    if (y<meters(.12)) return null;
    const bank=shore(x,z);
    if (bank<meters(.1)) return null;
    const tuft=patchNoise(x/meters(2.4)+31,z/meters(2.4)+7);
    const field=patchNoise(x/meters(11),z/meters(11));
    const damp=(1-smoothstep(bank,meters(1.2),meters(11)))*(1-smoothstep(y,meters(.8),meters(2.6)));
    const frost=season==='snow' ? .42 : season==='winter' ? .76 : 1;
    const density=Math.min(.99,.54+.45*smoothstep(tuft+field*.32,.14,.92)+damp*.26)*frost;
    const variation=noise(a+441,b-935);
    if (variation>density) return null;
    const rise=meters(.16);
    const dx=heightAt(x+rise,z)-heightAt(x-rise,z),dz=heightAt(x,z+rise)-heightAt(x,z-rise);
    if (Math.hypot(dx,dz)>2*rise) return null;
    const high=smoothstep(.56*tuft+.44*field,.24,.77);
    const mix=noise(a+93,b+724);
    const kind=mix<.56*damp ? 'sedge' : mix>.96-.14*high ? 'foxtail'
      : mix<.56*damp+.055+.22*(1-tuft) ? 'clover' : mix<.35+.46*high ? 'arch' : 'carpet';
    const batch=batches[kind];
    const height=meters(.65+.48*high+.34*noise(a-21,b+91));
    const width=meters(1.03+.37*noise(a+81,b+31));
    pose.position.set(x,y-meters(.006),z);
    pose.quaternion.setFromUnitVectors(up,normal.set(-dx,2*rise,-dz).normalize());
    pose.rotateY(noise(a+53,b-8)*2*Math.PI);
    pose.scale.set(width,height,width*(.82+variation*.35));
    pose.updateMatrix();
    envelope.copy(batch.geometry.boundingBox).applyMatrix4(pose.matrix).expandByScalar(meters(.018));
    const radius=Math.hypot(Math.max(x-envelope.min.x,envelope.max.x-x),Math.max(z-envelope.min.z,envelope.max.z-z));
    if (bank<radius || !clear(envelope,envelope)) return null;
    const light=(.78+.32*variation+.15*field)*(1-.72*(shadeField?.at(x,z)??0));
    const color=new T.Color(light*(.85+high*.18-damp*.12),light*(.97+damp*.09),light*(.79+.2*tuft+damp*.09));
    return {batch,matrix:pose.matrix.clone(),color,bounds:envelope.getBoundingSphere(new T.Sphere())};
  }

  return {
    mesh,ready,
    setGround(sample,bankDistance,clearance,theme,shade) {
      shadeField=shade;
      heightAt=sample;
      shore=bankDistance;
      clear=clearance;
      season=theme;
      tiles.clear();
      for (const batch of mesh.children) batch.count=0;
      pending=true;
    },
    update(camera,speedMetersPerSec=0,bufferHeight=900) {
      if (!heightAt || !mesh.children.length) return;
      const view=camera.isCamera, eye=view ? camera.position : camera;
      if (!pending && previous.distanceToSquared(eye)<meters(1.45)**2 && lastHeight===bufferHeight &&
        (!view || (rotation.angleTo(camera.quaternion)<.032 && previousProjection.equals(camera.projectionMatrix)))) return;
      previous.copy(eye);
      lastHeight=bufferHeight;
      if (view) {
        rotation.copy(camera.quaternion);
        previousProjection.copy(camera.projectionMatrix);
        projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
        frustum.setFromProjectionMatrix(projection);
      }
      // At subpixel blade widths, thin by a stable hash of each planting site.
      // The same specimen, tint and transform persist wherever the clump is visible.
      const focal=bufferHeight*.5*(view ? camera.projectionMatrix.elements[5] : 1.92);
      const range=meters(clamp(focal*.013/.16,40,84));
      const near=meters(clamp(focal*.013,8,13));
      const {x,z}=eye;
      const coords=[];
      sphere.radius=tileSize*1.3;
      for (let i=Math.floor((x-range)/tileSize);i<=Math.floor((x+range)/tileSize);i++) {
        for (let j=Math.floor((z-range)/tileSize);j<=Math.floor((z+range)/tileSize);j++) {
          const cx=(i+.5)*tileSize,cz=(j+.5)*tileSize;
          sphere.center.set(cx,heightAt(cx,cz),cz);
          const d=sphere.center.distanceTo(eye);
          if (d>range+sphere.radius || (view && !frustum.intersectsSphere(sphere))) continue;
          // Bound the maximum planting density of the entire tile using
          // its nearest horizontal point. This also works on sloping banks.
          const nearest=Math.hypot(Math.max(0,Math.abs(cx-x)-tileSize*.5),Math.max(0,Math.abs(cz-z)-tileSize*.5));
          const retention=nearest<=near ? 1 : (near/nearest)**(1/.36);
          coords.push({i,j,d,retention});
        }
      }
      coords.sort((a,b)=>a.d-b.d);
      for (const batch of mesh.children) batch.count=0;
      let count=0,remaining=speedMetersPerSec>24 ? 450 : 900;
      pending=false;
      walk: for (const {i,j,retention} of coords) {
        const key=i+','+j;
        const tile=tiles.get(key)??new Array(cells*cells);
        tiles.delete(key);
        tiles.set(key,tile);
        for (let n=0;n<tile.length;n++) {
          if (tile[n]===null) continue;
          const a=i*cells+n%cells,b=j*cells+Math.floor(n/cells);
          const rank=noise(a+973,b-12);
          if (rank>retention) continue;
          const px=(a+noise(a+29,b+33))*spacing,pz=(b+noise(b-14,-a))*spacing;
          const distanceSq=(px-x)**2+(pz-z)**2;
          // Test horizontal distance before the expensive terrain and clearance queries.
          const limit=Math.min(range,near/Math.pow(rank,.36));
          if (distanceSq>limit*limit) continue;
          if (!tile[n]) {
            if (!remaining) {pending=true;continue;}
            remaining--;
            tile[n]=plant(a,b,px,pz);
            if (!tile[n]) continue;
          }
          const {batch,matrix,color,bounds}=tile[n];
          // Pad for the cached camera movement threshold and wind at tile edges.
          if (view) {
            sphere.copy(bounds);
            sphere.radius+=meters(1.6)+Math.sqrt(distanceSq)*.035;
            if (!frustum.intersectsSphere(sphere)) continue;
          }
          if (distanceSq+(matrix.elements[13]-eye.y)**2>limit*limit) continue;
          batch.setMatrixAt(batch.count,matrix);
          batch.setColorAt(batch.count++,color);
          if (++count>=budget) break walk;
        }
      }
      while (tiles.size>950) tiles.delete(tiles.keys().next().value);
      mesh.visible=count>0;
      for (const batch of mesh.children) {
        batch.visible=batch.count>0;
        if (!batch.visible) continue;
        for (const attr of [batch.instanceMatrix,batch.instanceColor]) {
          attr.clearUpdateRanges();
          attr.addUpdateRange(0,batch.count*attr.itemSize);
          attr.needsUpdate=true;
        }
      }
    },
  };
}
