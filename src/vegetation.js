import * as T from 'three';
import { trunkBounds } from './building-collision.js';
import { createInkTree, finishPlantBatch, inkBounds, inkCanopyBounds, inkGeometry, inkMaterial,
  setInkSeason, updateInkLOD, updateTreeLOD } from './ink-flora.js';
import { isEzWoodland } from './ez-woodland.js';
import { chapters, geography } from './history.js';
import { historicBankDistance } from './lake-layout.js';
import { coast, lineDistance, meters } from './world.js';
import { randomizer } from './scenery.js';

const tileSize = 5;
const distantTileSpan = 5;
const fits = (x,z,[cx,cz],radius) => (x-cx)**2 + (z-cz)**2 < meters(radius)**2;

function paint(geometry, shade, variation = .14) {
  const positions = geometry.attributes.position;
  const colors = new Float32Array(positions.count * 3);
  for (let i = 0; i < positions.count; i++) {
    const [x,y,z] = [positions.getX(i), positions.getY(i), positions.getZ(i)];
    const value = shade + variation * (.55 * (y - .3) + .45 * Math.sin(x * 24 + z * 28));
    colors.set([value,value,value], i * 3);
  }
  geometry.setAttribute('color', new T.BufferAttribute(colors,3));
  return geometry;
}

