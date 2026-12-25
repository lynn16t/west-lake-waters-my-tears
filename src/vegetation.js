import { huagangLinks, gushanSouthWalk } from './modern-plans.js';
import * as T from 'three';
import { distantPlantGeometry } from './distant-plants.js';
import { trunkBounds } from './building-collision.js';
import {
  createInkTree, finishPlantBatch, inkBounds, inkCanopyBounds, inkGeometry, inkMaterial,
  setInkSeason, updateTreeLOD,
} from './ink-flora.js';
import { ezCanopyBounds, isEzWoodland, showSpecimen, treeSeason, variantCount } from './ez-woodland.js';
import { isUnderstoryShrub, isNativeUnderstory, nativeUnderstorySpecies, understoryMaterial } from './native-understory.js';
import { chapters, geography } from './history.js';
import { closedRing, historicBankDistance, modernBankDistance } from './lake-layout.js';
import { towerSite, tenScenes, poolsStele } from './modern-sites.js';
import { bridgeCenters, modernPaths, modernWater, xiaoyingShore } from './modern-survey.js';
import { roadAlignment } from './roads.js';
import { coast, innerForestBounds, lineDistance, meters, metersPerUnit, widths } from './world.js';
import { randomizer } from './scenery.js';

const tileSize = meters(64);
const fits = (x, z, [cx, cz], radius) => (x - cx) ** 2 + (z - cz) ** 2 < meters(radius) ** 2;

const FERN_KINDS = ['fernCyrtomium', 'fernWoodwardia', 'fernBracken'];
const onGushan = (x,z) => ((x+11.5)/8.75)**2 + ((z+22.7)/5.65)**2 < 1;

function paint(geometry, shade, variation = .14) {
  const positions = geometry.attributes.position;
  const colors = new Float32Array(positions.count * 3);
  for (let i = 0; i < positions.count; i++) {
    const [x, y, z] = [positions.getX(i), positions.getY(i), positions.getZ(i)];
    const value = shade + variation * (.55 * (y - .3) + .45 * Math.sin(x * 24 + z * 28));
    colors.set([value, value, value], i * 3);
  }
  geometry.setAttribute('color', new T.BufferAttribute(colors, 3));
  return geometry;
}

