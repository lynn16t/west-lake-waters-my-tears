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
  vec4 mist = texture2D(tMist, vUv);
  vec3 mistRgb = mist.rgb / max(mist.a, 0.001);
  // Extract luminous sunlit cloud sea centers & bright horizon highlights
  vec3 col = mix(sceneCol, mistRgb * 1.12, clamp(mist.a * 0.92, 0.0, 1.0));
  float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
  float cloudBoost = smoothstep(0.18, 0.72, mist.a) * 0.28;
  float soft = smoothstep(uThreshold - 0.15, uThreshold + 0.34, lum + cloudBoost);
  vec3 warmGlow = mix(col, vec3(1.0, 0.96, 0.88) * max(lum, 0.92), 0.62);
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

// Rich Song-Yuan charred-ink to warm shallow-ochre to Xuan paper tonal curve (linear space)
vec3 songYuanRamp(float lum) {
  // Deepen mid-shadows for authentic 焦墨/浓墨 sculptural contrast matching reference-ink-mist.png
  float t = pow(clamp(lum, 0.0, 1.5), 1.18);
  vec3 deepInk   = vec3(0.022, 0.018, 0.015);   // 焦墨 / 暖松烟深褐
  vec3 darkOchre = vec3(0.115, 0.094, 0.075);   // 浓墨浅赭（山石与古建主体）
  vec3 midWash   = vec3(0.320, 0.282, 0.236);   // 烟灰淡墨
  vec3 paleMist  = vec3(0.655, 0.612, 0.542);   // 淡烟留白
  vec3 xuanPaper = vec3(0.920, 0.884, 0.812);   // 暖宣纸高光 (#F4EFE6~#FAF6EE)
  vec3 c = mix(deepInk, darkOchre, smoothstep(0.015, 0.15, t));
  c = mix(c, midWash, smoothstep(0.14, 0.38, t));
  c = mix(c, paleMist, smoothstep(0.36, 0.68, t));
  c = mix(c, xuanPaper, smoothstep(0.64, 1.08, t));
  return c;
}

