import { Box3, Matrix4, Ray, Sphere, Triangle, Vector3 } from 'three';
import { Octree } from 'three/addons/math/Octree.js';
import { meters } from './world.js';
import { finishPlantBatch, inkBounds, inkCanopyBounds } from './ink-flora.js';

const radius = meters(.46);
const shoulder = meters(.81);
const sampleSpacing = radius * .48;
const tileSize = meters(24);
const interiorRay = new Vector3(.819, .447, .361).normalize();

// Preserve closed-surface information when render meshes are batched by material.
export function closedSpans(geometry) {
  const count=geometry.index?.count ?? geometry.attributes.position.count;
  if (geometry.userData.closedSpans) return geometry.userData.closedSpans;
  if (geometry.type==='BoxGeometry' || geometry.type==='ExtrudeGeometry' ||
      (['CylinderGeometry','ConeGeometry'].includes(geometry.type) && !geometry.parameters.openEnded)) return [[0,count]];
  return [];
}

function localMeshes(root) {
  const inverse=root.matrixWorld.clone().invert();
  const bounds=new Box3();
  const meshes=[];
  root.traverse(part=>{
    if (!part.isMesh || part.material.userData.ownedMap || part.userData.closeDetail ||
      part.userData.plantKind || part.parent?.userData.plantKind) return;
    const geometry=part.geometry;
    const transform=new Matrix4().multiplyMatrices(inverse,part.matrixWorld);
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    bounds.union(geometry.boundingBox.clone().applyMatrix4(transform));
    meshes.push({geometry,transform});
  });
  return {bounds,meshes};
}

function indexTriangles(meshes) {
  const index=new Octree();
  index.trianglesPerLeaf=24;
  for (const {geometry,transform} of meshes) {
    const positions=geometry.attributes.position;
    const indices=geometry.index;
    const spans=closedSpans(geometry);
    let span=0;
    for (let i=0,count=indices?.count??positions.count;i<count;i+=3) {
      while (spans[span] && i>=spans[span][1]) span++;
      const vertex=offset=>new Vector3().fromBufferAttribute(positions,indices ? indices.getX(i+offset) : i+offset)
        .applyMatrix4(transform);
      const triangle=new Triangle(vertex(0),vertex(1),vertex(2));
      if (triangle.getArea()<=1e-12) continue;
      triangle.closed=Boolean(spans[span] && i>=spans[span][0]);
      index.addTriangle(triangle);
    }
  }
  return index.build();
}

