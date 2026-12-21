import { meters, metersPerUnit, lineDistance } from './world.js';
import { modernCompounds, offsetPoint } from './modern-plans.js';
import { modernSites, shoreLandings } from './modern-sites.js';
import { historicBankDistance, modernBankDistance } from './lake-layout.js';
import { suSixBridges } from './su-campaign-data.js';

const wenlan = modernCompounds.wenlan.point;
const jixian = modernSites.find(site => site.id === 'jixian').position;
const north = [-26.85, -24.35];
const hill = [-11.02, -21.75];
const pier = shoreLandings.jixian;
const gate = wenlan(0, 31.5);
const shelterPrompt = '到亭子下避雨';
export const distanceM = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) * metersPerUnit;
export const along = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

// The campaign stores the comparison camera high over the lake. Anchor the
// walk on the modern causeway unless a ground-level farewell was saved.
const bridge = suSixBridges.find(item => item.name === '压堤桥').pos;
export function willowLocation(spot) {
  const saved = spot && [spot.x, spot.z];
  return saved && distanceM(saved, bridge) < 30 && (spot.y ?? 0) < meters(10)
    ? saved : offsetPoint(bridge, .245, 1.8, 24);
}

// Approach polylines run from the public path to the entrance. Join only
// across continuous dry ground, never from the water to a nearby roof.
function approachPath(player, path, bank) {
  let best = Infinity;
  let remaining = 0;
  for (let i = path.length - 1; i > 0; i--) {
    const a = path[i - 1];
    const b = path[i];
    const length = distanceM(a, b);
    const t = (distanceM(player, a) ** 2 + length ** 2 - distanceM(player, b) ** 2) / (2 * length ** 2);
    const join = along(a, b, Math.min(1, Math.max(0, t)));
    const gap = distanceM(player, join);
    const cost = gap + distanceM(join, b) + remaining;
    if (gap <= 42 && cost < best) {
      const steps = Math.max(1, Math.ceil(gap / 1.5));
      let clear = true;
      for (let k = 0; k <= steps; k++) {
        if (bank(...along(player, join, k / steps)) < 0) {
          clear = false;
          break;
        }
      }
      if (clear) best = cost;
    }
    remaining += length;
  }
  return best;
}

function site(id, name, region, pos, entryPos, roofRadiusM, options = {}) {
  return {
    id, name, region, pos, entryPos, roofRadiusM,
    visibleWorlds: ['W4'], open: true, verified: true, safeCapacity: 4,
    ...options,
  };
}

const hillEntry = offsetPoint(hill, .15, 0, 2.65);
const galleryEntry = wenlan(-12.6, 6);
const northEntry = offsetPoint(north, 0, 0, 3);
const gardenWalk = [gate, wenlan(0, 21), wenlan(-5, 14), wenlan(-9.2, 6), galleryEntry];
const landing = along(jixian, pier, 3.65 / distanceM(jixian, pier));

