import * as T from 'three';
import { meters } from './world.js';

/**
 * Procedural realistic West Lake woodland generator built directly on the
 * @dgreenheck/ez-tree v1.1.0 recursive branching, quaternion growth force,
 * and double-billboard leaf-cluster algorithm, paired with @dgreenheck/ez-tree's
 * authentic bark and foliage textures stored under /assets/ez-tree/.
 *
 * Node-safe (lazy texture loading) and 3-tier LOD instancing for 15,000+ dense
 * West Lake trees at 60-120+ FPS, with shared Ink-Wash distance darkening.
 */

const TAU = Math.PI * 2;
const UP = new T.Vector3(0, 1, 0);
const X_AXIS = new T.Vector3(1, 0, 0);

const EZ_SPECIES = new Set(['ezCamphor', 'ezAsh', 'ezPine', 'ezAspen']);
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
const thresholds = { near: [42, 54], middle: [122, 148] };

export function isEzWoodland(kind) {
  return EZ_SPECIES.has(kind);
}

// Exact @dgreenheck/ez-tree seeded RNG (from node_modules/@dgreenheck/ez-tree/src/lib/rng.js)
class EzRNG {
  constructor(seed) {
    this.m_w = 123456789;
    this.m_z = 987654321;
    this.mask = 0xffffffff;
    this.m_w = (123456789 + seed) & this.mask;
    this.m_z = (987654321 - seed) & this.mask;
  }
  random(max = 1, min = 0) {
    this.m_z = (36969 * (this.m_z & 65535) + (this.m_z >> 16)) & this.mask;
    this.m_w = (18000 * (this.m_w & 65535) + (this.m_w >> 16)) & this.mask;
    let result = ((this.m_z << 16) + (this.m_w & 65535)) >>> 0;
    result /= 4294967296;
    return (max - min) * result + min;
  }
}

