import * as T from 'three';
import { meters } from './world.js';

/**
 * Botanically authentic Hangzhou West Lake procedural woodland generator built on
 * @dgreenheck/ez-tree v1.1.0 recursive branching, quaternion growth force, and
 * double-billboard leaf-cluster geometry + authentic bark/leaf textures (/assets/ez-tree/).
 *
 * West Lake Species Spectrum (错落多树种 + 亲水向湖倾斜饱满树冠):
 *  - ezCamphor         (香樟 Cinnamomum camphora): massive evergreen broadleaf dome
 *  - ezMetasequoia     (水杉/池杉 Metasequoia glyptostroboides): tall slender lakeside spire
 *  - ezPine            (马尾松 Pinus massoniana): rugged mountain-ridge conifer
 *  - ezMaple           (鸡爪槭/枫香 Acer palmatum / Liquidambar): graceful mid-tier warm olive-amber crown
 *  - ezOsmanthus       (桂花 Osmanthus fragrans): compact dense low-mid understory evergreen
 *  - ezShorePterocarya (滨水枫杨/亲水大乔): asymmetric +Z lake-leaning trunk & low-draping round lakeside dome
 *  - ezShoreWillow     (滨水垂柳 Salix babylonica): graceful +Z lake-leaning weeping curtain skimming the bank
 *  - ezAsh / ezAspen   (悬铃木/阔叶林): preserved for curated gardens & test compatibility
 */

const TAU = Math.PI * 2;
const UP = new T.Vector3(0, 1, 0);
const X_AXIS = new T.Vector3(1, 0, 0);

