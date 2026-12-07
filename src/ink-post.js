import * as T from 'three';
import { meters, metersPerUnit } from './world.js';

const fullscreenVertex = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const brightExtractFragment = /* glsl */ `
uniform sampler2D tScene;
uniform sampler2D tMist;
uniform float uThreshold;
uniform float uInkMix;
varying vec2 vUv;

void main() {
  vec3 sceneCol = texture2D(tScene, vUv).rgb;
  vec4 cloud = texture2D(tMist, vUv);
  vec3 cloudRgb = cloud.rgb / max(cloud.a, 0.001);
  vec3 col = mix(sceneCol, cloudRgb, clamp(cloud.a * 0.65, 0.0, 1.0));
  float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
  float soft = smoothstep(uThreshold - 0.12, uThreshold + 0.35, lum);
  vec3 warmGlow = mix(col, vec3(0.99, 0.955, 0.89) * max(lum, 0.90), 0.58);
  gl_FragColor = vec4(warmGlow * soft * uInkMix, 1.0);
}
`;

const blurFragment = /* glsl */ `
uniform sampler2D tInput;
uniform vec2 uTexelSize;
uniform vec2 uDirection;
varying vec2 vUv;

void main() {
  vec2 stepUv = uDirection * uTexelSize;
  vec3 sum = texture2D(tInput, vUv).rgb * 0.227027;
  sum += texture2D(tInput, vUv + stepUv * 1.384615).rgb * 0.316216;
  sum += texture2D(tInput, vUv - stepUv * 1.384615).rgb * 0.316216;
  sum += texture2D(tInput, vUv + stepUv * 3.230769).rgb * 0.070270;
  sum += texture2D(tInput, vUv - stepUv * 3.230769).rgb * 0.070270;
  gl_FragColor = vec4(sum, 1.0);
}
`;