// Presets adapted from @dgreenheck/ez-tree oak_medium, ash_medium, pine_medium, aspen_medium
// Tuned for Hangzhou West Lake's dense broadleaf camphor, plane/ash, pine/metasequoia, and lakeside woods.
const SPECIES_PRESETS = {
  ezCamphor: {
    seed: 35729,
    type: 'deciduous',
    barkType: 'oak',
    leafType: 'oak',
    leafTint: 0x5c8442, // Rich lush Hangzhou camphor green
    barkTint: 0x7b6a58,
    alphaTest: 0.42,
    widthBias: 1.16,
    lods: [
      // LOD 0 (far dense silhouette — ~48 tris/tree! Full lush crown volume)
      {
        levels: 0,
        angle: {},
        children: {},
        force: { x: 0, y: 1, z: 0, strength: 0.006 },
        gnarliness: { 0: 0.04 },
        length: { 0: 27 },
        radius: { 0: 1.42 },
        sections: { 0: 3 },
        segments: { 0: 4 },
        start: {},
        taper: { 0: 0.72 },
        twist: { 0: 0.08 },
        leaves: { angle: 56, count: 6, start: 0.44, size: 22.0, sizeVariance: 0.24 },
      },
      // LOD 1 (mid-range realistic branching — ~150 tris/tree)
      {
        levels: 1,
        angle: { 1: 54 },
        children: { 0: 5 },
        force: { x: 0, y: 1, z: 0, strength: 0.006 },
        gnarliness: { 0: 0.06, 1: 0.14 },
        length: { 0: 27, 1: 14.5 },
        radius: { 0: 1.44, 1: 0.68 },
        sections: { 0: 4, 1: 3 },
        segments: { 0: 5, 1: 3 },
        start: { 1: 0.46 },
        taper: { 0: 0.70, 1: 0.68 },
        twist: { 0: -0.14, 1: 0.18 },
        leaves: { angle: 46, count: 3, start: 0.18, size: 13.8, sizeVariance: 0.30 },
      },
      // LOD 2 (near full ez-tree 2-level branching & layered leaf cards — ~460 tris/tree)
      {
        levels: 2,
        angle: { 1: 54, 2: 56 },
        children: { 0: 6, 1: 3 },
        force: { x: 0, y: 1, z: 0, strength: 0.005 },
        gnarliness: { 0: 0.07, 1: 0.15, 2: 0.17 },
        length: { 0: 29, 1: 13.8, 2: 9.6 },
        radius: { 0: 1.46, 1: 0.72, 2: 0.62 },
        sections: { 0: 6, 1: 4, 2: 2 },
        segments: { 0: 6, 1: 4, 2: 3 },
        start: { 1: 0.45, 2: 0.20 },
        taper: { 0: 0.72, 1: 0.58, 2: 0.72 },
        twist: { 0: -0.18, 1: 0.28, 2: 0 },
        leaves: { angle: 44, count: 3, start: 0.14, size: 10.2, sizeVariance: 0.35 },
      },
    ],
  },
  ezAsh: {
    seed: 51423,
    type: 'deciduous',
    barkType: 'willow',
    leafType: 'ash',
    leafTint: 0x678f49,
    barkTint: 0x766959,
    alphaTest: 0.42,
    widthBias: 1.18,
    lods: [
      {
        levels: 0,
        angle: {},
        children: {},
        force: { x: 0, y: 1, z: 0, strength: 0.010 },
        gnarliness: { 0: 0.05 },
        length: { 0: 28 },
        radius: { 0: 1.30 },
        sections: { 0: 3 },
        segments: { 0: 4 },
        start: {},
        taper: { 0: 0.70 },
        twist: { 0: 0.10 },
        leaves: { angle: 54, count: 6, start: 0.42, size: 22.8, sizeVariance: 0.26 },
      },
      {
        levels: 1,
        angle: { 1: 52 },
        children: { 0: 5 },
        force: { x: 0, y: 1, z: 0, strength: 0.010 },
        gnarliness: { 0: 0.06, 1: 0.13 },
        length: { 0: 28, 1: 15.6 },
        radius: { 0: 1.32, 1: 0.65 },
        sections: { 0: 4, 1: 3 },
        segments: { 0: 5, 1: 3 },
        start: { 1: 0.42 },
        taper: { 0: 0.70, 1: 0.68 },
        twist: { 0: 0.15, 1: -0.14 },
        leaves: { angle: 42, count: 3, start: 0.16, size: 14.4, sizeVariance: 0.32 },
      },
      {
        levels: 2,
        angle: { 1: 50, 2: 54 },
        children: { 0: 6, 1: 3 },
        force: { x: 0, y: 1, z: 0, strength: 0.010 },
        gnarliness: { 0: 0.07, 1: 0.14, 2: 0.16 },
        length: { 0: 30, 1: 14.8, 2: 10.2 },
        radius: { 0: 1.34, 1: 0.68, 2: 0.58 },
        sections: { 0: 6, 1: 4, 2: 2 },
        segments: { 0: 6, 1: 4, 2: 3 },
        start: { 1: 0.40, 2: 0.18 },
        taper: { 0: 0.72, 1: 0.60, 2: 0.74 },
        twist: { 0: 0.20, 1: -0.20, 2: 0 },
        leaves: { angle: 42, count: 3, start: 0.12, size: 10.8, sizeVariance: 0.36 },
      },
    ],
  },
  ezPine: {
    seed: 13977,
    type: 'evergreen',
    barkType: 'pine',
    leafType: 'pine',
    leafTint: 0x456d44,
    barkTint: 0x6f5a4a,
    alphaTest: 0.36,
    widthBias: 0.94,
    lods: [
      // LOD 0 (~56 tris/tree! Full layered evergreen silhouette)
      {
        levels: 0,
        angle: {},
        children: {},
        force: { x: 0, y: 1, z: 0, strength: -0.002 },
        gnarliness: { 0: 0.03 },
        length: { 0: 44 },
        radius: { 0: 1.05 },
        sections: { 0: 4 },
        segments: { 0: 4 },
        start: {},
        taper: { 0: 0.74 },
        twist: { 0: 0 },
        leaves: { angle: 66, count: 7, start: 0.26, size: 22.5, sizeVariance: 0.22 },
      },
      // LOD 1 (~170 tris/tree)
      {
        levels: 1,
        angle: { 1: 98 },
        children: { 0: 10 },
        force: { x: 0, y: 1, z: 0, strength: -0.003 },
        gnarliness: { 0: 0.04, 1: 0.06 },
        length: { 0: 46, 1: 18.5 },
        radius: { 0: 1.05, 1: 0.34 },
        sections: { 0: 6, 1: 2 },
        segments: { 0: 5, 1: 3 },
        start: { 1: 0.24 },
        taper: { 0: 0.72, 1: 0.72 },
        twist: { 0: 0, 1: 0 },
        leaves: { angle: 38, count: 2, start: 0.16, size: 14.2, sizeVariance: 0.22 },
      },
      // LOD 2 (~440 tris/tree)
      {
        levels: 1,
        angle: { 1: 102 },
        children: { 0: 22 },
        force: { x: 0, y: 1, z: 0, strength: -0.003 },
        gnarliness: { 0: 0.05, 1: 0.08 },
        length: { 0: 48, 1: 20.5 },
        radius: { 0: 1.08, 1: 0.35 },
        sections: { 0: 8, 1: 3 },
        segments: { 0: 6, 1: 3 },
        start: { 1: 0.22 },
        taper: { 0: 0.72, 1: 0.72 },
        twist: { 0: 0, 1: 0 },
        leaves: { angle: 38, count: 3, start: 0.12, size: 10.2, sizeVariance: 0.24 },
      },
    ],
  },
  ezAspen: {
    seed: 22819,
    type: 'deciduous',
    barkType: 'oak',
    leafType: 'aspen',
    leafTint: 0x6f9446,
    barkTint: 0x817262,
    alphaTest: 0.42,
    widthBias: 1.10,
    lods: [
      {
        levels: 0,
        angle: {},
        children: {},
        force: { x: 0, y: 1, z: 0, strength: 0.012 },
        gnarliness: { 0: 0.04 },
        length: { 0: 28 },
        radius: { 0: 1.24 },
        sections: { 0: 3 },
        segments: { 0: 4 },
        start: {},
        taper: { 0: 0.72 },
        twist: { 0: 0.08 },
        leaves: { angle: 56, count: 6, start: 0.40, size: 21.5, sizeVariance: 0.25 },
      },
      {
        levels: 1,
        angle: { 1: 55 },
        children: { 0: 5 },
        force: { x: 0, y: 1, z: 0, strength: 0.014 },
        gnarliness: { 0: 0.06, 1: 0.13 },
        length: { 0: 28, 1: 14.0 },
        radius: { 0: 1.25, 1: 0.62 },
        sections: { 0: 4, 1: 3 },
        segments: { 0: 5, 1: 3 },
        start: { 1: 0.38 },
        taper: { 0: 0.72, 1: 0.68 },
        twist: { 0: 0.14, 1: -0.12 },
        leaves: { angle: 44, count: 3, start: 0.14, size: 13.4, sizeVariance: 0.30 },
      },
      {
        levels: 2,
        angle: { 1: 54, 2: 56 },
        children: { 0: 6, 1: 3 },
        force: { x: 0, y: 1, z: 0, strength: 0.012 },
        gnarliness: { 0: 0.07, 1: 0.15, 2: 0.17 },
        length: { 0: 30, 1: 13.8, 2: 9.5 },
        radius: { 0: 1.28, 1: 0.66, 2: 0.58 },
        sections: { 0: 6, 1: 4, 2: 2 },
        segments: { 0: 6, 1: 4, 2: 3 },
        start: { 1: 0.36, 2: 0.16 },
        taper: { 0: 0.74, 1: 0.62, 2: 0.74 },
        twist: { 0: 0.18, 1: -0.18, 2: 0 },
        leaves: { angle: 42, count: 3, start: 0.10, size: 10.0, sizeVariance: 0.34 },
      },
    ],
  },
};