const EZ_SPECIES = new Set([
  'ezCamphor',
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
const boundsCache = new Map();
const canopyCache = new Map();
const barkMaterials = new Map();
const leafMaterials = new Map();
const textureCache = new Map();

const breeze = { value: 0 };
const frost = { value: 0 };
const warmth = { value: 0 };
const inkMix = { value: 1 };
const viewer = { value: new T.Vector3() };
// Extended progressive LOD swap thresholds (in meters) aligned with 60 / 90 / 120m comfort bands & 90+ FPS budget:
//  - Inside 60m, trees are already 100% lush Hero detail; all progressive growth occurs quietly out at 56-128m!
//  - LOD 1 <-> LOD 2 swaps at  88m / 100m while Tier 2.0 hero twigs & extra leaves bloom in 82m -> 55m (scale=0 at >=82m!)
//  - Far soft scalloped canopy clouds (Tier -1.0) retract smoothly inward across 114m -> 80m inside bloomed Tier 1.0
//  - LOD 0 <-> LOD 1 swaps at 136m / 150m while Tier 1.0 mid foliage & boughs bloom in 128m -> 88m (scale=0 at >=128m!)
const thresholds = { near: [88, 100], middle: [136, 150] };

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
    leafTint: 0x84ae68,
    barkTint: 0x776654,
    alphaTest: 0.42,
    widthBias: 1.18,
    lods: [
      {
        levels: 0, angle: {}, children: {},
        force: { x: 0, y: 1, z: 0, strength: 0.006 },
        gnarliness: { 0: 0.04 }, length: { 0: 27 }, radius: { 0: 1.44 },
        sections: { 0: 3 }, segments: { 0: 4 }, start: {}, taper: { 0: 0.72 }, twist: { 0: 0.08 },
        leaves: { angle: 56, count: 6, start: 0.36, size: 22.8, sizeVariance: 0.24 },
      },
      {
        levels: 1, angle: { 1: 54 }, children: { 0: 5 },
        force: { x: 0, y: 1, z: 0, strength: 0.006 },
        gnarliness: { 0: 0.06, 1: 0.14 }, length: { 0: 27, 1: 14.8 }, radius: { 0: 1.44, 1: 0.68 },
        sections: { 0: 4, 1: 3 }, segments: { 0: 5, 1: 3 }, start: { 1: 0.38 }, taper: { 0: 0.70, 1: 0.68 }, twist: { 0: -0.14, 1: 0.18 },
        leaves: { angle: 46, count: 3, start: 0.16, size: 14.2, sizeVariance: 0.30 },
      },
      {
        levels: 2, angle: { 1: 54, 2: 56 }, children: { 0: 6, 1: 3 }, starLeaves: true, innerLeaves: 1,
        force: { x: 0, y: 1, z: 0, strength: 0.005 },
        gnarliness: { 0: 0.08, 1: 0.17, 2: 0.19 }, length: { 0: 29, 1: 14.5, 2: 10.2 }, radius: { 0: 1.50, 1: 0.72, 2: 0.60 },
        sections: { 0: 7, 1: 4, 2: 2 }, segments: { 0: 7, 1: 4, 2: 3 }, start: { 1: 0.36, 2: 0.16 }, taper: { 0: 0.72, 1: 0.60, 2: 0.74 }, twist: { 0: -0.18, 1: 0.28, 2: 0.10 },
        leaves: { angle: 44, count: 3, start: 0.08, size: 9.8, sizeVariance: 0.36 },
      },
    ],
  },

  // 2. 水杉 / 池杉 (Metasequoia glyptostroboides) — tall slender feathery pyramidal spire
  ezMetasequoia: {
    seed: 64109,
    type: 'evergreen',
    barkType: 'pine',
    leafType: 'pine',
    leafTint: 0xa5be68, // Fresh warm feathered sage-olive green spires
    barkTint: 0x7e5f48,
    alphaTest: 0.36,
    widthBias: 0.58,
    lods: [
      {
        levels: 0, angle: {}, children: {},
        force: { x: 0, y: 1, z: 0, strength: 0.004 },
        gnarliness: { 0: 0.018 }, length: { 0: 54 }, radius: { 0: 1.12 },
        sections: { 0: 4 }, segments: { 0: 4 }, start: {}, taper: { 0: 0.80 }, twist: { 0: 0 },
        leaves: { angle: 64, count: 8, start: 0.18, size: 22.0, sizeVariance: 0.20 },
      },
      {
        levels: 1, angle: { 1: 82 }, children: { 0: 12 },
        force: { x: 0, y: 1, z: 0, strength: 0.003 },
        gnarliness: { 0: 0.02, 1: 0.04 }, length: { 0: 56, 1: 16.5 }, radius: { 0: 1.12, 1: 0.28 },
        sections: { 0: 6, 1: 2 }, segments: { 0: 5, 1: 3 }, start: { 1: 0.18 }, taper: { 0: 0.78, 1: 0.74 }, twist: { 0: 0, 1: 0 },
        leaves: { angle: 34, count: 2, start: 0.14, size: 14.5, sizeVariance: 0.20 },
      },
      {
        levels: 1, angle: { 1: 84 }, children: { 0: 24 }, starLeaves: true,
        force: { x: 0, y: 1, z: 0, strength: 0.003 },
        gnarliness: { 0: 0.025, 1: 0.06 }, length: { 0: 58, 1: 18.2 }, radius: { 0: 1.22, 1: 0.30 },
        sections: { 0: 8, 1: 3 }, segments: { 0: 7, 1: 3 }, start: { 1: 0.15 }, taper: { 0: 0.78, 1: 0.74 }, twist: { 0: 0, 1: 0 },
        leaves: { angle: 34, count: 3, start: 0.08, size: 9.6, sizeVariance: 0.24 },
      },
    ],
  },

  // 3. 马尾松 (Pinus massoniana) — sculpted mountain-ridge umbrella/tiered pine
  ezPine: {
    seed: 13977,
    type: 'evergreen',
    barkType: 'pine',
    leafType: 'pine',
    leafTint: 0x6c8c68,
    barkTint: 0x6f5a4a,
    alphaTest: 0.36,
    widthBias: 0.94,
    lods: [
      {
        levels: 0, angle: {}, children: {},
        force: { x: 0, y: 1, z: 0, strength: -0.002 },
        gnarliness: { 0: 0.04 }, length: { 0: 44 }, radius: { 0: 1.05 },
        sections: { 0: 4 }, segments: { 0: 4 }, start: {}, taper: { 0: 0.74 }, twist: { 0: 0 },
        leaves: { angle: 66, count: 7, start: 0.26, size: 22.5, sizeVariance: 0.22 },
      },
      {
        levels: 1, angle: { 1: 98 }, children: { 0: 10 },
        force: { x: 0, y: 1, z: 0, strength: -0.003 },
        gnarliness: { 0: 0.05, 1: 0.07 }, length: { 0: 46, 1: 18.5 }, radius: { 0: 1.05, 1: 0.34 },
        sections: { 0: 6, 1: 2 }, segments: { 0: 5, 1: 3 }, start: { 1: 0.24 }, taper: { 0: 0.72, 1: 0.72 }, twist: { 0: 0, 1: 0 },
        leaves: { angle: 38, count: 2, start: 0.16, size: 14.2, sizeVariance: 0.22 },
      },
      {
        levels: 1, angle: { 1: 102 }, children: { 0: 24 }, starLeaves: true,
        force: { x: 0, y: 1, z: 0, strength: -0.003 },
        gnarliness: { 0: 0.07, 1: 0.11 }, length: { 0: 48, 1: 21.0 }, radius: { 0: 1.14, 1: 0.36 },
        sections: { 0: 8, 1: 3 }, segments: { 0: 7, 1: 3 }, start: { 1: 0.20 }, taper: { 0: 0.72, 1: 0.72 }, twist: { 0: 0, 1: 0 },
        leaves: { angle: 38, count: 3, start: 0.10, size: 9.6, sizeVariance: 0.26 },
      },
    ],
  },

  // 4. 鸡爪槭 / 枫香 / 无患子 (Acer palmatum / Liquidambar) — airy tiered warm olive-ochre seasonal accents
  ezMaple: {
    seed: 78431,
    type: 'deciduous',
    barkType: 'willow',
    leafType: 'ash',
    leafTint: 0xdfa854, // Warm sunlit tawny-ochre / golden-olive West Lake accent (matches real photo)
    barkTint: 0x76675b,
    alphaTest: 0.42,
    widthBias: 1.24,
    lods: [
      {
        levels: 0, angle: {}, children: {},
        force: { x: 0, y: 1, z: 0, strength: 0.004 },
        gnarliness: { 0: 0.08 }, length: { 0: 24 }, radius: { 0: 1.15 },
        sections: { 0: 3 }, segments: { 0: 4 }, start: {}, taper: { 0: 0.74 }, twist: { 0: 0.14 },
        leaves: { angle: 62, count: 6, start: 0.30, size: 22.0, sizeVariance: 0.28 },
      },
      {
        levels: 1, angle: { 1: 64 }, children: { 0: 5 },
        force: { x: 0, y: 1, z: 0, strength: 0.004 },
        gnarliness: { 0: 0.09, 1: 0.18 }, length: { 0: 25, 1: 15.2 }, radius: { 0: 1.16, 1: 0.62 },
        sections: { 0: 4, 1: 3 }, segments: { 0: 5, 1: 3 }, start: { 1: 0.32 }, taper: { 0: 0.72, 1: 0.70 }, twist: { 0: 0.16, 1: -0.14 },
        leaves: { angle: 50, count: 3, start: 0.14, size: 13.8, sizeVariance: 0.32 },
      },
      {
        levels: 2, angle: { 1: 62, 2: 58 }, children: { 0: 6, 1: 3 }, starLeaves: true, innerLeaves: 1,
        force: { x: 0, y: 1, z: 0, strength: 0.004 },
        gnarliness: { 0: 0.11, 1: 0.20, 2: 0.22 }, length: { 0: 26, 1: 15.0, 2: 10.2 }, radius: { 0: 1.22, 1: 0.65, 2: 0.56 },
        sections: { 0: 7, 1: 4, 2: 2 }, segments: { 0: 7, 1: 4, 2: 3 }, start: { 1: 0.28, 2: 0.14 }, taper: { 0: 0.74, 1: 0.62, 2: 0.74 }, twist: { 0: 0.18, 1: -0.20, 2: 0.12 },
        leaves: { angle: 46, count: 3, start: 0.08, size: 9.4, sizeVariance: 0.38 },
      },
    ],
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
    lods: [
      {
        levels: 0, angle: {}, children: {},
        force: { x: 0, y: 1, z: 0, strength: 0.006 },
        gnarliness: { 0: 0.05 }, length: { 0: 20 }, radius: { 0: 1.18 },
        sections: { 0: 3 }, segments: { 0: 4 }, start: {}, taper: { 0: 0.70 }, twist: { 0: 0.10 },
        leaves: { angle: 58, count: 6, start: 0.22, size: 22.0, sizeVariance: 0.24 },
      },
      {
        levels: 1, angle: { 1: 56 }, children: { 0: 5 },
        force: { x: 0, y: 1, z: 0, strength: 0.006 },
        gnarliness: { 0: 0.07, 1: 0.14 }, length: { 0: 21, 1: 12.8 }, radius: { 0: 1.20, 1: 0.64 },
        sections: { 0: 4, 1: 3 }, segments: { 0: 5, 1: 3 }, start: { 1: 0.24 }, taper: { 0: 0.68, 1: 0.68 }, twist: { 0: 0.12, 1: -0.10 },
        leaves: { angle: 48, count: 3, start: 0.12, size: 13.8, sizeVariance: 0.28 },
      },
      {
        levels: 2, angle: { 1: 56, 2: 54 }, children: { 0: 6, 1: 3 }, starLeaves: true, innerLeaves: 1,
        force: { x: 0, y: 1, z: 0, strength: 0.005 },
        gnarliness: { 0: 0.09, 1: 0.18, 2: 0.18 }, length: { 0: 22, 1: 12.8, 2: 8.8 }, radius: { 0: 1.26, 1: 0.66, 2: 0.56 },
        sections: { 0: 6, 1: 4, 2: 2 }, segments: { 0: 7, 1: 4, 2: 3 }, start: { 1: 0.20, 2: 0.12 }, taper: { 0: 0.70, 1: 0.62, 2: 0.72 }, twist: { 0: 0.15, 1: -0.15, 2: 0.08 },
        leaves: { angle: 46, count: 3, start: 0.06, size: 9.6, sizeVariance: 0.32 },
      },
    ],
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
    lods: [
      {
        levels: 0, angle: {}, children: {},
        force: { x: 0, y: 0.88, z: 0.46, strength: 0.042 },
        gnarliness: { 0: 0.06 }, length: { 0: 25 }, radius: { 0: 1.40 },
        sections: { 0: 4 }, segments: { 0: 4 }, start: {}, taper: { 0: 0.70 }, twist: { 0: 0.06 },
        leaves: { angle: 64, count: 7, start: 0.24, size: 23.5, sizeVariance: 0.24 },
      },
      {
        levels: 1, angle: { 1: 58 }, children: { 0: 6 },
        force: { x: 0, y: 0.86, z: 0.50, strength: 0.038 },
        gnarliness: { 0: 0.07, 1: 0.15 }, length: { 0: 26, 1: 15.2 }, radius: { 0: 1.42, 1: 0.68 },
        sections: { 0: 5, 1: 3 }, segments: { 0: 5, 1: 3 }, start: { 1: 0.26 }, taper: { 0: 0.70, 1: 0.66 }, twist: { 0: -0.10, 1: 0.14 },
        leaves: { angle: 54, count: 3, start: 0.12, size: 14.8, sizeVariance: 0.28 },
      },
      {
        levels: 2, angle: { 1: 58, 2: 60 }, children: { 0: 6, 1: 3 }, starLeaves: true, innerLeaves: 1,
        force: { x: 0, y: 0.85, z: 0.52, strength: 0.034 },
        gnarliness: { 0: 0.09, 1: 0.18, 2: 0.20 }, length: { 0: 27, 1: 15.2, 2: 10.8 }, radius: { 0: 1.50, 1: 0.70, 2: 0.60 },
        sections: { 0: 7, 1: 4, 2: 2 }, segments: { 0: 7, 1: 4, 2: 3 }, start: { 1: 0.22, 2: 0.14 }, taper: { 0: 0.72, 1: 0.60, 2: 0.72 }, twist: { 0: -0.12, 1: 0.18, 2: 0.10 },
        leaves: { angle: 52, count: 3, start: 0.06, size: 10.2, sizeVariance: 0.34 },
      },
    ],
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
    lods: [
      {
        levels: 0, angle: {}, children: {},
        force: { x: 0, y: 0.80, z: 0.60, strength: 0.055 },
        gnarliness: { 0: 0.07 }, length: { 0: 24 }, radius: { 0: 1.26 },
        sections: { 0: 4 }, segments: { 0: 4 }, start: {}, taper: { 0: 0.68 }, twist: { 0: 0.08 },
        leaves: { angle: 74, count: 8, start: 0.20, size: 22.8, sizeVariance: 0.26 },
      },
      {
        levels: 1, angle: { 1: 68 }, children: { 0: 6 },
        force: { x: 0, y: 0.76, z: 0.64, strength: 0.048 },
        gnarliness: { 0: 0.08, 1: 0.16 }, length: { 0: 25, 1: 15.8 }, radius: { 0: 1.28, 1: 0.62 },
        sections: { 0: 5, 1: 3 }, segments: { 0: 5, 1: 3 }, start: { 1: 0.24 }, taper: { 0: 0.68, 1: 0.68 }, twist: { 0: 0.10, 1: -0.10 },
        leaves: { angle: 66, count: 3, start: 0.10, size: 15.0, sizeVariance: 0.30 },
      },
      {
        levels: 2, angle: { 1: 68, 2: 72 }, children: { 0: 6, 1: 3 }, starLeaves: true, innerLeaves: 1,
        force: { x: 0, y: 0.72, z: 0.68, strength: 0.044 },
        gnarliness: { 0: 0.10, 1: 0.20, 2: 0.22 }, length: { 0: 26, 1: 15.4, 2: 11.8 }, radius: { 0: 1.35, 1: 0.64, 2: 0.52 },
        sections: { 0: 7, 1: 4, 2: 2 }, segments: { 0: 7, 1: 4, 2: 3 }, start: { 1: 0.20, 2: 0.12 }, taper: { 0: 0.70, 1: 0.62, 2: 0.76 }, twist: { 0: 0.12, 1: -0.14, 2: 0.08 },
        leaves: { angle: 64, count: 3, start: 0.05, size: 10.4, sizeVariance: 0.36 },
      },
    ],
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
    lods: [
      {
        levels: 0, angle: {}, children: {},
        force: { x: 0, y: 1, z: 0, strength: 0.010 },
        gnarliness: { 0: 0.05 }, length: { 0: 28 }, radius: { 0: 1.30 },
        sections: { 0: 3 }, segments: { 0: 4 }, start: {}, taper: { 0: 0.70 }, twist: { 0: 0.10 },
        leaves: { angle: 54, count: 6, start: 0.40, size: 22.8, sizeVariance: 0.26 },
      },
      {
        levels: 1, angle: { 1: 52 }, children: { 0: 5 },
        force: { x: 0, y: 1, z: 0, strength: 0.010 },
        gnarliness: { 0: 0.06, 1: 0.13 }, length: { 0: 28, 1: 15.6 }, radius: { 0: 1.32, 1: 0.65 },
        sections: { 0: 4, 1: 3 }, segments: { 0: 5, 1: 3 }, start: { 1: 0.40 }, taper: { 0: 0.70, 1: 0.68 }, twist: { 0: 0.15, 1: -0.14 },
        leaves: { angle: 42, count: 3, start: 0.16, size: 14.4, sizeVariance: 0.32 },
      },
      {
        levels: 2, angle: { 1: 50, 2: 54 }, children: { 0: 6, 1: 3 }, starLeaves: true, innerLeaves: 1,
        force: { x: 0, y: 1, z: 0, strength: 0.010 },
        gnarliness: { 0: 0.08, 1: 0.16, 2: 0.18 }, length: { 0: 30, 1: 15.2, 2: 10.6 }, radius: { 0: 1.38, 1: 0.68, 2: 0.58 },
        sections: { 0: 7, 1: 4, 2: 2 }, segments: { 0: 7, 1: 4, 2: 3 }, start: { 1: 0.36, 2: 0.16 }, taper: { 0: 0.72, 1: 0.60, 2: 0.74 }, twist: { 0: 0.20, 1: -0.20, 2: 0.10 },
        leaves: { angle: 42, count: 3, start: 0.08, size: 9.8, sizeVariance: 0.36 },
      },
    ],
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
    lods: [
      {
        levels: 0, angle: {}, children: {},
        force: { x: 0, y: 1, z: 0, strength: 0.012 },
        gnarliness: { 0: 0.04 }, length: { 0: 28 }, radius: { 0: 1.24 },
        sections: { 0: 3 }, segments: { 0: 4 }, start: {}, taper: { 0: 0.72 }, twist: { 0: 0.08 },
        leaves: { angle: 56, count: 6, start: 0.38, size: 21.5, sizeVariance: 0.25 },
      },
      {
        levels: 1, angle: { 1: 55 }, children: { 0: 5 },
        force: { x: 0, y: 1, z: 0, strength: 0.014 },
        gnarliness: { 0: 0.06, 1: 0.13 }, length: { 0: 28, 1: 14.0 }, radius: { 0: 1.25, 1: 0.62 },
        sections: { 0: 4, 1: 3 }, segments: { 0: 5, 1: 3 }, start: { 1: 0.38 }, taper: { 0: 0.72, 1: 0.68 }, twist: { 0: 0.14, 1: -0.12 },
        leaves: { angle: 44, count: 3, start: 0.14, size: 13.4, sizeVariance: 0.30 },
      },
      {
        levels: 2, angle: { 1: 54, 2: 56 }, children: { 0: 6, 1: 3 }, starLeaves: true, innerLeaves: 1,
        force: { x: 0, y: 1, z: 0, strength: 0.012 },
        gnarliness: { 0: 0.08, 1: 0.17, 2: 0.19 }, length: { 0: 30, 1: 14.2, 2: 9.8 }, radius: { 0: 1.32, 1: 0.66, 2: 0.58 },
        sections: { 0: 7, 1: 4, 2: 2 }, segments: { 0: 7, 1: 4, 2: 3 }, start: { 1: 0.34, 2: 0.14 }, taper: { 0: 0.74, 1: 0.62, 2: 0.74 }, twist: { 0: 0.18, 1: -0.18, 2: 0.08 },
        leaves: { angle: 42, count: 3, start: 0.08, size: 9.4, sizeVariance: 0.34 },
      },
    ],
  },
};

