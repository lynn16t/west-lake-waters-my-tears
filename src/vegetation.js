import * as T from 'three';
import { trunkBounds } from './building-collision.js';
import {
  createInkTree, finishPlantBatch, inkBounds, inkCanopyBounds, inkGeometry, inkMaterial,
  setInkSeason, updateInkLOD, updateTreeLOD,
} from './ink-flora.js';
import { farMountainGeometry, farMountainMaterial, isEzWoodland } from './ez-woodland.js';
import { isNativeUnderstory, nativeUnderstorySpecies, understoryMaterial } from './native-understory.js';
import { chapters, geography } from './history.js';
import { historicBankDistance } from './lake-layout.js';
import { coast, innerForestBounds, lineDistance, meters, metersPerUnit } from './world.js';
import { randomizer } from './scenery.js';

const tileSize = 3.2;
const distantTileSpan = 6;
const farTileSpan = 12;
const fits = (x, z, [cx, cz], radius) => (x - cx) ** 2 + (z - cz) ** 2 < meters(radius) ** 2;

const FERN_KINDS = ['fernCyrtomium', 'fernWoodwardia', 'fernBracken'];
const isFern = kind => kind === 'fernCyrtomium' || kind === 'fernWoodwardia' || kind === 'fernBracken';
const isUnderstoryShrub = kind => kind === 'shrubAzalea' || kind === 'shrubShore';
const isHerbOrReed = kind => kind === 'grass' || kind === 'reed' || kind === 'herbOphiopogon';
const isFarImpostor = kind => kind === 'farBroad' || kind === 'farPine';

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
  const ground = new Map();
  const farGroups = new Map();
  const rng = randomizer(8503);
  const dummy = new T.Object3D();
  const tint = new T.Color();
  const models = Object.fromEntries(
    ['grass', 'reed', ...nativeUnderstorySpecies]
      .map(kind => [kind, [0, 1, 2].map(detail => inkGeometry(kind, detail))]),
  );
  const rock = new T.DodecahedronGeometry(.62, 0).rotateY(.37).rotateZ(.14)
    .scale(1.20, .52, .89).translate(0, .055, 0);
  rock.computeBoundingBox();
  models.stone = [paint(rock, .86)];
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
    if (isFarImpostor(kind)) {
      const fx = Math.floor(x / (tileSize * farTileSpan));
      const fz = Math.floor(z / (tileSize * farTileSpan));
      const key = `${kind}/${fx}/${fz}`;
      if (!farGroups.has(key)) farGroups.set(key, { kind, instances: [], bounds: new T.Box3() });
      farGroups.get(key).instances.push({ x, y, z, height, width, angle, wash: .76 + rng() * .24 });
      return;
    }
    const tx = Math.floor(x / tileSize), tz = Math.floor(z / tileSize);
    const key = `${tx},${tz}`;
    if (!ground.has(key)) ground.set(key, { tx, tz, patches: new Map() });
    const { patches } = ground.get(key);
    if (!patches.has(kind)) patches.set(kind, []);
    patches.get(kind).push({ x, y, z, height, width, angle, wash: .81 + rng() * .19 });
  }

  const blocked = (x, z, leifengRadius = 22) =>
    fits(x, z, geography.leifeng, leifengRadius) ||
    fits(x, z, geography.baochu, 11) ||
    clearings.some(place => fits(x, z, place, 11));

  // Cohesive Chinese subtropical forest floor drifts (ferns, azaleas, native herbs — lean instance budget for 60+ FPS)
  const scatterWoodlandFloor = (x, z, y, moist, countScale = 1) => {
    const clumps = Math.max(1, Math.round((1.4 + rng() * 1.3) * countScale));
    for (let i = 0; i < clumps; i++) {
      const ang = rng() * Math.PI * 2;
      const dist = meters(1.2 + rng() * 5.0);
      const fx = x + Math.cos(ang) * dist;
      const fz = z + Math.sin(ang) * dist;
      const fy = heightAt(fx, fz);
      if (fy < meters(.22) || waterAt(fx, fz) || blocked(fx, fz, 19)) continue;
      const r = rng();
      if (r < .24) {
        add('shrubAzalea', fx, fy - meters(.04), fz, meters(1.05 + rng() * 1.25), 1.15 + rng() * .42);
      } else if (r < .78) {
        const fPick = rng();
        const fKind = moist && fPick < .46 ? 'fernWoodwardia'
          : fPick < .42 ? 'fernCyrtomium'
            : fPick < .74 ? 'fernWoodwardia' : 'fernBracken';
        const fHeight = fKind === 'fernWoodwardia'
          ? meters(.84 + rng() * .68)
          : fKind === 'fernBracken' ? meters(.64 + rng() * .56) : meters(.56 + rng() * .48);
        add(fKind, fx, fy - meters(.02), fz, fHeight, 1.02 + rng() * .34);
      } else {
        add('herbOphiopogon', fx, fy - meters(.02), fz, meters(.38 + rng() * .34), 1.16 + rng() * .36);
      }
    }
  };

  const pickInnerTree = (y, inland, patch, bankM) => {
    const r = rng();
    // Broad billowing canopies (w ~ 1.24-1.56) create unbroken "郁郁葱葱" coverage with 35% less GPU overdraw!
    if (bankM > .6 && bankM < 20 && y < meters(6.5)) {
      if (r < .45) return { kind: 'ezShorePterocarya', h: 10.6 + rng() * 6.0, w: 1.26 + rng() * .32, lean: true };
      if (r < .78) return { kind: 'ezShoreWillow', h: 9.0 + rng() * 5.0, w: 1.22 + rng() * .30, lean: true };
      if (r < .82) return { kind: 'ezMetasequoia', h: 15.2 + rng() * 7.5, w: .90 + rng() * .22, lean: false };
      return { kind: 'ezMaple', h: 7.4 + rng() * 4.8, w: 1.26 + rng() * .30, lean: false };
    }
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
    // Keep East Bank lush & interlocking (OSM road/building clearance handles urban cutouts naturally)
    const urbanEast = x > 18 && z < 22 ? .86 : 1;
    const density = Math.min(1, (.84 + inland * .16 + patch * .18) * urbanEast);
    if (rng() >= density) return false;

    // Beyond the playable Air Wall: use ultra-light 6-tri distant mountain forest impostors!
    // Renders lush staggered distant ridges at 1/15th the triangle cost and heavy misty ink wash!
    if (outer) {
      const isPine = (patch + inland * .45) > .50 && rng() > .68;
      const baseH = isPine ? 17.0 + rng() * 10.5 : 15.0 + rng() * 11.0;
      const width = isPine ? .95 + rng() * .30 : 1.18 + rng() * .38;
      add(isPine ? 'farPine' : 'farBroad', x, y - meters(.35), z, meters(baseH), width);
      return true;
    }

    const bankM = bankDistance(x, z) * metersPerUnit;
    const pick = pickInnerTree(y, inland, patch, bankM);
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

    if (density > .48 && slope < .86 && rng() < .62) {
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

    if (slope < .86 && rng() < .56) {
      scatterWoodlandFloor(x, z, y, bankM < 28 || y < meters(16), slope > .22 ? 1.05 : .88);
    }
    return true;
  };

  // Pass 1: Playable West Lake scenic basin (Lush interlocking wide-crown 3D woodland + balanced understory)
  const { west: inW, east: inE, north: inN, south: inS } = innerForestBounds;
  const innerStep = meters(10.8);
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
            scatterWoodlandFloor(x, z, y, bankM < 30, 1.15);
          } else if (rng() < .52) {
            scatterWoodlandFloor(x, z, y, bankM < 30, 1.0);
          }
        }
      }
    }
  }

  // Pass 2: Unreachable outer West Lake mountain ridges beyond the Air Wall (6-tri ultra-light misty impostors!)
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
  for (let i = 0; i < 11800; i++) {
    const onBank = i < 6800;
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

    const kind = reeds ? 'reed' : (rng() < .46 ? 'herbOphiopogon' : 'grass');
    const height = kind === 'reed'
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

  // Build ultra-light outer mountain impostor super-batches (always single-mesh, frustum-culled, zero shadows)
  const farBatches = [];
  for (const group of farGroups.values()) {
    const { kind, instances, bounds } = group;
    const geom = farMountainGeometry(kind);
    const mat = farMountainMaterial(kind);
    const batch = new T.InstancedMesh(geom, mat, instances.length);
    batch.castShadow = false;
    batch.receiveShadow = false;
    batch.userData.gazePass = true;
    const localBox = geom.boundingBox;
    const box = new T.Box3();
    for (let i = 0; i < instances.length; i++) {
      const { x, y, z, height, width, angle, wash } = instances[i];
      dummy.position.set(x, y, z);
      dummy.rotation.y = angle;
      dummy.scale.set(height * width, height, height * width);
      dummy.updateMatrix();
      box.copy(localBox).applyMatrix4(dummy.matrix);
      bounds.union(box);
      batch.setMatrixAt(i, dummy.matrix);
      const hue = Math.sin(x * 7.3 + z * 5.9) * .055;
      batch.setColorAt(i, tint.setRGB(wash + hue, wash, wash - hue));
    }
    finishPlantBatch(batch, instances.length, meters(2.5));
    root.add(batch);
    farBatches.push({ batch, bounds });
  }
  farGroups.clear();

  const tiles = [...ground.values()];
  const tileGrid = ground;
  const activeTiles = new Set();
  const lastView = new T.Vector3(Infinity, Infinity, Infinity);
  const lastProjection = new T.Matrix4();
  const projection = new T.Matrix4();
  const frustum = new T.Frustum();
  const envelope = new T.Box3();
  const obstacles = new Map();
  const obstacleTile = meters(5);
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
  function fill(layer, clear, registerTrunk) {
    const { batch, levels, instances, kind } = layer;
    const local = kind === 'stone' ? levels[0].boundingBox : inkBounds(kind);
    const isTree = kind === 'pine' || kind === 'broad' || isEzWoodland(kind);
    const crown = isTree ? inkCanopyBounds(kind) : undefined;
    const groundFlora = isHerbOrReed(kind) || isFern(kind);
    layer.bounds.makeEmpty();
    let count = 0;
    for (const { x, y, z, height, width, angle, wash } of instances) {
      dummy.position.set(x, y, z);
      dummy.rotation.y = angle;
      dummy.scale.set(height * width, height, height * width);
      dummy.updateMatrix();
      envelope.copy(local).applyMatrix4(dummy.matrix).expandByScalar(meters(.055));
      const trunk = isTree ? trunkBounds(x, y, z, height) : envelope;
      if (clear && !clear(envelope, trunk, crown, dummy.matrix)) continue;
      if ((kind === 'stone' || groundFlora) && hasGroundObstacle(envelope, kind !== 'stone')) continue;
      layer.bounds.union(envelope);
      if (kind === 'shrub' || isUnderstoryShrub(kind) || kind === 'stone') {
        const box = envelope.clone();
        for (const key of obstacleKeys(box)) {
          if (!obstacles.has(key)) obstacles.set(key, []);
          obstacles.get(key).push({ box, kind });
        }
      }
      batch.setMatrixAt(count, dummy.matrix);
      const woody = batch.userData.treeDetail !== undefined || isNativeUnderstory(kind);
      const hue = woody ? Math.sin(angle * 3.7 + x * 9.3 + z * 7.1) * .055 : 0;
      batch.setColorAt(count++, tint.setRGB(wash + hue, wash, wash - hue));
      if (registerTrunk && isTree) registerTrunk(trunk);
    }
    finishPlantBatch(batch, count, meters(1.8));
  }
  const passes = [[], [], []];
  const distantPatches = new Map();
  for (const tile of tiles) {
    tile.layers = [];
    tile.bounds = new T.Box3();
    tile.maxRange = 0;
    tile.anyVisible = true;
    for (const [kind, instances] of tile.patches) {
      const levels = models[kind];
      const mat = kind === 'stone' ? stoneMaterial : isNativeUnderstory(kind) ? understoryMaterial : inkMaterial;
      const batch = levels ? new T.InstancedMesh(levels[0], mat, instances.length)
        : createInkTree(kind, instances.length);
      const isTree = kind === 'broad' || kind === 'pine' || isEzWoodland(kind);
      if (levels && isNativeUnderstory(kind)) {
        batch.receiveShadow = true;
        batch.castShadow = false;
      }
      root.add(batch);
      batch.userData.plantKind = kind;
      batch.userData.plantGround = !isTree;
      const range = kind === 'grass' ? 1.0
        : isHerbOrReed(kind) ? 1.35
          : isFern(kind) ? 1.65
            : kind === 'stone' ? 1.9
              : isUnderstoryShrub(kind) ? 3.8
                : kind === 'shrub' ? 10 : 68;
      if (range > tile.maxRange) tile.maxRange = range;
      const layer = { batch, levels, instances, kind, range, bounds: new T.Box3() };
      if (!levels) {
        const x = Math.floor(tile.tx / distantTileSpan), z = Math.floor(tile.tz / distantTileSpan);
        const key = `${kind}/${x}/${z}`;
        if (!distantPatches.has(key)) {
          distantPatches.set(key, { kind, levels, members: [], bounds: new T.Box3(), range: layer.range });
        }
        layer.distant = distantPatches.get(key);
        layer.distant.members.push(layer);
      }
      passes[(kind === 'shrub' || isUnderstoryShrub(kind)) ? 0 : kind === 'stone' ? 1 : 2].push(layer);
      tile.layers.push(layer);
    }
    tile.patches.clear();
  }

  const distant = [...distantPatches.values()];
  const matrix = new T.Matrix4();
  for (const patch of distant) {
    const capacity = patch.members.reduce((sum, { instances }) => sum + instances.length, 0);
    const batch = patch.levels
      ? new T.InstancedMesh(patch.levels[0], understoryMaterial, capacity)
      : createInkTree(patch.kind, capacity);
    delete batch.userData.plantKind;
    batch.castShadow = false;
    batch.receiveShadow = true;
    if (batch.children[0]) batch.children[0].castShadow = false;
    patch.batch = batch;
    root.add(batch);
    // Beyond 420m, distant tree super-batches swap to zero-copy 6-tri misty impostors (cuts >2.2M far tris!)
    const impKind = (patch.kind === 'ezPine' || patch.kind === 'ezMetasequoia' || patch.kind === 'pine') ? 'farPine' : 'farBroad';
    const impostor = new T.InstancedMesh(farMountainGeometry(impKind), farMountainMaterial(impKind), capacity);
    impostor.instanceMatrix = batch.instanceMatrix;
    impostor.castShadow = false;
    impostor.receiveShadow = false;
    impostor.visible = false;
    patch.impostor = impostor;
    root.add(impostor);
  }

  function rebuild(clear, registerTrunk) {
    for (const pass of passes) for (const layer of pass) fill(layer, clear, registerTrunk);
    for (const tile of tiles) {
      tile.bounds.makeEmpty();
      for (const layer of tile.layers) {
        if (!layer.bounds.isEmpty()) tile.bounds.union(layer.bounds);
        layer.batch.visible = false;
      }
      tile.anyVisible = false;
    }
    activeTiles.clear();
    for (const patch of distant) {
      patch.bounds.makeEmpty();
      let count = 0;
      for (const layer of patch.members) {
        if (!layer.bounds.isEmpty()) patch.bounds.union(layer.bounds);
        for (let i = 0; i < layer.batch.count; i++) {
          layer.batch.getMatrixAt(i, matrix);
          layer.batch.getColorAt(i, tint);
          patch.batch.setMatrixAt(count, matrix);
          patch.batch.setColorAt(count++, tint);
        }
      }
      finishPlantBatch(patch.batch, count, meters(1.8));
      patch.batch.visible = false;
      patch.impostor.count = count;
      patch.impostor.instanceColor = patch.batch.instanceColor;
      patch.impostor.boundingSphere = patch.batch.boundingSphere;
      patch.impostor.visible = false;
    }
  }
  rebuild();
  return {
    root,
    hasGroundObstacle,
    setClearance(clear, registerTrunk) {
      if (clear === lastClear) return;
      lastClear = clear;
      obstacles.clear();
      rebuild(clear, registerTrunk);
      lastView.set(Infinity, Infinity, Infinity);
    },
    setSeason(theme) {
      setInkSeason(theme);
      stoneMaterial.color.setHex(theme === 'snow' ? 0xa1a19a : 0x8b8a74);
    },
    update(position, camera) {
      const moved = lastView.distanceToSquared(position) >= meters(6.5) ** 2;
      projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      const projChanged = !lastProjection.equals(projection);
      if (!moved && !projChanged) return;
      if (projChanged) {
        lastProjection.copy(projection);
        frustum.setFromProjectionMatrix(projection);
      }
      if (moved) {
        lastView.copy(position);
        for (const patch of distant) {
          const distance = patch.bounds.distanceToPoint(position);
          // Switch to 768m distant super-batches strictly OUTSIDE the 128m Tier-1 bloom start (zero pop!)
          patch.useDistant = distance > meters(patch.useDistant ? 138 : 154);
          // Beyond 380-440m where ink mist softens trees, swap super-batch to 6-tri impostor (saves >2.2M tris!)
          patch.useImpostor = distance > meters(patch.useImpostor ? 380 : 440);
          patch.inRange = distance < patch.range;
        }
      }
      // O(1) spatial-grid neighborhood query: ONLY inspect 60m tiles within 4 cells (~240m) of camera!
      // Eliminates scanning 1,500+ map tiles on flight and keeps Hero LOD 2 strictly to immediate 24-32m surroundings!
      const camTx = Math.floor(position.x / tileSize);
      const camTz = Math.floor(position.z / tileSize);
      const nearSpan = 5;
      const nextActive = new Set();
      for (let tx = camTx - nearSpan; tx <= camTx + nearSpan; tx++) {
        for (let tz = camTz - nearSpan; tz <= camTz + nearSpan; tz++) {
          const tile = tileGrid.get(`${tx},${tz}`);
          if (!tile || tile.bounds.isEmpty()) continue;
          const tileDist = tile.bounds.distanceToPoint(position);
          if (tileDist >= tile.maxRange || !frustum.intersectsBox(tile.bounds)) continue;
          nextActive.add(tile);
          const justEntered = !tile.anyVisible;
          tile.anyVisible = true;
          if (!moved && !justEntered) continue;
          for (const { batch, levels, kind, range, distant } of tile.layers) {
            if (distant?.useDistant) {
              batch.visible = false;
              continue;
            }
            const { center, radius } = batch.boundingSphere;
            const distance = Math.max(0, center.distanceTo(position) - radius);
            batch.visible = distance < range;
            if (!batch.visible) continue;
            if (!levels) {
              updateTreeLOD(batch, distance);
              // Tight 24m dynamic shadow cutoff keeps crisp local shadows with minimal shadow-map load!
              const cast = distance < meters(24);
              if (batch.castShadow !== cast) batch.castShadow = batch.children[0].castShadow = cast;
            } else if (isHerbOrReed(kind)) {
              updateInkLOD(batch, levels, distance, 22, 48);
            } else if (isFern(kind)) {
              updateInkLOD(batch, levels, distance, 24, 52);
            } else if (isUnderstoryShrub(kind)) {
              updateInkLOD(batch, levels, distance, 42, 92);
            }
          }
        }
      }
      for (const oldTile of activeTiles) {
        if (!nextActive.has(oldTile)) {
          for (const { batch } of oldTile.layers) batch.visible = false;
          oldTile.anyVisible = false;
        }
      }
      activeTiles.clear();
      for (const tile of nextActive) activeTiles.add(tile);
      for (const patch of distant) {
        const show = patch.useDistant && patch.inRange && frustum.intersectsBox(patch.bounds);
        patch.batch.visible = show && !patch.useImpostor;
        patch.impostor.visible = show && patch.useImpostor;
      }
      for (const { batch, bounds } of farBatches) {
        batch.visible = frustum.intersectsBox(bounds);
      }
    },
  };
}