// Subtle Xuan rice paper fiber texture in screen space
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
  bool isSky = depth >= 0.99985;

  float linZ = isSky ? uCameraFar : linearizeDepth(depth);
  vec3 worldPos = isSky ? (uCameraPos + vec3(0.0, 20.0, 0.0)) : reconstructWorld(vUv, depth);
  float worldHeightM = worldPos.y * ${metersPerUnit.toFixed(6)};
  float distM = isSky ? 4500.0 : length(worldPos - uCameraPos) * ${metersPerUnit.toFixed(6)};

  // 1. Song-Yuan Shallow-Ochre & Ink-Wash Color Grading (zero neon-green bleed)
  float lum = dot(rawLinear, vec3(0.2126, 0.7152, 0.0722));
  float redAccent = clamp((rawLinear.r - max(rawLinear.g, rawLinear.b)) * 2.6, 0.0, 1.0);
  float greenExcess = clamp((rawLinear.g - max(rawLinear.r, rawLinear.b)) * 3.8, 0.0, 1.0);

  // World-space dry-brush Cunfa (皴法) shading on hills & architecture (not sky/lake)
  float cunfa = 0.0;
  if (!isSky) {
    float nearMask = (1.0 - smoothstep(220.0, 1100.0, distM)) * smoothstep(0.18, 0.85, worldHeightM);
    vec2 brushCoord = vec2(worldPos.x * 1.55 + worldPos.z * 0.90, worldPos.y * 4.8 + worldPos.z * 0.62);
    float strokes = fbm(brushCoord * 1.75) - 0.5;
    cunfa = strokes * 0.16 * nearMask * (1.0 - smoothstep(0.42, 0.88, lum));
  }

  vec3 inkBase = songYuanRamp(lum * 1.02 + cunfa);
  // Suppress saturated foliage greens completely into warm pine-soot / smoky-ochre ink;
  // keep restrained warm ochre on timber/stone and cinnabar tone on temple red walls
  float greenKill = smoothstep(0.03, 0.28, greenExcess);
  float chromaKeep = mix(0.17, 0.012, greenKill);
  chromaKeep = mix(chromaKeep, 0.56, redAccent * smoothstep(0.03, 0.20, lum));
  vec3 neutralized = mix(rawLinear, vec3(lum * 1.04, lum * 0.98, lum * 0.88), greenKill * 0.92);
  vec3 mutedOriginal = mix(vec3(lum), neutralized, 0.58) * vec3(1.04, 0.98, 0.89);
  vec3 inkCol = mix(inkBase, mutedOriginal, chromaKeep);

  if (isSky) {
    vec3 skyPaper = vec3(0.935, 0.902, 0.832);
    inkCol = mix(rawLinear * vec3(1.05, 1.01, 0.93), skyPaper, 0.68);
  }

  // 2. Sculpted Stratified Mountain-Waist Mist & Stacked Distant Ink Ridges (山腰云带 + 远山留白)
  vec3 mistWarmHigh = vec3(0.985, 0.955, 0.892);  // Sun-kissed luminous Xuan mist crest
  vec3 mistWarmLow  = vec3(0.790, 0.752, 0.686);  // Soft smoky-ochre mist base
  float totalMist = 0.0;

  if (!isSky) {
    vec2 windA = vec2(uTime * 0.011, -uTime * 0.005);
    vec2 windB = vec2(-uTime * 0.007, uTime * 0.009);
    float cloudA = fbm(worldPos.xz * 0.068 + windA);
    float cloudB = fbm(worldPos.xz * 0.165 + windB + vec2(4.3, 8.1));
    // Sculpted billowing pockets rather than uniform grey haze
    float cloudBand = smoothstep(0.38, 0.80, cloudA * 0.64 + cloudB * 0.36);

    // Keep close-up gardens & foreground ridges bold and sharp
    float nearClear = smoothstep(75.0, 290.0, distM);
    float midClear  = smoothstep(220.0, 760.0, distM);

    // Band 1: Lake-shore & hill-foot mist ribbon (0m - 14m) — hugs water & pavilion bases
    float clampedH = max(0.0, worldHeightM);
    float lakeBand = exp(-clampedH / 10.5);
    float lowMist = lakeBand * (0.14 + 0.86 * cloudBand) * nearClear * 0.52;

    // Band 2: Narrow mountain-waist cloud belt (15m - 52m) — lets pagoda tops & peaks pierce boldly above!
    float waistCenter = exp(-pow((clampedH - 24.0) / 14.5, 2.0));
    float waistMist = waistCenter * smoothstep(0.40, 0.82, cloudA * 0.56 + cloudB * 0.44) * midClear * 0.62;

    // Band 3: Stacked distant mountain atmospheric dissolve (近浓远淡, preserves dark ridges up to ~1.5km)
    float ridgeDissolve = smoothstep(680.0, 3200.0, distM);
    // Mountain peaks & tall pagodas retain dark ink silhouette above the valley mist
    float peakHold = mix(1.0, 0.46, smoothstep(18.0, 105.0, clampedH));
    float aerialInk = ridgeDissolve * peakHold * 0.82;

    totalMist = clamp((lowMist + waistMist) * uMistDensity + aerialInk, 0.0, 0.88);
    float mistGlowMix = smoothstep(0.30, 0.82, cloudBand) * 0.58 + smoothstep(10.0, 48.0, clampedH) * 0.30 + ridgeDissolve * 0.40;
    vec3 mistColor = mix(mistWarmLow, mistWarmHigh, clamp(mistGlowMix, 0.0, 1.0));
    inkCol = mix(inkCol, mistColor, totalMist);
  }

  // 3. Delicate Brushwork Ink Contours (墨韵轮廓)
  float edgeInk = 0.0;
  if (!isSky && uContourStrength > 0.001) {
    float jitter = (vnoise(vUv * 420.0) - 0.5) * 0.45;
    vec2 dx = vec2(uTexelSize.x, 0.0) * (1.15 + jitter);
    vec2 dy = vec2(0.0, uTexelSize.y) * (1.15 - jitter);

    float zL = linearizeDepth(texture2D(tDepth, vUv - dx).r);
    float zR = linearizeDepth(texture2D(tDepth, vUv + dx).r);
    float zD = linearizeDepth(texture2D(tDepth, vUv - dy).r);
    float zU = linearizeDepth(texture2D(tDepth, vUv + dy).r);

    float dz = (abs(zL - zR) + abs(zD - zU)) / max(linZ, 0.04);
    float depthEdge = smoothstep(0.038, 0.155, dz);

    vec3 cL = texture2D(tScene, vUv - dx).rgb;
    vec3 cR = texture2D(tScene, vUv + dx).rgb;
    vec3 cD = texture2D(tScene, vUv - dy).rgb;
    vec3 cU = texture2D(tScene, vUv + dy).rgb;
    float lGrad = abs(dot(cL - cR, vec3(0.3, 0.59, 0.11))) + abs(dot(cD - cU, vec3(0.3, 0.59, 0.11)));
    float lumEdge = smoothstep(0.090, 0.30, lGrad) * 0.42;

    float distFade = 1.0 - smoothstep(160.0, 1350.0, distM);
    float heightMask = smoothstep(0.15, 0.55, worldHeightM);
    float mistMask = 1.0 - smoothstep(0.24, 0.82, totalMist);
    float brushVar = 0.72 + 0.36 * vnoise(vUv * 185.0);
    edgeInk = clamp((depthEdge * 0.78 + lumEdge) * distFade * heightMask * mistMask * brushVar * uContourStrength, 0.0, 0.62);
    inkCol = mix(inkCol, vec3(0.028, 0.023, 0.019), edgeInk);
  }

  // 4. Composite 3D Soft-Particle Layered Cloud Sea (half-res premultiplied mistTarget)
  vec4 cloudSea = texture2D(tMist, vUv);
  vec3 cloudRgb = cloudSea.rgb / max(cloudSea.a, 0.001);
  float cloudAlpha = clamp(cloudSea.a * uMistDensity, 0.0, 0.86);
  inkCol = mix(inkCol, cloudRgb, cloudAlpha);

  // 5. Soft Luminous Cloud & Horizon Bloom
  vec3 bloom = texture2D(tBloom, vUv).rgb;
  inkCol += bloom * uBloomStrength;

  // Blend smoothly between pure realistic 3D (uInkMix=0) and Song-Yuan Ink & Mist (uInkMix=1)
  vec3 combined = mix(rawLinear, inkCol, uInkMix);

  // Filmic tone-mapping matched to renderer exposure
  vec3 mapped = acesFilmic(combined * uExposure);
  vec3 srgb = linearToSrgb(mapped);

  // 6. Composite Depth-Tested Crisp 3D Floating Calligraphy & Vermilion Seals (post-mist/bloom, unblurred)
  if (uInkMix > 0.01) {
    vec4 callig = texture2D(tCalligraphy, vUv);
    vec3 calligRgb = callig.rgb / max(callig.a, 0.001);
    // Let thick foreground clouds gently veil poetry while keeping strokes & vermilion seal legible
    float calligAlpha = clamp(callig.a * (1.0 - cloudAlpha * 0.25), 0.0, 0.96);
    srgb = mix(srgb, calligRgb, calligAlpha);

    // 7. Subtle Xuan Rice Paper Fiber Grain + Restrained Poetic Vignette
    float paper = xuanPaperGrain(vUv);
    float highlightWeight = 0.45 + 0.55 * smoothstep(0.35, 0.92, dot(srgb, vec3(0.3, 0.59, 0.11)));
    srgb += vec3(paper * 0.036, paper * 0.033, paper * 0.026) * highlightWeight * uPaperStrength * uInkMix;

    vec2 centered = (vUv - 0.5) * vec2(1.12, 1.0);
    float vig = smoothstep(0.46, 0.96, length(centered));
    srgb = mix(srgb, srgb * vec3(0.84, 0.815, 0.77), vig * 0.26 * uInkMix);
  }

  gl_FragColor = vec4(clamp(srgb, 0.0, 1.0), 1.0);
}
`;

// Lightweight single-pass FXAA on sRGB composite output
const fxaaFragment = /* glsl */ `
precision highp float;
uniform sampler2D tInput;
uniform vec2 uTexelSize;
varying vec2 vUv;

float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }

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
    gl_FragColor = vec4(rgbM, 1.0);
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
  gl_FragColor = vec4(outCol, 1.0);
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
      uThreshold: { value: 0.78 },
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
      uExposure: { value: 1.04 },
      uMistDensity: { value: 1.0 },
      uContourStrength: { value: 0.84 },
      uPaperStrength: { value: 1.0 },
      uBloomStrength: { value: 0.26 },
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

      // Pass 2: Render 3D soft-particle cloud sea at half-res using sceneTarget.depthTexture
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
      u.uExposure.value = T.MathUtils.lerp(renderer.toneMappingExposure, 1.04, inkMix);
      u.uMistDensity.value = mistDensity;
      u.uInvProjection.value.copy(camera.projectionMatrixInverse);
      u.uCameraWorld.value.copy(camera.matrixWorld);
      u.uCameraPos.value.copy(camera.position);

      quadMesh.material = compositeMat;
      renderer.setRenderTarget(compositeTarget);
      renderer.render(quadScene, ortho);

      // Pass 5: Crisp FXAA to screen
      fxaaMat.uniforms.tInput.value = compositeTarget.texture;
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
