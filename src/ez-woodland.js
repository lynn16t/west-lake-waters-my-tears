import * as T from 'three';
import { browserAssets, loadModel } from './model-assets.js';
import { meters, metersPerUnit } from './world.js';

// Blender specimens and their full procedural fallback share one planted height.
// The fallback uses the seeded branching model of @dgreenheck/ez-tree.

const TAU = Math.PI * 2;
const UP = new T.Vector3(0, 1, 0);
const X_AXIS = new T.Vector3(1, 0, 0);

const EZ_SPECIES = new Set([
  'ezCamphor',
  'ezBamboo',
  'ezGinkgo',
  'ezAsh',
  'ezPine',
  'ezAspen',
  'ezMetasequoia',
  'ezMaple',
  'ezOsmanthus',
  'ezShorePterocarya',
  'ezShoreWillow',
]);
const levelCache = new Map();
const envelopes = new Map();
const variants = new Map();
const barkMaterials = new Map();
const leafMaterials = new Map();
const textureCache = new Map();

const breeze = { value: 0 };
const frost = { value: 0 };
const warmth = { value: 0 };
const inkMix = { value: 1 };
const viewer = { value: new T.Vector3() };
export function isEzWoodland(kind) {
  return EZ_SPECIES.has(kind);
}

// Exact @dgreenheck/ez-tree seeded RNG
class EzRNG {
  constructor(seed) {
    this.m_w = (123456789 + seed) & 0xffffffff;
    this.m_z = (987654321 - seed) & 0xffffffff;
  }
  random(max = 1, min = 0) {
    this.m_z = (36969 * (this.m_z & 65535) + (this.m_z >> 16)) & 0xffffffff;
    this.m_w = (18000 * (this.m_w & 65535) + (this.m_w >> 16)) & 0xffffffff;
    let result = ((this.m_z << 16) + (this.m_w & 65535)) >>> 0;
    result /= 4294967296;
    return (max - min) * result + min;
  }
}

