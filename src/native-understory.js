import * as T from 'three';
import { meters } from './world.js';

/**
 * Chinese subtropical native woodland & lakeside understory generator for Hangzhou West Lake:
 *  - fernCyrtomium  (贯众 / 鳞毛蕨 Cyrtomium fortunei): arching pinnate rosette fern
 *  - fernWoodwardia (狗脊蕨 / 凤尾蕨 Woodwardia japonica): tall fountain-arching moist-slope fern
 *  - fernBracken    (芒萁 Dicranopteris pedata): forked hillside mat fern
 *  - herbOphiopogon (麦冬 / 沿阶草 / 菖蒲 Ophiopogon japonicus): lush curving lakeside ribbon clump
 *  - shrubAzalea    (杜鹃 / 茶梅 Rhododendron / Camellia): multi-cushion evergreen forest shrub
 *  - shrubShore     (滨水海桐 / 迎春灌丛): low billowing lakeside bush sealing shore tree bases
 *
 * Pure procedural BufferGeometry (3 LOD tiers, wind-flex attribute, zero external textures, Node-safe).
 */

const TAU = Math.PI * 2;
const UNDERSTORY_SPECIES = new Set([
  'fernCyrtomium',
  'fernWoodwardia',
  'fernBracken',
  'herbOphiopogon',
  'shrubAzalea',
  'shrubShore',
]);

const geometryCache = new Map();
const boundsCache = new Map();

const breeze = { value: 0 };
const frost = { value: 0 };
const warmth = { value: 0 };
const styleInkMix = { value: 1 };

export function isNativeUnderstory(kind) {
  return UNDERSTORY_SPECIES.has(kind);
}

export const nativeUnderstorySpecies = [...UNDERSTORY_SPECIES];

function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

class UnderstoryBuilder {
  constructor() {
    this.positions = [];
    this.normals = [];
    this.colors = [];
    this.flex = [];
    this.indices = [];
  }

  addVertex(x, y, z, nx, ny, nz, r, g, b, sway, flutter) {
    const idx = this.positions.length / 3;
    this.positions.push(x, y, z);
    this.normals.push(nx, ny, nz);
    this.colors.push(r, g, b);
    this.flex.push(sway, flutter);
    return idx;
  }

  addTri(a, b, c) {
    this.indices.push(a, b, c);
  }

  // Sculpt an arching pinnate fern frond (central spine + scalloped leaflet pairs tapering to tip)
  addPinnateFrond({ azimuth, length, maxWidth, archHeight, droop, segs, baseColor, tipColor, swayAmp, tiltX = 0 }) {
    const cosA = Math.cos(azimuth);
    const sinA = Math.sin(azimuth);
    const rx = -sinA;
    const rz = cosA;

    const ringIdx = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const along = t * length;
      // Graceful botanical arch: rises steeply from crown, arches outward, droops smoothly at tip
      const y = -0.02 + Math.sin(t * Math.PI * 0.82) * archHeight - droop * t * t * t + Math.sin(tiltX) * along * 0.25;
      const cx = cosA * along;
      const cz = sinA * along;

      // Pinnate width profile: narrow petiole at base, crisp deeply serrated feather pinnae along rachis
      const envelope = Math.sin(Math.pow(t, 0.72) * Math.PI) * (1 - 0.22 * t);
      const pinnaNotch = segs >= 6 && i > 0 && i < segs ? (i % 2 === 0 ? 1.0 : 0.28) : 1.0;
      const halfW = maxWidth * 0.5 * envelope * pinnaNotch;
      const vFold = halfW * 0.14; // gentle V-cup along rachis catches light cleanly

      const r = T.MathUtils.lerp(baseColor[0], tipColor[0], t);
      const g = T.MathUtils.lerp(baseColor[1], tipColor[1], t);
      const b = T.MathUtils.lerp(baseColor[2], tipColor[2], t);

      // Upward-and-outward frond normal
      const nx = cosA * 0.25;
      const ny = 0.94;
      const nz = sinA * 0.25;
      const sway = swayAmp * t * t;
      const flutter = swayAmp * 0.45 * t;

      if (i === 0 || i === segs || halfW < 0.004) {
        const c = this.addVertex(cx, y, cz, nx, ny, nz, r, g, b, sway, flutter);
        ringIdx.push([c, c, c]);
      } else {
        const left = this.addVertex(cx - rx * halfW, y + vFold, cz - rz * halfW, nx - rx * 0.2, ny, nz - rz * 0.2, r * 1.05, g * 1.06, b * 1.02, sway, flutter);
        const mid = this.addVertex(cx, y - vFold * 0.3, cz, nx, ny, nz, r * 0.82, g * 0.86, b * 0.80, sway, flutter * 0.5);
        const right = this.addVertex(cx + rx * halfW, y + vFold, cz + rz * halfW, nx + rx * 0.2, ny, nz + rz * 0.2, r * 1.05, g * 1.06, b * 1.02, sway, flutter);
        ringIdx.push([left, mid, right]);
      }
    }