const inkCompositeFragment = /* glsl */ `
precision highp float;

uniform sampler2D tScene;
uniform sampler2D tDepth;
uniform sampler2D tMist;
uniform sampler2D tBloom;
uniform sampler2D tCalligraphy;
uniform vec2 uTexelSize;
uniform float uTime;
uniform float uInkMix;
uniform float uCameraNear;
uniform float uCameraFar;
uniform float uExposure;
uniform float uMistDensity;
uniform float uContourStrength;
uniform float uPaperStrength;
uniform float uBloomStrength;
uniform mat4 uInvProjection;
uniform mat4 uCameraWorld;
uniform vec3 uCameraPos;
varying vec2 vUv;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.52;
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 4; i++) {
    v += a * vnoise(p);
    p = rot * p * 2.03 + vec2(17.1, 9.7);
    a *= 0.48;
  }
  return v;
}

float linearizeDepth(float depth) {
  float z = depth * 2.0 - 1.0;
  return (2.0 * uCameraNear * uCameraFar) /
    max(0.0001, uCameraFar + uCameraNear - z * (uCameraFar - uCameraNear));
}

vec3 reconstructWorld(vec2 uv, float depth) {
  vec4 ndc = vec4(uv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
  vec4 viewPos = uInvProjection * ndc;
  viewPos.xyz /= max(0.00001, viewPos.w);
  return (uCameraWorld * vec4(viewPos.xyz, 1.0)).xyz;
}

vec3 acesFilmic(vec3 x) {
  const float a = 2.51;
  const float b = 0.03;
  const float c = 2.43;
  const float d = 0.59;
  const float e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

vec3 linearToSrgb(vec3 c) {
  vec3 lo = c * 12.92;
  vec3 hi = 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055;
  return mix(lo, hi, step(vec3(0.0031308), c));
}

// Song-Yuan sepia-charcoal ink to warm shallow-ochre to Xuan paper tonal curve (linear space)
vec3 songYuanRamp(float lum) {
  float t = pow(clamp(lum, 0.0, 1.5), 1.15);
  vec3 deepInk   = vec3(0.020, 0.016, 0.013);   // 焦墨 / 棕黑深松烟
  vec3 darkOchre = vec3(0.118, 0.096, 0.077);   // 浓墨浅赭（建筑屋瓦与山石）
  vec3 midWash   = vec3(0.325, 0.286, 0.238);   // 淡赭烟墨
  vec3 paleMist  = vec3(0.665, 0.622, 0.552);   // 轻烟留白
  vec3 xuanPaper = vec3(0.925, 0.890, 0.820);   // 暖宣纸高光 (#F4EFE6~#FAF6EE)
  vec3 c = mix(deepInk, darkOchre, smoothstep(0.014, 0.15, t));
  c = mix(c, midWash, smoothstep(0.14, 0.39, t));
  c = mix(c, paleMist, smoothstep(0.37, 0.70, t));
  c = mix(c, xuanPaper, smoothstep(0.66, 1.08, t));
  return c;
}

float xuanPaperGrain(vec2 uv) {
  vec2 px = uv / max(uTexelSize, vec2(0.0002));
  float fine = vnoise(px * 0.24);
  float fiberH = vnoise(vec2(px.x * 0.045, px.y * 0.34));
  float fiberV = vnoise(vec2(px.x * 0.31, px.y * 0.055));
  float cloudPaper = vnoise(px * 0.018);
  return (fine * 0.34 + fiberH * 0.28 + fiberV * 0.22 + cloudPaper * 0.16) - 0.5;
}

void main() {
  vec3 rawLinear = texture2D(tScene, vUv).rgb;
  float depth = texture2D(tDepth, vUv).r;
  bool isSky = depth >= 0.999999;

  vec3 worldPos = isSky ? (uCameraPos + vec3(0.0, 20.0, 0.0)) : reconstructWorld(vUv, depth);
  float worldHeightM = worldPos.y * ${metersPerUnit.toFixed(6)};
  // True 3D Euclidean distance — completely invariant to camera yaw/pitch rotation!
  float euclidDistM = isSky ? 6000.0 : length(worldPos - uCameraPos) * ${metersPerUnit.toFixed(6)};

  // 1. Song-Yuan Shallow-Ochre & Ink-Wash Color Grading (zero neon-green bleed)
  float lum = dot(rawLinear, vec3(0.2126, 0.7152, 0.0722));
  float redAccent = clamp((rawLinear.r - max(rawLinear.g, rawLinear.b)) * 2.6, 0.0, 1.0);
  float greenExcess = clamp((rawLinear.g - max(rawLinear.r, rawLinear.b)) * 3.8, 0.0, 1.0);

  // Issue #5 + Smooth Continuous Distance Ink-Wash Diffusion (zero hard jumps or box seams!):
  // Blur radius starts strictly at 0.0px and grows smoothly with C-infinity Euclidean distance across 0m -> 2000m+.
  float outW = max(0.0, -56.0 - worldPos.x);
  float outE = max(0.0, worldPos.x - 44.0);
  float outN = max(0.0, -51.0 - worldPos.z);
  float outS = max(0.0, worldPos.z - 44.0);
  float beyondWallM = length(vec2(max(outW, outE), max(outN, outS))) * ${metersPerUnit.toFixed(6)};
  float outerSlopeFactor = 1.0 - exp(-pow(beyondWallM / 780.0, 1.35));
  float distCurve = 1.0 - exp(-pow(euclidDistM / 390.0, 1.55));
  float farMountainWash = outerSlopeFactor * (1.0 - exp(-pow(euclidDistM / 520.0, 1.5))) * smoothstep(1.0, 22.0, worldHeightM);

  float foliageMask = smoothstep(0.008, 0.095, greenExcess) * smoothstep(0.25, 1.65, worldHeightM);
  float distTreeWash = clamp(foliageMask * distCurve + farMountainWash * 0.72, 0.0, 1.0);
  vec3 gradedRaw = rawLinear;
  if (!isSky && distTreeWash > 0.025) {
    // Fast 6-tap dual-ring wet-ink diffusion using scalar linearizeDepth (replaces 16 mat4 multiplies per pixel!)
    float rPx = distTreeWash * (3.8 + 2.2 * farMountainWash);
    float centerZ = linearizeDepth(depth);
    vec3 blurAccum = rawLinear * 0.24;
    float wSum = 0.24;
    vec2 taps[6];
    taps[0] = vec2( 0.48,  0.14);
    taps[1] = vec2(-0.48, -0.14);
    taps[2] = vec2( 0.88, -0.48);
    taps[3] = vec2(-0.88,  0.48);
    taps[4] = vec2( 0.44,  0.90);
    taps[5] = vec2(-0.44, -0.90);
    for (int i = 0; i < 6; i++) {
      vec2 suv = clamp(vUv + taps[i] * uTexelSize * rPx, vec2(0.001), vec2(0.999));
      float sd = texture2D(tDepth, suv).r;
      if (sd >= 0.999999) continue;
      vec3 sc = texture2D(tScene, suv).rgb;
      float sg = sc.g - max(sc.r, sc.b);
      float sFol = clamp(smoothstep(0.006, 0.075, sg) + farMountainWash * 0.85, 0.0, 1.0);
      float sZ = linearizeDepth(sd);
      float dMatch = 1.0 - smoothstep(0.10, 0.36, abs(sZ - centerZ) / max(centerZ, 0.2));
      float ringW = i < 2 ? 0.18 : 0.125;
      float w = ringW * sFol * dMatch;
      blurAccum += sc * w;
      wSum += w;
    }
    gradedRaw = mix(rawLinear, blurAccum / wSum, distTreeWash * 0.94);
  }
  float gradedLum = dot(gradedRaw, vec3(0.2126, 0.7152, 0.0722));
  // Subtle world-space dry-brush Cunfa (皴法) on hills & masonry (never on calm lake or sky)
  float cunfa = 0.0;
  if (!isSky) {
    float slopeMask = (1.0 - smoothstep(260.0, 1200.0, euclidDistM)) * smoothstep(0.35, 1.8, worldHeightM);
    vec2 brushCoord = vec2(worldPos.x * 1.35 + worldPos.z * 0.80, worldPos.y * 4.2 + worldPos.z * 0.55);
    float strokes = fbm(brushCoord * 1.45) - 0.5;
    cunfa = strokes * 0.12 * slopeMask * (1.0 - smoothstep(0.45, 0.88, gradedLum)) * (1.0 - distTreeWash * 0.65);
  }

  // Keep near foliage rich & legible (not crushed black) by gently lifting dark leaf shadow midtones before songYuanRamp
  float rampLum = gradedLum * mix(1.02, 1.32, foliageMask * (1.0 - distTreeWash * 0.75)) + cunfa;
  vec3 inkBase = songYuanRamp(rampLum);
  // Suppress saturated foliage greens cleanly into warm sepia-charcoal ink while preserving architectural ochre/cinnabar
  float greenKill = smoothstep(0.016, 0.18, greenExcess);
  float chromaKeep = mix(0.22, 0.012, greenKill);
  chromaKeep = mix(chromaKeep, 0.62, redAccent * smoothstep(0.02, 0.18, gradedLum));
  vec3 neutralized = mix(gradedRaw, vec3(gradedLum * 1.03, gradedLum * 0.98, gradedLum * 0.88), greenKill * 0.96);
  vec3 mutedOriginal = mix(vec3(gradedLum), neutralized, 0.62) * vec3(1.04, 0.98, 0.89);
  vec3 inkCol = mix(inkBase, mutedOriginal, chromaKeep);

  // Deepen distant foliage into velvety smoky-black ink (微微发黑), while keeping architecture & bridges lighter and crisper
  if (!isSky) {
    vec3 smokyTreeInk = vec3(0.068, 0.060, 0.050);
    inkCol = mix(inkCol, mix(inkCol * 0.74, smokyTreeInk, 0.26), distTreeWash * 0.82);
    float archMask = (1.0 - foliageMask) * smoothstep(0.30, 1.30, worldHeightM) * (1.0 - smoothstep(0.72, 0.95, gradedLum));
    float archDist = smoothstep(24.0, 240.0, euclidDistM);
    inkCol = mix(inkCol, inkCol * 1.18 + vec3(0.032, 0.028, 0.022), archMask * archDist * 0.72);
  }

  if (isSky) {
    // Double protection: only grade luminous sky pixels so any dark transparent detail over sky is never erased
    float skyBright = smoothstep(0.45, 0.78, lum);
    vec3 skyPaper = vec3(0.935, 0.902, 0.835);
    inkCol = mix(inkCol, mix(rawLinear * vec3(1.04, 1.00, 0.93), skyPaper, 0.66), skyBright);
  }

  // 2. View-Independent World-Space Mountain Valley Mist & True Euclidean Aerial Perspective
  // Zero camera-centered radial masks, zero low-altitude lake curtain!
  vec3 xuanAir = vec3(0.935, 0.905, 0.842);
  vec3 valleyMistCol = vec3(0.875, 0.842, 0.780);
  float totalMist = 0.0;

  if (!isSky) {
    // Pure world-space mist pockets anchored ONLY in distant mountain valleys & upper hill hollows (> 18m & away from lake basin)
    vec2 basinCenter = vec2(-4.0, 2.0);
    float basinRadiusM = length(worldPos.xz - basinCenter) * ${metersPerUnit.toFixed(6)};
    float outsideLake = smoothstep(950.0, 1750.0, basinRadiusM);
    float valleyBand = exp(-pow((worldHeightM - 42.0) / 26.0, 2.0)) * smoothstep(14.0, 28.0, worldHeightM);
    vec2 slowDrift = vec2(uTime * 0.0035, -uTime * 0.0018);
    float mistField = smoothstep(0.42, 0.80, fbm(worldPos.xz * 0.055 + slowDrift));
    // World-space density does NOT depend on view heading or altitude; only integrates naturally along physical path
    float pathScale = 1.0 - exp(-euclidDistM * 0.0011);
    float worldValleyMist = outsideLake * valleyBand * mistField * pathScale * 0.48 * uMistDensity;

    // Smooth C-infinity Euclidean exponential aerial perspective (zero distance kinks or fog walls!):
    // Foreground stays crystal clear (~1% at 100m), gently blossoms through midground (~18% at 480m) into misty far peaks.
    float opticalDepth = pow(euclidDistM / 1180.0, 1.72) * uMistDensity;
    float peakHold = mix(1.0, 0.66, smoothstep(24.0, 155.0, max(0.0, worldHeightM)));
    float aerialInk = (1.0 - exp(-opticalDepth * peakHold)) * 0.86;
    float outerWash = farMountainWash * 0.24 * uMistDensity;

    totalMist = clamp(worldValleyMist + aerialInk + outerWash, 0.0, 0.88);
    vec3 mistCol = mix(valleyMistCol, xuanAir, clamp(aerialInk / max(0.001, totalMist), 0.0, 1.0));
    inkCol = mix(inkCol, mistCol, totalMist);
  }

  // 3. Delicate Ink Contours (true Euclidean-distance silhouette edge detection — crisp on buildings & bridges)
  float edgeInk = 0.0;
  if (!isSky && uContourStrength > 0.001) {
    float jitter = (vnoise(vUv * 420.0) - 0.5) * 0.35;
    vec2 dx = vec2(uTexelSize.x, 0.0) * (1.10 + jitter);
    vec2 dy = vec2(0.0, uTexelSize.y) * (1.10 - jitter);

    float dL = texture2D(tDepth, vUv - dx).r;
    float dR = texture2D(tDepth, vUv + dx).r;
    float dD = texture2D(tDepth, vUv - dy).r;
    float dU = texture2D(tDepth, vUv + dy).r;

    float zL = dL >= 0.999999 ? 6000.0 : length(reconstructWorld(vUv - dx, dL) - uCameraPos) * ${metersPerUnit.toFixed(6)};
    float zR = dR >= 0.999999 ? 6000.0 : length(reconstructWorld(vUv + dx, dR) - uCameraPos) * ${metersPerUnit.toFixed(6)};
    float zD = dD >= 0.999999 ? 6000.0 : length(reconstructWorld(vUv - dy, dD) - uCameraPos) * ${metersPerUnit.toFixed(6)};
    float zU = dU >= 0.999999 ? 6000.0 : length(reconstructWorld(vUv + dy, dU) - uCameraPos) * ${metersPerUnit.toFixed(6)};

    float dz = (abs(zL - zR) + abs(zD - zU)) / max(euclidDistM, 1.5);
    float depthEdge = smoothstep(0.042, 0.16, dz);

    vec3 cL = texture2D(tScene, vUv - dx).rgb;
    vec3 cR = texture2D(tScene, vUv + dx).rgb;
    vec3 cD = texture2D(tScene, vUv - dy).rgb;
    vec3 cU = texture2D(tScene, vUv + dy).rgb;
    float lGrad = abs(dot(cL - cR, vec3(0.3, 0.59, 0.11))) + abs(dot(cD - cU, vec3(0.3, 0.59, 0.11)));
    float lumEdge = smoothstep(0.095, 0.30, lGrad) * 0.42;

    float distFade = 1.0 - smoothstep(180.0, 1450.0, euclidDistM);
    float heightMask = smoothstep(0.18, 0.58, worldHeightM);
    float mistMask = 1.0 - smoothstep(0.26, 0.82, totalMist);
    // Architecture & bridges keep crisp calligraphic linework; distant trees soften into wet-ink wash
    float crispBias = mix(1.08, 0.26, distTreeWash);
    float brushVar = 0.75 + 0.32 * vnoise(vUv * 185.0);
    edgeInk = clamp((depthEdge * 0.76 + lumEdge) * distFade * heightMask * mistMask * crispBias * brushVar * uContourStrength, 0.0, 0.58);
    inkCol = mix(inkCol, vec3(0.025, 0.021, 0.017), edgeInk);
  }

  // 4. Composite High-Altitude 3D Sculpted Sepia-Ink Flowing Clouds (mistTarget, premultiplied)
  vec4 cloudSea = texture2D(tMist, vUv);
  vec3 cloudRgb = cloudSea.rgb / max(cloudSea.a, 0.001);
  float cloudAlpha = clamp(cloudSea.a * uMistDensity, 0.0, 0.88);
  inkCol = mix(inkCol, cloudRgb, cloudAlpha);

  // 5. Restrained Soft Luminous Bloom on cloud crests & warm Xuan sky highlights
  vec3 bloom = texture2D(tBloom, vUv).rgb;
  inkCol += bloom * uBloomStrength;

  // Smooth blend between unaltered Realistic 3D (uInkMix=0) and Song-Yuan Ink & Mist (uInkMix=1)
  vec3 combined = mix(rawLinear, inkCol, uInkMix);
  vec3 mapped = acesFilmic(combined * uExposure);
  vec3 srgb = linearToSrgb(mapped);

  // 6. Subtle Xuan Rice Paper Fiber Grain + Restrained Poetic Scroll Vignette
  // (Calligraphy is composited AFTER FXAA in Pass 5 so FXAA never smears fine brushstrokes!)
  if (uInkMix > 0.01) {
    float paper = xuanPaperGrain(vUv);
    float highlightWeight = 0.45 + 0.55 * smoothstep(0.35, 0.92, dot(srgb, vec3(0.3, 0.59, 0.11)));
    srgb += vec3(paper * 0.032, paper * 0.029, paper * 0.023) * highlightWeight * uPaperStrength * uInkMix;

    vec2 centered = (vUv - 0.5) * vec2(1.12, 1.0);
    float vig = smoothstep(0.50, 0.98, length(centered));
    srgb = mix(srgb, srgb * vec3(0.86, 0.835, 0.79), vig * 0.22 * uInkMix);
  }

  gl_FragColor = vec4(clamp(srgb, 0.0, 1.0), 1.0);
}
`;