const SPECIES_PRESETS = {
  // 1. 香樟 (Cinnamomum camphora) — broad lush billowing evergreen dome
  ezCamphor: {
    seed: 35729,
    type: 'deciduous',
    barkType: 'oak',
    leafType: 'oak',
    leafTint: 0x7cb066,
    barkTint: 0x776654,
    alphaTest: 0.42,
    widthBias: 1.18,
    branching: {
      levels: 2, angle: { 1: 54, 2: 56 }, children: { 0: 6, 1: 3 }, innerLeaves: 1,
      force: { x: 0, y: 1, z: 0, strength: 0.005 },
      gnarliness: { 0: 0.08, 1: 0.17, 2: 0.19 }, length: { 0: 29, 1: 14.5, 2: 10.2 }, radius: { 0: 1.50, 1: 0.72, 2: 0.60 },
      sections: { 0: 7, 1: 4, 2: 2 }, segments: { 0: 7, 1: 4, 2: 3 }, start: { 1: 0.36, 2: 0.16 }, taper: { 0: 0.72, 1: 0.60, 2: 0.74 }, twist: { 0: -0.18, 1: 0.28, 2: 0.10 },
      leaves: { angle: 44, count: 3, start: 0.08, size: 9.8, sizeVariance: 0.36 },
    },
  },

  // 2. 水杉 / 池杉 (Metasequoia glyptostroboides) — tall slender feathery pyramidal spire
  ezMetasequoia: {
    seed: 64109,
    type: 'evergreen',
    barkType: 'pine',
    leafType: 'pine',
    leafTint: 0x99bd68, // Fresh warm feathered sage-olive green spires
    barkTint: 0x7e5f48,
    alphaTest: 0.36,
    widthBias: 0.58,
    branching: {
      levels: 1, angle: { 1: 84 }, children: { 0: 24 },
      force: { x: 0, y: 1, z: 0, strength: 0.003 },
      gnarliness: { 0: 0.025, 1: 0.06 }, length: { 0: 58, 1: 18.2 }, radius: { 0: 1.22, 1: 0.30 },
      sections: { 0: 8, 1: 3 }, segments: { 0: 7, 1: 3 }, start: { 1: 0.15 }, taper: { 0: 0.78, 1: 0.74 }, twist: { 0: 0, 1: 0 },
      leaves: { angle: 34, count: 3, start: 0.08, size: 9.6, sizeVariance: 0.24 },
    },
  },

  // 3. 马尾松 (Pinus massoniana) — sculpted mountain-ridge umbrella/tiered pine
  ezPine: {
    seed: 13977,
    type: 'evergreen',
    barkType: 'pine',
    leafType: 'pine',
    leafTint: 0x5d8466,
    barkTint: 0x6f5a4a,
    alphaTest: 0.36,
    widthBias: 0.94,
    branching: {
      levels: 1, angle: { 1: 102 }, children: { 0: 24 },
      force: { x: 0, y: 1, z: 0, strength: -0.003 },
      gnarliness: { 0: 0.07, 1: 0.11 }, length: { 0: 48, 1: 21.0 }, radius: { 0: 1.14, 1: 0.36 },
      sections: { 0: 8, 1: 3 }, segments: { 0: 7, 1: 3 }, start: { 1: 0.20 }, taper: { 0: 0.72, 1: 0.72 }, twist: { 0: 0, 1: 0 },
      leaves: { angle: 38, count: 3, start: 0.10, size: 9.6, sizeVariance: 0.26 },
    },
  },

  // 4. 鸡爪槭 (Acer palmatum) — airy green tiers
  ezMaple: {
    seed: 78431,
    type: 'deciduous',
    barkType: 'willow',
    leafType: 'ash',
    leafTint: 0x83ab58,
    barkTint: 0x76675b,
    alphaTest: 0.42,
    widthBias: 1.24,
    branching: {
      levels: 2, angle: { 1: 62, 2: 58 }, children: { 0: 6, 1: 3 }, innerLeaves: 1,
      force: { x: 0, y: 1, z: 0, strength: 0.004 },
      gnarliness: { 0: 0.11, 1: 0.20, 2: 0.22 }, length: { 0: 26, 1: 15.0, 2: 10.2 }, radius: { 0: 1.22, 1: 0.65, 2: 0.56 },
      sections: { 0: 7, 1: 4, 2: 2 }, segments: { 0: 7, 1: 4, 2: 3 }, start: { 1: 0.28, 2: 0.14 }, taper: { 0: 0.74, 1: 0.62, 2: 0.74 }, twist: { 0: 0.18, 1: -0.20, 2: 0.12 },
      leaves: { angle: 46, count: 3, start: 0.08, size: 9.4, sizeVariance: 0.38 },
    },
  },

  // 5. 桂花 (Osmanthus fragrans) — compact low-branching dense rounded mid-understory evergreen
  ezOsmanthus: {
    seed: 91247,
    type: 'deciduous',
    barkType: 'oak',
    leafType: 'aspen',
    leafTint: 0x7ca662, // Deep glossy sweet-osmanthus evergreen
    barkTint: 0x716457,
    alphaTest: 0.42,
    widthBias: 1.22,
    branching: {
      levels: 2, angle: { 1: 56, 2: 54 }, children: { 0: 6, 1: 3 }, innerLeaves: 1,
      force: { x: 0, y: 1, z: 0, strength: 0.005 },
      gnarliness: { 0: 0.09, 1: 0.18, 2: 0.18 }, length: { 0: 22, 1: 12.8, 2: 8.8 }, radius: { 0: 1.26, 1: 0.66, 2: 0.56 },
      sections: { 0: 6, 1: 4, 2: 2 }, segments: { 0: 7, 1: 4, 2: 3 }, start: { 1: 0.20, 2: 0.12 }, taper: { 0: 0.70, 1: 0.62, 2: 0.72 }, twist: { 0: 0.15, 1: -0.15, 2: 0.08 },
      leaves: { angle: 46, count: 3, start: 0.06, size: 9.6, sizeVariance: 0.32 },
    },
  },

  // 6. 滨水枫杨 / 亲水阔叶大乔 (Pterocarya stenoptera — Hydrophilic +Z lake-leaning, fuller lower lakeside dome!)
  // Local +Z faces the open lake: trunk leans gently toward +Z and lakeside canopy drapes low to y=0.16 so no bare trunks show!
  ezShorePterocarya: {
    seed: 44183,
    type: 'deciduous',
    barkType: 'willow',
    leafType: 'oak',
    leafTint: 0x9ac662, // Vibrant luminous lakeside wingnut / camphor green
    barkTint: 0x6f6152,
    alphaTest: 0.40,
    widthBias: 1.26,
    lakeLean: { leanZ: 0.24, drapeDrop: 0.22, lakesideBoost: 1.30 },
    branching: {
      levels: 2, angle: { 1: 58, 2: 60 }, children: { 0: 6, 1: 3 }, innerLeaves: 1,
      force: { x: 0, y: 0.85, z: 0.52, strength: 0.034 },
      gnarliness: { 0: 0.09, 1: 0.18, 2: 0.20 }, length: { 0: 27, 1: 15.2, 2: 10.8 }, radius: { 0: 1.50, 1: 0.70, 2: 0.60 },
      sections: { 0: 7, 1: 4, 2: 2 }, segments: { 0: 7, 1: 4, 2: 3 }, start: { 1: 0.22, 2: 0.14 }, taper: { 0: 0.72, 1: 0.60, 2: 0.72 }, twist: { 0: -0.12, 1: 0.18, 2: 0.10 },
      leaves: { angle: 52, count: 3, start: 0.06, size: 10.2, sizeVariance: 0.34 },
    },
  },

  // 7. 滨水垂柳 (Salix babylonica — Hydrophilic +Z lake-leaning weeping willow draping down to the water's edge!)
  ezShoreWillow: {
    seed: 55813,
    type: 'deciduous',
    barkType: 'willow',
    leafType: 'ash',
    leafTint: 0xacd66e, // Fresh sunlit tender West Lake weeping-willow green
    barkTint: 0x6d5f4e,
    alphaTest: 0.38,
    widthBias: 1.24,
    lakeLean: { leanZ: 0.30, drapeDrop: 0.32, lakesideBoost: 1.38 },
    branching: {
      levels: 2, angle: { 1: 68, 2: 72 }, children: { 0: 6, 1: 3 }, innerLeaves: 1,
      force: { x: 0, y: 0.72, z: 0.68, strength: 0.044 },
      gnarliness: { 0: 0.10, 1: 0.20, 2: 0.22 }, length: { 0: 26, 1: 15.4, 2: 11.8 }, radius: { 0: 1.35, 1: 0.64, 2: 0.52 },
      sections: { 0: 7, 1: 4, 2: 2 }, segments: { 0: 7, 1: 4, 2: 3 }, start: { 1: 0.20, 2: 0.12 }, taper: { 0: 0.70, 1: 0.62, 2: 0.76 }, twist: { 0: 0.12, 1: -0.14, 2: 0.08 },
      leaves: { angle: 64, count: 3, start: 0.05, size: 10.4, sizeVariance: 0.36 },
    },
  },

  // Preserved curated garden species (悬铃木 / 阔叶林)
  ezAsh: {
    seed: 51423,
    type: 'deciduous',
    barkType: 'willow',
    leafType: 'ash',
    leafTint: 0x90b66a,
    barkTint: 0x766959,
    alphaTest: 0.42,
    widthBias: 1.18,
    branching: {
      levels: 2, angle: { 1: 50, 2: 54 }, children: { 0: 6, 1: 3 }, innerLeaves: 1,
      force: { x: 0, y: 1, z: 0, strength: 0.010 },
      gnarliness: { 0: 0.08, 1: 0.16, 2: 0.18 }, length: { 0: 30, 1: 15.2, 2: 10.6 }, radius: { 0: 1.38, 1: 0.68, 2: 0.58 },
      sections: { 0: 7, 1: 4, 2: 2 }, segments: { 0: 7, 1: 4, 2: 3 }, start: { 1: 0.36, 2: 0.16 }, taper: { 0: 0.72, 1: 0.60, 2: 0.74 }, twist: { 0: 0.20, 1: -0.20, 2: 0.10 },
      leaves: { angle: 42, count: 3, start: 0.08, size: 9.8, sizeVariance: 0.36 },
    },
  },
  ezAspen: {
    seed: 22819,
    type: 'deciduous',
    barkType: 'oak',
    leafType: 'aspen',
    leafTint: 0x9ec06c,
    barkTint: 0x817262,
    alphaTest: 0.42,
    widthBias: 1.10,
    branching: {
      levels: 2, angle: { 1: 54, 2: 56 }, children: { 0: 6, 1: 3 }, innerLeaves: 1,
      force: { x: 0, y: 1, z: 0, strength: 0.012 },
      gnarliness: { 0: 0.08, 1: 0.17, 2: 0.19 }, length: { 0: 30, 1: 14.2, 2: 9.8 }, radius: { 0: 1.32, 1: 0.66, 2: 0.58 },
      sections: { 0: 7, 1: 4, 2: 2 }, segments: { 0: 7, 1: 4, 2: 3 }, start: { 1: 0.34, 2: 0.14 }, taper: { 0: 0.74, 1: 0.62, 2: 0.74 }, twist: { 0: 0.18, 1: -0.18, 2: 0.08 },
      leaves: { angle: 42, count: 3, start: 0.08, size: 9.4, sizeVariance: 0.34 },
    },
  },
};

