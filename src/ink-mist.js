import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { randomizer } from './scenery.js';
import { meters, metersPerUnit } from './world.js';

// High-altitude sculpted 3D Song-Yuan ink-wash flowing clouds (流云):
// - True 3D volumetric multi-puff clusters (never view-tilting flat stickers!)
// - Pure world-space motion & Euclidean depth fade (100% invariant to head rotation!)
// - High altitudes (82m - 205m, cleanly above West Lake's low hills — zero ultra-low clouds!)
// - Slow, serene drift + sepia-brown ink (棕黑色) inner/belly wash & feathered rim shading

const cloudVertex = /* glsl */ `
attribute vec4 aMistParam; // x: seed, y: opacity, z: driftSpeed, w: layer (0=mid-sky, 1=ridge-crown, 2=high-sky)
uniform float uTime;
uniform vec3 uCameraPos;
varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec3 vLocalPos;
varying vec4 vParam;
varying float vEuclidDist;

void main() {
  vParam = aMistParam;
  vLocalPos = position;

  // Slow, majestic horizontal breeze across the West Lake basin (pure world space)
  float driftX = sin(uTime * 0.018 * aMistParam.z + aMistParam.x * 6.2831) * ${meters(48).toFixed(5)};
  float driftZ = cos(uTime * 0.014 * aMistParam.z + aMistParam.x * 4.17) * ${meters(30).toFixed(5)};

  vec4 localWorld = modelMatrix * instanceMatrix * vec4(position, 1.0);
  localWorld.x += driftX;
  localWorld.z += driftZ;
  vWorldPos = localWorld.xyz;

  vec3 sx = instanceMatrix[0].xyz;
  vec3 sy = instanceMatrix[1].xyz;
  vec3 sz = instanceMatrix[2].xyz;
  vec3 invScale = vec3(1.0 / max(0.0001, length(sx)), 1.0 / max(0.0001, length(sy)), 1.0 / max(0.0001, length(sz)));
  mat3 rotOnly = mat3(normalize(sx), normalize(sy), normalize(sz));
  vWorldNormal = normalize(mat3(modelMatrix) * (rotOnly * (normal * invScale)));

  // True Euclidean distance to viewer — never changes when panning camera!
  vEuclidDist = length(vWorldPos - uCameraPos);
  gl_Position = projectionMatrix * viewMatrix * localWorld;
}
`;