export function vegetation(
  heightAt,
  {
    shore = coast,
    waterAt = (x, z) => historicBankDistance(x, z) < 0,
    bankDistance = historicBankDistance,
  } = {},
) {
  const root = new T.Group();
  let season='summer';
  const layers = new Map();
  const rng = randomizer(8503);
  const dummy = new T.Object3D();
  const tint = new T.Color();
  const models = Object.fromEntries(
    ['grass', 'reed', ...nativeUnderstorySpecies]
      .map(kind => [kind, inkGeometry(kind)]),
  );
  const rock = new T.DodecahedronGeometry(.62, 0).rotateY(.37).rotateZ(.14)
    .scale(1.20, .52, .89).translate(0, .055, 0);
  rock.computeBoundingBox();
  models.stone = paint(rock, .86);
  const stoneMaterial = new T.MeshLambertMaterial({ color: 0x8b8a74, vertexColors: true });
  const clearings = chapters.map(({ position: [x, , z] }) => [x, z]);

  // Outward normal toward nearest open lake water via -grad(bankDistance)
  const gradEps = meters(3.5);
  const waterAngle = (x, z) => {
    const gx = bankDistance(x + gradEps, z) - bankDistance(x - gradEps, z);
    const gz = bankDistance(x, z + gradEps) - bankDistance(x, z - gradEps);
    if (gx * gx + gz * gz < 1e-10) return rng() * Math.PI * 2;
    return Math.atan2(-gx, -gz);
  };

  function add(kind, x, y, z, height, width = 1, angle = rng() * Math.PI * 2) {
    // Keep a specimen's variant independent of view, batch visibility and clearance order.
    if (bankDistance===modernBankDistance && x> -19 && x< -3 && z> -28.5 && z< -18 &&
        (kind==='ezMetasequoia' || kind==='ezMaple')) {
      kind=kind==='ezMaple'?'ezOsmanthus':'ezCamphor';
      height=Math.min(height,meters(kind==='ezCamphor'?11:6));
    }
    const tree = isEzWoodland(kind);
    const glb = tree || kind === 'reed' || kind === 'shrubAzalea' || kind === 'shrubShore';
    const variant = glb ? 1 + Math.abs(Math.floor(371*x+913*z)) % variantCount(kind) : 1;
    const key = kind + '/' + variant;
    if (!layers.has(key)) layers.set(key, {kind,variant,tree,glb,instances:[]});
    const plant={x,y,z,height,width,angle,wash:.81+rng()*.19};
    layers.get(key).instances.push(plant);
    return plant;
  }

  const blocked = (x, z, leifengRadius = 22) =>
    fits(x, z, geography.leifeng, leifengRadius) ||
    fits(x, z, geography.baochu, 11) ||
    clearings.some(place => fits(x, z, place, 11));

  // Mix a woody anchor with smaller companions at the edge of its shade.
  function scatterWoodlandFloor(x,z,moist,scale=1) {
    const island=onGushan(x,z);
    const n=Math.round((1.85+rng()*1.65)*scale*(island ? 1.42 : 1));
    const phase=rng()*Math.PI*2;
    const bamboo=moist && rng()<(island ? .34 : .095);
    for (let i=0;i<n;i++) {
      const a=phase+(bamboo ? .68 : 2.4)*i+rng()*.65;
      const d=meters(1.3+rng()*4.2);
      const fx=x+Math.sin(a)*d, fz=z+Math.cos(a)*d;
      const y=heightAt(fx,fz);
      if (y<meters(.16) || waterAt(fx,fz) || blocked(fx,fz,19)) continue;
      const r=rng();
      if (bamboo && i<2) {
        add('shrubBamboo',fx,y-meters(.065),fz,meters(1.7+rng()*2.1),.74+rng()*.52);
      } else if (r<.24) {
        add('shrubAzalea',fx,y-meters(.04),fz,meters(.68+rng()*1.65),.92+rng()*.66);
      } else if (r<.65) {
        const kind=moist ? (rng()<.64 ? 'fernWoodwardia' : 'fernCyrtomium')
          : (rng()<.65 ? 'fernBracken' : 'fernCyrtomium');
        const h=kind==='fernWoodwardia' ? .79+rng()*.71 : .45+rng()*.58;
        add(kind,fx,y-meters(.02),fz,meters(h),.91+rng()*.52);
      } else {
        const hosta=moist && rng()<.63;
        add(hosta ? 'herbHosta' : 'herbOphiopogon',fx,y-meters(.02),fz,
          meters((hosta ? .36 : .24)+rng()*.39),.92+rng()*.56);
      }
    }
  }

  const pickInnerTree = (y, patch, bankM, island) => {
    const r = rng();
    if (bankM > .6 && bankM < 20 && y < meters(6.5)) {
      if (r < .45) return { kind: 'ezShorePterocarya', h: 10.6 + rng() * 6.0, w: 1.26 + rng() * .32, lean: true };
      if (r < .78) return { kind: 'ezShoreWillow', h: 9.0 + rng() * 5.0, w: 1.22 + rng() * .30, lean: true };
      if (r < .82) return { kind: 'ezMetasequoia', h: 15.2 + rng() * 7.5, w: .90 + rng() * .22, lean: false };
      return { kind: 'ezMaple', h: 7.4 + rng() * 4.8, w: 1.26 + rng() * .30, lean: false };
    }
    if (island && r < .13) return {kind:'ezBamboo',h:4.7+rng()*3.7,w:.88+rng()*.32};
    if (r>.95) return {kind:'ezGinkgo',h:9.8+rng()*5.8,w:1.01+rng()*.32};
    if (y > meters(17)) {
      if (r < .10 || (patch > .46 && r < .15)) return { kind: 'ezPine', h: 14.5 + rng() * 8.0, w: .88 + rng() * .24, lean: false };
      if (r < .62) return { kind: 'ezCamphor', h: 12.6 + rng() * 8.4, w: 1.24 + rng() * .36, lean: false };
      if (r < .85) return { kind: 'ezMaple', h: 7.8 + rng() * 5.6, w: 1.24 + rng() * .30, lean: false };
      return { kind: 'ezOsmanthus', h: 5.0 + rng() * 3.8, w: 1.24 + rng() * .30, lean: false };
    }
    if (r < .035) return { kind: 'ezMetasequoia', h: 15.8 + rng() * 7.8, w: .88 + rng() * .22, lean: false };
    if (r < .065 && patch > .22) return { kind: 'ezPine', h: 14.0 + rng() * 7.2, w: .88 + rng() * .24, lean: false };
    if (r < .50) return { kind: 'ezCamphor', h: 12.4 + rng() * 8.6, w: 1.24 + rng() * .36, lean: false };
    if (r < .75) return { kind: 'ezMaple', h: 7.8 + rng() * 5.8, w: 1.26 + rng() * .30, lean: false };
    if (r < .82) return { kind: 'ezAsh', h: 10.8 + rng() * 6.4, w: 1.22 + rng() * .30, lean: false };
    return { kind: 'ezOsmanthus', h: 5.0 + rng() * 3.8, w: 1.24 + rng() * .30, lean: false };
  };

  const tryAddTree = (x, z, outer = false) => {
    const y = heightAt(x, z);
    if (y < meters(outer ? 2.2 : .42) || waterAt(x, z)) return false;
    if (!outer && blocked(x, z, 22)) return false;
    const slope = Math.max(Math.abs(heightAt(x + meters(10), z) - y), Math.abs(heightAt(x, z + meters(10)) - y)) / meters(10);
    if (slope >= .98) return false;
    const inland = T.MathUtils.smoothstep(y, meters(3.5), meters(42));
    const patch = Math.sin(x * .65 + z * .3) * .42 + Math.cos(z * .65 - x * .28) * .33 + Math.sin(x * 1.5 + z * 1.28) * .25;
    const bankM = bankDistance(x, z) * metersPerUnit;
    const island = onGushan(x,z);
    const edge = bankM<26 && y<meters(7);
    const lowland = 1 - T.MathUtils.smoothstep(y,meters(6),meters(34));
    const density = Math.min(1,.90 + inland*.10 + patch*.14 + (edge || island ? .19 : 0));
    if (rng() >= density) return false;

    if (outer) {
      const pine = patch + inland*.45 > .5 && rng() > .68;
      const kind = pine ? 'ezPine' : rng()<.72 ? 'ezCamphor' : 'ezAsh';
      add(kind,x,y-meters(.35),z,meters((pine ? 17 : 15)+rng()*11),
        (pine ? .95 : 1.18) + rng()*.36);
      return true;
    }

    const pick = pickInnerTree(y,patch,bankM,island);
    const lakeYaw = pick.lean ? waterAngle(x, z) + (rng() - .5) * .42 : rng() * Math.PI * 2;
    add(pick.kind, x, y - meters(.26), z, meters(pick.h), pick.w, lakeYaw);

    if (bankM > .4 && bankM < 18 && y < meters(5.2) && rng() < .86) {
      const yaw = waterAngle(x, z);
      const count = rng() < .52 ? 2 : 1;
      for (let s = 0; s < count; s++) {
        const sideAng = yaw + (s === 0 ? (rng() - .5) * .7 : (rng() < .5 ? 1.15 : -1.15));
        const dist = meters(1.3 + rng() * 2.4);
        const sx = x + Math.sin(sideAng) * dist;
        const sz = z + Math.cos(sideAng) * dist;
        const sy = heightAt(sx, sz);
        if (sy > meters(.16) && !waterAt(sx, sz)) {
          add('shrubShore', sx, sy - meters(.05), sz, meters(1.15 + rng() * 1.15), 1.18 + rng() * .42, yaw + (rng() - .5) * .45);
        }
      }
    }

    if (slope < .86 && rng() < (edge || island ? .91 : .62+.16*lowland)) {
      const ang = rng() * Math.PI * 2;
      const dist = meters(4.4 + rng() * 4.0);
      const cx = x + Math.cos(ang) * dist, cz = z + Math.sin(ang) * dist;
      const cy = heightAt(cx, cz);
      if (cy >= meters(.42) && !waterAt(cx, cz) && !blocked(cx, cz, 23)) {
        const cBankM = bankDistance(cx, cz) * metersPerUnit;
        let cKind, cH, cW, cYaw;
        if (cBankM > .5 && cBankM < 17 && cy < meters(5.8)) {
          cKind = rng() < .54 ? 'ezShoreWillow' : 'ezShorePterocarya';
          cH = 8.0 + rng() * 5.0;
          cW = 1.22 + rng() * .30;
          cYaw = waterAngle(cx, cz) + (rng() - .5) * .42;
        } else if (pick.h >= 12.5) {
          const low = rng() < .52;
          cKind = low ? 'ezOsmanthus' : 'ezMaple';
          cH = low ? 4.6 + rng() * 3.6 : 7.4 + rng() * 5.2;
          cW = 1.24 + rng() * .32;
          cYaw = rng() * Math.PI * 2;
        } else {
          const r2 = rng();
          cKind = r2 < .06 ? (cy > meters(14) ? 'ezPine' : 'ezMetasequoia')
            : r2 < .66 ? 'ezCamphor'
              : r2 < .86 ? 'ezMaple' : 'ezAsh';
          cH = cKind === 'ezMetasequoia' ? 15.5 + rng() * 7.5
            : cKind === 'ezPine' ? 14.0 + rng() * 7.0
              : cKind === 'ezMaple' ? 7.8 + rng() * 5.2
                : cKind === 'ezAsh' ? 10.8 + rng() * 6.0 : 13.0 + rng() * 7.8;
          cW = cKind === 'ezCamphor' ? 1.24 + rng() * .34
            : (cKind === 'ezPine' || cKind === 'ezMetasequoia') ? .88 + rng() * .22 : 1.24 + rng() * .30;
          cYaw = rng() * Math.PI * 2;
        }
        add(cKind, cx, cy - meters(.24), cz, meters(cH), cW, cYaw);
      }
    }

    if (slope < .86 && rng() < (edge || island ? .97 : .70)) {
      scatterWoodlandFloor(x, z, bankM < 28 || y < meters(16), edge ? 1.62 : 1);
    }
    return true;
  };

  // A jittered grid makes gaps less likely on flat ground.
  const { west: inW, east: inE, north: inN, south: inS } = innerForestBounds;
  const innerStep = meters(10.05);
  for (let a = inW; a < inE; a += innerStep) {
    for (let b = inN; b < inS; b += innerStep) {
      const x = a + rng() * innerStep, z = b + rng() * innerStep;
      if (!tryAddTree(x, z, false)) {
        const y = heightAt(x, z);
        if (y >= meters(.75) && !waterAt(x, z) && !blocked(x, z, 20)) {
          const bankM = bankDistance(x, z) * metersPerUnit;
          if (bankM < 16 && y < meters(4.5) && rng() < .56) {
            const yaw = waterAngle(x, z) + (rng() - .5) * .45;
            add('shrubShore', x, y - meters(.04), z, meters(1.1 + rng() * 1.15), 1.2 + rng() * .35, yaw);
          } else if (rng() < .42) {
            add('shrubAzalea', x, y - meters(.04), z, meters(1.0 + rng() * 1.35), 1.15 + rng() * .35);
            scatterWoodlandFloor(x, z, bankM < 30, 1.15);
          } else if (rng() < .52) {
            scatterWoodlandFloor(x, z, bankM < 30, 1.0);
          }
        }
      }
    }
  }

  // A second, independently jittered pass follows every bank, including islands.
  // Herbaceous edges are allowed where a larger tree would hit paving.
  const infill=meters(8.8);
  for (let a=inW;a<inE;a+=infill) for (let b=inN;b<inS;b+=infill) {
    const x=a+rng()*infill,z=b+rng()*infill;
    const y=heightAt(x,z);
    if (y<meters(.32)) continue;
    const bank=bankDistance(x,z)*metersPerUnit;
    if (bank<.35 || !(onGushan(x,z) || (bank<26 && y<meters(7)))) continue;
    tryAddTree(x,z);
    if (bank<8 && y<meters(2.1) && !blocked(x,z)) {
      const angle=waterAngle(x,z);
      for (let i=0;i<4;i++) {
        const along=meters((rng()-.5)*4.8);
        const px=x+Math.cos(angle)*along, pz=z-Math.sin(angle)*along;
        const py=heightAt(px,pz);
        if (py<meters(.05) || waterAt(px,pz)) continue;
        const iris=i===0 || rng()<.4;
        add(iris?'herbIris':'reed',px,py-meters(.03),pz,
          meters(iris ? .52+rng()*.56 : .85+rng()*.85),.76+rng()*.46);
      }
    }
  }

  // The wooded ridges use the same pine and broadleaf specimens as the basin.
  const outerStep = meters(15.5);
  for (let a = -83; a < 50; a += outerStep) {
    for (let b = -79; b < 77; b += outerStep) {
      const x = a + rng() * outerStep, z = b + rng() * outerStep;
      if (x >= inW && x < inE && z >= inN && z < inS) continue;
      tryAddTree(x, z, true);
    }
  }

  // Pass 3: Lush lakeside & hillside groundcover within playable basin
  const shoreLength = shore.slice(1).reduce((lengths, point, i) => {
    lengths.push(lengths.at(-1) + Math.hypot(point[0] - shore[i][0], point[1] - shore[i][1]));
    return lengths;
  }, [0]);
  for (let i = 0; i < 14800; i++) {
    const onBank = i < 9600;
    const along = rng() * shoreLength.at(-1);
    const segment = shoreLength.findIndex(s => s > along) - 1;
    const [ax, az] = shore[segment], [bx, bz] = shore[segment + 1];
    const at = (along - shoreLength[segment]) / (shoreLength[segment + 1] - shoreLength[segment]);
    const [cx, cz] = onBank ? [T.MathUtils.lerp(ax, bx, at), T.MathUtils.lerp(az, bz, at)] : clearings[i % clearings.length];
    const radius = meters(onBank ? 24 : 46);
    const x = cx + (rng() * 2 - 1) * radius;
    const z = cz + (rng() * 2 - 1) * radius;
    const y = heightAt(x, z);
    if (y < meters(.05) || waterAt(x, z)) continue;
    if (fits(x, z, geography.leifeng, 26) || fits(x, z, geography.baochu, 7)) continue;
    if (onBank && x > 15 && z < 23 && rng() < .12) continue;
    const edge = lineDistance(x, z, shore);
    const bankM = bankDistance(x, z) * metersPerUnit;
    const reeds = y < meters(1.25) && (edge < meters(12) || bankM < 9) && rng() < .34;
    const texture = Math.sin(x * 17 + z * 7) * .54 + Math.sin(z * 19 - x * 12) * .46;
    if (!reeds && texture < -.55) continue;

    const stone = !reeds && rng() < .042 && !clearings.some(place => fits(x, z, place, 3));
    if (stone) {
      add('stone', x, y, z, meters(.22 + rng() * .68), 1.15);
      continue;
    }

    if (onBank && !reeds && bankM > .25 && bankM < 11 && y < meters(3.6) && rng() < .14) {
      const yaw = waterAngle(x, z) + (rng() - .5) * .5;
      add('shrubShore', x, y - meters(.04), z, meters(.88 + rng() * 1.05), 1.15 + rng() * .40, yaw);
      continue;
    }

    if (!reeds && (y > meters(1.4) || (bankM > 4 && bankM < 22)) && rng() < .26) {
      const fKind = y > meters(4.5)
        ? FERN_KINDS[Math.floor(rng() * 3)]
        : rng() < .58 ? 'fernWoodwardia' : 'fernCyrtomium';
      const fHeight = meters(fKind === 'fernWoodwardia' ? .76 + rng() * .66 : .52 + rng() * .50);
      add(fKind, x, y - meters(.02), z, fHeight, .95 + rng() * .32);
      const companions = 1 + Math.floor(rng() * 2);
      for (let t = 0; t < companions; t++) {
        const nx = x + meters((rng() - .5) * 2.8), nz = z + meters((rng() - .5) * 2.8);
        const ny = heightAt(nx, nz);
        if (ny > meters(.12) && !waterAt(nx, nz)) {
          add(fKind, nx, ny - meters(.02), nz, fHeight * (.66 + rng() * .42), .9 + rng() * .3);
        }
      }
      continue;
    }

    const kind = reeds ? (rng()<.31 ? 'herbIris' : 'reed') : (rng() < .46 ? 'herbOphiopogon' : 'grass');
    const height = kind === 'herbIris' ? meters(.48+rng()*.54) : kind === 'reed'
      ? meters(.68 + rng() * 1.02)
      : kind === 'herbOphiopogon'
        ? meters(.30 + rng() * .36)
        : meters(.20 + rng() * (shore === coast ? .52 : .34));
    const widthScale = kind === 'reed' ? .88 : kind === 'herbOphiopogon' ? 1.12 : 1.20;
    add(kind, x, y - meters(.02), z, height, widthScale);
    const offsets = reeds ? 2 : 1 + Math.round(Math.max(0, texture + .35) * 2.2);
    for (let tuft = 0; tuft < offsets; tuft++) {
      const nx = x + meters((rng() - .5) * 3.0), nz = z + meters((rng() - .5) * 2.8);
      const h = heightAt(nx, nz);
      if (h > meters(.04) && !waterAt(nx, nz)) {
        add(kind, nx, h - meters(.02), nz, height * (.60 + rng() * .44), widthScale * (.92 + rng() * .16));
      }
    }
  }
  // Append after the basin passes so their random sequence and planting stay intact.
  if (bankDistance===modernBankDistance) {
    const su=roadAlignment(modernPaths.su,widths.su);
    const length=su.getLength();
    const bridges=bridgeCenters.slice(0,6);
    function patch(x,z,kind,h,w,yaw) {
      const y=heightAt(x,z);
      if (y<meters(.16) || bankDistance(x,z)<meters(.85) || blocked(x,z)) return;
      // The specimen is fixed before clearance. Check its swept crown on narrow
      // banks instead of reserving the union of all variants and the fallback.
      add(kind,x,y-meters(.15),z,meters(h),w,yaw).useVariantBounds=true;
      for (let j=0;j<3;j++) {
        const a=rng()*Math.PI*2, r=meters(1.1+rng()*2.3);
        const px=x+Math.cos(a)*r,pz=z+Math.sin(a)*r,py=heightAt(px,pz);
        if (py<meters(.12) || bankDistance(px,pz)<meters(.45)) continue;
        add(j===0?'shrubShore':'fernWoodwardia',px,py-meters(.04),pz,
          meters((j===0?1.05:.55)+rng()*.48),.94+rng()*.25);
      }
    }

    // Offset the rows by half a spacing and leave each bridge approach open.
    for (const side of [-1,1]) {
      for (let s=meters(side<0?20:25);s<length-meters(20);s+=meters(7+rng()*4)) {
        const at=su.getPointAt(s/length),dir=su.getTangentAt(s/length);
        if (bridges.some(p=>fits(at.x,at.z,p,30))) continue;
        const offset=side*meters(10.6+rng()*2.3);
        const x=at.x-dir.z*offset,z=at.z+dir.x*offset;
        const yaw=Math.atan2(-dir.z*side,dir.x*side)+(rng()-.5)*.3;
        const pick=rng();
        const kind=pick<.4?'ezShoreWillow':pick<.68?'ezShorePterocarya':pick<.86?'ezCamphor':'ezMetasequoia';
        patch(x,z,kind,kind==='ezMetasequoia'?11+rng()*3:7.6+rng()*2.8,.78+rng()*.16,yaw);
      }
    }

    // The outer ring already has two rows. Fill the inner banks and cross paths.
    const island=new T.Box2().setFromPoints(xiaoyingShore.map(([x,z])=>new T.Vector2(x,z)));
    const edge=closedRing(xiaoyingShore);
    const moon=tenScenes.find(site=>site.id==='pools').position;
    const step=meters(6.4);
    for (let a=island.min.x;a<island.max.x;a+=step) for (let b=island.min.y;b<island.max.y;b+=step) {
      const x=a+rng()*step,z=b+rng()*step;
      if (bankDistance(x,z)<meters(.85) || lineDistance(x,z,edge)<meters(5)) continue;
      if (fits(x,z,poolsStele,10) || fits(x,z,moon,13)) continue;
      const pick=rng();
      const kind=pick<.24?'ezShoreWillow':pick<.49?'ezCamphor':pick<.72?'ezMaple':
        pick<.89?'ezOsmanthus':'ezMetasequoia';
      const h=kind==='ezMetasequoia'?12:kind==='ezOsmanthus'?5:8;
      patch(x,z,kind,h*(.86+rng()*.42),.79+rng()*.25,waterAngle(x,z));
    }

    // Extra canopy between the northwest landing and west walk. The narrow
    // strip beside the outer lake takes smaller willows than the inland grove.
    const spacing=meters(4.5);
    for (let a=-7.1;a<-3.1;a+=spacing) for (let b=7.32;b<10.31;b+=spacing) {
      const x=a+spacing*rng(),z=b+spacing*rng();
      const bank=bankDistance(x,z);
      if (bank<meters(1.2) || z>10.25-(x+4.9)*.82) continue;
      const shoreTree=bank<meters(5);
      const pick=rng();
      const kind=shoreTree ? (pick<.62?'ezShoreWillow':'ezShorePterocarya')
        : pick<.48?'ezCamphor':pick<.68?'ezMaple':pick<.86?'ezOsmanthus':'ezMetasequoia';
      const h=kind==='ezMetasequoia'?13:kind==='ezOsmanthus'?6:shoreTree?8:10;
      patch(x,z,kind,h*(.84+rng()*.32),.8+rng()*.18,waterAngle(x,z));
    }

    // Small crowns and shrubs fit the strip between the Gushan road and water.
    const edgeWalk=roadAlignment(gushanSouthWalk,meters(5.2));
    for(let run=meters(7);run<edgeWalk.getLength();run+=meters(5.3)) {
      const t=run/edgeWalk.getLength(),a=edgeWalk.getPointAt(t),dir=edgeWalk.getTangentAt(t);
      if (a.x> -6.9 || Math.abs(a.x+12.18)<.17 || Math.abs(a.x+11.02)<.2) continue;
      const offset=meters(5.35+rng()*.7);
      const x=a.x-dir.z*offset,z=a.z+dir.x*offset;
      if (bankDistance(x,z)<meters(.65)) continue;
      patch(x,z,rng()<.42?'ezShoreWillow':'ezOsmanthus',5.6+rng()*1.75,.54,waterAngle(x,z));
    }

    // Short clusters follow the surveyed waterline. Check the rendered ground
    // height as well as the survey to avoid plants floating above sloped banks.
    for (const ring of modernWater.flat()) {
      let along=meters(rng()*12);
      for (let i=0;i<ring.length;i++) {
        const [x,z]=ring[i], [nx,nz]=ring[(i+1)%ring.length];
        const span=Math.hypot(nx-x,nz-z);
        if (!span) continue;
        const tx=(nx-x)/span,tz=(nz-z)/span;
        for (;along<span;along+=meters(6+rng()*14)) {
          const cx=x+along*tx,cz=z+along*tz;
          if (blocked(cx,cz) || fits(cx,cz,poolsStele,9) || fits(cx,cz,moon,11)) continue;
          const side=bankDistance(cx-tz*meters(1),cz+tx*meters(1))>0?1:-1;
          // Interpolated terrain can meet the lake several metres away from
          // the survey. Find the actual contact before placing each cluster.
          const dx=-tz*side,dz=tx*side;
          const level=d=>heightAt(cx+dx*d,cz+dz*d)-meters(.04);
          let lo=-meters(5),hi=meters(5);
          if (level(lo)>0 || level(hi)<0) continue;
          for (let k=0;k<6;k++) {
            const mid=(lo+hi)*.5;
            if (level(mid)<0) lo=mid; else hi=mid;
          }
          const rocky=rng()<.48;
          for (let j=0;j<9;j++) {
            const d=meters((rng()-.5)*5.5), inset=hi+meters(rng()*1.65-.48);
            const px=cx+tx*d+dx*inset, pz=cz+tz*d+dz*inset;
            const y=heightAt(px,pz);
            if (y<meters(-.10) || y>meters(.48)) continue;
            if (rocky && j<6) {
              const size=meters(.37+rng()*.68);
              add('stone',px,y-size*.12,pz,size,1.15+rng()*.55);
            } else {
              const iris=j%3===0;
              add(iris?'herbIris':'reed',px,y-meters(.05),pz,
                meters((iris ? .44 : .76)+rng()*.55),.8+rng()*.33);
            }
          }
        }
        along-=span;
      }
    }

    // Stagger the crowns on both sides of the path and around the retaining wall.
    // Leave the south stair and the view of the tower clear.
    const groveRng=randomizer(977);
    function canopy(dx,dz,inX,inZ,outer) {
      const x=towerSite[0]+meters(dx),z=towerSite[1]+meters(dz);
      if (bankDistance(x,z)<meters(1.5)) return;
      const perimeter=!outer && dz<41 && Math.max(Math.abs(dx),Math.abs(dz))<40;
      const height=(perimeter?18:outer?10:13)+groveRng()*5;
      const kind=groveRng()<.64?'ezCamphor':'ezAsh';
      const tree=add(kind,x,heightAt(x,z)-meters(.21),z,meters(height),.82+groveRng()*.22);
      tree.useVariantBounds=true;
      const tilt=(perimeter ? .31 : outer ? .07 : .15)+groveRng()*.12;
      tree.tilt=[inZ*tilt,-inX*tilt];
      if (groveRng()<.76) {
        const px=x+meters(groveRng()*3-1.5),pz=z+meters(groveRng()*3-1.5);
        add('shrubAzalea',px,heightAt(px,pz)-meters(.08),pz,meters(1.3+groveRng()*1.6),1.25);
      }
    }
    for (let side=0;side<4;side++) {
      const a=side*Math.PI/2,c=Math.cos(a),s=Math.sin(a);
      for (let row=0;row<3;row++) for (let u=-38;u<39;u+=2.45+groveRng()*2.5) {
        if (!side && Math.abs(u)<13.5) continue;
        const d=36.9+row*4.1+groveRng()*2.7;
        canopy(c*u+s*d,c*d-s*u,-s,-c,row>0);
      }
    }
    for (const side of [-1,1]) for (let row=0;row<3;row++) {
      for (let d=46;d<182;d+=2.8+groveRng()*2.6) {
        const edge=d>75 && d<103 ? 10 : d>127 && d<151 ? 8 : 4.5;
        const opening=d<65 ? 5*(65-d)/19 : 0;
        const x=side*(edge+4.5+opening+row*4.4+groveRng()*2.4);
        canopy(x,d,-side,0,row>0);
      }
    }
    // Underplant the strips between the stairs and the larger canopy trees.
    // Keep the corners of the two rest platforms and the handrails free.
    for (const side of [-1,1]) for (const [lo,hi] of [[46,76],[102,128],[150,181]]) {
      for (let d=lo;d<hi;d+=3.1+groveRng()*1.9) {
        const x=towerSite[0]+meters(side*(6.45+groveRng()*1.35)),z=towerSite[1]+meters(d);
        const sapling=add(groveRng()<.55?'ezOsmanthus':'ezCamphor',x,heightAt(x,z)-meters(.13),z,
          meters(5.5+groveRng()*3.5),.67+groveRng()*.16);
        sapling.useVariantBounds=true;
        sapling.tilt=[0,-side*.09];
      }
      for (let d=lo;d<hi;d+=1.15+groveRng()*1.45) {
        const x=towerSite[0]+meters(side*(5.25+groveRng()*1.5)),z=towerSite[1]+meters(d);
        add('shrubAzalea',x,heightAt(x,z)-meters(.07),z,meters(.85+groveRng()*1.05),.95);
      }
    }
    // A mixed grove replaces the former pavilion and its levelled footprint.
    for (let i=0;i<22;i++) canopy(46+groveRng()*14,5+groveRng()*23,-1,0,true);
    for (const path of huagangLinks) for (let i=1;i<path.length;i++) {
      const [x,z]=path[i-1],dx=path[i][0]-x,dz=path[i][1]-z;
      const length=Math.hypot(dx,dz);
      const count=Math.ceil(length/meters(8));
      for (const side of [-1,1]) for (let k=0;k<count;k++) {
        const t=(k+.25+groveRng()*.5)/count;
        const offset=side*meters(4.8+groveRng()*2.8)/length;
        patch(x+dx*t-dz*offset,z+dz*t+dx*offset,groveRng()<.68?'ezCamphor':'ezAsh',
          10+groveRng()*4,.82,Math.atan2(dz*side,-dx*side));
      }
    }
  }
  const frustum = new T.Frustum();
  const envelope = new T.Box3();
  const obstacles = new Map();
  const obstacleTile = meters(5);
  const stems = new Map();
  // Only reserve trunks after clearing buildings and paths. Crowns can overlap.
  function reserveStem(x,z,radius) {
    const x0=Math.floor((x-radius)/obstacleTile), x1=Math.floor((x+radius)/obstacleTile);
    const z0=Math.floor((z-radius)/obstacleTile), z1=Math.floor((z+radius)/obstacleTile);
    const cells=[];
    for (let a=x0;a<=x1;a++) for (let b=z0;b<=z1;b++) {
      const key=a+','+b;
      let bucket=stems.get(key);
      if (!bucket) stems.set(key,bucket=[]);
      for (const other of bucket) {
        if ((x-other.x)**2+(z-other.z)**2<(radius+other.radius)**2) return false;
      }
      cells.push(bucket);
    }
    const stem={x,z,radius};
    for (const cell of cells) cell.push(stem);
    return true;
  }
  let lastClear;
  function obstacleKeys(bounds) {
    const keys = [];
    for (let x = Math.floor(bounds.min.x / obstacleTile); x <= Math.floor(bounds.max.x / obstacleTile); x++) {
      for (let z = Math.floor(bounds.min.z / obstacleTile); z <= Math.floor(bounds.max.z / obstacleTile); z++) keys.push(x + ',' + z);
    }
    return keys;
  }
  function hasGroundObstacle(bounds, stonesOnly = false) {
    return obstacleKeys(bounds).some(key => (obstacles.get(key) ?? []).some(({ box, kind }) =>
      (!stonesOnly || kind === 'stone') && box.intersectsBox(bounds)));
  }

  const tiles=new Map();
  const passes=[[],[],[]];
  // Stage only placement indices until the entire view is ready. The current
  // instance matrices stay untouched during a multi-frame visibility pass.
  const queues=[];
  function makeBatch(layer,capacity,cast) {
    const {kind,variant,tree,glb}=layer;
    const material=kind==='stone' ? stoneMaterial : isNativeUnderstory(kind) ? understoryMaterial : inkMaterial;
    const batch=tree ? createInkTree(kind,capacity) : new T.InstancedMesh(models[kind],material,capacity);
    batch.userData.variant=variant;
    batch.userData.plantKind=kind;
    batch.userData.plantGround=!tree;
    batch.instanceColor=new T.InstancedBufferAttribute(new Float32Array(3*capacity),3);
    if (tree) batch.children[0].instanceColor=batch.instanceColor;
    batch.instanceMatrix.setUsage(T.DynamicDrawUsage);
    batch.instanceColor.setUsage(T.DynamicDrawUsage);
    if (tree) updateTreeLOD(batch,0);
    else if (glb) showSpecimen(batch,kind,true,inkBounds(kind));
    batch.traverse(mesh=>{
      mesh.receiveShadow=true;
      mesh.castShadow=cast;
      mesh.frustumCulled=false; // The 64 m tile index supplies visible instances.
    });
    batch.count=0;
    batch.visible=false;
    batch.queue={batch,layer,indices:new Uint32Array(capacity),count:0};
    queues.push(batch.queue);
    root.add(batch);
    return batch;
  }
  for (const layer of layers.values()) {
    const {kind,instances,tree}=layer;
    const capacity=instances.length;
    layer.evergreen=['ezPine','ezCamphor','ezOsmanthus','ezBamboo'].includes(kind);
    layer.batch=makeBatch(layer,capacity,false);
    // The placement, collision and audio indexes retain the original mesh.
    // Only the render pass partitions its instances by distance.
    if ((tree || (layer.glb && isUnderstoryShrub(kind))) && layer.batch.userData.specimen) {
      const far=layer.far=makeBatch(layer,capacity,false);
      far.geometry=distantPlantGeometry(far.geometry,false);
      const crown=far.children[0];
      crown.geometry=distantPlantGeometry(crown.geometry,true);
    }
    // Forest canopy shadows are projected in world space from the canopy field + sun vector,
    // not toggled by player camera distance.
    layer.matrices=new Float32Array(16*capacity);
    layer.colors=new Float32Array(3*capacity);
    passes[isUnderstoryShrub(kind) ? 0 : kind==='stone' ? 1 : 2].push(layer);
  }

  const matrix=new T.Matrix4();
  const stored=new Float32Array(16);
  function fill(layer,clear,registerTrunk) {
    const {kind,instances,batch,tree}=layer;
    const local=kind==='stone'?rock.boundingBox:inkBounds(kind);
    const crown=tree?inkCanopyBounds(kind):undefined;
    let count=0;
    for (const plant of instances) {
      const {x,y,z,height,width,angle,wash}=plant;
      const bands=plant.useVariantBounds ? ezCanopyBounds(kind,layer.variant) : crown;
      const onAscent=tree && bankDistance===modernBankDistance && z>towerSite[1]+meters(42) &&
        z<towerSite[1]+meters(189) && Math.abs(x-towerSite[0])<meters(23);
      // Leave the central sightline open even above head height. Where a full
      // crown clips the balustrade, try a narrower, more upright specimen.
      let accepted=false,trunk;
      for (let attempt=0;attempt<(plant.tilt || onAscent ? 4 : 1);attempt++) {
        const spread=1-attempt*.16,lean=1-attempt*.32;
        dummy.position.set(x,y,z);
        dummy.rotation.set((plant.tilt?.[0]??0)*lean,angle,(plant.tilt?.[1]??0)*lean,'ZXY');
        dummy.scale.set(height*width*spread,height,height*width*spread);
        dummy.updateMatrix();
        dummy.matrix.toArray(stored);
        matrix.fromArray(stored);
        dummy.position.setFromMatrixPosition(matrix);
        envelope.copy(local).applyMatrix4(matrix).expandByPoint(dummy.position).expandByScalar(meters(.055));
        if (onAscent && bands.some(band=>{
          const bounds=band.clone().applyMatrix4(matrix);
          return bounds.min.x<towerSite[0]+meters(4.5) && bounds.max.x>towerSite[0]-meters(4.5);
        })) continue;
        trunk=tree ? trunkBounds(stored[12],stored[13],stored[14],stored[5]) : envelope;
        if (clear && !clear(envelope,trunk,bands,matrix)) continue;
        accepted=true;
        break;
      }
      if (!accepted) continue;
      if (tree && !reserveStem(x,z,Math.max(meters(.84),height*width*.057))) continue;
      if (!tree && !isUnderstoryShrub(kind) && hasGroundObstacle(envelope,kind!=='stone')) continue;
      if (isUnderstoryShrub(kind) || kind==='stone') {
        const box=envelope.clone();
        for (const key of obstacleKeys(box)) {
          if (!obstacles.has(key)) obstacles.set(key,[]);
          obstacles.get(key).push({box,kind});
        }
      }
      const key=Math.floor(x/tileSize)+','+Math.floor(z/tileSize);
      if (!tiles.has(key)) tiles.set(key,{bounds:new T.Box3(),trees:[],floor:[],distance:0});
      const tile=tiles.get(key);
      tile.bounds.union(envelope);
      // A fixed rank staggers transitions and keeps stationary foliage stable.
      const hash=Math.sin(x*127.1+z*311.7)*43758.5453;
      plant.rank=hash-Math.floor(hash);
      if (!tree) {
        const pixels=isUnderstoryShrub(kind) ? 5.5 : 6;
        const rank=(wash-.81)/.19;
        plant.limit=height/(pixels*(1+1.8*rank));
        tile.maxLimit=Math.max(tile.maxLimit??0,plant.limit);
      }
      plant.layer=layer;
      plant.index=count;
      (tree ? tile.trees : tile.floor).push(plant);
      layer.matrices.set(stored,count*16);
      const hue=Math.sin(angle*3.7+x*9.3+z*7.1)*.055;
      tint.setRGB(wash+hue,wash,wash-hue).toArray(layer.colors,count*3);
      count++;
      if (tree && registerTrunk) registerTrunk(trunk);
    }
    // Expose the complete placement set for the chapter's sound and collision indexes.
    batch.instanceMatrix.array.set(layer.matrices);
    batch.instanceColor.array.set(layer.colors);
    finishPlantBatch(batch,count,meters(1.8));
    batch.visible=false;
    if (layer.far) {layer.far.visible=false;layer.far.count=0;}
  }

  const projection=new T.Matrix4(),lastEye=new T.Vector3(),lastRotation=new T.Quaternion();
  let lastAspect=0,lastFov=0,travelMargin=0;
  let lastHeight=0;
  function rebuild(clear,registerTrunk,garden) {
    obstacles.clear();
    tiles.clear();
    garden?.traverseVisible(tree=>{
      if (tree.userData.treeDetail===undefined) return;
      const count=tree.isInstancedMesh ? tree.count : 1;
      for (let i=0;i<count;i++) {
        if (tree.isInstancedMesh) {
          tree.getMatrixAt(i,matrix);
          matrix.premultiply(tree.matrixWorld);
        } else matrix.copy(tree.matrixWorld);
        const m=matrix.elements;
        reserveStem(m[12],m[14],Math.max(meters(.84),Math.hypot(m[0],m[2])*.057));
      }
    });
    for (const pass of passes) for (const layer of pass) fill(layer,clear,registerTrunk);
    stems.clear();
    lastHeight=0;
  }

  function distanceBatch(p,d) {
    if (!p.layer.far) return p.layer.batch;
    const limit=meters((p.layer.tree ? 150 : 110)+p.rank*(p.layer.tree ? 80 : 35));
    if (d>limit+meters(6)) p.distant=true;
    else if (d<limit-meters(6)) p.distant=false;
    return p.distant ? p.layer.far : p.layer.batch;
  }
  function submit(plant,batch) {
    const q=batch.queue;
    q.indices[q.count++]=plant.index;
  }
  function upload({batch,layer,indices,count}) {
    batch.count=count;
    const m=batch.instanceMatrix.array,c=batch.instanceColor.array;
    for (let dest=0;dest<count;dest++) {
      const index=indices[dest];
      for (let j=0;j<16;j++) m[dest*16+j]=layer.matrices[index*16+j];
      for (let j=0;j<3;j++) c[dest*3+j]=layer.colors[index*3+j];
    }
    batch.visible=batch.count>0;
    if (batch.children.length) batch.children[0].count=batch.count;
    if (!batch.visible) return;
    for (const attr of [batch.instanceMatrix,batch.instanceColor]) {
      attr.clearUpdateRanges();
      attr.addUpdateRange(0,batch.count*attr.itemSize);
      attr.needsUpdate=true;
    }
  }
  // Approximate occlusion by overlapping tree crowns in azimuth/elevation space.
  // Keep three layers through gaps in the foliage. Exposed ridges stay visible at any distance.
  const bins=2048, units=bins/(2*Math.PI);
  const front=new Float32Array(bins),middle=new Float32Array(bins),back=new Float32Array(bins);
  const visibleTiles=[];
  const sphere=new T.Sphere();
  function drawTile(tile,eye,focal) {
    for (const p of tile.trees) {
      const dx=p.x-eye.x,dz=p.z-eye.z,dy=p.y-eye.y;
      const horizontal=Math.sqrt(dx*dx+dz*dz);
      const d=Math.sqrt(horizontal*horizontal+dy*dy);
      // Keep the ridge silhouette. Reduce only distant trees behind two canopy layers.
      const radius=p.height*p.width*.54;
      sphere.center.set(p.x,p.y+.5*p.height,p.z);
      sphere.radius=radius+p.height*.46;
      if (!frustum.intersectsSphere(sphere)) continue;
      if (horizontal>meters(96)) {
        const bin=Math.floor(Math.atan2(dz,dx)*units+bins);
        const top=(dy+p.height*1.04)/horizontal;
        const span=Math.ceil(radius*units/horizontal);
        const horizon=horizontal>meters(470) && p.height*focal<d*20 ? middle : back;
        if (horizontal>meters(185) && top<horizon[bin%bins] && top<horizon[(bin-span)%bins] && top<horizon[(bin+span)%bins]) continue;
        const crest=(dy+p.height*.82)/horizontal;
        const r=Math.floor(span*.54);
        if (season!=='winter' || p.layer.evergreen) {
          for (let j=bin-r;j<=bin+r;j++) {
            const i=j%bins;
            if (crest<=back[i]) continue;
            back[i]=Math.min(middle[i],crest);
            middle[i]=Math.max(middle[i],Math.min(crest,front[i]));
            front[i]=Math.max(front[i],crest);
          }
        }
      }
      submit(p,distanceBatch(p,d));
    }
    // Thin subpixel stems by a fixed per-plant rank. Do not change their geometry.
    if (!tile.maxLimit || tile.distance>Math.min(meters(900),tile.maxLimit*focal)) return;
    for (const p of tile.floor) {
      const dx=p.x-eye.x,dz=p.z-eye.z,dy=p.y-eye.y;
      const d2=dx*dx+dy*dy+dz*dz;
      if (d2>p.limit*p.limit*focal*focal) continue;
      sphere.center.set(p.x,p.y+p.height*.5,p.z);
      sphere.radius=p.height*p.width*1.45;
      if (frustum.intersectsSphere(sphere)) submit(p,distanceBatch(p,Math.sqrt(d2)));
    }
  }
  let cursor=-1;
  const presentedEye=new T.Vector3(),presentedRotation=new T.Quaternion();
  function advance(focal,immediate) {
    const deadline=immediate ? Infinity : performance.now()+3.8;
    while (cursor<visibleTiles.length) {
      drawTile(visibleTiles[cursor++],lastEye,focal);
      if (!immediate && cursor%16===0 && performance.now()>=deadline) return;
    }
    for (const queue of queues) upload(queue);
    presentedEye.copy(lastEye);
    presentedRotation.copy(lastRotation);
    cursor=-1;
  }
  rebuild();
  return {
    root,
    hasGroundObstacle,
    setClearance(clear,registerTrunk,garden) {
      if (clear===lastClear) return;
      lastClear=clear;
      rebuild(clear,registerTrunk,garden);
    },
    setSeason(theme) {
      season=treeSeason(theme);
      lastHeight=0;
      setInkSeason(theme);
      stoneMaterial.color.setHex(theme==='snow'?0xa1a19a:0x8b8a74);
    },
    update(position,camera,bufferHeight=900) {
      // Cache visibility, not the image. Trees still move and project at the
      // current camera pose. Include the entire swept view up to the next rebuild.
      const lens=camera.projectionMatrix.elements;
      const focal=bufferHeight*.5*lens[5];
      const sameLens=bufferHeight===lastHeight && lastAspect===lens[0] && lastFov===lens[5];
      const within=(eye,rotation,scale)=>eye.distanceToSquared(position)<(travelMargin*scale)**2 &&
        rotation.angleTo(camera.quaternion)<.047*scale;
      const immediate=!sameLens || !within(presentedEye,presentedRotation,1);
      if (sameLens && cursor>=0 && within(lastEye,lastRotation,1)) {
        advance(focal,immediate);
        return;
      }
      if (sameLens && cursor<0 && within(lastEye,lastRotation,.56)) return;
      lastHeight=bufferHeight;
      lastEye.copy(position);
      lastRotation.copy(camera.quaternion);
      lastAspect=lens[0];
      lastFov=lens[5];
      travelMargin=meters(5.6+14*T.MathUtils.smoothstep(position.y,meters(42),meters(108)));
      projection.copy(camera.projectionMatrix);
      projection.elements[0]*=.92;
      projection.elements[5]*=.89;
      projection.multiply(camera.matrixWorldInverse);
      frustum.setFromProjectionMatrix(projection);
      for (const plane of frustum.planes) plane.constant+=travelMargin;
      visibleTiles.length=0;
      for (const tile of tiles.values()) {
        tile.distance=tile.bounds.distanceToPoint(position);
        if (frustum.intersectsBox(tile.bounds)) visibleTiles.push(tile);
      }
      visibleTiles.sort((a,b)=>a.distance-b.distance);
      front.fill(-Infinity);middle.fill(-Infinity);back.fill(-Infinity);
      for (const queue of queues) queue.count=0;
      cursor=0;
      advance(focal,immediate);
    },
  };
}