SPECIES_PRESETS.ezBamboo = { ...SPECIES_PRESETS.ezOsmanthus, seed: 5191, widthBias: .63, leafTint: 0x89b461 };
SPECIES_PRESETS.ezGinkgo = { ...SPECIES_PRESETS.ezMaple, seed: 3779, widthBias: .94, leafTint: 0x93bc58 };

function generateEzTree(preset) {
  const {branching} = preset;
  const rng = new EzRNG(preset.seed);
  const masterBranches = [];
  const masterLeaves = [];

  const queue = [{
    origin: new T.Vector3(0, -1.8, 0),
    orientation: new T.Euler(),
    length: branching.length[0] + 1.8,
    radius: branching.radius[0],
    level: 0,
    sectionCount: branching.sections[0],
  }];

  const qForceTarget = new T.Vector3(branching.force.x, branching.force.y, branching.force.z).normalize();
  const qForce = new T.Quaternion().setFromUnitVectors(UP, qForceTarget);

  const recordLeaf = (origin, orientation, sizeMult) => {
    const size = branching.leaves.size * sizeMult * (1 + rng.random(branching.leaves.sizeVariance, -branching.leaves.sizeVariance));
    masterLeaves.push({origin:origin.clone(), orientation:orientation.clone(), size});
  };

  while (queue.length > 0) {
    const branch = queue.shift();
    const sectionOrientation = branch.orientation.clone();
    const sectionOrigin = branch.origin.clone();
    const sectionLength = branch.length / branch.sectionCount;
    const sections = [];

    for (let i = 0; i <= branch.sectionCount; i++) {
      const progress = i / branch.sectionCount;
      let sectionRadius = branch.radius;
      if (i === branch.sectionCount && branch.level === branching.levels) {
        sectionRadius = 0.05;
      } else if (preset.type === 'deciduous') {
        sectionRadius *= 1 - (branching.taper[branch.level] ?? 0.7) * progress;
      } else {
        sectionRadius *= 1 - 0.92 * progress;
      }
      const rootFlare = branch.level === 0 ? 1 + 0.44 * Math.exp(-progress * 5.6) : 1;
      sectionRadius = Math.max(0.05, sectionRadius * rootFlare);

      sections.push({
        origin: sectionOrigin.clone(),
        orientation: sectionOrientation.clone(),
        radius: sectionRadius,
        progress,
      });

      sectionOrigin.add(new T.Vector3(0, sectionLength, 0).applyEuler(sectionOrientation));

      const gnarl = Math.max(1, 1 / Math.sqrt(sectionRadius)) * (branching.gnarliness[branch.level] ?? 0.08);
      sectionOrientation.x += rng.random(gnarl, -gnarl);
      sectionOrientation.z += rng.random(gnarl, -gnarl);

      const qSection = new T.Quaternion().setFromEuler(sectionOrientation);
      const qTwist = new T.Quaternion().setFromAxisAngle(UP, branching.twist[branch.level] ?? 0);
      qSection.multiply(qTwist);
      qSection.rotateTowards(qForce, Math.abs(branching.force.strength) / sectionRadius);
      sectionOrientation.setFromQuaternion(qSection);
    }

    masterBranches.push({
      level: branch.level,
      sections,
    });

    if (preset.type === 'deciduous') {
      const last = sections[sections.length - 1];
      if (branch.level < branching.levels) {
        queue.push({
          origin: last.origin,
          orientation: last.orientation,
          length: branching.length[branch.level + 1] * 0.85,
          radius: last.radius,
          level: branch.level + 1,
          sectionCount: branching.sections[branch.level + 1],
        });
      } else {
        recordLeaf(last.origin, last.orientation, 1.0);
      }
    } else if (branch.level === 0) {
      const top = sections[sections.length - 1];
      recordLeaf(top.origin, top.orientation, 0.72);
    }

    if (branch.level === branching.levels) {
      const radialOffset = rng.random();
      for (let i = 0; i < branching.leaves.count; i++) {
        const leafStart = rng.random(1.0, branching.leaves.start);
        const sIdx = Math.min(sections.length - 1, Math.floor(leafStart * (sections.length - 1)));
        const sA = sections[sIdx];
        const sB = sections[Math.min(sections.length - 1, sIdx + 1)];
        const alpha = (leafStart * (sections.length - 1)) - sIdx;
        const leafOrigin = new T.Vector3().lerpVectors(sA.origin, sB.origin, alpha);
        const qA = new T.Quaternion().setFromEuler(sA.orientation);
        const qB = new T.Quaternion().setFromEuler(sB.orientation);
        const parentOri = new T.Euler().setFromQuaternion(qA.slerp(qB, alpha));
        const radialAngle = TAU * (radialOffset + i / branching.leaves.count);
        const q1 = new T.Quaternion().setFromAxisAngle(X_AXIS, (branching.leaves.angle * Math.PI) / 180);
        const q2 = new T.Quaternion().setFromAxisAngle(UP, radialAngle);
        const q3 = new T.Quaternion().setFromEuler(parentOri);
        const leafOri = new T.Euler().setFromQuaternion(q3.multiply(q2.multiply(q1)));
        const spireMult = preset.type === 'evergreen' ? (1.16 - 0.64 * leafStart) : 1.0;
        recordLeaf(leafOrigin, leafOri, spireMult);
      }
    } else {
      const childCount = branching.children[branch.level] ?? 4;
      const nextLevel = branch.level + 1;
      const radialOffset = rng.random();
      if (branching.innerLeaves && branch.level === 1 && sections.length >= 3) {
        for (let k = 0; k < branching.innerLeaves; k++) {
          const midIdx = Math.min(sections.length - 1, 1 + Math.floor(((k + 0.5) / branching.innerLeaves) * (sections.length - 1)));
          const sec = sections[midIdx];
          recordLeaf(sec.origin, sec.orientation, 0.88);
        }
      }
      for (let i = 0; i < childCount; i++) {
        const childStart = rng.random(1.0, branching.start[nextLevel] ?? 0.35);
        const sIdx = Math.min(sections.length - 1, Math.floor(childStart * (sections.length - 1)));
        const sA = sections[sIdx];
        const sB = sections[Math.min(sections.length - 1, sIdx + 1)];
        const alpha = (childStart * (sections.length - 1)) - sIdx;
        const origin = new T.Vector3().lerpVectors(sA.origin, sB.origin, alpha);
        const radius = (branching.radius[nextLevel] ?? 0.65) * ((1 - alpha) * sA.radius + alpha * sB.radius);
        const qA = new T.Quaternion().setFromEuler(sA.orientation);
        const qB = new T.Quaternion().setFromEuler(sB.orientation);
        const parentOri = new T.Euler().setFromQuaternion(qA.slerp(qB, alpha));
        const radialAngle = TAU * (radialOffset + i / childCount);
        const q1 = new T.Quaternion().setFromAxisAngle(X_AXIS, ((branching.angle[nextLevel] ?? 52) * Math.PI) / 180);
        const q2 = new T.Quaternion().setFromAxisAngle(UP, radialAngle);
        const q3 = new T.Quaternion().setFromEuler(parentOri);
        const childOri = new T.Euler().setFromQuaternion(q3.multiply(q2.multiply(q1)));
        const childLen = (branching.length[nextLevel] ?? 10) * (preset.type === 'evergreen' ? (1.06 - childStart * 0.85) : 1.0);
        queue.push({
          origin,
          orientation: childOri,
          length: childLen,
          radius: Math.max(0.08, radius),
          level: nextLevel,
          sectionCount: branching.sections[nextLevel] ?? 3,
        });
      }
    }
  }

  // The positive Z axis points toward open water for both leaning species.
  if (preset.lakeLean) {
    const baseH = branching.length[0];
    const puffCount = 9;
    for (let i = 0; i < puffCount; i++) {
      const f = (i + 0.5) / puffCount;
      const az = (f - 0.5) * Math.PI * 1.15;
      const rad = baseH * (0.34 + 0.20 * Math.sin(f * Math.PI));
      const px = Math.sin(az) * rad;
      const pz = Math.cos(az) * rad + baseH * 0.16;
      const py = baseH * (0.19 + 0.24 * Math.sin(f * Math.PI) + rng.random(0.08, -0.04));
      const drapeOri = new T.Euler(0.45 + rng.random(0.28, -0.10), az, rng.random(0.18, -0.18));
      recordLeaf(new T.Vector3(px, py, pz), drapeOri, 1.10);
    }
  }

  const bVerts = [], bNormals = [], bUvs = [], bIndices = [];
  const lVerts = [], lNormals = [], lUvs = [], lIndices = [];
  const emitBranchTube = (branch) => {
    const segCount=branching.segments[branch.level] ?? 4;
    const indexOffset = bVerts.length / 3;
    const { sections, level } = branch;
    for (let r = 0; r < sections.length; r++) {
      const sec = sections[r];
      let firstV, firstN, firstUv;
      for (let j = 0; j < segCount; j++) {
        const angle = (TAU * j) / segCount;
        const flute = level === 0 && segCount >= 5
          ? 1 + 0.09 * Math.exp(-sec.progress * 4.5) * Math.sin(angle * 4 + 0.5) : 1;
        const radial = new T.Vector3(Math.cos(angle), 0, Math.sin(angle));
        const vertex = radial.clone().multiplyScalar(sec.radius * flute).applyEuler(sec.orientation).add(sec.origin);
        const normal = radial.clone().applyEuler(sec.orientation).normalize();
        const u = j / segCount;
        const v = (r % 2 === 0) ? 0 : 1;
        bVerts.push(vertex.x, vertex.y, vertex.z);
        bNormals.push(normal.x, normal.y, normal.z);
        bUvs.push(u, v);
        if (j === 0) { firstV = vertex; firstN = normal; firstUv = v; }
      }
      bVerts.push(firstV.x, firstV.y, firstV.z);
      bNormals.push(firstN.x, firstN.y, firstN.z);
      bUvs.push(1, firstUv);
    }
    const N = segCount + 1;
    for (let r = 0; r < sections.length - 1; r++) {
      for (let j = 0; j < segCount; j++) {
        const v1 = indexOffset + r * N + j;
        const v2 = indexOffset + r * N + (j + 1);
        const v3 = v1 + N;
        const v4 = v2 + N;
        bIndices.push(v1, v3, v2, v2, v3, v4);
      }
    }
  };

  const emitLeafCluster = ({origin,orientation,size},stagger) => {
    const width=size*1.10, height=width;
    let baseIdx = lVerts.length / 3;
    const n = origin.clone().sub(new T.Vector3(0, branching.length[0] * 0.52, 0)).normalize();
    if (n.lengthSq() < 0.01) n.set(0, 1, 0);
    const emitQuad = (rotY, tiltX = 0) => {
      const eRot = new T.Euler(tiltX,rotY+stagger*.68,(stagger-.5)*.7,'YXZ');
      const corners = [
        new T.Vector3(-width / 2, height, 0),
        new T.Vector3(-width / 2, 0, 0),
        new T.Vector3(width / 2, 0, 0),
        new T.Vector3(width / 2, height, 0),
      ];
      for (const c of corners) {
        c.applyEuler(eRot).applyEuler(orientation).add(origin);
        lVerts.push(c.x, c.y, c.z);
      }
      for (let k = 0; k < 4; k++) {
        lNormals.push(n.x, n.y, n.z);
      }
      lUvs.push(0, 1, 0, 0, 1, 0, 1, 1);
      lIndices.push(baseIdx, baseIdx + 1, baseIdx + 2, baseIdx, baseIdx + 2, baseIdx + 3);
      baseIdx += 4;
    };
    emitQuad(.13,-.44-stagger*.33);
    emitQuad(1.18,.39+stagger*.36);
    emitQuad(-.93,.74);
  };

  for (const branch of masterBranches) emitBranchTube(branch);
  masterLeaves.forEach((leaf,i)=>emitLeafCluster(leaf,((i*.6180339887+.173)%1)*2-1));
  let maxY=1;
  for (const vertices of [bVerts,lVerts]) {
    for (let i=1;i<vertices.length;i+=3) maxY=Math.max(maxY,vertices[i]);
  }
  const invH = 1 / maxY;
  const wScale = invH * (preset.widthBias ?? 1);
  const lean = preset.lakeLean;

  const transformPoint = (vx, vy, vz, isLeaf) => {
    let x = vx * wScale;
    let y = vy * invH;
    let z = vz * wScale;
    if (lean) {
      const hPos = Math.max(0, y);
      z += lean.leanZ * Math.pow(hPos, 1.35);
      if (isLeaf && z > 0) {
        const lakeFactor = Math.min(1, z * 2.1);
        z *= 1 + (lean.lakesideBoost - 1) * lakeFactor * 0.55;
        y = Math.max(0.09, y - lean.drapeDrop * lakeFactor * (1.05 - 0.55 * hPos));
      }
    }
    return [x, y, z];
  };

  const normalizeBuf = (verts, isLeaf) => {
    const pos = new Float32Array(verts.length);
    const col = new Float32Array(verts.length);
    const flex = new Float32Array((verts.length / 3) * 2);
    let maxR = 0.01;
    for (let i = 0; i < verts.length; i += 3) {
      const [x, y, z] = transformPoint(verts[i], verts[i + 1], verts[i + 2], isLeaf);
      pos[i] = x; pos[i + 1] = y; pos[i + 2] = z;
      const r = Math.hypot(x, z);
      if (r > maxR) maxR = r;
    }
    for (let i = 0, vi = 0; i < pos.length; i += 3, vi += 2) {
      const x = pos[i], y = pos[i + 1], z = pos[i + 2];
      const h = Math.max(0, y);
      const rNorm = Math.min(1, Math.hypot(x, z) / maxR);
      if (isLeaf) {
        const ao = 0.68 + 0.30 * Math.min(1, h) + 0.20 * rNorm;
        col[i] = ao; col[i + 1] = ao * 1.04; col[i + 2] = ao * 0.96;
        flex[vi] = 0.022 * h * (0.55 + 0.45 * rNorm);
        flex[vi + 1] = 0.014 * (0.4 + 0.6 * rNorm);
      } else {
        const shade = 0.72 + 0.24 * Math.min(1, h);
        col[i] = shade; col[i + 1] = shade; col[i + 2] = shade;
        flex[vi] = 0.016 * h * h;
        flex[vi + 1] = 0;
      }
    }
    return { pos, col, flex };
  };

  function geometry(verts,normals,uv,index,isLeaf) {
    const {pos,col,flex}=normalizeBuf(verts,isLeaf);
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.BufferAttribute(pos,3));
    g.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    g.setAttribute('color',new T.BufferAttribute(col,3));
    g.setAttribute('plantFlex',new T.BufferAttribute(flex,2));
    g.setIndex(index);
    g.computeBoundingBox();
    g.userData.shared=true;
    return g;
  }
  return {
    bark:geometry(bVerts,bNormals,bUvs,bIndices,false),
    foliage:geometry(lVerts,lNormals,lUvs,lIndices,true),
  };
}