export function buildingCollision(world) {
  world.updateMatrixWorld(true);
  const entries=[];
  world.traverse(root=>{
    if (!root.userData.structure) return;
    entries.push({root,...localMeshes(root),worldBounds:new Box3(),inverse:new Matrix4(),y:NaN});
  });
  const swept=new Box3();
  const point=new Vector3(), desired=new Vector3(), step=new Vector3();
  const sphere=new Sphere();
  const ray=new Ray(new Vector3(),interiorRay);
  const normal=new Vector3(), intersection=new Vector3();
  const triangles=[];
  const localBox=new Box3();
  const occupied=new Map();
  const walkways=new Map();
  const floors=new Map();
  const plantEntries=new Map();
  const checkedPlants=new Set();

  function tiles(bounds,visit) {
    for (let x=Math.floor(bounds.min.x/tileSize);x<=Math.floor(bounds.max.x/tileSize);x++) {
      for (let z=Math.floor(bounds.min.z/tileSize);z<=Math.floor(bounds.max.z/tileSize);z++) visit(`${x},${z}`);
    }
  }

  for (const entry of entries) {
    if (!entry.root.visible && !entry.root.userData.plantFinalY) continue;
    const transform=entry.root.matrixWorld.clone();
    if (entry.root.userData.plantFinalY) transform.elements[13]-=entry.root.position.y;
    entry.plantBounds=entry.bounds.clone().applyMatrix4(transform);
    entry.plantInverse=transform.invert();
    tiles(entry.plantBounds,key=>{
      if (!plantEntries.has(key)) plantEntries.set(key,[]);
      plantEntries.get(key).push(entry);
    });
  }

  const surfaceNormal=new Vector3();
  world.traverse(surface=>{
    const {footing,plantWalkway,staticEmbankment,pavingOnly}=surface.userData;
    if (!footing && !plantWalkway) return;
    const { geometry, matrixWorld }=surface;
    const vertices=geometry.attributes.position, indices=geometry.index;
    const spans=Array.isArray(footing) ? footing : [[0,indices?.count??vertices.count]];
    const vertex=i=>new Vector3().fromBufferAttribute(vertices,indices?.getX(i)??i).applyMatrix4(matrixWorld);
    // Animated decks move vertically. Store their original elevations for later queries.
    const mover=surface.userData.plantWalkway==='deck' ? surface :
      surface.parent?.userData.plantFinalY ? surface.parent : null;
    const origin=mover?.position.y??0;
    for (const [start,end] of spans) for (let i=start;i<end;i+=3) {
      const triangle=new Triangle(vertex(i),vertex(i+1),vertex(i+2));
      const up=triangle.getNormal(surfaceNormal).y>.10;
      if (!up && !plantWalkway) continue;
      // Only the middle two strips of a dyke are paving. Arched bridges have
      // three vertices across their entire deck and no grass shoulders.
      const walkway=pavingOnly || staticEmbankment===undefined || (i%36>=12 && i%36<24);
      const bounds=new Box3().setFromPoints([triangle.a,triangle.b,triangle.c]);
      const tile={surface,mover,origin,triangle,bounds,index:i};
      tiles(bounds,key=>{
        if (walkway) {
          if (!walkways.has(key)) walkways.set(key,[]);
          walkways.get(key).push(tile);
        }
        if (!footing || !up) return;
        if (!floors.has(key)) floors.set(key,[]);
        floors.get(key).push(tile);
      });
    }
  });

  function nearbyBodies(bounds) {
    const found=new Set();
    tiles(bounds,key=>{
      for (const body of occupied.get(key)??[]) {
        if (body.source?.visible===false || !body.bounds.intersectsBox(bounds)) continue;
        found.add(body.bounds);
      }
    });
    return found;
  }

  function nearby(bounds) {
    return entries.filter(entry=>{
      if (!entry.root.visible) return false;
      if (entry.y!==entry.root.position.y) {
        entry.y=entry.root.position.y;
        entry.root.updateWorldMatrix(true,false);
        entry.inverse.copy(entry.root.matrixWorld).invert();
        entry.worldBounds.copy(entry.bounds).applyMatrix4(entry.root.matrixWorld);
        entry.localRadius=radius*entry.inverse.getMaxScaleOnAxis();
      }
      return entry.worldBounds.intersectsBox(bounds);
    });
  }

  function enclosed(index,position) {
    ray.origin.copy(position);
    triangles.length=0;
    index.getRayTriangles(ray,triangles);
    let crossings=0;
    for (const triangle of triangles) {
      if (triangle.closed && ray.intersectTriangle(triangle.a,triangle.b,triangle.c,false,intersection)) {
        crossings+=triangle.getNormal(normal).dot(ray.direction)>0 ? 1 : -1;
      }
    }
    return crossings>0;
  }

  function overlaps(position, candidates, bodies, checkInterior=false) {
    for (const height of [0,shoulder]) {
      point.copy(position);
      point.y-=height;
      for (const bounds of bodies) if (bounds.distanceToPoint(point)<radius) return true;
    }
    for (const entry of candidates) {
      sphere.radius=entry.localRadius;
      for (const height of [0,shoulder]) {
        point.copy(position);
        point.y-=height;
        if (entry.worldBounds.distanceToPoint(point)>radius) continue;
        sphere.center.copy(point).applyMatrix4(entry.inverse);
        entry.index??=indexTriangles(entry.meshes);
        triangles.length=0;
        entry.index.getSphereTriangles(sphere,triangles);
        for (const triangle of triangles) {
          triangle.closestPointToPoint(sphere.center,intersection);
          if (intersection.distanceToSquared(sphere.center)<sphere.radius**2) return true;
        }
        if (checkInterior && entry.bounds.containsPoint(sphere.center) && enclosed(entry.index,sphere.center)) return true;
      }
    }
    return false;
  }

  return {
    entries,
    footingHeight(x,z) {
      let height=-Infinity;
      const key=`${Math.floor(x/tileSize)},${Math.floor(z/tileSize)}`;
      for (const {surface,mover,origin,triangle,bounds,index} of floors.get(key)??[]) {
        // The exported centerline and neighbouring meshes round independently to
        // Float32. Accept sub-millimetre differences at shared edges only.
        const eps=meters(.0006);
        if (x<bounds.min.x-eps || x>bounds.max.x+eps || z<bounds.min.z-eps || z>bounds.max.z+eps) continue;
        if (!surface.visible || mover?.visible===false) continue;
        const {start,count}=surface.geometry.drawRange;
        if (index<start || index>=start+count) continue;
        const {a,b,c}=triangle;
        const abx=b.x-a.x,abz=b.z-a.z,acx=c.x-a.x,acz=c.z-a.z;
        const det=abx*acz-abz*acx;
        const u=((x-a.x)*acz-(z-a.z)*acx)/det, v=(abx*(z-a.z)-abz*(x-a.x))/det;
        const margin=eps/Math.sqrt(Math.abs(det));
        if (u < -margin || v < -margin || u+v>1+margin) continue;
        const y=a.y+(b.y-a.y)*u+(c.y-a.y)*v;
        height=Math.max(height,y+(mover?mover.position.y-origin:0));
      }
      return height;
    },
    addBody(bounds,source) {
      const entry={bounds,source};
      tiles(bounds,key=>{
        if (!occupied.has(key)) occupied.set(key,[]);
        occupied.get(key).push(entry);
      });
    },
    isClear(position) {
      swept.set(position,position).expandByScalar(radius);
      swept.min.y-=shoulder;
      return !overlaps(position,nearby(swept),nearbyBodies(swept),true);
    },
    isNear(position,distance) {
      return nearby(swept.set(position,position).expandByScalar(distance)).length>0;
    },
    intersectsWalkway(bounds) {
      if (!walkways.size) return false;
      localBox.copy(bounds);
      // Project the query through the full scene, including high mountain trails.
      localBox.min.y=-meters(1000);
      localBox.max.y=meters(1000);
      let hit=false;
      tiles(localBox,key=>{
        if (!hit) hit=(walkways.get(key)??[]).some(entry=>entry.bounds.intersectsBox(localBox) &&
          localBox.intersectsTriangle(entry.triangle));
      });
      return hit;
    },
    intersectsPlant(bounds) {
      let hit=false;
      checkedPlants.clear();
      tiles(bounds,key=>{
        if (hit) return;
        for (const entry of plantEntries.get(key)??[]) {
          if (checkedPlants.has(entry) || !entry.plantBounds.intersectsBox(bounds)) continue;
          checkedPlants.add(entry);
          localBox.copy(bounds).applyMatrix4(entry.plantInverse);
          entry.index??=indexTriangles(entry.meshes);
          triangles.length=0;
          entry.index.getBoxTriangles(localBox,triangles);
          localBox.getCenter(point);
          if (triangles.some(triangle=>localBox.intersectsTriangle(triangle)) ||
              (entry.bounds.containsPoint(point) && enclosed(entry.index,point))) {
            hit=true;
            break;
          }
        }
      });
      return hit;
    },
    move(from,to,result) {
      swept.set(from,from).expandByPoint(to).expandByScalar(radius);
      swept.min.y-=shoulder;
      const candidates=nearby(swept);
      const bodies=nearbyBodies(swept);
      if (!candidates.length && !bodies.size) {
        result.copy(to);
        return false;
      }
      result.copy(from);
      step.subVectors(to,from);
      const count=Math.max(1,Math.ceil(step.length()/sampleSpacing));
      step.divideScalar(count);
      let blocked=false;
      for (let i=0;i<count;i++) {
        desired.copy(result).add(step);
        if (!overlaps(desired,candidates,bodies)) {
          result.copy(desired);
          continue;
        }
        blocked=true;
        for (const axis of ['y','x','z']) {
          if (step[axis]===0) continue;
          desired.copy(result);
          desired[axis]+=step[axis];
          if (!overlaps(desired,candidates,bodies)) result.copy(desired);
        }
      }
      return blocked;
    },
  };
}