    for (let i = 0; i < segs; i++) {
      const a = ringIdx[i];
      const b = ringIdx[i + 1];
      if (a[0] === a[2] && b[0] !== b[2]) {
        this.addTri(a[1], b[0], b[1]);
        this.addTri(a[1], b[1], b[2]);
      } else if (b[0] === b[2] && a[0] !== a[2]) {
        this.addTri(a[0], b[1], a[1]);
        this.addTri(a[1], b[1], a[2]);
      } else if (a[0] !== a[2] && b[0] !== b[2]) {
        this.addTri(a[0], b[0], a[1]);
        this.addTri(a[1], b[0], b[1]);
        this.addTri(a[1], b[1], a[2]);
        this.addTri(a[2], b[1], b[2]);
      }
    }
  }

  // Sculpt a lush organic leafy mound cushion (for multi-tiered woodland & lakeside shrubs)
  addFoliageCushion(cx, cy, cz, rx, ry, rz, mode, baseColor, topColor, rand, swayAmp) {
    // Lean faceted cushions (8 / 20 / 32 tris vs 80 tris) cut shrub triangle budget by ~72% while keeping bumpy silhouettes
    const ico = mode === 'octa0' ? new T.OctahedronGeometry(1, 0)
      : mode === 'octa1' ? new T.OctahedronGeometry(1, 1)
        : new T.IcosahedronGeometry(1, 0);
    const pos = ico.attributes.position;
    const idx = ico.index;
    const base = this.positions.length / 3;
    const p = new T.Vector3();
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i);
      // Organic leafy bumpiness so shrubs read as natural clusters, never smooth balls
      const lump = 0.82 + 0.26 * Math.sin(p.x * 4.7 + p.y * 3.9 + cx * 5) * Math.cos(p.z * 4.3 - p.y * 2.8 + cz * 5)
        + 0.12 * (rand() - 0.5);
      const px = cx + p.x * rx * lump;
      const py = cy + (p.y < 0 ? p.y * 0.68 : p.y) * ry * lump;
      const pz = cz + p.z * rz * lump;
      const h = T.MathUtils.clamp((py - (cy - ry * 0.65)) / (ry * 1.7), 0, 1);
      const shade = 0.62 + 0.42 * h + 0.08 * (p.y * 0.5 + 0.5);
      const r = T.MathUtils.lerp(baseColor[0], topColor[0], h) * shade;
      const g = T.MathUtils.lerp(baseColor[1], topColor[1], h) * shade;
      const b = T.MathUtils.lerp(baseColor[2], topColor[2], h) * shade;
      const n = p.clone().normalize();
      this.addVertex(px, py, pz, n.x, n.y, n.z, r, g, b, swayAmp * Math.max(0, py), swayAmp * 0.35);
    }
    if (idx) {
      for (let i = 0; i < idx.count; i += 3) {
        this.addTri(base + idx.getX(i), base + idx.getX(i + 1), base + idx.getX(i + 2));
      }
    } else {
      for (let i = 0; i < pos.count; i += 3) {
        this.addTri(base + i, base + i + 1, base + i + 2);
      }
    }
    ico.dispose();
  }

  build() {
    const geom = new T.BufferGeometry();
    geom.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3));
    geom.setAttribute('normal', new T.Float32BufferAttribute(this.normals, 3));
    geom.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3));
    geom.setAttribute('plantFlex', new T.Float32BufferAttribute(this.flex, 2));
    geom.setIndex(this.indices);
    geom.computeVertexNormals();
    geom.computeBoundingBox();
    geom.computeBoundingSphere();
    geom.userData.shared = true;
    return geom;
  }
}

