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
uniform float uBloomActive;
varying vec2 vUv;

void main() {
  vec3 sceneCol = texture2D(tScene, vUv).rgb;
  vec4 cloud = texture2D(tMist, vUv);
  vec3 cloudRgb = cloud.rgb / max(cloud.a, 0.001);
  vec3 col = mix(sceneCol, cloudRgb, clamp(cloud.a * 0.65 * uInkMix, 0.0, 1.0));
  float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
  float thresh = mix(uThreshold + 0.06, uThreshold, uInkMix);
  float soft = smoothstep(thresh - 0.12, thresh + 0.36, lum);
  vec3 inkGlow = mix(col, vec3(0.99, 0.96, 0.90) * max(lum, 0.90), 0.56);
  vec3 realGlow = col * mix(0.88, 1.15, smoothstep(thresh, thresh + 0.45, lum));
  vec3 outGlow = mix(realGlow, inkGlow, uInkMix);
  gl_FragColor = vec4(outGlow * soft * uBloomActive, 1.0);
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

const depthFunctions = `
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

vec3 depthNormal(vec3 point) {
  vec3 face=cross(dFdx(point),dFdy(point));
  return face*inversesqrt(max(dot(face,face),1e-28));
}
`;

const inkBase = `
precision highp float;

uniform sampler2D tScene;
uniform sampler2D tDepth;
uniform sampler2D tOcclusion;
uniform vec2 uAOTexel;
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

${depthFunctions}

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
  float t = pow(clamp(lum, 0.0, 1.5), 1.06);
  vec3 deepInk   = vec3(0.024, 0.023, 0.022);   // 松烟焦墨（屋脊与近影深墨）
  vec3 darkOchre = vec3(0.135, 0.124, 0.106);   // 浓墨浅赭（建筑屋瓦与山石）
  vec3 midWash   = vec3(0.375, 0.355, 0.312);   // 淡赭青烟墨
  vec3 paleMist  = vec3(0.715, 0.692, 0.638);   // 轻烟留白
  vec3 xuanPaper = vec3(0.945, 0.918, 0.858);   // 明亮暖宣纸高光
  vec3 c = mix(deepInk, darkOchre, smoothstep(0.012, 0.15, t));
  c = mix(c, midWash, smoothstep(0.14, 0.40, t));
  c = mix(c, paleMist, smoothstep(0.38, 0.72, t));
  c = mix(c, xuanPaper, smoothstep(0.68, 1.06, t));
  return c;
}

`;

const occlusionFragment = `
uniform sampler2D tDepth;
uniform vec2 uTexelSize;
uniform float uCameraNear,uCameraFar;
uniform mat4 uInvProjection,uCameraWorld;
uniform vec3 uCameraPos;
varying vec2 vUv;
${depthFunctions}

float computeDepthAO(vec2 uv, float centerDepth, float centerDistM) {
  if (centerDepth >= 0.999999 || centerDistM > 260.0) return 1.0;
  float centerZ = linearizeDepth(centerDepth);
  float pxRadius = clamp(24.0 / max(centerDistM, 8.0), 1.35, 4.2);
  float rot = fract(dot(gl_FragCoord.xy,vec2(.75487766,.56984029))) * 6.2831853;
  float cr = cos(rot), sr = sin(rot);
  mat2 spin = mat2(cr, -sr, sr, cr);

  vec2 dirs[8];
  dirs[0] = vec2( 1.0,  0.0);
  dirs[1] = vec2(-1.0,  0.0);
  dirs[2] = vec2( 0.0,  1.0);
  dirs[3] = vec2( 0.0, -1.0);
  dirs[4] = vec2( 0.707,  0.707) * 0.62;
  dirs[5] = vec2(-0.707,  0.707) * 0.62;
  dirs[6] = vec2( 0.707, -0.707) * 0.62;
  dirs[7] = vec2(-0.707, -0.707) * 0.62;

  float occ = 0.0;
  float rangeLimit = clamp(centerZ*.033,${meters(.18)},${meters(1.4)});
  float bias = max(${meters(.012)},centerZ*.0015);
  for (int i = 0; i < 8; i++) {
    vec2 suv = clamp(uv + (spin * dirs[i]) * uTexelSize * pxRadius, vec2(0.001), vec2(0.999));
    float sd = texture2D(tDepth, suv).r;
    if (sd >= 0.999999) continue;
    float sZ = linearizeDepth(sd);
    float diff = centerZ - sZ;
    float rangeCheck = 1.-smoothstep(rangeLimit * 0.35, rangeLimit * 2.2, abs(diff));
    occ += smoothstep(bias, rangeLimit * 0.75, diff) * rangeCheck;
  }
  float distFade = 1.0 - smoothstep(120.0, 260.0, centerDistM);
  return clamp(1.0 - (occ / 8.0) * 0.72 * distFade, 0.36, 1.0);
}

void main() {
  float depth=texture2D(tDepth,vUv).r;
  vec3 point=reconstructWorld(vUv,depth);
  vec3 face=depthNormal(point);
  float ao=computeDepthAO(vUv,depth,length(point-uCameraPos)*${metersPerUnit});
  gl_FragColor=vec4(ao,face*.5+.5);
}
`;

const inkCompositeFragment = inkBase + `
float bilateralAO(vec2 uv, float depth, float distM, vec3 face) {
  if (depth>=.999999 || distM>260.) return 1.;
  vec2 center=floor(uv/uAOTexel)+.5;
  float centerZ=linearizeDepth(depth);
  float total=.035, weight=.035;
  for (int tap=0;tap<5;tap++) {
    vec2 offset=vec2(tap==1 ? 1. : tap==2 ? -1. : 0.,tap==3 ? 1. : tap==4 ? -1. : 0.);
    vec2 sampleUV=(center+offset)*uAOTexel;
    vec4 sampleAO=texture2D(tOcclusion,sampleUV);
    float delta=abs(centerZ-linearizeDepth(texture2D(tDepth,sampleUV).r));
    float depthWeight=1.-smoothstep(.003,.027,delta/max(centerZ,${meters(2)}));
    float normalWeight=smoothstep(.45,.97,dot(face,sampleAO.gba*2.-1.));
    float weightHere=(tap==0 ? 1. : .58)*depthWeight*normalWeight;
    total+=sampleAO.r*weightHere;
    weight+=weightHere;
  }
  return total/weight;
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

  float lum = dot(rawLinear, vec3(0.2126, 0.7152, 0.0722));
  float redAccent = clamp((rawLinear.r - max(rawLinear.g, rawLinear.b)) * 2.6, 0.0, 1.0);
  float greenExcess = clamp((rawLinear.g - max(rawLinear.r, rawLinear.b)) * 3.8, 0.0, 1.0);
  float cyanExcess = clamp((min(rawLinear.g, rawLinear.b) - rawLinear.r) * 3.4, 0.0, 1.0);
  float ao = bilateralAO(vUv,depth,euclidDistM,depthNormal(worldPos));
  vec3 bloom = texture2D(tBloom, vUv).rgb;

  // 0. Luminous Realistic 3D Branch (Mapbox Standard 3D cool-warm lighting + Genshin celadon aerial mist)
  vec3 realisticCol = rawLinear;
  if (uInkMix < 0.999) {
    if (!isSky) {
      realisticCol *= mix(vec3(0.68, 0.77, 0.86), vec3(1.0), ao);
      float rShadow = 1.0 - smoothstep(0.04, 0.32, lum);
      float rHighlight = smoothstep(0.42, 1.05, lum);
      realisticCol = realisticCol * mix(vec3(0.94, 1.00, 1.08), vec3(1.05, 1.01, 0.94), rHighlight);
      realisticCol += vec3(0.008, 0.014, 0.022) * rShadow;

      float rValley = exp(-pow(abs(worldHeightM - 38.0) / 28.0, 2.0)) * smoothstep(14.0, 32.0, worldHeightM);
      float rOutside = smoothstep(820.0, 1650.0, length(worldPos.xz - vec2(-4.0, 2.0)) * ${metersPerUnit.toFixed(6)});
      float rHaze = min(1.,uMistDensity) * smoothstep(100., 240., euclidDistM) * clamp((1.0 - exp(-pow(euclidDistM / 1550.0, 1.65))) * 0.62 + rOutside * rValley * 0.24, 0.0, 0.72);
      vec3 celadonAir = vec3(0.66, 0.80, 0.86);
      realisticCol = mix(realisticCol, celadonAir, rHaze);
    }
    // Gentle Genshin-like vibrancy polish
    float rLum = dot(realisticCol, vec3(0.2126, 0.7152, 0.0722));
    realisticCol = mix(vec3(rLum), realisticCol, 1.02);
    realisticCol += bloom * (uBloomStrength * 0.78);
  }

  vec3 inkCol = realisticCol;
  if (uInkMix > 0.001) {

  // Preserve foreground detail for the first 100 metres.
  float outW = max(0.0, -56.0 - worldPos.x);
  float outE = max(0.0, worldPos.x - 44.0);
  float outN = max(0.0, -51.0 - worldPos.z);
  float outS = max(0.0, worldPos.z - 44.0);
  float beyondWallM = length(vec2(max(outW, outE), max(outN, outS))) * ${metersPerUnit.toFixed(6)};
  float outerSlopeFactor = 1.0 - exp(-pow(beyondWallM / 780.0, 1.35));
  float distCurve = 1.0 - exp(-pow(max(0.,euclidDistM-100.) / 390.0, 1.55));
  float farMountainWash = smoothstep(100.,240.,euclidDistM) * outerSlopeFactor * (1.0 - exp(-pow(euclidDistM / 520.0, 1.5))) * smoothstep(1.0, 22.0, worldHeightM);

  float foliageMask = smoothstep(0.008, 0.095, greenExcess) * smoothstep(0.25, 1.65, worldHeightM);
  float distTreeWash = min(1.,uMistDensity) * clamp(foliageMask * distCurve + farMountainWash * 0.72, 0.0, 1.0);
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
  float rampLum = gradedLum * mix(1.04, 1.38, foliageMask * (1.0 - distTreeWash * 0.68)) + cunfa;
  vec3 inkBase = songYuanRamp(rampLum);
  // High-contrast luminous Song-Yuan mineral celadon/jade wash (千里江山轻墨淡彩)
  float greenKill = smoothstep(0.02, 0.22, greenExcess);
  float chromaKeep = mix(0.46, 0.38, greenKill);
  chromaKeep = mix(chromaKeep, 0.62, cyanExcess * (1.0 - distTreeWash * 0.45));
  chromaKeep = mix(chromaKeep, 0.78, redAccent * smoothstep(0.02, 0.18, gradedLum));
  vec3 celadonTone = vec3(gradedLum * 0.84, gradedLum * 1.06, gradedLum * 0.96);
  vec3 neutralized = mix(gradedRaw, celadonTone, greenKill * 0.56);
  vec3 mutedOriginal = mix(vec3(gradedLum), neutralized, 0.84) * vec3(1.01, 1.01, 0.96);
  inkCol = mix(inkBase, mutedOriginal, chromaKeep);

  // Deepen distant foliage softly into smoky celadon-ink while keeping architecture & bridges crisp
  if (!isSky) {
    inkCol *= mix(0.76, 1.0, ao);
    vec3 smokyTreeInk = vec3(0.095, 0.112, 0.098);
    inkCol = mix(inkCol, mix(inkCol * 0.80, smokyTreeInk, 0.22), distTreeWash * 0.68);
    float archMask = (1.0 - foliageMask) * smoothstep(0.30, 1.30, worldHeightM) * (1.0 - smoothstep(0.72, 0.95, gradedLum));
    float archDist = smoothstep(24.0, 240.0, euclidDistM);
    inkCol = mix(inkCol, inkCol * 1.18 + vec3(0.032, 0.028, 0.022), archMask * archDist * 0.72);
  }

  if (isSky) {
    // Double protection: only grade luminous sky pixels so any dark transparent detail over sky is never erased
    float skyBright = smoothstep(0.45, 0.78, lum);
    vec3 skyPaper = vec3(0.955, 0.930, 0.875);
    inkCol = mix(inkCol, mix(rawLinear * vec3(1.03, 1.01, 0.96), skyPaper, 0.62), skyBright);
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
    float valleyBand = exp(-pow(abs(worldHeightM - 42.0) / 26.0, 2.0)) * smoothstep(14.0, 28.0, worldHeightM);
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
  if (uInkMix>.001 && !isSky && uContourStrength > 0.001) {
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
  inkCol += bloom * uBloomStrength;
  }

  // Smooth blend between enhanced Realistic 3D (uInkMix=0) and Luminous Celadon Ink & Mist (uInkMix=1)
  vec3 combined = mix(realisticCol, inkCol, uInkMix);
  vec3 mapped = acesFilmic(combined * uExposure);
  vec3 srgb = linearToSrgb(mapped);

  // 6. Subtle Xuan Rice Paper Fiber Grain + Restrained Poetic Scroll Vignette
  // (Calligraphy is composited AFTER FXAA in Pass 5 so FXAA never smears fine brushstrokes!)
  if (uInkMix > 0.01) {
    float paper = xuanPaperGrain(vUv);
    float highlightWeight = 0.45 + 0.55 * smoothstep(0.35, 0.92, dot(srgb, vec3(0.3, 0.59, 0.11)));
    srgb += vec3(paper * 0.022, paper * 0.020, paper * 0.016) * highlightWeight * uPaperStrength * uInkMix;

    vec2 centered = (vUv - 0.5) * vec2(1.12, 1.0);
    float vig = smoothstep(0.54, 1.02, length(centered));
    srgb = mix(srgb, srgb * vec3(0.89, 0.865, 0.82), vig * 0.16 * uInkMix);
  }

  // The intermediate target's alpha is free. Carry distance to FXAA without a depth fetch.
  gl_FragColor = vec4(clamp(srgb, 0.0, 1.0), smoothstep(100.,280.,euclidDistM));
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
  vec4 sceneSample = texture2D(tInput, vUv);
  vec3 rgbM = sceneSample.rgb;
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
  float aa = mix(.54, 1., max(sceneSample.a,uInkMix));
  gl_FragColor = vec4(compositeCalligraphy(mix(rgbM,outCol,aa)), 1.0);
}
`;

export const inkPostShaderSources = {
  fullscreenVertex,
  brightExtractFragment,
  blurFragment,
  occlusionFragment,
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
      uBloomActive: { value: 1 },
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
      tOcclusion: { value: null },
      uAOTexel: { value: new T.Vector2() },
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

  const occlusionMat=new T.ShaderMaterial({
    uniforms:compositeMat.uniforms, vertexShader:fullscreenVertex, fragmentShader:occlusionFragment,
    depthTest:false,depthWrite:false,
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
  let occlusionTarget = null;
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
    occlusionTarget?.dispose();
    mistTarget?.dispose();
    calligraphyTarget?.dispose();
    bloomA?.dispose();
    bloomB?.dispose();
    compositeTarget?.dispose();
    sceneTarget = occlusionTarget = mistTarget = calligraphyTarget = bloomA = bloomB = compositeTarget = null;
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

    const floatType = renderer.extensions?.has('EXT_color_buffer_float') ? T.HalfFloatType : T.UnsignedByteType;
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
    occlusionTarget=new T.WebGLRenderTarget(mw,mh,{
      minFilter:T.NearestFilter,magFilter:T.NearestFilter,depthBuffer:false,stencilBuffer:false,
    });
    compositeMat.uniforms.uAOTexel.value.set(1/mw,1/mh);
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
    render(stage, camera, { inkMix = 1, time = 0, mistSystem = null, calligraphySystem = null, mistDensity = 1, enhanceRealistic = false } = {}) {
      if (inkMix <= 0.001 && !enhanceRealistic) {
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
      renderer.setClearColor(inkMix > 0.001 ? 0xf6f2ea : 0xd5e6e8, 1);
      // autoClear clears each bound target on render, including depth.
      renderer.render(stage, camera);
      if (renderer.info?.render) {
        lastStats.calls = renderer.info.render.calls;
        lastStats.triangles = renderer.info.render.triangles;
      }

      // Three binds a transparent fallback for null samplers. Never reuse the previous ink frame.
      let mistTexture = null, calligraphyTexture = null;
      // Pass 2: Render high-altitude sculpted 3D ink-wash clouds at half-res using sceneTarget.depthTexture
      renderer.setClearColor(0x000000, 0);
      if (inkMix > 0.001 && mistSystem && mistDensity > 0.001) {
        renderer.setRenderTarget(mistTarget);
        mistTexture = mistTarget.texture;
        mistSystem.setDepthContext(sceneTarget.depthTexture, camera, mistTarget.width, mistTarget.height);
        renderer.render(mistSystem.scene, camera);
      }

      // Pass 2B: Render crisp depth-occluded 3D floating calligraphy & vermilion seals at full res
      if (inkMix > 0.001 && calligraphySystem?.scene && calligraphySystem.root.visible) {
        renderer.setRenderTarget(calligraphyTarget);
        calligraphyTexture = calligraphyTarget.texture;
        calligraphySystem.setDepthContext(sceneTarget.depthTexture, camera, calligraphyTarget.width, calligraphyTarget.height);
        renderer.render(calligraphySystem.scene, camera);
      }

      // Pass 3: Soft Bloom extract + separable Gaussian blur on quarter-res target
      brightMat.uniforms.tScene.value = sceneTarget.texture;
      brightMat.uniforms.tMist.value = mistTexture;
      brightMat.uniforms.uInkMix.value = inkMix;
      brightMat.uniforms.uBloomActive.value = 1;
      quadMesh.material = brightMat;
      renderer.setRenderTarget(bloomA);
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
      u.tMist.value = mistTexture;
      u.tBloom.value = bloomA.texture;
      u.tCalligraphy.value = calligraphyTexture;
      u.uTime.value = time;
      u.uInkMix.value = inkMix;
      u.uCameraNear.value = camera.near;
      u.uCameraFar.value = camera.far;
      u.uExposure.value = T.MathUtils.lerp(renderer.toneMappingExposure, 1.03, inkMix);
      u.uMistDensity.value = mistDensity;
      u.uInvProjection.value.copy(camera.projectionMatrixInverse);
      u.uCameraWorld.value.copy(camera.matrixWorld);
      u.uCameraPos.value.copy(camera.position);

      quadMesh.material=occlusionMat;
      renderer.setRenderTarget(occlusionTarget);
      renderer.render(quadScene,ortho);
      u.tOcclusion.value=occlusionTarget.texture;

      quadMesh.material = compositeMat;
      renderer.setRenderTarget(compositeTarget);
      renderer.render(quadScene, ortho);

      // Pass 5: Crisp FXAA + post-FXAA razor-sharp calligraphy composite to screen
      fxaaMat.uniforms.tInput.value = compositeTarget.texture;
      fxaaMat.uniforms.tCalligraphy.value = calligraphyTexture;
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
      occlusionMat.dispose();
      compositeMat.dispose();
      fxaaMat.dispose();
    },
  };
}