// Single-Skeleton Zero-Pop LOD Generator:
// Builds ONE master botanical tree per species (exact trunk curve, primary boughs, twigs, and foliage lobes),
// computes ONE shared height/width normalization + lakeLean transform, and emits all 3 LOD meshes [LOD 0, LOD 1, LOD 2]
// from that exact same skeleton so approaching a tree ONLY refines detail without EVER changing silhouette or lean!
function generateEzTreeAllLODs(preset) {
  const hero = preset.lods[2];
  const rng = new EzRNG(preset.seed);
  const masterBranches = [];
  const masterLeaves = [];

  const queue = [{
    origin: new T.Vector3(0, -1.8, 0),
    orientation: new T.Euler(),
    length: hero.length[0] + 1.8,
    radius: hero.radius[0],
    level: 0,
    boughId: 0,
    sectionCount: hero.sections[0],
    segmentCount: hero.segments[0],
  }];

  const qForceTarget = new T.Vector3(hero.force.x, hero.force.y, hero.force.z).normalize();
  const qForce = new T.Quaternion().setFromUnitVectors(UP, qForceTarget);
  let nextBoughId = 1;

  const recordLeaf = (origin, orientation, sizeMult, boughId, isLakePuff = false) => {
    const size = hero.leaves.size * sizeMult * (1 + rng.random(hero.leaves.sizeVariance, -hero.leaves.sizeVariance));
    const center = new T.Vector3(0, size * 0.5, 0).applyEuler(orientation).add(origin);
    masterLeaves.push({
      origin: origin.clone(),
      orientation: orientation.clone(),
      center,
      size,
      boughId,
      isLakePuff,
    });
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
      if (i === branch.sectionCount && branch.level === hero.levels) {
        sectionRadius = 0.05;
      } else if (preset.type === 'deciduous') {
        sectionRadius *= 1 - (hero.taper[branch.level] ?? 0.7) * progress;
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

      const gnarl = Math.max(1, 1 / Math.sqrt(sectionRadius)) * (hero.gnarliness[branch.level] ?? 0.08);
      sectionOrientation.x += rng.random(gnarl, -gnarl);
      sectionOrientation.z += rng.random(gnarl, -gnarl);

      const qSection = new T.Quaternion().setFromEuler(sectionOrientation);
      const qTwist = new T.Quaternion().setFromAxisAngle(UP, hero.twist[branch.level] ?? 0);
      qSection.multiply(qTwist);
      qSection.rotateTowards(qForce, Math.abs(hero.force.strength) / sectionRadius);
      sectionOrientation.setFromQuaternion(qSection);
    }

    masterBranches.push({
      level: branch.level,
      boughId: branch.boughId,
      sections,
    });

    if (preset.type === 'deciduous') {
      const last = sections[sections.length - 1];
      if (branch.level < hero.levels) {
        const contBoughId = branch.level === 0 ? nextBoughId++ : branch.boughId;
        queue.push({
          origin: last.origin,
          orientation: last.orientation,
          length: hero.length[branch.level + 1] * 0.85,
          radius: last.radius,
          level: branch.level + 1,
          boughId: contBoughId,
          sectionCount: hero.sections[branch.level + 1],
          segmentCount: hero.segments[branch.level + 1],
        });
      } else {
        recordLeaf(last.origin, last.orientation, 1.0, branch.boughId);
      }
    } else if (branch.level === 0) {
      const top = sections[sections.length - 1];
      recordLeaf(top.origin, top.orientation, 0.72, 99);
    }

    if (branch.level === hero.levels) {
      const radialOffset = rng.random();
      for (let i = 0; i < hero.leaves.count; i++) {
        const leafStart = rng.random(1.0, hero.leaves.start);
        const sIdx = Math.min(sections.length - 1, Math.floor(leafStart * (sections.length - 1)));
        const sA = sections[sIdx];
        const sB = sections[Math.min(sections.length - 1, sIdx + 1)];
        const alpha = (leafStart * (sections.length - 1)) - sIdx;
        const leafOrigin = new T.Vector3().lerpVectors(sA.origin, sB.origin, alpha);
        const qA = new T.Quaternion().setFromEuler(sA.orientation);
        const qB = new T.Quaternion().setFromEuler(sB.orientation);
        const parentOri = new T.Euler().setFromQuaternion(qA.slerp(qB, alpha));
        const radialAngle = TAU * (radialOffset + i / hero.leaves.count);
        const q1 = new T.Quaternion().setFromAxisAngle(X_AXIS, (hero.leaves.angle * Math.PI) / 180);
        const q2 = new T.Quaternion().setFromAxisAngle(UP, radialAngle);
        const q3 = new T.Quaternion().setFromEuler(parentOri);
        const leafOri = new T.Euler().setFromQuaternion(q3.multiply(q2.multiply(q1)));
        const spireMult = preset.type === 'evergreen' ? (1.16 - 0.64 * leafStart) : 1.0;
        recordLeaf(leafOrigin, leafOri, spireMult, branch.boughId);
      }
    } else {
      const childCount = hero.children[branch.level] ?? 4;
      const nextLevel = branch.level + 1;
      const radialOffset = rng.random();
      if (hero.innerLeaves && branch.level === 1 && sections.length >= 3) {
        for (let k = 0; k < hero.innerLeaves; k++) {
          const midIdx = Math.min(sections.length - 1, 1 + Math.floor(((k + 0.5) / hero.innerLeaves) * (sections.length - 1)));
          const sec = sections[midIdx];
          recordLeaf(sec.origin, sec.orientation, 0.88, branch.boughId);
        }
      }
      for (let i = 0; i < childCount; i++) {
        const childStart = rng.random(1.0, hero.start[nextLevel] ?? 0.35);
        const sIdx = Math.min(sections.length - 1, Math.floor(childStart * (sections.length - 1)));
        const sA = sections[sIdx];
        const sB = sections[Math.min(sections.length - 1, sIdx + 1)];
        const alpha = (childStart * (sections.length - 1)) - sIdx;
        const origin = new T.Vector3().lerpVectors(sA.origin, sB.origin, alpha);
        const radius = (hero.radius[nextLevel] ?? 0.65) * ((1 - alpha) * sA.radius + alpha * sB.radius);
        const qA = new T.Quaternion().setFromEuler(sA.orientation);
        const qB = new T.Quaternion().setFromEuler(sB.orientation);
        const parentOri = new T.Euler().setFromQuaternion(qA.slerp(qB, alpha));
        const radialAngle = TAU * (radialOffset + i / childCount);
        const q1 = new T.Quaternion().setFromAxisAngle(X_AXIS, ((hero.angle[nextLevel] ?? 52) * Math.PI) / 180);
        const q2 = new T.Quaternion().setFromAxisAngle(UP, radialAngle);
        const q3 = new T.Quaternion().setFromEuler(parentOri);
        const childOri = new T.Euler().setFromQuaternion(q3.multiply(q2.multiply(q1)));
        const childLen = (hero.length[nextLevel] ?? 10) * (preset.type === 'evergreen' ? (1.06 - childStart * 0.85) : 1.0);
        // Group evergreen whorls into 6 stacked height bands for zero-pop LOD 0 spire lobes;
        // deciduous trees assign each Level-1 primary bough its own lobe ID!
        const childBoughId = branch.level === 0
          ? (preset.type === 'evergreen' ? 1 + Math.min(5, Math.floor(childStart * 6)) : nextBoughId++)
          : branch.boughId;
        queue.push({
          origin,
          orientation: childOri,
          length: childLen,
          radius: Math.max(0.08, radius),
          level: nextLevel,
          boughId: childBoughId,
          sectionCount: hero.sections[nextLevel] ?? 3,
          segmentCount: hero.segments[nextLevel] ?? 3,
        });
      }
    }
  }

  // Hydrophilic lakeside low-skirting canopy clusters (+Z faces open lake!), shared across all 3 LODs!
  if (preset.lakeLean) {
    const baseH = hero.length[0];
    const puffCount = 9;
    for (let i = 0; i < puffCount; i++) {
      const f = (i + 0.5) / puffCount;
      const az = (f - 0.5) * Math.PI * 1.15;
      const rad = baseH * (0.34 + 0.20 * Math.sin(f * Math.PI));
      const px = Math.sin(az) * rad;
      const pz = Math.cos(az) * rad + baseH * 0.16;
      const py = baseH * (0.19 + 0.24 * Math.sin(f * Math.PI) + rng.random(0.08, -0.04));
      const drapeOri = new T.Euler(0.45 + rng.random(0.28, -0.10), az, rng.random(0.18, -0.18));
      recordLeaf(new T.Vector3(px, py, pz), drapeOri, 1.10, 100 + Math.min(2, Math.floor(f * 3)), true);
    }
  }

  // Helper: emit a branch tube sampled strictly from masterSections with per-vertex pivot & progressive bloom tier
  const emitBranchTube = (bVerts, bNormals, bUvs, bPivots, bDetails, bIndices, branch, segCount, sampleIdx, useFlute, detailTier, stagger) => {
    const indexOffset = bVerts.length / 3;
    const { sections, level } = branch;
    const pivot = sections[0].origin;
    for (let r = 0; r < sampleIdx.length; r++) {
      const sec = sections[sampleIdx[r]];
      let firstV, firstN, firstUv;
      for (let j = 0; j < segCount; j++) {
        const angle = (TAU * j) / segCount;
        const flute = useFlute && level === 0 && segCount >= 5
          ? 1 + 0.09 * Math.exp(-sec.progress * 4.5) * Math.sin(angle * 4 + 0.5) : 1;
        const radial = new T.Vector3(Math.cos(angle), 0, Math.sin(angle));
        const vertex = radial.clone().multiplyScalar(sec.radius * flute).applyEuler(sec.orientation).add(sec.origin);
        const normal = radial.clone().applyEuler(sec.orientation).normalize();
        const u = j / segCount;
        const v = (r % 2 === 0) ? 0 : 1;
        bVerts.push(vertex.x, vertex.y, vertex.z);
        bNormals.push(normal.x, normal.y, normal.z);
        bUvs.push(u, v);
        bPivots.push(pivot.x, pivot.y, pivot.z);
        bDetails.push(detailTier, stagger);
        if (j === 0) { firstV = vertex; firstN = normal; firstUv = v; }
      }
      bVerts.push(firstV.x, firstV.y, firstV.z);
      bNormals.push(firstN.x, firstN.y, firstN.z);
      bUvs.push(1, firstUv);
      bPivots.push(pivot.x, pivot.y, pivot.z);
      bDetails.push(detailTier, stagger);
    }
    const N = segCount + 1;
    for (let r = 0; r < sampleIdx.length - 1; r++) {
      for (let j = 0; j < segCount; j++) {
        const v1 = indexOffset + r * N + j;
        const v2 = indexOffset + r * N + (j + 1);
        const v3 = v1 + N;
        const v4 = v2 + N;
        bIndices.push(v1, v3, v2, v2, v3, v4);
      }
    }
  };

  const emitLeafCluster = (lVerts, lNormals, lUvs, lPivots, lDetails, lIndices, origin, orientation, width, mode, detailTier, stagger, height = width, pivotOverride = null) => {
    let baseIdx = lVerts.length / 3;
    const pivot = pivotOverride ?? origin;
    const n = origin.clone().sub(new T.Vector3(0, hero.length[0] * 0.52, 0)).normalize();
    if (n.lengthSq() < 0.01) n.set(0, 1, 0);
    const emitQuad = (rotY, tiltX = 0) => {
      const eRot = new T.Euler(tiltX, rotY, 0);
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
        lPivots.push(pivot.x, pivot.y, pivot.z);
        lDetails.push(detailTier, stagger);
      }
      lUvs.push(0, 1, 0, 0, 1, 0, 1, 1);
      lIndices.push(baseIdx, baseIdx + 1, baseIdx + 2, baseIdx, baseIdx + 2, baseIdx + 3);
      baseIdx += 4;
    };
    if (mode === 'star') {
      emitQuad(0, 0.14);
      emitQuad(Math.PI / 3, -0.10);
      emitQuad((Math.PI * 2) / 3, 0.12);
    } else if (mode === 'extra') {
      // Single extra angled plane sprouting at Tier 2.0 to enrich Tier 1.0 crossed cards into 3D star tufts
      emitQuad(Math.PI / 4, 0.18);
    } else {
      emitQuad(0, 0);
      emitQuad(Math.PI / 2, 0);
    }
  };

  // Group masterLeaves by boughId lobe and split cleanly into additive progressive tiers:
  //  - farLobes (Tier -1.0): soft scalloped organic canopy clouds matching exact 3D lobe bounds (retracts inward 84m -> 36m)
  //  - midLeaves (Tier 1.0): outer silhouette & primary leaf clusters (sprouts outward 102m -> 44m)
  //  - heroLeaves (Tier 2.0): dense inner/twig leaves + extra volumetric 3rd planes (sprouts outward 37m -> 10m)
  const lobes = new Map();
  for (const leaf of masterLeaves) {
    if (!lobes.has(leaf.boughId)) lobes.set(leaf.boughId, []);
    lobes.get(leaf.boughId).push(leaf);
  }

  const farLobes = [];
  const midLeaves = [];
  const heroExtraLeaves = [];
  let lobeIdx = 0;
  for (const group of lobes.values()) {
    let minX = Infinity, minY = Infinity, minZ = Infinity;
    let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
    for (const leaf of group) {
      const r = leaf.size * 0.50;
      minX = Math.min(minX, leaf.center.x - r); maxX = Math.max(maxX, leaf.center.x + r);
      minY = Math.min(minY, leaf.center.y - r); maxY = Math.max(maxY, leaf.center.y + r);
      minZ = Math.min(minZ, leaf.center.z - r); maxZ = Math.max(maxZ, leaf.center.z + r);
    }
    const cx = (minX + maxX) * 0.5;
    const cy = (minY + maxY) * 0.5;
    const cz = (minZ + maxZ) * 0.5;
    // Slight 1.06x padding compensates for the organic scalloped edge mask so visible crown matches midLeaves 1:1
    const cardW = Math.max(maxX - minX, maxZ - minZ) * 1.06;
    const cardH = Math.max(hero.leaves.size * 1.02, (maxY - minY) * 1.06);
    farLobes.push({
      origin: new T.Vector3(cx, cy - cardH * 0.5, cz),
      center: new T.Vector3(cx, cy, cz),
      orientation: new T.Euler(0, lobeIdx * 0.55, 0),
      width: cardW,
      height: cardH,
      stagger: ((lobeIdx++ * 0.6180339887) % 1) * 2 - 1,
    });

    const ranked = group.map((leaf) => ({
      leaf,
      reach: Math.hypot(leaf.center.x, leaf.center.z) + leaf.center.y * 0.35,
    })).sort((a, b) => b.reach - a.reach);
    const keepCount = Math.max(Math.min(2, group.length), Math.ceil(group.length * 0.44));
    for (let i = 0; i < ranked.length; i++) {
      if (i < keepCount) midLeaves.push(ranked[i].leaf);
      else heroExtraLeaves.push(ranked[i].leaf);
    }
  }

  const pickSectionIndices = (len, stride) => {
    const out = [];
    for (let i = 0; i < len - 1; i += stride) out.push(i);
    if (out[out.length - 1] !== len - 1) out.push(len - 1);
    return out;
  };
  const hashStagger = (idx) => (((idx * 0.6180339887 + 0.173) % 1) * 2 - 1);

  // Build Additive Progressive LODs [LOD 0, LOD 1, LOD 2] with lean triangle counts & dot-free pivot bloom!
  const rawLODs = [0, 1, 2].map((detail) => {
    const bVerts = [], bNormals = [], bUvs = [], bPivots = [], bDetails = [], bIndices = [];
    const lVerts = [], lNormals = [], lUvs = [], lPivots = [], lDetails = [], lIndices = [];

    // 1. Bark geometry:
    //    - Tier 0.0 (Core): lean flared main trunk in ALL 3 LODs (~40-50 tris -> ultra-fast distant forests!)
    //    - Tier 1.0 (Mid): primary Level-1 boughs sprout smoothly 128m -> 88m (LOD 1 & LOD 2)
    //    - Tier 2.0 (Hero): fine Level-2 twigs & alternating conifer whorls sprout smoothly 82m -> 55m (LOD 2 only)
    let whorlIdx = 0;
    let bIdx = 0;
    for (const branch of masterBranches) {
      const len = branch.sections.length;
      const stag = hashStagger(bIdx++);
      if (branch.level === 0) {
        const seg = detail === 0 ? 3 : Math.min(5, hero.segments[0] ?? 5);
        const rings = detail === 0 ? [0, Math.floor(len / 3), Math.floor((2 * len) / 3), len - 1] : pickSectionIndices(len, 2);
        emitBranchTube(bVerts, bNormals, bUvs, bPivots, bDetails, bIndices, branch, seg, rings, detail > 0, 0, 0);
      } else if (branch.level === 1) {
        const isAltWhorl = preset.type === 'evergreen' && (whorlIdx++ % 2 !== 0);
        if (isAltWhorl) {
          if (detail === 2) {
            emitBranchTube(bVerts, bNormals, bUvs, bPivots, bDetails, bIndices, branch, 3, [0, len - 1], false, 2, stag);
          }
        } else if (detail >= 1) {
          const seg = 3;
          emitBranchTube(bVerts, bNormals, bUvs, bPivots, bDetails, bIndices, branch, seg, [0, Math.floor((len - 1) / 2), len - 1], false, 1, stag);
        }
      } else if (branch.level === 2 && detail === 2) {
        const seg = 3;
        emitBranchTube(bVerts, bNormals, bUvs, bPivots, bDetails, bIndices, branch, seg, pickSectionIndices(len, 1), false, 2, stag);
      }
    }

    // 2. Foliage geometry:
    //    - Tier -1.0 (Far soft organic canopy clouds): in ALL 3 LODs (~24-40 tris), smoothly retracts inward 114m -> 80m
    for (const lobe of farLobes) {
      emitLeafCluster(lVerts, lNormals, lUvs, lPivots, lDetails, lIndices, lobe.origin, lobe.orientation, lobe.width, 'cross', -1, lobe.stagger, lobe.height, lobe.center);
    }
    //    - Tier 1.0 (Mid lush primary leaf clusters): fuller 1.15x crossed cards, sprouts outward 128m -> 88m
    if (detail >= 1) {
      for (let i = 0; i < midLeaves.length; i++) {
        const leaf = midLeaves[i];
        emitLeafCluster(lVerts, lNormals, lUvs, lPivots, lDetails, lIndices, leaf.origin, leaf.orientation, leaf.size * 1.15, 'cross', 1, hashStagger(i + 17));
      }
    }
    //    - Tier 2.0 (Close hero volumetric lushness): 40% leaner crossed + selective 3rd planes, sprouts 82m -> 55m
    if (detail === 2) {
      for (let i = 0; i < midLeaves.length; i += 2) {
        const leaf = midLeaves[i];
        emitLeafCluster(lVerts, lNormals, lUvs, lPivots, lDetails, lIndices, leaf.origin, leaf.orientation, leaf.size * 1.08, 'extra', 2, hashStagger(i + 131));
      }
      for (let i = 0; i < heroExtraLeaves.length; i++) {
        const leaf = heroExtraLeaves[i];
        emitLeafCluster(lVerts, lNormals, lUvs, lPivots, lDetails, lIndices, leaf.origin, leaf.orientation, leaf.size * 1.08, 'cross', 2, hashStagger(i + 257));
      }
    }

    return { bVerts, bNormals, bUvs, bPivots, bDetails, bIndices, lVerts, lNormals, lUvs, lPivots, lDetails, lIndices };
  });

  // Compute ONE SHARED height/width normalization across all 3 LODs so exact scale & lean never vary
  let maxY = 1;
  for (const raw of rawLODs) {
    for (let i = 1; i < raw.lVerts.length; i += 3) if (raw.lVerts[i] > maxY) maxY = raw.lVerts[i];
    for (let i = 1; i < raw.bVerts.length; i += 3) if (raw.bVerts[i] > maxY) maxY = raw.bVerts[i];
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

  const normalizeBuf = (verts, pivots, isLeaf) => {
    const pos = new Float32Array(verts.length);
    const piv = new Float32Array(pivots.length);
    const col = new Float32Array(verts.length);
    const flex = new Float32Array((verts.length / 3) * 2);
    let maxR = 0.01;
    for (let i = 0; i < verts.length; i += 3) {
      const [x, y, z] = transformPoint(verts[i], verts[i + 1], verts[i + 2], isLeaf);
      pos[i] = x; pos[i + 1] = y; pos[i + 2] = z;
      const [px, py, pz] = transformPoint(pivots[i], pivots[i + 1], pivots[i + 2], isLeaf);
      piv[i] = px; piv[i + 1] = py; piv[i + 2] = pz;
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
    return { pos, piv, col, flex };
  };

  return rawLODs.map(({ bVerts, bNormals, bUvs, bPivots, bDetails, bIndices, lVerts, lNormals, lUvs, lPivots, lDetails, lIndices }) => {
    const bNorm = normalizeBuf(bVerts, bPivots, false);
    const bark = new T.BufferGeometry();
    bark.setAttribute('position', new T.BufferAttribute(bNorm.pos, 3));
    bark.setAttribute('normal', new T.BufferAttribute(new Float32Array(bNormals), 3));
    bark.setAttribute('uv', new T.BufferAttribute(new Float32Array(bUvs), 2));
    bark.setAttribute('color', new T.BufferAttribute(bNorm.col, 3));
    bark.setAttribute('plantFlex', new T.BufferAttribute(bNorm.flex, 2));
    bark.setAttribute('plantPivot', new T.BufferAttribute(bNorm.piv, 3));
    bark.setAttribute('plantDetail', new T.BufferAttribute(new Float32Array(bDetails), 2));
    bark.setIndex(bIndices);
    bark.computeBoundingBox();
    bark.userData.shared = true;

    const lNorm = normalizeBuf(lVerts, lPivots, true);
    const foliage = new T.BufferGeometry();
    foliage.setAttribute('position', new T.BufferAttribute(lNorm.pos, 3));
    foliage.setAttribute('normal', new T.BufferAttribute(new Float32Array(lNormals), 3));
    foliage.setAttribute('uv', new T.BufferAttribute(new Float32Array(lUvs), 2));
    foliage.setAttribute('color', new T.BufferAttribute(lNorm.col, 3));
    foliage.setAttribute('plantFlex', new T.BufferAttribute(lNorm.flex, 2));
    foliage.setAttribute('plantPivot', new T.BufferAttribute(lNorm.piv, 3));
    foliage.setAttribute('plantDetail', new T.BufferAttribute(new Float32Array(lDetails), 2));
    foliage.setIndex(lIndices);
    foliage.computeBoundingBox();
    foliage.userData.shared = true;

    return { bark, foliage };
  });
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
   float dotNL = saturate( sun ) + .24 * saturate( .45 - sun );`
);
const canopyNormals = T.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', '');

// AAA Dot-Free Geometric Pivot-Scale Progressive Bloom + Organic Scalloped Far Canopy + Wind Sway
// Zero screen-door dither dots, zero pop, zero blocky corners, identical across BOTH color & shadow passes!
function injectEzWindAndCrossfade(shader, isLeaf, isDepth = false) {
  shader.uniforms.uPlantTime = breeze;
  shader.uniforms.uTreeViewer = viewer;

  shader.vertexShader = `attribute vec2 plantFlex;\nattribute vec3 plantPivot;\nattribute vec2 plantDetail;\nuniform float uPlantTime;\nuniform vec3 uTreeViewer;\nvarying float vEzDist;\nvarying float vEzFarLobe;\nvarying float vEzStagger;\n` + shader.vertexShader
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      vec3 ezSeed = modelMatrix[3].xyz;
      #ifdef USE_INSTANCING
      ezSeed += mat3(modelMatrix) * instanceMatrix[3].xyz;
      #endif
      vEzDist = distance(ezSeed, uTreeViewer);
      float ezTier = plantDetail.x;
      vEzStagger = plantDetail.y;
      vEzFarLobe = ezTier < -0.5 ? 1.0 : 0.0;
      float ezGrowth = 1.0;
      if (ezTier < -0.5) {
        // Far soft organic canopy cloud: 100% >= 114m, smoothly retracts inward 108m -> 80m inside bloomed Tier 1.0
        float d = vEzDist + vEzStagger * ${meters(6)};
        ezGrowth = smoothstep(${meters(80)}, ${meters(108)}, d);
      } else if (ezTier > 1.5) {
        // Hero close-up twigs & extra volumetric leaves: 0% >= 82m, quietly blooms IN 78m -> 58m (100% full inside ~60m!)
        float d = vEzDist + vEzStagger * ${meters(4)};
        ezGrowth = 1.0 - smoothstep(${meters(58)}, ${meters(78)}, d);
      } else if (ezTier > 0.5) {
        // Mid lush primary leaves & Level-1 boughs: 0% >= 128m, smoothly blooms IN 122m -> 88m
        float d = vEzDist + vEzStagger * ${meters(6)};
        ezGrowth = 1.0 - smoothstep(${meters(88)}, ${meters(122)}, d);
      }
      transformed = mix(plantPivot, transformed, ezGrowth);
      float ezPhase = ezSeed.x * 11.3 + ezSeed.z * 7.9;
      float ezT = uPlantTime * 0.92 + ezPhase;
      float ezBend = sin(ezT) + 0.30 * sin(ezT * 0.47 + ezPhase * 0.13);
      float ezFlutter = sin(uPlantTime * 5.2 + ezPhase + position.y * 12.0);
      transformed.x += (ezBend * plantFlex.x + ezFlutter * plantFlex.y) * ezGrowth;
      transformed.z += ((cos(ezT * 0.82) * plantFlex.x + ezFlutter * plantFlex.y) * 0.42) * ezGrowth;
    `);

  shader.fragmentShader = `varying float vEzDist;\nvarying float vEzFarLobe;\nvarying float vEzStagger;\n` + shader.fragmentShader;

  if (isLeaf) {
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <map_fragment>', `
        #ifdef USE_MAP
          // Gentle mip softness on far lobes softens internal leaf noise without bleeding into quad corners
          vec4 sampledDiffuseColor = texture2D( map, vMapUv, vEzFarLobe * 0.95 );
          #ifdef DECODE_VIDEO_TEXTURE
            sampledDiffuseColor = sRGBTransferEOTF( sampledDiffuseColor );
          #endif
          diffuseColor *= sampledDiffuseColor;
        #endif
        if (vEzFarLobe > 0.5) {
          // Organic scalloped cloud/canopy silhouette mask — billowing soft clusters afar, NEVER blocky square corners!
          vec2 p = vMapUv * 2.0 - 1.0;
          float r = length(p);
          float ang = atan(p.y, p.x + 1e-5);
          float scallop = 0.74 + 0.10 * sin(ang * 5.0 + vEzStagger * 6.2831) + 0.05 * cos(ang * 9.0 - vEzStagger * 4.7);
          float cloudMask = smoothstep(scallop + 0.08, scallop - 0.34, r);
          diffuseColor.a = mix(diffuseColor.a, max(diffuseColor.a, 0.76), 0.56) * cloudMask;
        } else {
          vec2 ezFp = vec2(length(dFdx(vMapUv)), length(dFdy(vMapUv))) * 512.0;
          float ezMip = log2(max(1.0, max(min(ezFp.x, ezFp.y), 0.25 * max(ezFp.x, ezFp.y))));
          diffuseColor.a *= (1.0 + clamp(ezMip * 0.34, 0.0, 1.05));
        }
      `);
  }

  if (isDepth) return;

  shader.uniforms.uPlantFrost = frost;
  shader.uniforms.uPlantWarmth = warmth;
  shader.uniforms.uTreeInkMix = inkMix;

  if (isLeaf) {
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <normal_fragment_begin>', canopyNormals)
      .replace('#include <lights_lambert_pars_fragment>', leafBackscatter);
  }

  shader.fragmentShader = `uniform float uPlantFrost, uPlantWarmth, uTreeInkMix;\n` + shader.fragmentShader
    .replace('#include <opaque_fragment>', `
      float ezLum = dot(outgoingLight, vec3(0.2126, 0.7152, 0.0722));
      outgoingLight = mix(outgoingLight, vec3(ezLum), 0.12 + 0.48 * uPlantFrost);
      outgoingLight += vec3(0.020, 0.028, 0.040) * uPlantFrost;
      outgoingLight *= mix(vec3(1.0), vec3(1.16, 1.03, 0.78), uPlantWarmth);
      float ezFar = (1.0 - exp(-pow(vEzDist / ${meters(360)}, 1.45))) * uTreeInkMix;
      vec3 deepWoodInk = vec3(ezLum * 0.72, ezLum * 0.88, ezLum * 0.66);
      outgoingLight = mix(outgoingLight, deepWoodInk, ezFar * 0.56);
      outgoingLight *= 1.0 - ezFar * 0.14;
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
    mat.onBeforeCompile = (shader) => injectEzWindAndCrossfade(shader, false, false);
    mat.customProgramCacheKey = () => `ez-bark-xfade-${barkType}`;
    const depth = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking });
    depth.userData.shared = true;
    depth.onBeforeCompile = (shader) => injectEzWindAndCrossfade(shader, false, true);
    depth.customProgramCacheKey = () => `ez-bark-depth-xfade`;
    barkMaterials.set(key, { material: mat, depth });
  }
  return barkMaterials.get(key);
}