function buildUnderstoryGeometry(kind, detail) {
  const b = new UnderstoryBuilder();

  if (kind === 'fernCyrtomium') {
    // 贯众 / 鳞毛蕨: compact shady forest-floor rosette of feathery dark-emerald pinnate fronds
    const rand = seeded(3101 + detail * 7);
    const fronds = detail === 2 ? 7 : detail === 1 ? 5 : 3;
    const segs = detail === 2 ? 5 : detail === 1 ? 4 : 2;
    for (let i = 0; i < fronds; i++) {
      const inner = i >= Math.ceil(fronds * 0.62);
      const az = (i * 2.39996) + (rand() - 0.5) * 0.35;
      b.addPinnateFrond({
        azimuth: az,
        length: inner ? 0.64 + rand() * 0.22 : 0.98 + rand() * 0.28,
        maxWidth: inner ? 0.26 + rand() * 0.05 : 0.34 + rand() * 0.06,
        archHeight: inner ? 0.64 + rand() * 0.15 : 0.44 + rand() * 0.15,
        droop: inner ? 0.14 : 0.28,
        segs,
        baseColor: [0.09, 0.20, 0.07],
        tipColor: [0.22, 0.41, 0.13],
        swayAmp: 0.055,
      });
    }
  } else if (kind === 'fernWoodwardia') {
    // 狗脊蕨 / 凤尾蕨: tall sweeping feathery fountain fern thriving on moist West Lake hillsides
    const rand = seeded(4217 + detail * 11);
    const fronds = detail === 2 ? 6 : detail === 1 ? 4 : 3;
    const segs = detail === 2 ? 5 : detail === 1 ? 4 : 2;
    for (let i = 0; i < fronds; i++) {
      const az = (i * 2.39996) + (rand() - 0.5) * 0.28;
      const tier = i / fronds;
      b.addPinnateFrond({
        azimuth: az,
        length: 1.08 + (1 - tier) * 0.38 + rand() * 0.18,
        maxWidth: 0.31 + rand() * 0.07,
        archHeight: 0.68 + tier * 0.28 + rand() * 0.12,
        droop: 0.44 + (1 - tier) * 0.18,
        segs,
        baseColor: [0.11, 0.24, 0.08],
        tipColor: [0.27, 0.48, 0.15],
        swayAmp: 0.072,
      });
    }
  } else if (kind === 'fernBracken') {
    // 芒萁: forked spreading subtropical hillside fern mat
    const rand = seeded(5381 + detail * 13);
    const stems = detail === 2 ? 6 : detail === 1 ? 4 : 3;
    const segs = detail === 2 ? 4 : detail === 1 ? 3 : 2;
    for (let i = 0; i < stems; i++) {
      const az = (i * TAU) / stems + (rand() - 0.5) * 0.42;
      b.addPinnateFrond({
        azimuth: az,
        length: 0.90 + rand() * 0.36,
        maxWidth: 0.40 + rand() * 0.10,
        archHeight: 0.52 + rand() * 0.22,
        droop: 0.24 + rand() * 0.12,
        segs,
        baseColor: [0.14, 0.26, 0.08],
        tipColor: [0.31, 0.47, 0.14],
        swayAmp: 0.062,
      });
    }
  } else if (kind === 'herbOphiopogon') {
    // 麦冬 / 沿阶草 / 蝴蝶花: lush dense fountain-clump evergreen groundcover
    const rand = seeded(6197 + detail * 17);
    const blades = detail === 2 ? 8 : detail === 1 ? 5 : 3;
    const segs = detail === 2 ? 3 : 2;
    for (let i = 0; i < blades; i++) {
      const az = (i * 2.39996) + (rand() - 0.5) * 0.4;
      b.addPinnateFrond({
        azimuth: az,
        length: 0.65 + rand() * 0.45,
        maxWidth: 0.16 + rand() * 0.04,
        archHeight: 0.56 + rand() * 0.34,
        droop: 0.48 + rand() * 0.22,
        segs,
        baseColor: [0.10, 0.24, 0.08],
        tipColor: [0.24, 0.45, 0.14],
        swayAmp: 0.075,
      });
    }
  } else if (kind === 'shrubAzalea') {
    // 杜鹃 / 山茶 / 林下常绿灌木: preserve all 5 cushions across LOD 0/1/2 so silhouette NEVER pops!
    const rand = seeded(7411);
    const cushions = [
      [0.00, 0.52, 0.00, 0.58, 0.44, 0.54],
      [-0.36, 0.36, 0.22, 0.42, 0.34, 0.40],
      [0.38, 0.38, -0.18, 0.44, 0.35, 0.42],
      [0.12, 0.34, 0.38, 0.38, 0.30, 0.38],
      [-0.22, 0.34, -0.34, 0.40, 0.32, 0.38],
    ];
    for (let i = 0; i < cushions.length; i++) {
      const [cx, cy, cz, rx, ry, rz] = cushions[i];
      const mode = detail === 2 ? (i < 2 ? 'octa1' : 'ico0') : detail === 1 ? (i < 2 ? 'ico0' : 'octa0') : 'octa0';
      b.addFoliageCushion(cx, cy, cz, rx, ry, rz, mode, [0.12, 0.26, 0.10], [0.28, 0.48, 0.18], rand, 0.025);
    }
  } else if (kind === 'shrubShore') {
    // 滨水海桐 / 迎春灌丛: preserve all 5 cushions across LOD 0/1/2 so shoreline silhouette NEVER pops!
    const rand = seeded(8527);
    const cushions = [
      [0.00, 0.50, 0.14, 0.68, 0.44, 0.62],
      [-0.46, 0.36, 0.26, 0.48, 0.34, 0.48],
      [0.48, 0.38, 0.22, 0.50, 0.35, 0.48],
      [0.08, 0.26, 0.54, 0.52, 0.30, 0.44], // lakeside low drape puff
      [-0.24, 0.40, -0.24, 0.42, 0.34, 0.38],
    ];
    for (let i = 0; i < cushions.length; i++) {
      const [cx, cy, cz, rx, ry, rz] = cushions[i];
      const mode = detail === 2 ? (i < 2 ? 'octa1' : 'ico0') : detail === 1 ? (i < 2 ? 'ico0' : 'octa0') : 'octa0';
      b.addFoliageCushion(cx, cy, cz, rx, ry, rz, mode, [0.14, 0.30, 0.10], [0.32, 0.54, 0.19], rand, 0.028);
    }
  }

  return b.build();
}