export function vegetation(heightAt,{shore=coast,waterAt=(x,z)=>historicBankDistance(x,z)<0} = {}) {
  const root = new T.Group();
  const ground = new Map();
  const rng = randomizer(8503);
  const dummy = new T.Object3D();
  const tint = new T.Color();
  const models = Object.fromEntries(['grass','reed']
    .map(kind=>[kind,[0,1,2].map(detail=>inkGeometry(kind,detail))]));
  const rock=new T.DodecahedronGeometry(.62,0).rotateY(.37).rotateZ(.14)
    .scale(1.20,.52,.89).translate(0,.055,0);
  rock.computeBoundingBox();
  models.stone = [paint(rock,.86)];
  const stoneMaterial = new T.MeshLambertMaterial({color:0x8b8a74,vertexColors:true});
  const clearings = chapters.map(({position:[x,,z]}) => [x,z]);
  function add(kind,x,y,z,height,width = 1) {
    const tx = Math.floor(x / tileSize), tz = Math.floor(z / tileSize);
    const key = `${tx},${tz}`;
    if (!ground.has(key)) ground.set(key,{tx,tz,patches:new Map()});
    const { patches } = ground.get(key);
    if (!patches.has(kind)) patches.set(kind,[]);
    patches.get(kind).push({x,y,z,height,width,angle:rng()*Math.PI*2,wash:.81+rng()*.19});
  }

  // Consolidate regional hill forest into 2 core ez-tree archetypes (broadleaf camphor + evergreen pine)
  // with per-instance color/size variation: slashes draw calls by 50% while keeping wall-to-wall lush forests!
  const pickSpecies = (patch, inland, r) => ((patch + inland * .52) > .38 && r > .42) ? 'ezPine' : 'ezCamphor';
  const tryAddTree = (x, z, outer = false) => {
    const y = heightAt(x, z);
    if (y < meters(outer ? 1.8 : .55) || waterAt(x, z)) return false;
    if (fits(x, z, geography.leifeng, 22) || fits(x, z, geography.baochu, 11) || clearings.some(place => fits(x, z, place, 11))) return false;
    const slope = Math.max(Math.abs(heightAt(x + meters(10), z) - y), Math.abs(heightAt(x, z + meters(10)) - y)) / meters(10);
    if (slope >= .98) return false;
    const inland = T.MathUtils.smoothstep(y, meters(3.5), meters(42));
    const patch = Math.sin(x * .65 + z * .3) * .42 + Math.cos(z * .65 - x * .28) * .33 + Math.sin(x * 1.5 + z * 1.28) * .25;
    const urbanEast = x > 18 && z < 22 ? .42 : 1;
    const density = Math.min(1, (.74 + inland * .26 + patch * .22) * urbanEast);
    if (rng() < density) {
      const kind = pickSpecies(patch, inland, rng());
      const isConifer = kind === 'ezPine';
      const baseH = outer
        ? (isConifer ? 14.5 + rng() * 9.5 : 13.0 + rng() * 9.0)
        : (isConifer ? 10.0 + rng() * 7.8 : 9.2 + rng() * 7.8);
      const width = outer
        ? (isConifer ? .92 + rng() * .28 : 1.08 + rng() * .34)
        : (isConifer ? .82 + rng() * .24 : .94 + rng() * .32);
      add(kind, x, y - meters(.28), z, meters(baseH), width);
      // Companion tree for dense interlocking West Lake hill forest (Images 1, 2, 3)
      if (!outer && density > .55 && slope < .82 && rng() < .62) {
        const ang = rng() * Math.PI * 2;
        const dist = meters(5.2 + rng() * 3.8);
        const cx = x + Math.cos(ang) * dist, cz = z + Math.sin(ang) * dist;
        const cy = heightAt(cx, cz);
        if (cy >= meters(.55) && !waterAt(cx, cz) &&
          !fits(cx, cz, geography.leifeng, 23) && !fits(cx, cz, geography.baochu, 11) &&
          !clearings.some(place => fits(cx, cz, place, 11))) {
          const cKind = pickSpecies(patch + .15, inland, rng());
          add(cKind, cx, cy - meters(.26), cz, meters(baseH * (.68 + rng() * .34)), width * (.88 + rng() * .24));
        }
      }
      return true;
    }
    return false;
  };

  // Pass 1: Dense interlocking inner scenic basin (Gushan, Xizhao/Leifeng, Nanping, Baoshi, Xiaoying, Huagang, Quyuan, Guozhuang)
  const innerStep = meters(11.5);
  for (let a = -46; a < 36; a += innerStep) {
    for (let b = -52; b < 54; b += innerStep) {
      const x = a + rng() * innerStep, z = b + rng() * innerStep;
      if (!tryAddTree(x, z, false)) {
        const y = heightAt(x, z);
        if (y >= meters(1.2) && !waterAt(x, z) && rng() < .26) {
          add('shrub', x, y - meters(.04), z, meters(1.2 + rng() * 2.0), 1.2 + rng() * .3);
        }
      }
    }
  }

  // Pass 2: Outer surrounding West Lake mountain ridges (tall lush forest stands blanketing distant hills)
  const outerStep = meters(20.5);
  for (let a = -83; a < 49; a += outerStep) {
    for (let b = -79; b < 77; b += outerStep) {
      const x = a + rng() * outerStep, z = b + rng() * outerStep;
      if (x >= -46 && x < 36 && z >= -52 && z < 54) continue;
      if (!tryAddTree(x, z, true)) {
        const y = heightAt(x, z);
        if (y >= meters(2.5) && !waterAt(x, z) && rng() < .28) {
          add('shrub', x, y - meters(.04), z, meters(1.4 + rng() * 2.2), 1.25 + rng() * .28);
          if (rng() < .25) {
            const azimuth = rng() * Math.PI * 2;
            const reach = meters(3.2 + rng() * 3.3);
            const rx = x + Math.cos(azimuth) * reach, rz = z + Math.sin(azimuth) * reach, ry = heightAt(rx, rz);
            if (ry > meters(.2) && !waterAt(rx, rz)) add('stone', rx, ry, rz, meters(.56 + rng() * 1.10), 1.02);
          }
        }
      }
    }
  }

  // Ground cover follows exposed banks and openings around the viewpoints.
  const shoreLength = shore.slice(1).reduce((lengths,point,i)=>{
    lengths.push(lengths.at(-1)+Math.hypot(point[0]-shore[i][0],point[1]-shore[i][1]));
    return lengths;
  },[0]);
  for (let i = 0; i < 5850; i++) {
    const onBank = i < 2500;
    const along = rng()*shoreLength.at(-1);
    const segment = shoreLength.findIndex(s=>s>along)-1;
    const [ax,az] = shore[segment], [bx,bz] = shore[segment+1];
    const at = (along-shoreLength[segment])/(shoreLength[segment+1]-shoreLength[segment]);
    const [cx,cz] = onBank ? [T.MathUtils.lerp(ax,bx,at),T.MathUtils.lerp(az,bz,at)] : clearings[i%clearings.length];
    const radius = meters(onBank ? 27 : 43);
    const x = cx + (rng()*2-1)*radius;
    const z = cz + (rng()*2-1)*radius;
    const y = heightAt(x,z);
    if (y < meters(.05) || waterAt(x,z)) continue;
    if (fits(x,z,geography.leifeng,32) || fits(x,z,geography.baochu,7)) continue;
    if (onBank && x > 15 && z < 23 && rng() < .66) continue;
    const edge = lineDistance(x,z,shore);
    const reeds = y < meters(1.2) && edge < meters(13) && rng() < .48;
    const texture = Math.sin(x*17+z*7)*.54 + Math.sin(z*19-x*12)*.46;
    if (!reeds && texture < -.34) continue;
    const stone = !reeds && rng() < .075 && !clearings.some(place => fits(x,z,place,3));
    if (stone) {
      add('stone',x,y,z,meters(.22+rng()*.70),1.15);
    } else {
      const kind = reeds ? 'reed' : 'grass';
      const height = meters(reeds ? .62+rng()*.97 : .15+rng()*(shore===coast ? .48 : .29));
      add(kind,x,y,z,height,reeds ? .86 : 1.14);
      const offsets = reeds ? 2 : Math.round(Math.max(0,texture)*3);
      for (let tuft = 0; tuft < offsets; tuft++) {
        const nx = x+meters((rng()-.5)*3.5), nz = z+meters((rng()-.5)*3);
        const h = heightAt(nx,nz);
        if (h > meters(.04) && !waterAt(nx,nz)) {
          add(kind,nx,h,nz,height*(.54+rng()*.46),reeds ? .8 : 1.04);
        }
      }
    }
  }

  const tiles = [...ground.values()];
  const lastView = new T.Vector3(Infinity,Infinity,Infinity);
  const lastProjection=new T.Matrix4();
  const projection=new T.Matrix4();
  const frustum=new T.Frustum();
  const envelope=new T.Box3();
  const obstacles=new Map();
  const obstacleTile=meters(5);
  let lastClear;
  function obstacleKeys(bounds) {
    const keys=[];
    for (let x=Math.floor(bounds.min.x/obstacleTile);x<=Math.floor(bounds.max.x/obstacleTile);x++) {
      for (let z=Math.floor(bounds.min.z/obstacleTile);z<=Math.floor(bounds.max.z/obstacleTile);z++) keys.push(x+','+z);
    }
    return keys;
  }
  function hasGroundObstacle(bounds,stonesOnly=false) {
    return obstacleKeys(bounds).some(key=>(obstacles.get(key)??[]).some(({box,kind})=>
      (!stonesOnly || kind==='stone') && box.intersectsBox(bounds)));
  }
  function fill(layer,clear,registerTrunk) {
    const {batch,levels,instances,kind}=layer;
    const local=kind==='stone' ? levels[0].boundingBox : inkBounds(kind);
    const isTree=kind==='pine' || kind==='broad' || isEzWoodland(kind);
    const crown=isTree ? inkCanopyBounds(kind) : undefined;
    layer.bounds?.makeEmpty();
    let count=0;
    for (const {x,y,z,height,width,angle,wash} of instances) {
      dummy.position.set(x,y,z);
      dummy.rotation.y=angle;
      dummy.scale.set(height*width,height,height*width);
      dummy.updateMatrix();
      envelope.copy(local).applyMatrix4(dummy.matrix).expandByScalar(meters(.055));
      const trunk=isTree ? trunkBounds(x,y,z,height) : envelope;
      if (clear && !clear(envelope,trunk,crown,dummy.matrix)) continue;
      if ((kind==='stone' || kind==='grass' || kind==='reed') && hasGroundObstacle(envelope,kind!=='stone')) continue;
      layer.bounds?.union(envelope);
      if (kind==='shrub' || kind==='stone') {
        const box=envelope.clone();
        for (const key of obstacleKeys(box)) {
          if (!obstacles.has(key)) obstacles.set(key,[]);
          obstacles.get(key).push({box,kind});
        }
      }
      batch.setMatrixAt(count,dummy.matrix);
      const woody=batch.userData.treeDetail!==undefined;
      const hue=woody ? Math.sin(angle*3.7)*.055 : 0;
      batch.setColorAt(count++,tint.setRGB(wash+hue,wash,wash-hue));
      if (registerTrunk && isTree) registerTrunk(trunk);
    }
    finishPlantBatch(batch,count,meters(1.8));
  }
  const passes=[[],[],[]];
  const distantPatches=new Map();
  for (const tile of tiles) {
    tile.layers = [];
    for (const [kind,instances] of tile.patches) {
      const levels = models[kind];
      const isGroundCover = kind==='grass' || kind==='reed';
      const batch = levels ? new T.InstancedMesh(levels.at(-1),kind==='stone' ? stoneMaterial : inkMaterial,instances.length)
        : createInkTree(kind,instances.length);
      const isTree = kind==='broad' || kind==='pine' || isEzWoodland(kind);
      root.add(batch);
      batch.userData.plantKind=kind;
      batch.userData.plantGround=!isTree;
      const layer={batch,levels,instances,kind,
        range:isGroundCover ? 4.2 : kind==='stone' ? 7 : kind==='shrub' ? 22 : 76};
      if (!levels) {
        const x=Math.floor(tile.tx/distantTileSpan), z=Math.floor(tile.tz/distantTileSpan);
        const key=`${kind}/${x}/${z}`;
        if (!distantPatches.has(key)) distantPatches.set(key,{kind,members:[],bounds:new T.Box3(),range:layer.range});
        layer.distant=distantPatches.get(key);
        layer.distant.members.push(layer);
        layer.bounds=new T.Box3();
      }
      passes[kind==='shrub' ? 0 : kind==='stone' ? 1 : 2].push(layer);
      tile.layers.push(layer);
    }
    tile.patches.clear();
  }

  const distant=[...distantPatches.values()];
  const matrix=new T.Matrix4();
  for (const patch of distant) {
    const capacity=patch.members.reduce((sum,{instances})=>sum+instances.length,0);
    const batch=createInkTree(patch.kind,capacity);
    // The source batches own placement checks. This render copy contains only accepted plants.
    delete batch.userData.plantKind;
    batch.castShadow=batch.children[0].castShadow=false;
    patch.batch=batch;
    root.add(batch);
  }

  function rebuild(clear,registerTrunk) {
    for (const pass of passes) for (const layer of pass) fill(layer,clear,registerTrunk);
    for (const patch of distant) {
      patch.bounds.makeEmpty();
      let count=0;
      for (const layer of patch.members) {
        patch.bounds.union(layer.bounds);
        for (let i=0;i<layer.batch.count;i++) {
          layer.batch.getMatrixAt(i,matrix);
          layer.batch.getColorAt(i,tint);
          patch.batch.setMatrixAt(count,matrix);
          patch.batch.setColorAt(count++,tint);
        }
      }
      finishPlantBatch(patch.batch,count,meters(1.8));
      patch.batch.visible=false;
    }
  }
  rebuild();
  return {
    root,
    hasGroundObstacle,
    setClearance(clear,registerTrunk) {
      if (clear===lastClear) return;
      lastClear=clear;
      obstacles.clear();
      rebuild(clear,registerTrunk);
      lastView.set(Infinity,Infinity,Infinity);
    },
    setSeason(theme) {
      setInkSeason(theme);
      stoneMaterial.color.setHex(theme==='snow'?0xa1a19a:0x8b8a74);
    },
    update(position,camera) {
      const moved=lastView.distanceToSquared(position)>=meters(5)**2;
      if (moved) {
        lastView.copy(position);
        for (const patch of distant) {
          const distance=patch.bounds.distanceToPoint(position);
          patch.useDistant=distance>meters(patch.useDistant ? 126 : 142);
          patch.inRange=distance<patch.range;
        }
        for (const tile of tiles) {
          for (const {batch,levels,kind,range,distant} of tile.layers) {
            if (distant?.useDistant) {
              batch.visible=false;
              continue;
            }
            const {center,radius} = batch.boundingSphere;
            const distance = Math.max(0,center.distanceTo(position)-radius);
            batch.visible = distance < range;
            if (!batch.visible) continue;
            if (!levels) {
              updateTreeLOD(batch,distance);
              const cast = distance < meters(76);
              if (batch.castShadow !== cast) batch.castShadow = batch.children[0].castShadow = cast;
            }
            else if (kind==='grass' || kind==='reed') updateInkLOD(batch,levels,distance,29,68);
          }
        }
      }
      projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
      if (!moved && lastProjection.equals(projection)) return;
      lastProjection.copy(projection);
      frustum.setFromProjectionMatrix(projection);
      for (const patch of distant) {
        patch.batch.visible=patch.useDistant && patch.inRange && frustum.intersectsBox(patch.bounds);
      }
    },
  };
}