const cloudFragment = /* glsl */ `
precision highp float;

uniform sampler2D uSceneDepth;
uniform vec2 uInvResolution;
uniform mat4 uInvProjection;
uniform mat4 uCameraWorld;
uniform vec3 uCameraPos;
uniform float uTime;
uniform float uOpacity;
varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec3 vLocalPos;
varying vec4 vParam;
varying float vEuclidDist;

// 3D Simplex-inspired smooth value noise (from ez-tree/clouds.js style billowing erosion)
float hash31(vec3 p) {
  p = fract(p * vec3(127.1, 311.7, 74.7));
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

float vnoise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(
      mix(hash31(i + vec3(0,0,0)), hash31(i + vec3(1,0,0)), f.x),
      mix(hash31(i + vec3(0,1,0)), hash31(i + vec3(1,1,0)), f.x),
      f.y
    ),
    mix(
      mix(hash31(i + vec3(0,0,1)), hash31(i + vec3(1,0,1)), f.x),
      mix(hash31(i + vec3(0,1,1)), hash31(i + vec3(1,1,1)), f.x),
      f.y
    ),
    f.z
  );
}

float fbm3(vec3 p) {
  float v = 0.0;
  float a = 0.54;
  for (int i = 0; i < 4; i++) {
    v += a * vnoise3(p);
    p = p * 2.04 + vec3(7.1, 11.3, 5.7);
    a *= 0.48;
  }
  return v;
}

vec3 reconstructSceneWorld(vec2 uv, float depth) {
  vec4 ndc = vec4(uv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
  vec4 viewPos = uInvProjection * ndc;
  viewPos.xyz /= max(0.00001, viewPos.w);
  return (uCameraWorld * vec4(viewPos.xyz, 1.0)).xyz;
}

void main() {
  vec2 screenUv = gl_FragCoord.xy * uInvResolution;
  float rawDepth = texture2D(uSceneDepth, screenUv).r;
  float sceneDist = rawDepth >= 0.999999
    ? 9999.0
    : length(reconstructSceneWorld(screenUv, rawDepth) - uCameraPos);

  // Rotation-invariant Euclidean Soft Particle depth fade against mountain peaks
  float depthDelta = sceneDist - vEuclidDist;
  if (depthDelta <= 0.0) discard;
  float softDepth = smoothstep(0.0, ${meters(48).toFixed(5)}, depthDelta);

  vec3 N = normalize(vWorldNormal);
  vec3 V = normalize(uCameraPos - vWorldPos);
  float ndotv = clamp(abs(dot(N, V)), 0.0, 1.0);

  // World-space procedural billowing cloud erosion (slow internal morphing)
  vec3 noisePos = vLocalPos * 2.35 + vec3(vParam.x * 17.0 + uTime * 0.008, vParam.x * 9.0, -uTime * 0.006);
  float billow = fbm3(noisePos);
  float fineEdge = vnoise3(noisePos * 2.6 + vec3(4.2));

  // Soft volumetric density falloff near puff silhouettes so clouds feel painted, never hard polygons
  float bodyMask = smoothstep(0.06, 0.56, ndotv) * smoothstep(0.18, 0.70, billow + ndotv * 0.28);
  float farFade = 1.0 - smoothstep(${meters(2900).toFixed(5)}, ${meters(5200).toFixed(5)}, vEuclidDist);
  float alpha = clamp(bodyMask * softDepth * farFade * vParam.y * uOpacity * 1.45, 0.0, 0.86);
  if (alpha < 0.006) discard;

  // Song-Yuan Sepia-Brown Ink Cloud Shading (棕黑色内蕴晕染 + 淡棕墨勾边 + 暖宣纸亮顶):
  // Sunlit upper puffs glow warm Xuan white (#FAF5EB), dense inner core & underside deepen into
  // reference-ink-mist.png's rich sepia-brown ink (#594C3F -> #33271D), with a delicate feathered sepia ink rim
  vec3 sunDir = normalize(vec3(-0.55, 0.72, 0.42));
  float sunLit = clamp(dot(N, sunDir) * 0.5 + 0.5, 0.0, 1.0);
  float upperCrest = clamp(vLocalPos.y * 0.80 + 0.54, 0.0, 1.0);
  float denseCore = smoothstep(0.24, 0.78, billow * 0.65 + (1.0 - upperCrest) * 0.52);
  // Delicate feathered sepia-ink outer rim (勾云) broken organically by noise
  float inkRim = smoothstep(0.48, 0.14, ndotv) * smoothstep(0.28, 0.68, fineEdge) * 0.78;

  vec3 xuanCrest = vec3(0.965, 0.935, 0.875);    // 暖宣纸外晕亮云
  vec3 warmWash  = vec3(0.505, 0.435, 0.362);    // 棕墨过渡层
  vec3 sepiaCore = vec3(0.195, 0.155, 0.122);    // 棕黑色云腹与墨韵核心 (matches reference-ink-mist.png)

  // Outer airy white fading inward into rich sepia-brown ink, plus sunlit crest highlight & feathered sepia rim
  float washMix = clamp(denseCore * 0.82 * (1.0 - sunLit * 0.38) + (1.0 - upperCrest) * 0.38, 0.0, 1.0);
  vec3 cloudCol = mix(xuanCrest, warmWash, smoothstep(0.06, 0.52, washMix));
  cloudCol = mix(cloudCol, sepiaCore, smoothstep(0.42, 0.86, washMix));
  cloudCol = mix(cloudCol, sepiaCore * 0.88, inkRim * (0.55 + 0.45 * (1.0 - upperCrest)));

  // Output premultiplied RGB for exact Porter-Duff compositing in mistTarget
  gl_FragColor = vec4(cloudCol * alpha, alpha);
}
`;