const fxaaFragment = /* glsl */ `
precision highp float;
uniform sampler2D tInput;
uniform sampler2D tCalligraphy;
uniform float uInkMix;
uniform vec2 uTexelSize;
varying vec2 vUv;

float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }

vec3 compositeCalligraphy(vec3 baseCol) {
  if (uInkMix <= 0.01) return baseCol;
  vec4 callig = texture2D(tCalligraphy, vUv);
  if (callig.a <= 0.002) return baseCol;
  vec3 calligRgb = callig.rgb / max(callig.a, 0.001);
  return mix(baseCol, calligRgb, clamp(callig.a, 0.0, 0.98));
}

void main() {
  vec3 rgbM  = texture2D(tInput, vUv).rgb;
  vec3 rgbNW = texture2D(tInput, vUv + vec2(-1.0, -1.0) * uTexelSize).rgb;
  vec3 rgbNE = texture2D(tInput, vUv + vec2( 1.0, -1.0) * uTexelSize).rgb;
  vec3 rgbSW = texture2D(tInput, vUv + vec2(-1.0,  1.0) * uTexelSize).rgb;
  vec3 rgbSE = texture2D(tInput, vUv + vec2( 1.0,  1.0) * uTexelSize).rgb;

  float lumaM  = luma(rgbM);
  float lumaNW = luma(rgbNW);
  float lumaNE = luma(rgbNE);
  float lumaSW = luma(rgbSW);
  float lumaSE = luma(rgbSE);

  float lumaMin = min(lumaM, min(min(lumaNW, lumaNE), min(lumaSW, lumaSE)));
  float lumaMax = max(lumaM, max(max(lumaNW, lumaNE), max(lumaSW, lumaSE)));
  float lumaRange = lumaMax - lumaMin;

  if (lumaRange < max(0.0312, lumaMax * 0.125)) {
    gl_FragColor = vec4(compositeCalligraphy(rgbM), 1.0);
    return;
  }

  vec2 dir;
  dir.x = -((lumaNW + lumaNE) - (lumaSW + lumaSE));
  dir.y =  ((lumaNW + lumaSW) - (lumaNE + lumaSE));

  float dirReduce = max((lumaNW + lumaNE + lumaSW + lumaSE) * 0.03125, 0.0078125);
  float rcpDirMin = 1.0 / (min(abs(dir.x), abs(dir.y)) + dirReduce);
  dir = clamp(dir * rcpDirMin, vec2(-8.0), vec2(8.0)) * uTexelSize;

  vec3 rgbA = 0.5 * (
    texture2D(tInput, vUv + dir * (1.0 / 3.0 - 0.5)).rgb +
    texture2D(tInput, vUv + dir * (2.0 / 3.0 - 0.5)).rgb
  );
  vec3 rgbB = rgbA * 0.5 + 0.25 * (
    texture2D(tInput, vUv + dir * -0.5).rgb +
    texture2D(tInput, vUv + dir *  0.5).rgb
  );
  float lumaB = luma(rgbB);
  vec3 outCol = (lumaB < lumaMin || lumaB > lumaMax) ? rgbA : rgbB;
  gl_FragColor = vec4(compositeCalligraphy(outCol), 1.0);
}
`;