function getEzLeafMaterial(leafType, tint, alphaTest) {
  const key = `${leafType}/${tint}`;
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
    mat.onBeforeCompile = (shader) => injectEzWindAndCrossfade(shader, true, false);
    mat.customProgramCacheKey = () => `ez-leaf-xfade-${leafType}`;
    const depth = new T.MeshDepthMaterial({
      depthPacking: T.RGBADepthPacking,
      map,
      alphaTest,
      side: T.DoubleSide,
    });
    depth.userData.shared = true;
    depth.onBeforeCompile = (shader) => injectEzWindAndCrossfade(shader, true, true);
    depth.customProgramCacheKey = () => `ez-leaf-depth-xfade`;
    leafMaterials.set(key, { material: mat, depth });
  }
  return leafMaterials.get(key);
}

export function ezTreeLevels(kind) {
  if (!levelCache.has(kind)) {
    const preset = SPECIES_PRESETS[kind];
    const levels = generateEzTreeAllLODs(preset);
    const bounds = new T.Box3();
    for (const { bark, foliage } of levels) {
      bounds.union(bark.boundingBox);
      bounds.union(foliage.boundingBox);
    }
    bounds.expandByScalar(0.05);
    const sphere = bounds.getBoundingSphere(new T.Sphere());
    for (const { bark, foliage } of levels) {
      bark.boundingSphere = foliage.boundingSphere = sphere;
    }
    levelCache.set(kind, levels);
    boundsCache.set(kind, bounds);
  }
  return levelCache.get(kind);
}

