import * as T from 'three';
import { flightBounds, metersPerUnit } from './world.js';

const { clamp, smoothstep } = T.MathUtils;

// Playable shadow domain bounded strictly to the West Lake activity range (+2 units ≈ 80 m margin).
// Far outer mountain rings outside this range are skipped from forest shadow calculation.
export const canopyShadowBounds = Object.freeze({
  west: flightBounds.west - 2,
  east: flightBounds.east + 2,
  north: flightBounds.north - 2,
  south: flightBounds.south + 2,
});

const SPAN_X = canopyShadowBounds.east - canopyShadowBounds.west;
const SPAN_Z = canopyShadowBounds.south - canopyShadowBounds.north;
const MAX_CANOPY_HEIGHT_M = 28;
const GRID_SIZE = 2048;

const emptyPixel = new Uint8Array([0, 0, 0, 255]);
const fallbackTexture = new T.DataTexture(emptyPixel, 1, 1, T.RGBAFormat);
fallbackTexture.needsUpdate = true;

// Shared reactive uniforms read by terrain and road materials so every surface
// automatically receives the active scene's canopy field and current sun vector.
export const canopyShadowUniforms = {
  woodShade: { value: fallbackTexture },
  woodShadeBounds: { value: new T.Vector4(canopyShadowBounds.west, canopyShadowBounds.north, 1 / SPAN_X, 1 / SPAN_Z) },
  woodSunDir: { value: new T.Vector3(0.55, 0.72, 0.42).normalize() },
  woodSunDay: { value: 1.0 },
};

export function setActiveCanopyShade(field) {
  canopyShadowUniforms.woodShade.value = field?.texture ?? fallbackTexture;
}

export function setCanopySun(sunDir, day) {
  canopyShadowUniforms.woodSunDir.value.copy(sunDir);
  canopyShadowUniforms.woodSunDay.value = clamp(day, 0, 1);
}

/**
 * Check if a world-space point or Box3 intersects the playable shadow range.
 */
export function inCanopyShadowRange(x, z) {
  return x >= canopyShadowBounds.west && x <= canopyShadowBounds.east &&
    z >= canopyShadowBounds.north && z <= canopyShadowBounds.south;
}

/**
 * Create a world-space 2048x2048 RGBA canopy height, density, and understory AO field
 * strictly covering canopyShadowBounds (derived from flightBounds).
 * - R: canopy crown density (0..1)
 * - G: canopy top height above ground normalized to 28 m (0..1)
 * - B: tight local understory ambient occlusion (0..1)
 */
export function createCanopyShadeField() {
  const size = GRID_SIZE;
  const data = new Uint8Array(size * size * 4);
  for (let i = 3; i < data.length; i += 4) data[i] = 255;

  const texture = new T.DataTexture(data, size, size, T.RGBAFormat);
  texture.magFilter = T.LinearFilter;
  texture.minFilter = T.LinearMipmapLinearFilter;
  texture.wrapS = T.ClampToEdgeWrapping;
  texture.wrapT = T.ClampToEdgeWrapping;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;

  const scaleX = size / SPAN_X;
  const scaleZ = size / SPAN_Z;
  let treeCount = 0;
  let skippedFarCount = 0;

  function sampleTexel(u, v) {
    if (u < 0 || u >= 1 || v < 0 || v >= 1) return [0, 0, 0];
    const i = Math.min(size - 1, Math.max(0, Math.floor(u * size)));
    const j = Math.min(size - 1, Math.max(0, Math.floor(v * size)));
    const idx = (j * size + i) * 4;
    return [data[idx] / 255, data[idx + 1] / 255, data[idx + 2] / 255];
  }

  return {
    texture,
    bounds: canopyShadowBounds,
    get stats() { return { treeCount, skippedFarCount }; },
    reset() {
      for (let i = 0; i < data.length; i += 4) {
        data[i] = 0;
        data[i + 1] = 0;
        data[i + 2] = 0;
        data[i + 3] = 255;
      }
      treeCount = 0;
      skippedFarCount = 0;
      texture.needsUpdate = true;
    },
    add({ min, max }) {
      const wx = (min.x + max.x) * 0.5;
      const wz = (min.z + max.z) * 0.5;
      if (!inCanopyShadowRange(wx, wz)) {
        skippedFarCount++;
        return;
      }
      treeCount++;
      const cx = (wx - canopyShadowBounds.west) * scaleX;
      const cz = (wz - canopyShadowBounds.north) * scaleZ;
      const hMeters = Math.max(1.2, (max.y - min.y) * metersPerUnit / 0.65);
      const radiusWorld = clamp(0.68 * hMeters, 3.2, 11.5) / metersPerUnit;
      const rx = radiusWorld * scaleX;
      const rz = radiusWorld * scaleZ;
      const opacity = 215 * smoothstep(hMeters, 1.0, 6.5);
      const aoOpacity = 185 * smoothstep(hMeters, 1.0, 6.5);
      const hNorm = clamp(hMeters / MAX_CANOPY_HEIGHT_M, 0, 1);

      const jMin = Math.max(0, Math.floor(cz - rz));
      const jMax = Math.min(size - 1, Math.ceil(cz + rz));
      const iMin = Math.max(0, Math.floor(cx - rx));
      const iMax = Math.min(size - 1, Math.ceil(cx + rx));
      const invRx2 = 1 / Math.max(0.25, rx * rx);
      const invRz2 = 1 / Math.max(0.25, rz * rz);

      for (let j = jMin; j <= jMax; j++) {
        const dz2 = (j + 0.5 - cz) ** 2 * invRz2;
        if (dz2 >= 1) continue;
        for (let i = iMin; i <= iMax; i++) {
          const dist2 = (i + 0.5 - cx) ** 2 * invRx2 + dz2;
          if (dist2 >= 1) continue;
          const falloff = 1 - dist2;
          const idx = (j * size + i) * 4;
          // R: canopy density
          const densityAdd = Math.round((1 - data[idx] / 255) * opacity * Math.pow(falloff, 1.35));
          data[idx] = Math.min(255, data[idx] + densityAdd);
          // G: canopy height envelope (highest crown at this location)
          const crownHeight = Math.round(255 * hNorm * Math.min(1, falloff * 1.45));
          if (crownHeight > data[idx + 1]) data[idx + 1] = crownHeight;
          // B: tight understory base AO
          const aoAdd = Math.round((1 - data[idx + 2] / 255) * aoOpacity * falloff * falloff);
          data[idx + 2] = Math.min(255, data[idx + 2] + aoAdd);
        }
      }
      texture.needsUpdate = true;
    },
    // Understory base ambient occlusion at (x, z) for ground-cover grass tinting
    at(x, z) {
      const u = (x - canopyShadowBounds.west) / SPAN_X;
      const v = (z - canopyShadowBounds.north) / SPAN_Z;
      return sampleTexel(u, v)[2];
    },
    // Sun-projected directional canopy shadow factor at (x, z), matching the GPU shader
    shadowAt(x, z, sunDir = canopyShadowUniforms.woodSunDir.value, day = canopyShadowUniforms.woodSunDay.value) {
      const u0 = (x - canopyShadowBounds.west) / SPAN_X;
      const v0 = (z - canopyShadowBounds.north) / SPAN_Z;
      if (u0 <= 0 || u0 >= 1 || v0 <= 0 || v0 >= 1) return 0;
      const edge = smoothstep(u0, 0, 0.025) * (1 - smoothstep(u0, 0.975, 1)) *
        smoothstep(v0, 0, 0.025) * (1 - smoothstep(v0, 0.975, 1));
      const base = sampleTexel(u0, v0);
      const ao = base[2] * 0.40;
      const sunY = Math.max(0.30, sunDir.y);
      const stepU = (sunDir.x / sunY) / (SPAN_X * metersPerUnit);
      const stepV = (sunDir.z / sunY) / (SPAN_Z * metersPerUnit);
      let cast = 0;
      const strata = [[3.5, 1.8, 5.2, 1.0], [8.0, 5.5, 10.5, 0.92], [14.0, 10.5, 16.5, 0.80], [21.0, 16.5, 23.5, 0.65]];
      for (const [h, lo, hi, weight] of strata) {
        const s = sampleTexel(u0 + stepU * h, v0 + stepV * h);
        cast = Math.max(cast, s[0] * smoothstep(s[1] * MAX_CANOPY_HEIGHT_M, lo, hi) * weight);
      }
      const directional = cast * clamp(day, 0, 1);
      return clamp(Math.max(ao, directional * 0.88 + ao * 0.32) * edge, 0, 0.90);
    },
  };
}

