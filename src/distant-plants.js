import { MeshoptSimplifier } from 'three/addons/libs/meshopt_simplifier.module.js';

const cache=new WeakMap();
let ready=false;
if (MeshoptSimplifier.supported) MeshoptSimplifier.ready.then(()=>{ready=true;});

// Each Blender spray has two unwelded quads. Draco can reorder the triangles,
// so pair them by shared indices instead of assuming consecutive index ranges.
function reduceLeaves(geometry) {
  const indices=geometry.index.array;
  const position=geometry.attributes.position;
  const first=new Int32Array(position.count).fill(-1);
  const keep=[];
  let pairs=0;
  for (let i=0;i<indices.length;i+=3) {
    const a=indices[i],b=indices[i+1],c=indices[i+2];
    const j=Math.max(first[a],first[b],first[c]);
    if (j<0) {
      first[a]=first[b]=first[c]=i;
      continue;
    }
    // Sample across the crown, independently of camera orientation.
    if ((pairs++ * .61803398875)%1 >= .25) continue;
    const corners=new Set([a,b,c,indices[j],indices[j+1],indices[j+2]]);
    if (corners.size!==4) continue;
    let x=0,y=0,z=0;
    for (const k of corners) {
      x+=position.getX(k)*.25;
      y+=position.getY(k)*.25;
      z+=position.getZ(k)*.25;
    }
    // Preserve projected leaf area while keeping the original UVs and normals.
    for (const k of corners) position.setXYZ(k,x+1.9*(position.getX(k)-x),
      y+1.9*(position.getY(k)-y),z+1.9*(position.getZ(k)-z));
    keep.push(indices[j],indices[j+1],indices[j+2],a,b,c);
  }
  if (pairs*6!==indices.length || !keep.length) return false;
  geometry.setIndex(keep);
  return true;
}

export function distantPlantGeometry(source,leaves) {
  if (cache.has(source)) return cache.get(source);
  if (!source.index || source.index.count<600) return source;
  const geometry=source.clone();
  if (leaves) {
    if (!reduceLeaves(geometry)) return source;
  } else {
    if (!ready) return source;
    const indices=source.index.array;
    const [lod]=MeshoptSimplifier.simplifySloppy(indices,source.attributes.position.array,
      3,null,Math.floor(indices.length/24)*3,.055);
    if (!lod.length) return source;
    geometry.setIndex(Array.from(lod));
  }
  geometry.computeBoundingSphere();
  geometry.userData.shared=true;
  cache.set(source,geometry);
  return geometry;
}
