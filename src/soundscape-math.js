import { meters } from './world.js';

export const audioLimits = Object.freeze({
  master: .55, wind: .0045, shore: .10, foliage: .095,
  bell: .036, bird: .022, outputPeak: .18,
});
const canopyRange = meters(24);
const shoreRange = meters(24);
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const smooth = (from, to, value) => {
  const t = clamp((value - from) / (to - from), 0, 1);
  return t * t * (3 - 2 * t);
};

// Index a crown in every listener cell that it can influence. A lookup reads
// one bucket and only tests crowns in that local area.
export function indexTreeCrowns(crowns) {
  const columns = new Map();
  const cell = position => Math.floor(position / canopyRange);
  for (const crown of crowns) {
    const { x, z, radius } = crown;
    const reach = canopyRange + radius;
    for (let cx = cell(x - reach); cx <= cell(x + reach); cx++) {
      if (!columns.has(cx)) columns.set(cx, new Map());
      const column = columns.get(cx);
      for (let cz = cell(z - reach); cz <= cell(z + reach); cz++) {
        if (!column.has(cz)) column.set(cz, []);
        column.get(cz).push(crown);
      }
    }
  }
  return (x, z) => columns.get(cell(x))?.get(cell(z));
}

export function relativePan(dx, dz, rightX, rightZ) {
  const distance = Math.hypot(dx, dz);
  return distance ? clamp((dx * rightX + dz * rightZ) / distance, -1, 1) : 0;
}

export function sampleFoliage(index, { x, y, z, rightX, rightZ }, out = {}) {
  let weight = 0, centroidX = 0, centroidZ = 0, count = 0;
  const bucket = index(x, z);
  if (bucket) for (const crown of bucket) {
    const dx = crown.x - x, dz = crown.z - z;
    const dy = Math.max(0, crown.bottom - y, y - crown.top);
    const distance = Math.hypot(Math.max(0, Math.hypot(dx, dz) - crown.radius), dy);
    if (distance >= canopyRange) continue;
    const contribution = (1 - smooth(0, canopyRange, distance)) *
      (1 - .56 * smooth(meters(2), canopyRange, dy));
    weight += contribution;
    centroidX += dx * contribution;
    centroidZ += dz * contribution;
    count++;
  }
  out.nearbyTreeCount = count;
  out.foliageGain = audioLimits.foliage * (1 - Math.exp(-.59 * weight));
  out.foliagePan = weight ? relativePan(centroidX, centroidZ, rightX, rightZ) : 0;
  return out;
}

export function sampleBank(bankDistance, x, z, out = {}) {
  const distance = Math.abs(bankDistance(x, z));
  const step = meters(1.4);
  out.distance = distance;
  out.waterX = distance < shoreRange ? bankDistance(x - step, z) - bankDistance(x + step, z) : 0;
  out.waterZ = distance < shoreRange ? bankDistance(x, z - step) - bankDistance(x, z + step) : 0;
  return out;
}

export function sampleShore(bank, height, rightX, rightZ, out = {}) {
  out.shoreGain = audioLimits.shore * (1 - smooth(meters(2), shoreRange, bank.distance ?? Infinity)) *
    (1 - smooth(meters(2), meters(24), height));
  out.shorePan = out.shoreGain ? relativePan(bank.waterX, bank.waterZ, rightX, rightZ) : 0;
  return out;
}

export function sampleWind(height) {
  return audioLimits.wind * smooth(meters(24), meters(170), height);
}

export function templeBellGain(distance) {
  return audioLimits.bell * (1 - smooth(meters(4), meters(55), distance));
}