export const CANOPY_SHADOW_UNIFORMS_GLSL = `
  uniform sampler2D woodShade;
  uniform vec4 woodShadeBounds;
  uniform vec3 woodSunDir;
  uniform float woodSunDay;

  float sampleCanopyShadow(vec2 worldXZ, vec2 floorMeters) {
    vec2 uv0 = (worldXZ - woodShadeBounds.xy) * woodShadeBounds.zw;
    vec2 edge = smoothstep(0.0, 0.025, uv0) * (1.0 - smoothstep(0.975, 1.0, uv0));
    float inBounds = edge.x * edge.y;
    if (inBounds <= 0.001) return 0.0;

    vec3 base = texture2D(woodShade, uv0).rgb;
    float ao = base.b * 0.40;

    float sunY = max(0.30, woodSunDir.y);
    vec2 meterStep = (woodSunDir.xz / sunY) * (woodShadeBounds.zw / ${metersPerUnit.toFixed(6)});
    vec3 s0 = texture2D(woodShade, clamp(uv0 + meterStep * 3.5, 0.0, 1.0)).rgb;
    vec3 s1 = texture2D(woodShade, clamp(uv0 + meterStep * 8.0, 0.0, 1.0)).rgb;
    vec3 s2 = texture2D(woodShade, clamp(uv0 + meterStep * 14.0, 0.0, 1.0)).rgb;
    vec3 s3 = texture2D(woodShade, clamp(uv0 + meterStep * 21.0, 0.0, 1.0)).rgb;

    float castSum = s0.r * smoothstep(1.8, 5.2, s0.g * ${MAX_CANOPY_HEIGHT_M.toFixed(1)});
    castSum = max(castSum, s1.r * smoothstep(5.5, 10.5, s1.g * ${MAX_CANOPY_HEIGHT_M.toFixed(1)}) * 0.92);
    castSum = max(castSum, s2.r * smoothstep(10.5, 16.5, s2.g * ${MAX_CANOPY_HEIGHT_M.toFixed(1)}) * 0.80);
    castSum = max(castSum, s3.r * smoothstep(16.5, 23.5, s3.g * ${MAX_CANOPY_HEIGHT_M.toFixed(1)}) * 0.65);

    float dapple = 0.86 + 0.14 * sin(floorMeters.x * 1.12 + floorMeters.y * 0.71)
      * sin(floorMeters.x * 0.59 - floorMeters.y * 1.27);
    float directional = castSum * woodSunDay * dapple;
    return clamp(max(ao, directional * 0.88 + ao * 0.32) * inBounds, 0.0, 0.90);
  }
`;