export function ezBounds(kind) {
  ezTreeLevels(kind);
  return boundsCache.get(kind);
}

export function ezCanopyBounds(kind) {
  if (!canopyCache.has(kind)) {
    const b = ezBounds(kind);
    const trunkR = Math.min(0.14, (b.max.x - b.min.x) * 0.16);
    canopyCache.set(kind, [
      new T.Box3(new T.Vector3(-trunkR, b.min.y, -trunkR), new T.Vector3(trunkR, 0.34, trunkR)),
      new T.Box3(new T.Vector3(b.min.x * 0.85, 0.34, b.min.z * 0.85), new T.Vector3(b.max.x * 0.85, 0.72, b.max.z * 0.85)),
      new T.Box3(new T.Vector3(b.min.x * 0.72, 0.72, b.min.z * 0.72), new T.Vector3(b.max.x * 0.72, b.max.y, b.max.z * 0.72)),
    ]);
  }
  return canopyCache.get(kind);
}

export function createEzTree(kind, count) {
  const preset = SPECIES_PRESETS[kind];
  const levels = ezTreeLevels(kind);
  const wood = getEzBarkMaterial(preset.barkType, preset.barkTint);
  const leaves = getEzLeafMaterial(preset.leafType, preset.leafTint, preset.alphaTest);
  const Layer = count === undefined ? T.Mesh : T.InstancedMesh;
  const trunk = new Layer(levels[0].bark, wood.material, count);
  const crown = new Layer(levels[0].foliage, leaves.material, count);
  if (trunk.isInstancedMesh) crown.instanceMatrix = trunk.instanceMatrix;
  trunk.add(crown);
  for (const [layer, depth] of [[trunk, wood.depth], [crown, leaves.depth]]) {
    layer.castShadow = true;
    layer.receiveShadow = true;
    layer.customDepthMaterial = depth;
    layer.userData.gazePass = true;
  }
  trunk.userData.plantKind = kind;
  trunk.userData.treeDetail = 0;
  return trunk;
}