// Trees can shade a road, but their stems and all low branches must stay clear.
export function walkwayClearance(structures) {
  const box=new Box3();
  return (bounds,trunk=bounds,crown,matrix)=>{
    box.copy(crown ? trunk : bounds).expandByScalar(meters(crown ? 1.70 : .60));
    if (structures.intersectsWalkway(box)) return false;
    return !crown || crown.every(part=>{
      box.copy(part).applyMatrix4(matrix);
      return box.min.y>=trunk.min.y+meters(4.2) || !structures.intersectsWalkway(box.expandByScalar(meters(.12)));
    });
  };
}

export function trunkBounds(x,y,z,height) {
  const width=Math.max(meters(.12),height*.039);
  return new Box3(new Vector3(x-width,y,z-width),new Vector3(x+width,y+height*.65,z+width));
}

export function keepSceneryPlants(root,clear,registerTrunk) {
  const discarded=[];
  const bounds=new Box3(), matrix=new Matrix4(), transform=new Matrix4();
  const position=new Vector3();
  root.traverse(plant=>{
    if (!plant.userData.plantKind && !plant.userData.plantLevels) return;
    const {plantKind,plantGround}=plant.userData;
    if (!plant.geometry.boundingBox) plant.geometry.computeBoundingBox();
    const local=plantKind ? inkBounds(plantKind) : plant.geometry.boundingBox;
    const crown=plantKind && !plantGround ? inkCanopyBounds(plantKind) : undefined;
    if (!plant.isInstancedMesh) {
      position.setFromMatrixPosition(plant.matrixWorld);
      const trunk=plantGround ? bounds : trunkBounds(position.x,position.y,position.z,plant.getWorldScale(new Vector3()).y);
      bounds.copy(local).applyMatrix4(plant.matrixWorld).expandByScalar(meters(.055));
      if (!clear(bounds,trunk,crown,plant.matrixWorld)) discarded.push(plant);
      else if (!plantGround) registerTrunk(trunk,plant);
      return;
    }
    let kept=0;
    for (let i=0;i<plant.count;i++) {
      plant.getMatrixAt(i,matrix);
      transform.multiplyMatrices(plant.matrixWorld,matrix);
      bounds.copy(local).applyMatrix4(transform).expandByScalar(meters(.055));
      position.setFromMatrixPosition(transform);
      const trunk=plantGround ? bounds : trunkBounds(position.x,position.y,position.z,
        Math.hypot(transform.elements[4],transform.elements[5],transform.elements[6]));
      if (!clear(bounds,trunk,crown,transform)) continue;
      if (plant.instanceColor && kept!==i) {
        plant.instanceColor.copyAt(kept,plant.instanceColor,i);
      }
      plant.setMatrixAt(kept++,matrix);
      if (!plantGround) registerTrunk(trunk);
    }
    finishPlantBatch(plant,kept,meters(1.1));
  });
  for (const plant of discarded) plant.removeFromParent();
}