function loadEzTexture(subpath, { color = false, tile = false } = {}) {
  const key = `${subpath}|${color}|${tile}`;
  if (!textureCache.has(key)) {
    const path = `${import.meta.env?.BASE_URL ?? '/'}assets/ez-tree/${subpath}`;
    const tex = typeof document === 'undefined' ? new T.Texture() : new T.TextureLoader().load(path);
    tex.name = path;
    if (color) tex.colorSpace = T.SRGBColorSpace;
    if (tile) { tex.wrapS = tex.wrapT = T.RepeatWrapping; }
    tex.anisotropy = 4;
    textureCache.set(key, tex);
  }
  return textureCache.get(key);
}

const leafBackscatter = T.ShaderChunk.lights_lambert_pars_fragment.replace(
  'float dotNL = saturate( dot( geometryNormal, directLight.direction ) );',
  `float sun = dot( geometryNormal, directLight.direction );
   float dotNL = saturate( sun ) + .34 * saturate( .55 - sun );`
);
const canopyNormals = T.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', '');
const grazingClip =`
  vec3 planeNormal=normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition)));
  float facing=abs(dot(planeNormal,normalize(vViewPosition)));
  diffuseColor.a*=smoothstep(.018,.19,facing);
  #include <alphatest_fragment>
`;