export function updateEzTreeLOD(tree, distance) {
  const current = tree.userData.treeDetail;
  const near = thresholds.near[current === 2 ? 1 : 0];
  const middle = thresholds.middle[current === 0 ? 0 : 1];
  const detail = distance < meters(near) ? 2 : distance < meters(middle) ? 1 : 0;
  if (detail === current) return;
  const { bark, foliage } = ezTreeLevels(tree.userData.plantKind)[detail];
  tree.geometry = bark;
  tree.children[0].geometry = foliage;
  tree.userData.treeDetail = detail;
}

export function setEzTreeWind(time, position) {
  breeze.value = time;
  if (position) viewer.value.copy(position);
}

export function setEzTreeSeason(theme) {
  frost.value = theme === 'snow' ? 1 : theme === 'winter' ? 0.25 : 0;
  warmth.value = theme === 'amber' ? 0.63 : theme === 'winter' ? 0.35 : 0;
}

export function setEzTreeInkMix(value) {
  inkMix.value = value;
}

export const ezWoodlandSpecies = [...EZ_SPECIES];

// Ultra-lightweight distant mountain forest impostors (strictly for unreachable outer mountains beyond the Air Wall):
// Only 6 triangles per tree (3 star-crossed sculpted canopy cards), single shared draw call, ZERO bark sub-mesh,
// ZERO shadow casting, and built-in painterly smoky-ink softening so unreachable outer peaks look misty & run effortlessly!
const farGeomCache = new Map();
const farMatCache = new Map();

