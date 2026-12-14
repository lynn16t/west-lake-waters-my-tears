import { chapters, geography } from './history.js';
import { closedRing, historicBankDistance, historicShore } from './lake-layout.js';
import { modernPaths } from './modern-survey.js';
import { baochuSite, lakePavilion, towerSite } from './modern-sites.js';

export const lakeAreaKm2 = 6.38;
const islandArea = Math.PI * [geography.gushan, geography.center, geography.xiaoying, geography.yuan]
  .reduce((sum, [, , rx, rz]) => sum + rx * rz, 0);
const outlineArea = Math.abs(geography.lake.reduce((sum, [x, z], i) => {
  const [nextX, nextZ] = geography.lake[(i + 1) % geography.lake.length];
  return sum + x * nextZ - nextX * z;
}, 0)) / 2;
export const metersPerUnit = Math.sqrt(lakeAreaKm2 * 1e6 / (outlineArea - islandArea));
export const meters = distance => distance / metersPerUnit;
export const arrivalRadius = meters(14);
export const leaveRadius = meters(42);
export const widths = { bai: meters(10), baiModern: meters(16.5), su: meters(17.5), yang: meters(9) };
export const deckHeight = meters(.96);
export const suDeckHeight = meters(.4);
// Historical causeway alignment runs north to south.
export const historicSuBridgeFractions = [.13, .27, .39, .56, .703, .86];
export const structureMeters = {
  duan: { length: 24.0, width: 8.8, span: 12.2 },
  jindai: { length: 22.0, width: 8.4, span: 11.4 },
  xiling: { length: 48.0, width: 8.4, span: 18.0 },
  suBridges: [
    { length: 27.6, width: 8.4, span: 12.4 }, { length: 22.4, width: 8.4, span: 9.0 },
    { length: 26.4, width: 8.4, span: 11.4 }, { length: 21.6, width: 8.4, span: 8.6 },
    { length: 27.6, width: 8.4, span: 12.4 }, { length: 25.2, width: 8.4, span: 10.6 },
  ],
  modernLeifeng: { height: 71.68, baseWidth: 60, bodyWidth: 28 },
  historicLeifeng: { baseWidth: 43, bodyWidth: 25 },
  modernBaochu: { height: 45.3, spire: 10.3, bodyWidth: 3.26 / Math.tan(Math.PI / 8) },
};

export function suConstruction(seconds) {
  const ease = (start,end) => {
    const t = Math.max(0,Math.min(1,(seconds-start)/(end-start)));
    return t*t*(3-2*t);
  };
  return { earth:ease(5,17.4), bridges:ease(9,19.2) };
}
// Playable West Lake scenic basin Air Wall: encloses all Ten Scenes, gardens, Baochu, Jingci,
// Hongchun Bridge (Twin Peaks viewpoint) and historical chapters while keeping outer mountain rings unreachable.
export const flightBounds = { west: -58, east: 46, north: -53, south: 46 };
// Inner 3D woodland extends ~200m (5 units) BEYOND the Air Wall on every side so players
// standing right against the boundary always see real grounded 3D trees, never close impostor cards.
export const innerForestBounds = { west: -63, east: 51, north: -58, south: 51 };
export const flightCeiling = meters(850);
export const flightClearance = meters(1.68);
export const isAtFlightBoundary = (x, z, margin = 0.12) =>
  x <= flightBounds.west + margin || x >= flightBounds.east - margin ||
  z <= flightBounds.north + margin || z >= flightBounds.south - margin;
export const compassNames = ['北', '西北', '西', '西南', '南', '东南', '东', '东北'];
export const regions = [
  { title: '湖滨东岸', ids: ['wells'] },
  { title: '白沙堤', ids: ['spring'] },
  { title: '孤山', ids: ['plum'] },
  { title: '苏堤水域', ids: ['causeway'] },
  { title: '西里湖', ids: ['survey'] },
  { title: '外西湖', ids: ['snow'] },
  { title: '夕照山', ids: ['relic', 'rubble', 'today'] },
].map(region => ({ ...region, chapters: region.ids.map(id => chapters.find(chapter => chapter.id === id)) }));

export const distanceTo = (x, z, chapter) => Math.hypot(x - chapter.position[0], z - chapter.position[2]);
export const headingTo = (x, z, targetX, targetZ) => Math.atan2(x - targetX, z - targetZ);
export const wrapHeading = angle => Math.atan2(Math.sin(angle), Math.cos(angle));
export const compassName = angle => compassNames[(Math.round(wrapHeading(angle) * 4 / Math.PI) + 8) % 8];

export function gazeScore(torso, head, feet, aspect, range, sticky = false) {
  const height = Math.abs(head.y - feet.y);
  const centerWidth = Math.max(.045, height * .27) * (sticky ? 1.30 : 1);
  const horizontal = Math.abs(torso.x * aspect) / centerWidth;
  const vertical = Math.abs(torso.y) / (Math.max(.052,height*.42) * (sticky ? 1.26 : 1));
  const error = Math.hypot(horizontal,vertical);
  return error <= 1 ? error + range * .008 : Infinity;
}

export function approachPosition(chapter, distance = meters(8.1)) {
  const [x, , z] = chapter.position;
  const [viewX, , viewZ] = chapter.view;
  const scale = distance / Math.hypot(viewX - x, viewZ - z);
  return [x + (viewX - x) * scale, z + (viewZ - z) * scale];
}

export function clampFlight(x, y, z, floor) {
  x = Math.max(flightBounds.west, Math.min(flightBounds.east, x));
  z = Math.max(flightBounds.north, Math.min(flightBounds.south, z));
  return [x, Math.max(floor(x,z) + flightClearance, Math.min(flightCeiling, y)), z];
}