export function understoryGeometry(kind, detail = 1) {
  const key = `${kind}/${detail}`;
  if (!geometryCache.has(key)) {
    geometryCache.set(key, buildUnderstoryGeometry(kind, detail));
  }
  return geometryCache.get(key);
}

export function understoryBounds(kind) {
  if (!boundsCache.has(kind)) {
    const box = new T.Box3();
    for (const d of [0, 1, 2]) box.union(understoryGeometry(kind, d).boundingBox);
    box.expandByScalar(0.06);
    boundsCache.set(kind, box);
  }
  return boundsCache.get(kind);
}

export const understoryMaterial = new T.MeshLambertMaterial({
  vertexColors: true,
  side: T.DoubleSide,
});
understoryMaterial.userData.shared = true;
understoryMaterial.onBeforeCompile = (shader) => {
  shader.uniforms.uPlantTime = breeze;
  shader.uniforms.uPlantFrost = frost;
  shader.uniforms.uPlantWarmth = warmth;
  shader.uniforms.uTreeInkMix = styleInkMix;

  shader.vertexShader = `attribute vec2 plantFlex;\nuniform float uPlantTime;\nvarying float vUnderDist;\n` + shader.vertexShader
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      vec3 uSeed = modelMatrix[3].xyz;
      #ifdef USE_INSTANCING
      uSeed += mat3(modelMatrix) * instanceMatrix[3].xyz;
      #endif
      float uPhase = uSeed.x * 13.1 + uSeed.z * 9.7;
      float uT = uPlantTime * 1.05 + uPhase;
      float uBend = sin(uT) + 0.32 * sin(uT * 0.53 + uPhase * 0.17);
      float uFlutter = sin(uPlantTime * 5.6 + uPhase + position.y * 11.0);
      transformed.x += uBend * plantFlex.x + uFlutter * plantFlex.y;
      transformed.z += (cos(uT * 0.86) * plantFlex.x + uFlutter * plantFlex.y) * 0.42;
      vUnderDist = distance(uSeed, cameraPosition);
    `);

  shader.fragmentShader = `uniform float uPlantFrost, uPlantWarmth, uTreeInkMix;\nvarying float vUnderDist;\n` + shader.fragmentShader
    .replace('#include <opaque_fragment>', `
      float uLum = dot(outgoingLight, vec3(0.2126, 0.7152, 0.0722));
      outgoingLight = mix(outgoingLight, vec3(uLum), 0.14 + 0.48 * uPlantFrost);
      outgoingLight += vec3(0.022, 0.030, 0.042) * uPlantFrost;
      outgoingLight *= mix(vec3(1.0), vec3(1.16, 1.03, 0.78), uPlantWarmth);
      float uFar = (1.0 - exp(-pow(vUnderDist / ${meters(360)}, 1.45))) * uTreeInkMix;
      vec3 deepUnder = vec3(uLum * 0.72, uLum * 0.88, uLum * 0.66);
      outgoingLight = mix(outgoingLight, deepUnder, uFar * 0.52);
      #include <opaque_fragment>
    `);
};
understoryMaterial.customProgramCacheKey = () => 'west-lake-native-understory';

export function setUnderstoryWind(time) {
  breeze.value = time;
}

export function setUnderstorySeason(theme) {
  frost.value = theme === 'snow' ? 1 : theme === 'winter' ? 0.25 : 0;
  warmth.value = theme === 'amber' ? 0.63 : theme === 'winter' ? 0.35 : 0;
}

export function setUnderstoryInkMix(value) {
  styleInkMix.value = value;
}