export function farMountainGeometry(kind) {
  if (!farGeomCache.has(kind)) {
    const isPine = kind === 'farPine';
    const pos = [], norm = [], uv = [], col = [], flex = [], idx = [];
    const baseW = isPine ? 0.40 : 0.66;
    const topW = isPine ? 0.08 : 0.44;
    const y0 = -0.08;
    const y1 = 1.0;
    for (let k = 0; k < 3; k++) {
      const a = (k * Math.PI) / 3;
      const c = Math.cos(a), s = Math.sin(a);
      const b = pos.length / 3;
      // Tapered upright canopy card (billowing dome for broadleaf, slender spire for pine)
      pos.push(
        -c * baseW, y0, -s * baseW,
         c * baseW, y0,  s * baseW,
         c * topW,  y1,  s * topW,
        -c * topW,  y1, -s * topW,
      );
      norm.push(0, 0.72, 0.68, 0, 0.72, 0.68, 0, 0.96, 0.28, 0, 0.96, 0.28);
      uv.push(0, 0, 1, 0, 1, 1, 0, 1);
      // Darker grounded base → sunlit misty crown top
      col.push(0.56, 0.58, 0.54, 0.56, 0.58, 0.54, 0.98, 1.02, 0.94, 0.98, 1.02, 0.94);
      flex.push(0, 0, 0, 0, 0.015, 0.006, 0.015, 0.006);
      idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
    const geom = new T.BufferGeometry();
    geom.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geom.setAttribute('normal', new T.Float32BufferAttribute(norm, 3));
    geom.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    geom.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    geom.setAttribute('plantFlex', new T.Float32BufferAttribute(flex, 2));
    geom.setIndex(idx);
    geom.computeBoundingBox();
    geom.computeBoundingSphere();
    geom.userData.shared = true;
    farGeomCache.set(kind, geom);
  }
  return farGeomCache.get(kind);
}

export function farMountainMaterial(kind) {
  if (!farMatCache.has(kind)) {
    const isPine = kind === 'farPine';
    const map = loadEzTexture(`leaves/${isPine ? 'pine' : 'oak'}_color.png`, { color: true });
    const mat = new T.MeshLambertMaterial({
      map,
      color: isPine ? 0x628060 : 0x7b9e62,
      alphaTest: 0.34,
      side: T.DoubleSide,
      vertexColors: true,
    });
    mat.userData.shared = true;
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uPlantFrost = frost;
      shader.uniforms.uPlantWarmth = warmth;
      shader.uniforms.uTreeInkMix = inkMix;
      shader.vertexShader = `varying float vFarDist;\n` + shader.vertexShader
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vec3 farSeed = modelMatrix[3].xyz;
          #ifdef USE_INSTANCING
          farSeed += mat3(modelMatrix) * instanceMatrix[3].xyz;
          #endif
          vFarDist = distance(farSeed, cameraPosition);
        `);
      shader.fragmentShader = `uniform float uPlantFrost, uPlantWarmth, uTreeInkMix;\nvarying float vFarDist;\n` + shader.fragmentShader
        .replace('#include <normal_fragment_begin>', canopyNormals)
        .replace('#include <lights_lambert_pars_fragment>', leafBackscatter)
        .replace('#include <opaque_fragment>', `
          float flum = dot(outgoingLight, vec3(0.2126, 0.7152, 0.0722));
          outgoingLight = mix(outgoingLight, vec3(flum), 0.12 + 0.48 * uPlantFrost);
          outgoingLight += vec3(0.020, 0.028, 0.040) * uPlantFrost;
          outgoingLight *= mix(vec3(1.0), vec3(1.16, 1.03, 0.78), uPlantWarmth);
          // Identical continuous distance ink curve as inner 3D trees — zero brightness seam!
          float farFade = (1.0 - exp(-pow(vFarDist / ${meters(360)}, 1.45))) * uTreeInkMix;
          vec3 farMistInk = vec3(flum * 0.72, flum * 0.88, flum * 0.66);
          outgoingLight = mix(outgoingLight, farMistInk, farFade * 0.56);
          outgoingLight *= 1.0 - farFade * 0.14;
          #include <opaque_fragment>
        `);
    };
    mat.customProgramCacheKey = () => `ez-far-mountain-${kind}`;
    farMatCache.set(kind, mat);
  }
  return farMatCache.get(kind);
}