// Use the same blade motion and alpha coverage for the colour and shadow passes.
function injectEzWind(shader,isLeaf,isDepth=false,reed=false) {
  shader.uniforms.uPlantTime=breeze;
  shader.uniforms.uTreeViewer=viewer;
  const blade=reed && isLeaf;
  const bladeVarying=blade ? 'varying float vBlade;\n' : '';
  shader.vertexShader=bladeVarying + (blade ? 'attribute vec2 plantDetail;\n' : '') +
    'attribute vec2 plantFlex; uniform float uPlantTime; uniform vec3 uTreeViewer; varying float vEzDist;\n'+shader.vertexShader
    .replace('#include <begin_vertex>',`#include <begin_vertex>
      vec3 ezSeed = modelMatrix[3].xyz;
      #ifdef USE_INSTANCING
      ezSeed += mat3(modelMatrix) * instanceMatrix[3].xyz;
      #endif
      vEzDist = distance(ezSeed, uTreeViewer);
      ${blade ? 'vBlade = plantDetail.y;' : ''}
      float ezPhase = ezSeed.x * 11.3 + ezSeed.z * 7.9;
      float ezT = uPlantTime * 0.92 + ezPhase;
      float ezBend = sin(ezT) + 0.30 * sin(ezT * 0.47 + ezPhase * 0.13);
      float ezFlutter = sin(uPlantTime * 5.2 + ezPhase + position.y * 12.0);
      transformed.x += ezBend * plantFlex.x + ezFlutter * plantFlex.y;
      transformed.z += (cos(ezT * 0.82) * plantFlex.x + ezFlutter * plantFlex.y) * 0.42;
    `);
  shader.fragmentShader=bladeVarying+'varying float vEzDist;\n'+shader.fragmentShader;
  if (isLeaf) {
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      #ifdef USE_MAP
        vec4 leafSample = texture2D(map, vMapUv);
        ${blade ? 'if (vBlade > .5) leafSample = vec4(.135, .215, .052, 1.);' : ''}
        // Minified leaf masks average into transparency. Correct the cutoff by
        // the anisotropic footprint of the actual map, leaving its colour intact.
        vec2 texel = vMapUv * vec2(textureSize(map,0));
        vec2 fp = vec2(length(dFdx(texel)),length(dFdy(texel)));
        float mip = log2(max(1.,max(min(fp.x,fp.y),.25*max(fp.x,fp.y))));
        float coverage = mix(.20,.35,smoothstep(100.,200.,vEzDist * ${metersPerUnit.toFixed(6)}));
        leafSample.a = min(1.,leafSample.a * (1. + clamp(coverage*mip,0.,1.32)));
        diffuseColor *= leafSample;
      #endif
    `);
  }
  if (isDepth) return;

  shader.uniforms.uPlantFrost = frost;
  shader.uniforms.uPlantWarmth = warmth;
  shader.uniforms.uTreeInkMix = inkMix;

  if (isLeaf) {
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <alphatest_fragment>',grazingClip)
      .replace('#include <normal_fragment_begin>', canopyNormals)
      .replace('#include <lights_lambert_pars_fragment>', leafBackscatter);
  }

  shader.fragmentShader = `uniform float uPlantFrost, uPlantWarmth, uTreeInkMix;\n` + shader.fragmentShader
    .replace('#include <opaque_fragment>', `
      float ezLum = dot(outgoingLight, vec3(0.2126, 0.7152, 0.0722));
      outgoingLight = mix(outgoingLight, vec3(ezLum), 0.12 + 0.48 * uPlantFrost);
      outgoingLight += vec3(0.020, 0.028, 0.040) * uPlantFrost;
      outgoingLight *= mix(vec3(1.0), vec3(1.16, 1.03, 0.78), uPlantWarmth);
      float ezFar = (1.0 - exp(-pow(vEzDist / ${meters(760)}, 1.45))) * uTreeInkMix;
      vec3 deepWoodInk = vec3(ezLum * 0.78, ezLum * 0.94, ezLum * 0.76);
      outgoingLight = mix(outgoingLight, deepWoodInk, ezFar * 0.14);
      outgoingLight *= 1.0 - ezFar * 0.025;
      #include <opaque_fragment>
    `);
}

function getEzBarkMaterial(barkType, tint) {
  const key = `${barkType}/${tint}`;
  if (!barkMaterials.has(key)) {
    const mat = new T.MeshStandardMaterial({
      color: tint,
      vertexColors: true,
      roughness: 0.94,
      map: loadEzTexture(`bark/${barkType}_color_1k.jpg`, { color: true, tile: true }),
      normalMap: loadEzTexture(`bark/${barkType}_normal_1k.jpg`, { tile: true }),
      roughnessMap: loadEzTexture(`bark/${barkType}_roughness_1k.jpg`, { tile: true }),
      normalScale: new T.Vector2(0.55, 0.55),
    });
    mat.userData.shared = true;
    mat.onBeforeCompile = (shader) => injectEzWind(shader, false, false);
    mat.customProgramCacheKey = () => `ez-bark-wind-${barkType}`;
    const depth = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking });
    depth.userData.shared = true;
    depth.onBeforeCompile = (shader) => injectEzWind(shader, false, true);
    depth.customProgramCacheKey = () => `ez-bark-depth-wind`;
    barkMaterials.set(key, { material: mat, depth });
  }
  return barkMaterials.get(key);
}

// Chapter palettes select a phenological stage separately from sunlight and weather.
const shoots={ezCamphor:'camphor',ezShoreWillow:'willow',ezPine:'pine',ezMetasequoia:'redwood',
  ezOsmanthus:'osmanthus',ezMaple:'maple',ezGinkgo:'ginkgo',ezShorePterocarya:'wingnut',
  ezAsh:'ash',ezAspen:'aspen',ezBamboo:'bamboo',shrubAzalea:'azalea',shrubShore:'shore',reed:'reed'};
const deciduous=new Set(['maple','beni','ginkgo','redwood','willow','wingnut','ash','aspen']);
const seasonalLayers=new Set();
const seasonalTextures=new Map();
let stage='summer';
export function treeSeason(theme) {
  return theme==='spring'?'spring':theme==='amber'||theme==='autumn'?'autumn':
    theme==='snow'||theme==='winter'?'winter':'summer';
}
function applySeason(layer) {
  const {kind,material,depth,summer,tint}=layer;
  if (!summer) {
    material.color.setHex(tint);
    material.visible=depth.visible=stage!=='winter'||!deciduous.has(kind);
    return;
  }
  const target=stage;
  if (target==='summer') { material.map=depth.map=summer; return; }
  const path=(import.meta.env?.BASE_URL??'/')+'assets/textures/sprays/'+target+'/'+kind+'.webp';
  if (!seasonalTextures.has(path)) seasonalTextures.set(path,new T.TextureLoader().loadAsync(path).then(map=>{
    map.flipY=false;
    map.colorSpace=T.SRGBColorSpace;
    map.wrapS=map.wrapT=T.RepeatWrapping;
    map.anisotropy=4;
    return map;
  }).catch(error=>{ seasonalTextures.delete(path); console.warn('物候贴图加载失败',path,error);return null; }));
  seasonalTextures.get(path).then(map=>{
    if (stage===target) material.map=depth.map=map??summer;
  });
}
function registerSeason(layer) {
  seasonalLayers.add(layer);
  applySeason(layer);
}
function getEzLeafMaterial(leafType, tint, alphaTest, key) {
  if (!leafMaterials.has(key)) {
    const map = loadEzTexture(`leaves/${leafType}_color.png`, { color: true });
    const mat = new T.MeshLambertMaterial({
      map,
      color: tint,
      alphaTest,
      side: T.DoubleSide,
      vertexColors: true,
    });
    mat.shadowSide = T.DoubleSide;
    mat.userData.shared = true;
    mat.onBeforeCompile = (shader) => injectEzWind(shader, true, false);
    mat.customProgramCacheKey = () => `ez-leaf-wind-${leafType}`;
    const depth = new T.MeshDepthMaterial({
      depthPacking: T.RGBADepthPacking,
      map,
      alphaTest,
      side: T.DoubleSide,
    });
    depth.userData.shared = true;
    depth.onBeforeCompile = (shader) => injectEzWind(shader, true, true);
    depth.customProgramCacheKey = () => `ez-leaf-depth-wind`;
    registerSeason({kind:shoots[key],material:mat,depth,tint});
    leafMaterials.set(key, { material: mat, depth });
  }
  return leafMaterials.get(key);
}

// Each triangle contributes to every height band it crosses. Include the full
// wind excursion in X and Z while clipping Y to the interval of each band.
const cuts=[-Infinity,.12,.22,.34,.48,.66,.82,Infinity];
function measurePlant(geometries) {
  const bands=cuts.slice(1).map(()=>new T.Box3());
  const bounds=new T.Box3(),p=new T.Vector3();
  for (const {attributes:{position,plantFlex},index} of geometries) {
    const count=index?.count ?? position.count;
    for (let i=0;i<count;i+=3) {
      let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity;
      for (let j=i;j<i+3;j++) {
        const n=index ? index.getX(j) : j;
        const dx=1.30*Math.abs(plantFlex.getX(n))+Math.abs(plantFlex.getY(n));
        const dz=.42*(Math.abs(plantFlex.getX(n))+Math.abs(plantFlex.getY(n)));
        const x=position.getX(n),y=position.getY(n),z=position.getZ(n);
        x0=Math.min(x0,x-dx); x1=Math.max(x1,x+dx);
        y0=Math.min(y0,y); y1=Math.max(y1,y);
        z0=Math.min(z0,z-dz); z1=Math.max(z1,z+dz);
      }
      for (let k=0;k<bands.length;k++) {
        const low=Math.max(y0,cuts[k]),high=Math.min(y1,cuts[k+1]);
        if (low>high) continue;
        bands[k].expandByPoint(p.set(x0,low,z0)).expandByPoint(p.set(x1,high,z1));
      }
    }
  }
  for (const box of bands) if (!box.isEmpty()) bounds.union(box.expandByScalar(.0001));
  const sphere=bounds.getBoundingSphere(new T.Sphere());
  for (const g of geometries) g.boundingSphere=sphere;
  return {bounds,bands};
}

export function ezTreeLevels(kind) {
  if (!levelCache.has(kind)) {
    const model=generateEzTree(SPECIES_PRESETS[kind]);
    // Keep legacy indices pointing at the same full mesh.
    levelCache.set(kind,[model,model,model]);
    envelopes.set(kind,measurePlant([model.bark,model.foliage]));
  }
  return levelCache.get(kind);
}

function envelopeFor(kind,variant) {
  ezTreeLevels(kind);
  return variants.get(kind)?.[variant] ?? envelopes.get(kind);
}

export function ezBounds(kind,variant) {
  return envelopeFor(kind,variant).bounds;
}

export function ezCanopyBounds(kind,variant) {
  return envelopeFor(kind,variant).bands;
}

export function variantCount(kind) {
  return kind==='ezShoreWillow'||kind==='ezCamphor' ? 3 : 2;
}

// The two GLB meshes share the matrix, tint and visibility of each placement batch.
const specimens=new Map();
const ready=new Map();
const requested=new WeakSet();
const isBrowser=browserAssets();
const forms={
  broad:'ezCamphor',pine:'ezPine',willow:'ezShoreWillow',shrub:'shrubAzalea'};

function specimen(name,kind,envelope) {
  const key=name+'/'+kind;
  if (!specimens.has(key)) specimens.set(key,loadModel('trees/'+name).then(group=>{
    if (!group) return null;
    const box=new T.Box3().setFromObject(group);
    const height=(isEzWoodland(kind) ? 1 : Math.min(1,envelope.max.y))/box.max.y;
    const wide=isEzWoodland(kind) ? height : Math.min(height,envelope.max.x/box.max.x,envelope.min.x/box.min.x,
      envelope.max.z/box.max.z,envelope.min.z/box.min.z);
    const willow=name.startsWith('ezShoreWillow');
    const reed=name.startsWith('reed');
    const bamboo=name.startsWith('ezBamboo');
    const tree=!reed && !bamboo && !name.startsWith('shrub');
    const flexScale=willow || bamboo ? .023 : reed ? .009 : .005;
    const parts=['trunk','foliage'].map((id,i)=>{
      const part=group.getObjectByName(id);
      const geometry=part.geometry.clone().applyMatrix4(part.matrixWorld).scale(wide,height,wide);
      const {position,uv}=geometry.attributes;
      const flex=[],detail=[];
      for (let j=0;j<position.count;j++) {
        const y=position.getY(j);
        // build_westlake_trees.py assigns a single UV to the untextured blade faces.
        const blade=i && reed && Math.abs(uv.getX(j)-.502)<.002;
        const travel=i && !blade ? Math.abs(1-uv.getY(j)) : 0;
        // Long willow sprays tile V several times. Keep their first joint flexible
        // without applying full tip displacement at the first texture repeat.
        const tip=willow ? 1-Math.exp(-.48*travel) : Math.min(1,travel);
        if (willow && tip>0) {
          const drift=tip*tip*.018;
          const x=position.getX(j),z=position.getZ(j);
          position.setXYZ(j,x+drift*Math.sin(z*19+y*6),y,z+drift*.72*Math.cos(x*14-y*5));
        }
        // Extend only the bottom rings under uneven banks. Leaf joints stay put.
        if (!i && (reed || bamboo) && y<.015) {
          position.setY(j,y-(reed ? .1 : .038)*(1-Math.max(0,y)/.015));
        }
        // Flare the bottom rings into shallow root ridges on the downhill side.
        if (!i && tree && y<.07) {
          const x=position.getX(j),z=position.getZ(j),angle=Math.atan2(z,x);
          const weight=1-T.MathUtils.smoothstep(y,0,.07);
          const scale=1+weight*(.16+.13*Math.sin(angle*4+.9)+.06*Math.cos(angle*3));
          position.setXYZ(j,x*scale,y-.026*weight*weight,z*scale);
        }
        flex.push(.008*y*y+tip*tip*flexScale,tip*.002);
        if (i && reed) detail.push(0,blade ? 1 : 0);
      }
      if (!i && tree) geometry.computeVertexNormals();
      geometry.setAttribute('plantFlex',new T.Float32BufferAttribute(flex,2));
      if (detail.length) geometry.setAttribute('plantDetail',new T.Float32BufferAttribute(detail,2));
      geometry.computeBoundingBox();
      geometry.userData.shared=true;
      const source=part.material;
      const material=i?new T.MeshLambertMaterial({map:source.map,side:T.DoubleSide,alphaTest:.50,
        vertexColors:true,color:source.color}):source.clone();
      if (i && willow) material.color.multiply(new T.Color(.72,.86,.82));
      if (!i && reed) material.color.multiply(new T.Color(.48,.56,.42));
      const depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,
        map:i?source.map:null,side:material.side,alphaTest:material.alphaTest});
      for (const m of [material,depth]) {
        m.userData.shared=true;
        m.onBeforeCompile=shader=>injectEzWind(shader,!!i,m===depth,reed);
        m.customProgramCacheKey=()=>i ? (reed ? 'reed-spray-3' : 'spray-2') : 'limb-2';
      }
      if (i) registerSeason({kind:name==='ezMaple_v2'?'beni':shoots[name.split('_v')[0]],material,depth,summer:source.map});
      return {geometry,material,customDepthMaterial:depth};
    });
    const measured=measurePlant(parts.map(part=>part.geometry));
    const result={parts,measured};
    ready.set(key,result);
    return result;
  }));
  return specimens.get(key);
}

// Resolve and measure every species before placement. The union covers garden
// batches whose variant is determined only after their matrices are populated.
async function prepareSpecies(kind,bounds,bands) {
  const form=forms[kind]??kind;
  const reference=bounds.clone();
  const records=await Promise.all(Array.from({length:variantCount(form)},(_,i)=>
    specimen(form+'_v'+(i+1),kind,reference)));
  const byVariant=[];
  const measuredBands=cuts.slice(1).map(()=>new T.Box3());
  for (const [i,result] of records.entries()) {
    if (!result) continue;
    const {measured}=result;
    byVariant[i+1]=measured;
    bounds.union(measured.bounds);
    measured.bands.forEach((box,k)=>measuredBands[k].union(box));
  }
  if (isEzWoodland(kind)) {
    variants.set(kind,byVariant);
    measuredBands.forEach((box,k)=>bands[k].union(box));
    const {bark,foliage}=ezTreeLevels(kind)[2];
    bark.boundingSphere=foliage.boundingSphere=bounds.getBoundingSphere(new T.Sphere());
  } else if (bands) {
    // Garden trees have a different height partition. Preserve both partitions.
    bands.push(...measuredBands.filter(box=>!box.isEmpty()));
  }
}

let preparation, gardenPreparation;
export async function prepareWoodland(inkBounds,inkCanopyBounds) {
  if (!isBrowser) return;
  preparation ??= Promise.all([...EZ_SPECIES].map(kind=>
    prepareSpecies(kind,ezBounds(kind),ezCanopyBounds(kind))));
  if (inkBounds && inkCanopyBounds) {
    gardenPreparation ??= Promise.all([
      ...Object.keys(forms).map(kind=>prepareSpecies(kind,inkBounds(kind),inkCanopyBounds(kind))),
      ...['reed','shrubAzalea','shrubShore'].map(kind=>prepareSpecies(kind,inkBounds(kind))),
    ]);
  }
  await Promise.all([preparation,gardenPreparation]);
}

export function showSpecimen(batch,kind,enabled,envelope) {
  if (!isBrowser || !enabled || requested.has(batch)) return;
  const form=batch.userData.specimenForm??forms[kind]??kind;
  if (!shoots[form]) return;
  requested.add(batch);
  const seed=batch.isInstancedMesh ? Math.abs(Math.floor(371*batch.instanceMatrix.array[12]+913*batch.instanceMatrix.array[14])) : batch.id;
  const variant=batch.userData.variant ?? (1+seed%variantCount(form));
  const name=form+'_v'+variant;
  const use=result=>{
    if (!result) return;
    const {parts}=result;
    let crown=batch.children[0];
    if (!crown) {
      crown=new T.InstancedMesh(parts[1].geometry,parts[1].material,batch.instanceMatrix.count);
      crown.receiveShadow=crown.userData.gazePass=true;
      crown.userData.sprayLayer=true;
      batch.add(crown);
    }
    Object.assign(batch,parts[0]);
    Object.assign(crown,parts[1]);
    if (batch.isInstancedMesh) {
      if (!isEzWoodland(kind) && batch.boundingSphere) batch.computeBoundingSphere();
      crown.instanceMatrix=batch.instanceMatrix;
      crown.instanceColor=batch.instanceColor;
      crown.count=batch.count;
      crown.boundingSphere=batch.boundingSphere;
    }
    batch.userData.specimen=name;
  };
  const loaded=ready.get(name+'/'+kind);
  if (loaded) use(loaded);
  else specimen(name,kind,envelope).then(use);
}

export function createEzTree(kind, count) {
  const preset = SPECIES_PRESETS[kind];
  const levels = ezTreeLevels(kind);
  const wood = getEzBarkMaterial(preset.barkType, preset.barkTint);
  const leaves = getEzLeafMaterial(preset.leafType, preset.leafTint, preset.alphaTest, kind);
  const Layer = count === undefined ? T.Mesh : T.InstancedMesh;
  const trunk = new Layer(levels[2].bark, wood.material, count);
  const crown = new Layer(levels[2].foliage, leaves.material, count);
  if (trunk.isInstancedMesh) crown.instanceMatrix = trunk.instanceMatrix;
  trunk.add(crown);
  for (const [layer, depth] of [[trunk, wood.depth], [crown, leaves.depth]]) {
    layer.castShadow = true;
    layer.receiveShadow = true;
    layer.customDepthMaterial = depth;
    layer.userData.gazePass = true;
  }
  trunk.userData.plantKind = kind;
  trunk.userData.treeDetail = 2;
  return trunk;
}

export function updateEzTreeLOD(tree) {
  const kind=tree.userData.plantKind;
  showSpecimen(tree,kind,true,ezBounds(kind));
}

export function setEzTreeWind(time, position) {
  breeze.value = time;
  if (position) viewer.value.copy(position);
}

export function setEzTreeSeason(theme) {
  stage=treeSeason(theme);
  for (const layer of seasonalLayers) applySeason(layer);
  frost.value = theme === 'snow' ? 1 : theme === 'winter' ? 0.25 : 0;
  warmth.value = theme === 'amber' ? 0.63 : theme === 'winter' ? 0.35 : 0;
}

export function setEzTreeInkMix(value) {
  inkMix.value = value;
}

export const ezWoodlandSpecies = [...EZ_SPECIES];