export function inspectionPoint(chapter, aim, floor, clear) {
  const [px, , pz] = chapter.position;
  const [vx, , vz] = chapter.view;
  const direction = Math.atan2(vx - px, vz - pz);
  for (const stand of [9, 12, 16]) {
    for (const offset of [0, .46, -.46, .93, -.93, 1.57, -1.57, Math.PI]) {
      const angle = direction + offset;
      const x = aim.x + Math.sin(angle) * meters(stand);
      const z = aim.z + Math.cos(angle) * meters(stand);
      const eye = Math.max(aim.y + meters(.42), floor(x,z) + meters(1.72));
      for (const lift of [0, 2.9, 6.4]) {
        const view = clampFlight(x, eye + meters(lift), z, floor);
        if (clear(view, aim)) return view;
      }
    }
  }
  return clampFlight(aim.x, aim.y + meters(21), aim.z + meters(1.7), floor);
}

export function nearbyStory(x, z, blocked = new Set(), preferred = null) {
  if (preferred) return distanceTo(x, z, preferred) <= arrivalRadius ? preferred : null;
  let found = null;
  let nearest = arrivalRadius;
  for (const chapter of chapters) {
    if (blocked.has(chapter.id)) continue;
    const distance = distanceTo(x, z, chapter);
    if (distance < nearest) {
      nearest = distance;
      found = chapter;
    }
  }
  return found;
}

export function lineDistance(x, z, path, fraction = 1) {
  let best = Infinity;
  if (fraction !== 1) path = pathPrefix(path,fraction);
  for (let index = 0; index < path.length-1; index++) {
    const [ax, az] = path[index];
    const [bx, bz] = path[index + 1];
    const dx = bx - ax;
    const dz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    best = Math.min(best, (x - ax - t * dx) ** 2 + (z - az - t * dz) ** 2);
  }
  return Math.sqrt(best);
}

export function pathPrefix(path,fraction) {
  if (fraction >= 1) return path;
  if (fraction <= 0) return [];
  const lengths = path.slice(1).map(([x,z],i)=>Math.hypot(x-path[i][0],z-path[i][1]));
  let remaining = fraction * lengths.reduce((sum,length)=>sum+length,0);
  for (const [i,length] of lengths.entries()) {
    if (remaining > length) { remaining -= length; continue; }
    const [ax,az] = path[i], [bx,bz] = path[i+1];
    return [...path.slice(0,i+1),[ax+(bx-ax)*remaining/length,az+(bz-az)*remaining/length]];
  }
  return path;
}

export function inLake(x, z) {
  return historicBankDistance(x,z)<0;
}

export const coast = closedRing(historicShore);

function islandHeight(x, z, [cx, cz, rx, rz], peak) {
  const radial = ((x - cx) / rx) ** 2 + ((z - cz) / rz) ** 2;
  return radial < 1 ? peak * (1 - radial) ** .65 : 0;
}

export function surfaceHeight(x, z, state, construction = 0, elevation = null) {
  const terrain = elevation ? Math.max(0,elevation(x,z)) : inLake(x,z) ? Math.max(
    islandHeight(x,z,geography.gushan,meters(24)),
    islandHeight(x,z,[6.9,32.8,7.7,6.6],meters(31)),
  ) : meters(.65);
  const paths = state.modern ? modernPaths : geography;
  const ground = Math.max(terrain,
    state.center ? islandHeight(x, z, state.modern ? [...lakePavilion,.9,.8] : geography.center, meters(2.3)) : 0,
    state.yuan && !state.modern ? islandHeight(x, z, geography.yuan, meters(2)) : 0,
  );
  if (ground >= deckHeight) return ground;
  if (state.bai && lineDistance(x, z, paths.bai) < (state.bai === 'modern-bridge' ? widths.baiModern : widths.bai)) return Math.max(ground, deckHeight);
  if (state.su && lineDistance(x, z, paths.su, state.su === 'building' ? construction : 1) < widths.su) return Math.max(ground, suDeckHeight);
  if (state.yang && state.yang !== 'trace' &&
    lineDistance(x, z, state.modern ? paths.yang : state.yang === 'restored' ? geography.yangModern : geography.yang, state.yang === 'building' ? .61 + construction * .39 : 1) < widths.yang) return Math.max(ground, deckHeight);
  if (state.modern) {
    const islandBridges=[modernPaths.quqiao,modernPaths.southBridge,modernPaths.centerBridge];
    if (islandBridges.some(line=>lineDistance(x,z,line)<meters(1.35))) return Math.max(ground,meters(.95));
  } else if (state.xiaoying) {
    const [cx, cz, rx, rz] = geography.xiaoying;
    const radial = ((x - cx) / rx) ** 2 + ((z - cz) / rz) ** 2;
    if (Math.abs(radial - 1) < .25 || (radial < 1 && (Math.abs(x - cx) < .19 || Math.abs(z - cz) < .19))) return Math.max(ground, meters(.75));
  }
  return Math.max(0, ground);
}

export function canMoveTo(x, z, state) {
  if (x < -45 || x > 43 || z < -51 || z > 48) return false;
  const close = ([px, pz], radius) => (px - x) ** 2 + (pz - z) ** 2 < radius ** 2;
  return !(state.leifeng && close(state.modern ? towerSite : geography.leifeng, meters(state.leifeng === 'modern' ? 16 : 10))
    || state.baochu && close(state.modern ? baochuSite : geography.baochu, meters(4))
    || state.center && close(state.modern ? lakePavilion : geography.center, meters(6)));
}