function generateEzTreeLOD(preset, lodConfig) {
  const rng = new EzRNG(preset.seed);
  const bVerts = [], bNormals = [], bUvs = [], bIndices = [];
  const lVerts = [], lNormals = [], lUvs = [], lIndices = [];

  const queue = [{
    origin: new T.Vector3(0, -1.6, 0), // buried root foot so sloped hillsides never float
    orientation: new T.Euler(),
    length: lodConfig.length[0] + 1.6,
    radius: lodConfig.radius[0],
    level: 0,
    sectionCount: lodConfig.sections[0],
    segmentCount: lodConfig.segments[0],
  }];

  const qForceTarget = new T.Vector3(lodConfig.force.x, lodConfig.force.y, lodConfig.force.z).normalize();
  const qForce = new T.Quaternion().setFromUnitVectors(UP, qForceTarget);

  const addLeaf = (origin, orientation) => {
    const leafSize = lodConfig.leaves.size * (1 + rng.random(lodConfig.leaves.sizeVariance, -lodConfig.leaves.sizeVariance));
    const W = leafSize;
    const L = leafSize;
    let baseIdx = lVerts.length / 3;
    const emitQuad = (rotY) => {
      const eRot = new T.Euler(0, rotY, 0);
      const corners = [
        new T.Vector3(-W / 2, L, 0),
        new T.Vector3(-W / 2, 0, 0),
        new T.Vector3(W / 2, 0, 0),
        new T.Vector3(W / 2, L, 0),
      ];
      for (const c of corners) {
        c.applyEuler(eRot).applyEuler(orientation).add(origin);
        lVerts.push(c.x, c.y, c.z);
      }
      // Outward spherical canopy normal blends smoothly across double billboards
      const n = origin.clone().sub(new T.Vector3(0, lodConfig.length[0] * 0.55, 0)).normalize();
      if (n.lengthSq() < 0.01) n.set(0, 1, 0);
      for (let k = 0; k < 4; k++) lNormals.push(n.x, n.y, n.z);
      lUvs.push(0, 1, 0, 0, 1, 0, 1, 1);
      lIndices.push(baseIdx, baseIdx + 1, baseIdx + 2, baseIdx, baseIdx + 2, baseIdx + 3);
      baseIdx += 4;
    };
    emitQuad(0);
    emitQuad(Math.PI / 2);
  };

  while (queue.length > 0) {
    const branch = queue.shift();
    const indexOffset = bVerts.length / 3;
    const sectionOrientation = branch.orientation.clone();
    const sectionOrigin = branch.origin.clone();
    const sectionLength = branch.length / branch.sectionCount;
    const sections = [];

    for (let i = 0; i <= branch.sectionCount; i++) {
      let sectionRadius = branch.radius;
      if (i === branch.sectionCount && branch.level === lodConfig.levels) {
        sectionRadius = 0.05;
      } else if (preset.type === 'deciduous') {
        sectionRadius *= 1 - (lodConfig.taper[branch.level] ?? 0.7) * (i / branch.sectionCount);
      } else {
        sectionRadius *= 1 - 0.92 * (i / branch.sectionCount);
      }
      sectionRadius = Math.max(0.05, sectionRadius);

      let firstV, firstN, firstUv;
      for (let j = 0; j < branch.segmentCount; j++) {
        const angle = (TAU * j) / branch.segmentCount;
        const radial = new T.Vector3(Math.cos(angle), 0, Math.sin(angle));
        const vertex = radial.clone().multiplyScalar(sectionRadius).applyEuler(sectionOrientation).add(sectionOrigin);
        const normal = radial.clone().applyEuler(sectionOrientation).normalize();
        const u = j / branch.segmentCount;
        const v = (i % 2 === 0) ? 0 : 1;
        bVerts.push(vertex.x, vertex.y, vertex.z);
        bNormals.push(normal.x, normal.y, normal.z);
        bUvs.push(u, v);
        if (j === 0) { firstV = vertex; firstN = normal; firstUv = v; }
      }
      bVerts.push(firstV.x, firstV.y, firstV.z);
      bNormals.push(firstN.x, firstN.y, firstN.z);
      bUvs.push(1, firstUv);

      sections.push({
        origin: sectionOrigin.clone(),
        orientation: sectionOrientation.clone(),
        radius: sectionRadius,
      });

      sectionOrigin.add(new T.Vector3(0, sectionLength, 0).applyEuler(sectionOrientation));

      const gnarl = Math.max(1, 1 / Math.sqrt(sectionRadius)) * (lodConfig.gnarliness[branch.level] ?? 0.08);
      sectionOrientation.x += rng.random(gnarl, -gnarl);
      sectionOrientation.z += rng.random(gnarl, -gnarl);

      const qSection = new T.Quaternion().setFromEuler(sectionOrientation);
      const qTwist = new T.Quaternion().setFromAxisAngle(UP, lodConfig.twist[branch.level] ?? 0);
      qSection.multiply(qTwist);
      qSection.rotateTowards(qForce, Math.abs(lodConfig.force.strength) / sectionRadius);
      sectionOrientation.setFromQuaternion(qSection);
    }

    const N = branch.segmentCount + 1;
    for (let i = 0; i < branch.sectionCount; i++) {
      for (let j = 0; j < branch.segmentCount; j++) {
        const v1 = indexOffset + i * N + j;
        const v2 = indexOffset + i * N + (j + 1);
        const v3 = v1 + N;
        const v4 = v2 + N;
        bIndices.push(v1, v3, v2, v2, v3, v4);
      }
    }

    // Terminal shoot / crown cap
    if (preset.type === 'deciduous') {
      const last = sections[sections.length - 1];
      if (branch.level < lodConfig.levels) {
        queue.push({
          origin: last.origin,
          orientation: last.orientation,
          length: lodConfig.length[branch.level + 1] * 0.85,
          radius: last.radius,
          level: branch.level + 1,
          sectionCount: lodConfig.sections[branch.level + 1],
          segmentCount: lodConfig.segments[branch.level + 1],
        });
      } else {
        addLeaf(last.origin, last.orientation);
      }
    } else if (branch.level === 0) {
      // Conifer top crown needles
      const top = sections[sections.length - 1];
      addLeaf(top.origin, top.orientation);
    }

    if (branch.level === lodConfig.levels) {
      const radialOffset = rng.random();
      for (let i = 0; i < lodConfig.leaves.count; i++) {
        const leafStart = rng.random(1.0, lodConfig.leaves.start);
        const sIdx = Math.min(sections.length - 1, Math.floor(leafStart * (sections.length - 1)));
        const sA = sections[sIdx];
        const sB = sections[Math.min(sections.length - 1, sIdx + 1)];
        const alpha = (leafStart * (sections.length - 1)) - sIdx;
        const leafOrigin = new T.Vector3().lerpVectors(sA.origin, sB.origin, alpha);
        const qA = new T.Quaternion().setFromEuler(sA.orientation);
        const qB = new T.Quaternion().setFromEuler(sB.orientation);
        const parentOri = new T.Euler().setFromQuaternion(qA.slerp(qB, alpha));
        const radialAngle = TAU * (radialOffset + i / lodConfig.leaves.count);
        const q1 = new T.Quaternion().setFromAxisAngle(X_AXIS, (lodConfig.leaves.angle * Math.PI) / 180);
        const q2 = new T.Quaternion().setFromAxisAngle(UP, radialAngle);
        const q3 = new T.Quaternion().setFromEuler(parentOri);
        const leafOri = new T.Euler().setFromQuaternion(q3.multiply(q2.multiply(q1)));
        addLeaf(leafOrigin, leafOri);
      }
    } else {
      const childCount = lodConfig.children[branch.level] ?? 4;
      const nextLevel = branch.level + 1;
      const radialOffset = rng.random();
      for (let i = 0; i < childCount; i++) {
        const childStart = rng.random(1.0, lodConfig.start[nextLevel] ?? 0.35);
        const sIdx = Math.min(sections.length - 1, Math.floor(childStart * (sections.length - 1)));
        const sA = sections[sIdx];
        const sB = sections[Math.min(sections.length - 1, sIdx + 1)];
        const alpha = (childStart * (sections.length - 1)) - sIdx;
        const origin = new T.Vector3().lerpVectors(sA.origin, sB.origin, alpha);
        const radius = (lodConfig.radius[nextLevel] ?? 0.65) * ((1 - alpha) * sA.radius + alpha * sB.radius);
        const qA = new T.Quaternion().setFromEuler(sA.orientation);
        const qB = new T.Quaternion().setFromEuler(sB.orientation);
        const parentOri = new T.Euler().setFromQuaternion(qA.slerp(qB, alpha));
        const radialAngle = TAU * (radialOffset + i / childCount);
        const q1 = new T.Quaternion().setFromAxisAngle(X_AXIS, ((lodConfig.angle[nextLevel] ?? 52) * Math.PI) / 180);
        const q2 = new T.Quaternion().setFromAxisAngle(UP, radialAngle);
        const q3 = new T.Quaternion().setFromEuler(parentOri);
        const childOri = new T.Euler().setFromQuaternion(q3.multiply(q2.multiply(q1)));
        const childLen = (lodConfig.length[nextLevel] ?? 10) * (preset.type === 'evergreen' ? (1.06 - childStart * 0.85) : 1.0);
        queue.push({
          origin,
          orientation: childOri,
          length: childLen,
          radius: Math.max(0.08, radius),
          level: nextLevel,
          sectionCount: lodConfig.sections[nextLevel] ?? 3,
          segmentCount: lodConfig.segments[nextLevel] ?? 3,
        });
      }
    }
  }

  // Normalize tree geometry to unit height [y=0..1] (with buried root down to -0.04)
  let maxY = 1;
  for (let i = 1; i < lVerts.length; i += 3) if (lVerts[i] > maxY) maxY = lVerts[i];
  for (let i = 1; i < bVerts.length; i += 3) if (bVerts[i] > maxY) maxY = bVerts[i];
  const invH = 1 / maxY;
  const wScale = invH * (preset.widthBias ?? 1);

  const normalizeBuf = (verts, isLeaf) => {
    const pos = new Float32Array(verts.length);
    const col = new Float32Array(verts.length);
    const flex = new Float32Array((verts.length / 3) * 2);
    let maxR = 0.01;
    for (let i = 0; i < verts.length; i += 3) {
      const x = verts[i] * wScale;
      const y = verts[i + 1] * invH;
      const z = verts[i + 2] * wScale;
      pos[i] = x; pos[i + 1] = y; pos[i + 2] = z;
      const r = Math.hypot(x, z);
      if (r > maxR) maxR = r;
    }
    for (let i = 0, vi = 0; i < pos.length; i += 3, vi += 2) {
      const x = pos[i], y = pos[i + 1], z = pos[i + 2];
      const h = Math.max(0, y);
      const rNorm = Math.min(1, Math.hypot(x, z) / maxR);
      if (isLeaf) {
        // Rich internal canopy AO (darker inside core, warm sunlit outer crown)
        const ao = 0.62 + 0.24 * Math.min(1, h) + 0.18 * rNorm;
        col[i] = ao; col[i + 1] = ao * 1.03; col[i + 2] = ao * 0.96;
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

  const bNorm = normalizeBuf(bVerts, false);
  const bark = new T.BufferGeometry();
  bark.setAttribute('position', new T.BufferAttribute(bNorm.pos, 3));
  bark.setAttribute('normal', new T.BufferAttribute(new Float32Array(bNormals), 3));
  bark.setAttribute('uv', new T.BufferAttribute(new Float32Array(bUvs), 2));
  bark.setAttribute('color', new T.BufferAttribute(bNorm.col, 3));
  bark.setAttribute('plantFlex', new T.BufferAttribute(bNorm.flex, 2));
  bark.setIndex(bIndices);
  bark.computeBoundingBox();
  bark.userData.shared = true;

  const lNorm = normalizeBuf(lVerts, true);
  const foliage = new T.BufferGeometry();
  foliage.setAttribute('position', new T.BufferAttribute(lNorm.pos, 3));
  foliage.setAttribute('normal', new T.BufferAttribute(new Float32Array(lNormals), 3));
  foliage.setAttribute('uv', new T.BufferAttribute(new Float32Array(lUvs), 2));
  foliage.setAttribute('color', new T.BufferAttribute(lNorm.col, 3));
  foliage.setAttribute('plantFlex', new T.BufferAttribute(lNorm.flex, 2));
  foliage.setIndex(lIndices);
  foliage.computeBoundingBox();
  foliage.userData.shared = true;

  return { bark, foliage };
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

function injectEzWindAndInk(shader, isLeaf) {
  shader.uniforms.uPlantTime = breeze;
  shader.uniforms.uPlantFrost = frost;
  shader.uniforms.uPlantWarmth = warmth;
  shader.uniforms.uTreeInkMix = inkMix;
  shader.uniforms.uTreeViewer = viewer;

  shader.vertexShader = `attribute vec2 plantFlex;\nuniform float uPlantTime;\nvarying float vEzDist;\n` + shader.vertexShader
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      vec3 ezSeed = modelMatrix[3].xyz;
      #ifdef USE_INSTANCING
      ezSeed += mat3(modelMatrix) * instanceMatrix[3].xyz;
      #endif
      float ezPhase = ezSeed.x * 11.3 + ezSeed.z * 7.9;
      float ezT = uPlantTime * 0.92 + ezPhase;
      float ezBend = sin(ezT) + 0.30 * sin(ezT * 0.47 + ezPhase * 0.13);
      float ezFlutter = sin(uPlantTime * 5.2 + ezPhase + position.y * 12.0);
      transformed.x += ezBend * plantFlex.x + ezFlutter * plantFlex.y;
      transformed.z += (cos(ezT * 0.82) * plantFlex.x + ezFlutter * plantFlex.y) * 0.42;
      vEzDist = distance(ezSeed, cameraPosition);
    `);

  if (isLeaf) {
    // Preserve leaf card density at mip distances so dense hills never thin out
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <normal_fragment_begin>', canopyNormals)
      .replace('#include <lights_lambert_pars_fragment>', leafBackscatter)
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec2 ezFp = vec2(length(dFdx(vMapUv)), length(dFdy(vMapUv))) * 512.0;
        float ezMip = log2(max(1.0, max(min(ezFp.x, ezFp.y), 0.25 * max(ezFp.x, ezFp.y))));
        diffuseColor.a *= 1.0 + clamp(ezMip * 0.34, 0.0, 1.05);
      `);
  }

  shader.fragmentShader = `uniform float uPlantFrost, uPlantWarmth, uTreeInkMix;\nvarying float vEzDist;\n` + shader.fragmentShader
    .replace('#include <opaque_fragment>', `
      float ezLum = dot(outgoingLight, vec3(0.2126, 0.7152, 0.0722));
      outgoingLight = mix(outgoingLight, vec3(ezLum), 0.12 + 0.48 * uPlantFrost);
      outgoingLight += vec3(0.020, 0.028, 0.040) * uPlantFrost;
      outgoingLight *= mix(vec3(1.0), vec3(1.16, 1.03, 0.78), uPlantWarmth);
      // Issue #5: Keep near trees richly textured (never solid pitch black), gently darken distant woods
      // (90m -> 420m) into velvety charcoal-sepia ink (微微发黑) while keeping a gentle green tag for post-pass blur.
      float ezFar = smoothstep(${meters(92)}, ${meters(420)}, vEzDist) * uTreeInkMix;
      vec3 deepWoodInk = vec3(ezLum * 0.72, ezLum * 0.88, ezLum * 0.66);
      outgoingLight = mix(outgoingLight, deepWoodInk, ezFar * 0.52);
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
    mat.onBeforeCompile = (shader) => injectEzWindAndInk(shader, false);
    mat.customProgramCacheKey = () => `ez-bark-${barkType}`;
    const depth = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking });
    depth.userData.shared = true;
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
    mat.onBeforeCompile = (shader) => injectEzWindAndInk(shader, true);
    mat.customProgramCacheKey = () => `ez-leaf-${leafType}`;
    const depth = new T.MeshDepthMaterial({
      depthPacking: T.RGBADepthPacking,
      map,
      alphaTest,
      side: T.DoubleSide,
    });
    depth.userData.shared = true;
    leafMaterials.set(key, { material: mat, depth });
  }
  return leafMaterials.get(key);
}

export function ezTreeLevels(kind) {
  if (!levelCache.has(kind)) {
    const preset = SPECIES_PRESETS[kind];
    const levels = preset.lods.map((cfg) => generateEzTreeLOD(preset, cfg));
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