// Build a sculpted 3D multi-puff Song-Yuan cloud volume geometry (1 merged BufferGeometry, lean 720 tris/cluster)
function createCloudClusterGeometry() {
  const puffs = [
    // [x, y, z, rx, ry, rz] — elongated flat-bellied billowing cloud ribbon cluster
    [ 0.00,  0.14,  0.00, 0.56, 0.34, 0.44],
    [-0.48,  0.04,  0.06, 0.46, 0.27, 0.38],
    [ 0.50,  0.05, -0.05, 0.48, 0.28, 0.40],
    [-0.92, -0.06, -0.04, 0.38, 0.21, 0.32],
    [ 0.94, -0.05,  0.06, 0.40, 0.22, 0.34],
    [-0.22,  0.24, -0.14, 0.36, 0.26, 0.32],
    [ 0.26,  0.22,  0.14, 0.34, 0.25, 0.30],
    [ 0.02, -0.08,  0.22, 0.48, 0.19, 0.30],
    [-0.08, -0.07, -0.22, 0.46, 0.18, 0.30],
  ];
  const parts = puffs.map(([x, y, z, rx, ry, rz]) => {
    const g = new T.IcosahedronGeometry(1, 1);
    // Flatten underside gently for authentic cumulus/stratus cloud base
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      let py = pos.getY(i);
      if (py < 0) py *= 0.58;
      pos.setXYZ(i, pos.getX(i) * rx + x, py * ry + y, pos.getZ(i) * rz + z);
    }
    g.computeVertexNormals();
    const nonIndexed = g.index ? g.toNonIndexed() : g;
    // Strip uv if inconsistent before merge
    if (nonIndexed.attributes.uv) nonIndexed.deleteAttribute('uv');
    return nonIndexed;
  });
  const merged = mergeGeometries(parts, false);
  parts.forEach(p => p.dispose());
  merged.computeBoundingSphere();
  return merged;
}

export function buildMistCloudSpecs(heightAt) {
  const rand = randomizer(20261206);
  const specs = [];
  const sampleGround = (x, z) => {
    try {
      const y = heightAt ? heightAt(x, z) : 0;
      return Number.isFinite(y) ? Math.max(0, y) : 0;
    } catch {
      return 0;
    }
  };

  // Layer 0: Mid-high drifting cloud ribbons gracing the upper sky over Leifeng, Gushan & Baochu (110m - 178m, NEVER low!)
  for (let i = 0; i < 30; i++) {
    const angle = (i / 30) * Math.PI * 2 + (rand() - 0.5) * 0.16;
    const radius = 16 + rand() * 24;
    const x = -6 + Math.cos(angle) * radius;
    const z = 0 + Math.sin(angle) * radius;
    const groundM = sampleGround(x, z) * metersPerUnit;
    // Always cleanly above West Lake's low hills (minimum 108m altitude!)
    const altM = Math.max(108, groundM + 58) + rand() * 54;
    specs.push({
      x,
      y: meters(altM),
      z,
      width: meters(180 + rand() * 155),
      height: meters(32 + rand() * 22),
      depth: meters(115 + rand() * 90),
      yaw: angle + Math.PI * 0.5 + (rand() - 0.5) * 0.7,
      seed: rand(),
      opacity: 0.54 + rand() * 0.24,
      speed: 0.36 + rand() * 0.38,
      layer: 0,
    });
  }

  // Layer 1: Distant mountain-crown drifting cloud banks (145m - 235m above outer West Lake peaks)
  for (let i = 0; i < 34; i++) {
    const angle = (i / 34) * Math.PI * 2 + (rand() - 0.5) * 0.14;
    const radius = 40 + rand() * 40;
    const x = -8 + Math.cos(angle) * radius;
    const z = 2 + Math.sin(angle) * radius;
    const groundM = sampleGround(x, z) * metersPerUnit;
    const altM = Math.max(142, groundM + 62) + rand() * 68;
    specs.push({
      x,
      y: meters(altM),
      z,
      width: meters(290 + rand() * 220),
      height: meters(44 + rand() * 32),
      depth: meters(175 + rand() * 130),
      yaw: angle + Math.PI * 0.5 + (rand() - 0.5) * 0.6,
      seed: rand(),
      opacity: 0.56 + rand() * 0.24,
      speed: 0.28 + rand() * 0.32,
      layer: 1,
    });
  }

  // Layer 2: High serene sky clouds drifting gently across the open upper West Lake sky (178m - 260m)
  for (let i = 0; i < 24; i++) {
    const x = -38 + rand() * 72;
    const z = -42 + rand() * 86;
    const altM = 178 + rand() * 78;
    specs.push({
      x,
      y: meters(altM),
      z,
      width: meters(230 + rand() * 195),
      height: meters(34 + rand() * 24),
      depth: meters(150 + rand() * 115),
      yaw: rand() * Math.PI * 2,
      seed: rand(),
      opacity: 0.46 + rand() * 0.24,
      speed: 0.22 + rand() * 0.28,
      layer: 2,
    });
  }

  return specs;
}