export const inkPostShaderSources = {
  fullscreenVertex,
  brightExtractFragment,
  blurFragment,
  inkCompositeFragment,
  fxaaFragment,
};

export function createInkPostPipeline(renderer) {
  const ortho = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quadGeometry = new T.PlaneGeometry(2, 2);
  const quadMesh = new T.Mesh(quadGeometry);
  quadMesh.frustumCulled = false;
  const quadScene = new T.Scene();
  quadScene.add(quadMesh);

  const brightMat = new T.ShaderMaterial({
    uniforms: {
      tScene: { value: null },
      tMist: { value: null },
      uThreshold: { value: 0.80 },
      uInkMix: { value: 1 },
    },
    vertexShader: fullscreenVertex,
    fragmentShader: brightExtractFragment,
    depthTest: false,
    depthWrite: false,
  });

  const blurMat = new T.ShaderMaterial({
    uniforms: {
      tInput: { value: null },
      uTexelSize: { value: new T.Vector2(1 / 256, 1 / 256) },
      uDirection: { value: new T.Vector2(1, 0) },
    },
    vertexShader: fullscreenVertex,
    fragmentShader: blurFragment,
    depthTest: false,
    depthWrite: false,
  });

  const compositeMat = new T.ShaderMaterial({
    uniforms: {
      tScene: { value: null },
      tDepth: { value: null },
      tMist: { value: null },
      tBloom: { value: null },
      tCalligraphy: { value: null },
      uTexelSize: { value: new T.Vector2(1 / 1280, 1 / 720) },
      uTime: { value: 0 },
      uInkMix: { value: 1 },
      uCameraNear: { value: meters(0.1) },
      uCameraFar: { value: 320 },
      uExposure: { value: 1.03 },
      uMistDensity: { value: 1.0 },
      uContourStrength: { value: 0.82 },
      uPaperStrength: { value: 1.0 },
      uBloomStrength: { value: 0.22 },
      uInvProjection: { value: new T.Matrix4() },
      uCameraWorld: { value: new T.Matrix4() },
      uCameraPos: { value: new T.Vector3() },
    },
    vertexShader: fullscreenVertex,
    fragmentShader: inkCompositeFragment,
    depthTest: false,
    depthWrite: false,
  });

  const fxaaMat = new T.ShaderMaterial({
    uniforms: {
      tInput: { value: null },
      tCalligraphy: { value: null },
      uInkMix: { value: 1 },
      uTexelSize: { value: new T.Vector2(1 / 1280, 1 / 720) },
    },
    vertexShader: fullscreenVertex,
    fragmentShader: fxaaFragment,
    depthTest: false,
    depthWrite: false,
  });

  let sceneTarget = null;
  let mistTarget = null;
  let calligraphyTarget = null;
  let bloomA = null;
  let bloomB = null;
  let compositeTarget = null;
  let width = 0;
  let height = 0;
  const lastStats = { calls: 0, triangles: 0 };

  function disposeTargets() {
    sceneTarget?.depthTexture?.dispose();
    sceneTarget?.dispose();
    mistTarget?.dispose();
    calligraphyTarget?.dispose();
    bloomA?.dispose();
    bloomB?.dispose();
    compositeTarget?.dispose();
    sceneTarget = mistTarget = calligraphyTarget = bloomA = bloomB = compositeTarget = null;
  }

  function ensureSize(w, h) {
    const rw = Math.max(2, Math.floor(w));
    const rh = Math.max(2, Math.floor(h));
    if (sceneTarget && width === rw && height === rh) return;
    disposeTargets();
    width = rw;
    height = rh;

    const depthTexture = new T.DepthTexture(rw, rh);
    depthTexture.format = T.DepthFormat;
    depthTexture.type = T.UnsignedIntType;
    depthTexture.minFilter = T.NearestFilter;
    depthTexture.magFilter = T.NearestFilter;

    const floatType = renderer.capabilities?.isWebGL2 ? T.HalfFloatType : T.UnsignedByteType;
    sceneTarget = new T.WebGLRenderTarget(rw, rh, {
      type: floatType,
      minFilter: T.LinearFilter,
      magFilter: T.LinearFilter,
      depthBuffer: true,
      stencilBuffer: false,
      depthTexture,
    });

    const mw = Math.max(2, Math.floor(rw * 0.5));
    const mh = Math.max(2, Math.floor(rh * 0.5));
    mistTarget = new T.WebGLRenderTarget(mw, mh, {
      type: T.UnsignedByteType,
      minFilter: T.LinearFilter,
      magFilter: T.LinearFilter,
      depthBuffer: false,
      stencilBuffer: false,
    });

    calligraphyTarget = new T.WebGLRenderTarget(rw, rh, {
      type: T.UnsignedByteType,
      minFilter: T.LinearFilter,
      magFilter: T.LinearFilter,
      depthBuffer: false,
      stencilBuffer: false,
    });

    const bw = Math.max(2, Math.floor(rw * 0.25));
    const bh = Math.max(2, Math.floor(rh * 0.25));
    const bloomOpts = {
      type: floatType,
      minFilter: T.LinearFilter,
      magFilter: T.LinearFilter,
      depthBuffer: false,
      stencilBuffer: false,
    };
    bloomA = new T.WebGLRenderTarget(bw, bh, bloomOpts);
    bloomB = new T.WebGLRenderTarget(bw, bh, bloomOpts);

    compositeTarget = new T.WebGLRenderTarget(rw, rh, {
      type: T.UnsignedByteType,
      minFilter: T.LinearFilter,
      magFilter: T.LinearFilter,
      depthBuffer: false,
      stencilBuffer: false,
    });

    compositeMat.uniforms.uTexelSize.value.set(1 / rw, 1 / rh);
    fxaaMat.uniforms.uTexelSize.value.set(1 / rw, 1 / rh);
    blurMat.uniforms.uTexelSize.value.set(1 / bw, 1 / bh);
  }

  const sizeVec = new T.Vector2();
  const clearColor = new T.Color();

  return {
    uniforms: compositeMat.uniforms,
    lastStats,
    render(stage, camera, { inkMix = 1, time = 0, mistSystem = null, calligraphySystem = null, mistDensity = 1 } = {}) {
      if (inkMix <= 0.001) {
        renderer.setRenderTarget(null);
        renderer.render(stage, camera);
        if (renderer.info?.render) {
          lastStats.calls = renderer.info.render.calls;
          lastStats.triangles = renderer.info.render.triangles;
        }
        return;
      }

      renderer.getDrawingBufferSize(sizeVec);
      ensureSize(sizeVec.x, sizeVec.y);

      const prevAutoClear = renderer.autoClear;
      const prevClearAlpha = renderer.getClearAlpha();
      renderer.getClearColor(clearColor);

      // Pass 1: Render full scene into HDR target + depthTexture
      renderer.setRenderTarget(sceneTarget);
      renderer.autoClear = true;
      renderer.setClearColor(0xf4efe6, 1);
      renderer.clear(true, true, false);
      renderer.render(stage, camera);
      if (renderer.info?.render) {
        lastStats.calls = renderer.info.render.calls;
        lastStats.triangles = renderer.info.render.triangles;
      }

      // Pass 2: Render high-altitude sculpted 3D ink-wash clouds at half-res using sceneTarget.depthTexture
      renderer.setRenderTarget(mistTarget);
      renderer.setClearColor(0x000000, 0);
      renderer.clear(true, false, false);
      if (mistSystem && mistDensity > 0.001) {
        mistSystem.setDepthContext(sceneTarget.depthTexture, camera, mistTarget.width, mistTarget.height);
        renderer.render(mistSystem.scene, camera);
      }

      // Pass 2B: Render crisp depth-occluded 3D floating calligraphy & vermilion seals at full res
      renderer.setRenderTarget(calligraphyTarget);
      renderer.setClearColor(0x000000, 0);
      renderer.clear(true, false, false);
      if (calligraphySystem?.scene && calligraphySystem.root.visible) {
        calligraphySystem.setDepthContext(sceneTarget.depthTexture, camera, calligraphyTarget.width, calligraphyTarget.height);
        renderer.render(calligraphySystem.scene, camera);
      }

      // Pass 3: Soft Bloom extract + separable Gaussian blur on quarter-res target
      brightMat.uniforms.tScene.value = sceneTarget.texture;
      brightMat.uniforms.tMist.value = mistTarget.texture;
      brightMat.uniforms.uInkMix.value = inkMix;
      quadMesh.material = brightMat;
      renderer.setRenderTarget(bloomA);
      renderer.clear(true, false, false);
      renderer.render(quadScene, ortho);

      blurMat.uniforms.tInput.value = bloomA.texture;
      blurMat.uniforms.uDirection.value.set(1.4, 0);
      quadMesh.material = blurMat;
      renderer.setRenderTarget(bloomB);
      renderer.render(quadScene, ortho);

      blurMat.uniforms.tInput.value = bloomB.texture;
      blurMat.uniforms.uDirection.value.set(0, 1.4);
      renderer.setRenderTarget(bloomA);
      renderer.render(quadScene, ortho);

      // Pass 4: Ink-Wash, World-Space Valley Mist, Contours, 3D Clouds, Bloom, Calligraphy & Xuan Paper
      const u = compositeMat.uniforms;
      u.tScene.value = sceneTarget.texture;
      u.tDepth.value = sceneTarget.depthTexture;
      u.tMist.value = mistTarget.texture;
      u.tBloom.value = bloomA.texture;
      u.tCalligraphy.value = calligraphyTarget.texture;
      u.uTime.value = time;
      u.uInkMix.value = inkMix;
      u.uCameraNear.value = camera.near;
      u.uCameraFar.value = camera.far;
      u.uExposure.value = T.MathUtils.lerp(renderer.toneMappingExposure, 1.03, inkMix);
      u.uMistDensity.value = mistDensity;
      u.uInvProjection.value.copy(camera.projectionMatrixInverse);
      u.uCameraWorld.value.copy(camera.matrixWorld);
      u.uCameraPos.value.copy(camera.position);

      quadMesh.material = compositeMat;
      renderer.setRenderTarget(compositeTarget);
      renderer.render(quadScene, ortho);

      // Pass 5: Crisp FXAA + post-FXAA razor-sharp calligraphy composite to screen
      fxaaMat.uniforms.tInput.value = compositeTarget.texture;
      fxaaMat.uniforms.tCalligraphy.value = calligraphyTarget.texture;
      fxaaMat.uniforms.uInkMix.value = inkMix;
      quadMesh.material = fxaaMat;
      renderer.setRenderTarget(null);
      renderer.render(quadScene, ortho);

      renderer.setClearColor(clearColor, prevClearAlpha);
      renderer.autoClear = prevAutoClear;
    },
    dispose() {
      disposeTargets();
      quadGeometry.dispose();
      brightMat.dispose();
      blurMat.dispose();
      compositeMat.dispose();
      fxaaMat.dispose();
    },
  };
}