// "verified" describes the playable footprint in this version of the model.
export const SHELTER_SPOTS = [
  site('BLD-GS-001', '西湖天下景亭', '孤山', hill, hillEntry, 1.98, {
    angle: .15,
    pathWalkDistFn: p => approachPath(p, [[-11, -19.6], [-11, -21.4], hillEntry], modernBankDistance),
  }),
  site('BLD-GS-002', '文澜阁西南游廊', '孤山', wenlan(-14.5, 6), galleryEntry, 1.04, {
    pavilion: false,
    angle: .25 + Math.PI / 2,
    halfLengthM: 4.65,
    pathWalkDistFn(p) {
      // Outside the courtyard the only public connection is the south gate.
      const inside = Math.abs(p[0] - wenlan(0, 0)[0]) < meters(48)
        && Math.abs(p[1] - wenlan(0, 0)[1]) < meters(49);
      if (inside) return approachPath(p, gardenWalk, modernBankDistance);
      return approachPath(p, [[-9.3, -19.3], gate], modernBankDistance)
        + approachPath(gate, gardenWalk, modernBankDistance);
    },
  }),
  site('BLD-GS-CLOSED', '文澜阁藏书楼', '孤山', wenlan(0, -29.2), wenlan(0, -23), 4, {
    open: false,
  }),
  site('BLD-SU-001', '北岸堤口歇雨亭', '苏堤北端', north, northEntry, 2.1, {
    visibleWorlds: ['W1', 'W2', 'W3'],
    pathWalkDistFn: p => approachPath(p, [[-27.8, -24], [-26.4, -23.65], northEntry], historicBankDistance),
  }),
  site('BLD-HB-001', '集贤亭', '湖滨', jixian, landing, 1.9, {
    pathWalkDistFn(p) {
      if (lineDistance(...p, [pier, landing]) <= meters(1.18)) return distanceM(p, landing);
      return approachPath(p, [[35.8, -19], pier], modernBankDistance) + distanceM(pier, landing);
    },
  }),
  site('BLD-GS-PENDING', '四照亭', '孤山', [-9.25, -24.45], [-9.25, -24.38], 2, {
    verified: false,
  }),
];

export function qualified(spot, worldStage, occupied = {}) {
  return spot.visibleWorlds.includes(worldStage) && spot.open === true && spot.verified === true
    && spot.entryPos?.length === 2 && spot.entryPos.every(Number.isFinite)
    && spot.safeCapacity > (occupied[spot.id] ?? spot.occupied ?? 0);
}

export function insideRoof(spot, pos) {
  if (!spot.halfLengthM) return distanceM(pos, spot.pos) <= spot.roofRadiusM;
  const dx = (pos[0] - spot.pos[0]) * metersPerUnit;
  const dz = (pos[1] - spot.pos[1]) * metersPerUnit;
  const c = Math.cos(spot.angle);
  const s = Math.sin(spot.angle);
  return Math.abs(dx * c - dz * s) <= spot.halfLengthM && Math.abs(dx * s + dz * c) <= spot.roofRadiusM;
}

export function isUnderQualifiedShelter(spot, sample) {
  return qualified(spot, sample.worldStage, sample.occupied) && insideRoof(spot, sample.pos)
    && sample.covered === true && sample.clearanceM <= 2.25 && sample.clearanceM >= .8;
}

export function selectShelterRecommendation(sample, spots = SHELTER_SPOTS, tracking = {}) {
  const { pos, worldStage, occupied, now, manualId } = sample;
  const options = [];
  for (const spot of spots) {
    // A covered gallery still counts when entered, but the guide promises a pavilion.
    if (spot.pavilion === false || !qualified(spot, worldStage, occupied) || distanceM(pos, spot.pos) > 150) continue;
    const approach = spot.pathWalkDistFn ? spot.pathWalkDistFn(pos) : distanceM(pos, spot.entryPos);
    const walkM = approach + distanceM(spot.entryPos, spot.pos);
    if (Number.isFinite(walkM) && approach >= 0 && walkM <= 300) {
      // The HUD reads name. Retain real building names only on the source spots and in notes.
      options.push({
        ...spot, walkM, kind: 'temp_event', name: shelterPrompt, prompt: shelterPrompt,
        sceneBucket: worldStage === 'W4' ? 'modern_full' : 'song_sushi', replayDykeIntro: false,
      });
    }
  }
  options.sort((a, b) => a.walkM - b.walkM || b.roofRadiusM - a.roofRadiusM || a.id.localeCompare(b.id));
  const manual = options.find(item => item.id === manualId);
  const old = options.find(item => item.id === tracking.id);
  let next = manual ?? options[0] ?? null;
  if (!manual && old && old.id !== next.id && old.walkM - next.walkM >= 15) {
    if (tracking.pending !== next.id) {
      tracking.pending = next.id;
      tracking.since = now;
    }
    if (now - tracking.since < 3) return old;
  } else if (!manual && old) {
    next = old;
  }
  tracking.pending = null;
  tracking.id = next?.id;
  return next;
}