export function createInkMistSystem(heightAt) {
  const specs = buildMistCloudSpecs(heightAt);
  const geometry = createCloudClusterGeometry();
  const paramArray = new Float32Array(specs.length * 4);

  const material = new T.ShaderMaterial({
    uniforms: {
      uSceneDepth: { value: null },
      uInvResolution: { value: new T.Vector2(1 / 640, 1 / 360) },
      uInvProjection: { value: new T.Matrix4() },
      uCameraWorld: { value: new T.Matrix4() },
      uCameraPos: { value: new T.Vector3() },
      uTime: { value: 0 },
      uOpacity: { value: 1 },
    },
    vertexShader: cloudVertex,
    fragmentShader: cloudFragment,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    side: T.FrontSide,
    blending: T.CustomBlending,
    blendSrc: T.OneFactor,
    blendDst: T.OneMinusSrcAlphaFactor,
    blendSrcAlpha: T.OneFactor,
    blendDstAlpha: T.OneMinusSrcAlphaFactor,
  });

  const mesh = new T.InstancedMesh(geometry, material, specs.length);
  mesh.frustumCulled = false;

  const dummy = new T.Object3D();
  for (let i = 0; i < specs.length; i++) {
    const s = specs[i];
    dummy.position.set(s.x, s.y, s.z);
    dummy.rotation.set(0, s.yaw, 0);
    dummy.scale.set(s.width * 0.5, s.height * 0.5, s.depth * 0.5);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    paramArray[i * 4 + 0] = s.seed;
    paramArray[i * 4 + 1] = s.opacity;
    paramArray[i * 4 + 2] = s.speed;
    paramArray[i * 4 + 3] = s.layer;
  }
  mesh.instanceMatrix.needsUpdate = true;
  geometry.setAttribute('aMistParam', new T.InstancedBufferAttribute(paramArray, 4));

  const scene = new T.Scene();
  scene.add(mesh);

  return {
    scene,
    mesh,
    specs,
    material,
    update(time, cameraPos, opacity = 1) {
      material.uniforms.uTime.value = time;
      if (cameraPos) material.uniforms.uCameraPos.value.copy(cameraPos);
      material.uniforms.uOpacity.value = opacity;
    },
    setDepthContext(depthTexture, camera, targetWidth, targetHeight) {
      material.uniforms.uSceneDepth.value = depthTexture;
      material.uniforms.uInvProjection.value.copy(camera.projectionMatrixInverse);
      material.uniforms.uCameraWorld.value.copy(camera.matrixWorld);
      material.uniforms.uCameraPos.value.copy(camera.position);
      material.uniforms.uInvResolution.value.set(1 / Math.max(1, targetWidth), 1 / Math.max(1, targetHeight));
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
