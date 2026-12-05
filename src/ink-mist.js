import * as T from 'three';
import { baochuSite, towerSite } from './modern-sites.js';
import { randomizer } from './scenery.js';
import { meters, metersPerUnit } from './world.js';

const mistVertex = /* glsl */ `
attribute vec4 aMistParam; // x: seed, y: opacity, z: driftSpeed, w: layerType (0=lake, 1=waist, 2=valley)
uniform float uTime;
uniform vec3 uCameraPos;
varying vec2 vUv;
varying vec4 vParam;
varying float vViewDepth;
varying float vCamDistM;
varying float vEdgeFade;

void main() {
  vUv = uv;
  vParam = aMistParam;

  // Instance world center and scale extracted cleanly from instanceMatrix
  vec3 center = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  float driftX = sin(uTime * 0.09 * aMistParam.z + aMistParam.x * 6.2831) * ${meters(16).toFixed(5)};
  float driftZ = cos(uTime * 0.07 * aMistParam.z + aMistParam.x * 4.17) * ${meters(11).toFixed(5)};
  center.x += driftX;
  center.z += driftZ;

  // Cylindrical billboard facing viewer horizontally so stratified ribbons never look paper-thin
  vec3 toCam = uCameraPos - center;
  float horizDist = max(0.001, length(toCam.xz));
  vec3 forward = vec3(toCam.x / horizDist, 0.0, toCam.z / horizDist);
  vec3 right = vec3(forward.z, 0.0, -forward.x);
  vec3 up = vec3(0.0, 1.0, 0.0);

  // Extract local scale from instanceMatrix columns (width, height, depth-tilt)
  float width = length(instanceMatrix[0].xyz);
  float height = length(instanceMatrix[1].xyz);

  // Tilt slightly backward for high altitude overview so clouds stay expansive from above too
  float viewElev = clamp(toCam.y / max(0.001, length(toCam)), 0.0, 0.95);
  vec3 tiltedUp = normalize(mix(up, forward, viewElev * 0.72));

  vec3 worldPos = center + right * (position.x * width) + tiltedUp * (position.y * height);
  vec4 viewPos = viewMatrix * vec4(worldPos, 1.0);
  vViewDepth = -viewPos.z;
  vCamDistM = length(worldPos - uCameraPos) * ${metersPerUnit.toFixed(6)};

  // Soft grazing fade when camera sits nearly coplanar with ribbon
  vec3 planeNormal = normalize(cross(right, tiltedUp));
  vEdgeFade = smoothstep(0.08, 0.42, abs(dot(planeNormal, normalize(uCameraPos - worldPos))));

  gl_Position = projectionMatrix * viewPos;
}
`;

const mistFragment = /* glsl */ `
precision highp float;

uniform sampler2D uSceneDepth;
uniform vec2 uInvResolution;
uniform float uCameraNear;
uniform float uCameraFar;
uniform float uTime;
uniform float uOpacity;
varying vec2 vUv;
varying vec4 vParam;
varying float vViewDepth;
varying float vCamDistM;
varying float vEdgeFade;

float hash21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.53);
  return fract(p.x * p.y);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.54;
  for (int i = 0; i < 4; i++) {
    v += a * vnoise(p);
    p = p * 2.07 + vec2(7.3, 13.7);
    a *= 0.48;
  }
  return v;
}

float linearizeDepth(float depth) {
  float z = depth * 2.0 - 1.0;
  return (2.0 * uCameraNear * uCameraFar) /
    max(0.0001, uCameraFar + uCameraNear - z * (uCameraFar - uCameraNear));
}

void main() {
  vec2 screenUv = gl_FragCoord.xy * uInvResolution;
  float rawDepth = texture2D(uSceneDepth, screenUv).r;
  float sceneZ = rawDepth >= 0.99985 ? uCameraFar : linearizeDepth(rawDepth);

  // True Depth Soft Particle fade: zero hard clipping seams against mountains, roofs, or water
  float softness = mix(${meters(18).toFixed(5)}, ${meters(52).toFixed(5)}, clamp(vParam.w * 0.5, 0.0, 1.0));
  float depthDelta = sceneZ - vViewDepth;
  if (depthDelta <= 0.0) discard;
  float softDepth = smoothstep(0.0, softness, depthDelta);

  // Part smoothly around the player when flying or walking close
  float nearFade = smoothstep(55.0, 165.0, vCamDistM);
  float farFade = 1.0 - smoothstep(1600.0, 3200.0, vCamDistM);

  // Multi-lobe horizontal billowing ink-cloud shape
  vec2 p = vUv * 2.0 - 1.0;
  float radial = length(vec2(p.x * 0.90, p.y * 1.24));
  float envelope = 1.0 - smoothstep(0.24, 0.96, radial);

  vec2 drift = vec2(uTime * 0.022 * vParam.z + vParam.x * 19.0, -uTime * 0.008 + vParam.x * 7.0);
  float n1 = fbm(vec2(vUv.x * 3.1, vUv.y * 2.2) + drift);
  float n2 = fbm(vec2(vUv.x * 6.4, vUv.y * 4.5) - drift * 0.65 + vec2(3.1, 5.4));
  float billow = smoothstep(0.36, 0.80, n1 * 0.68 + n2 * 0.32);

  // Soft flat cloud underbelly + puffy luminous upper crest (matching reference-ink-mist.png)
  float verticalMask = smoothstep(-0.88, -0.15, p.y) * (1.0 - smoothstep(0.15, 0.95, p.y));
  float alpha = envelope * verticalMask * billow * softDepth * nearFade * farFade * vEdgeFade * vParam.y * uOpacity;
  if (alpha < 0.003) discard;

  // Sunlit glowing Xuan-paper cream crest + soft warm-ochre base (linear HDR for cloud bloom)
  float crest = clamp(vUv.y * 0.72 + n1 * 0.44, 0.0, 1.0);
  vec3 underbelly = vec3(0.765, 0.725, 0.660);
  vec3 sunlitTop  = vec3(1.060, 1.020, 0.945);
  vec3 cloudCol = mix(underbelly, sunlitTop, smoothstep(0.18, 0.84, crest));

  // Output premultiplied RGB for exact Porter-Duff OVER compositing in mistTarget
  gl_FragColor = vec4(cloudCol * alpha, alpha);
}
`;

export function buildMistCloudSpecs(heightAt) {
  const rand = randomizer(20261205);
  const specs = [];
  const sampleGround = (x, z) => {
    try {
      const y = heightAt ? heightAt(x, z) : 0;
      return Number.isFinite(y) ? Math.max(0, y) : 0;
    } catch {
      return 0;
    }
  };

  // Layer 0: Lake-surface & shore drifting mist ribbons (half-veiling causeways, islands, bays)
  const lakeZones = [
    [-14, -6, 18, 12],   // Outer West Lake west of Huxinting
    [2, 4, 16, 14],      // Outer West Lake east of Santan
    [-28, 8, 12, 16],    // Inner West Lake between Su & Yang causeways
    [-18, -22, 14, 8],   // North Inner Lake south of Gushan / Quyuan
    [6, -24, 14, 10],    // Bai Causeway & Broken Bridge south water
    [-2, 22, 16, 10],    // South Lake approaching Leifeng & Huagang
    [-12, 14, 12, 10],   // Xiaoyingzhou / Santan Yinyue surroundings
  ];
  for (const [cx, cz, rx, rz] of lakeZones) {
    for (let i = 0; i < 8; i++) {
      const x = cx + (rand() - 0.5) * rx * 2;
      const z = cz + (rand() - 0.5) * rz * 2;
      const y = meters(5.5 + rand() * 11.5);
      const width = meters(155 + rand() * 145);
      const height = meters(24 + rand() * 22);
      specs.push({
        x, y, z, width, height,
        seed: rand(),
        opacity: 0.24 + rand() * 0.14,
        speed: 0.55 + rand() * 0.65,
        layer: 0,
      });
    }
  }

  // Layer 1: Mountain-waist & landmark-base cloud belts (Baoshishan, Leifeng/Xizhao, Gushan, Nanping)
  const landmarkBelts = [
    [towerSite[0], towerSite[1], 14, 10, 14, 34, 12],     // Leifeng / Xizhao Hill waist
    [baochuSite[0], baochuSite[1], 16, 10, 18, 42, 12],   // Baoshi Hill / Baochu Pagoda waist
    [-11.5, -22.7, 13, 8, 10, 26, 10],                    // Gushan & Wenlan Pavilion waist
    [1.8, 36.2, 16, 9, 14, 38, 10],                       // Nanping / Jingci Temple ridge
    [-33.0, -30.5, 16, 10, 12, 34, 8],                    // Qixia / Yuewang Temple backslope
    [22.0, 2.0, 10, 14, 7, 20, 8],                        // Liulang Wenying / Qianwang lakeside
  ];
  for (const [cx, cz, rx, rz, minH, maxH, count] of landmarkBelts) {
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + (rand() - 0.5) * 0.5;
      const dist = 0.45 + rand() * 0.85;
      const x = cx + Math.cos(angle) * rx * dist;
      const z = cz + Math.sin(angle) * rz * dist;
      const groundY = sampleGround(x, z);
      const y = Math.max(groundY + meters(4), meters(minH + rand() * (maxH - minH)));
      const width = meters(190 + rand() * 170);
      const height = meters(34 + rand() * 34);
      specs.push({
        x, y, z, width, height,
        seed: rand(),
        opacity: 0.28 + rand() * 0.18,
        speed: 0.42 + rand() * 0.55,
        layer: 1,
      });
    }
  }

  // Layer 2: Distant mountain valley cloud sea ring (creating stacked ink-mountain layers)
  const ringCount = 56;
  for (let i = 0; i < ringCount; i++) {
    // Concentrate heaviest mountain cloud banks on the west, north, and south mountain amphitheatre
    const angle = (i / ringCount) * Math.PI * 2 + (rand() - 0.5) * 0.12;
    const radius = 52 + rand() * 58;
    const x = -8 + Math.cos(angle) * radius;
    const z = 2 + Math.sin(angle) * radius;
    const groundY = sampleGround(x, z);
    const y = Math.max(groundY * 0.72 + meters(18), meters(28 + rand() * 56));
    const width = meters(320 + rand() * 280);
    const height = meters(64 + rand() * 68);
    specs.push({
      x, y, z, width, height,
      seed: rand(),
      opacity: 0.26 + rand() * 0.20,
      speed: 0.30 + rand() * 0.45,
      layer: 2,
    });
  }

  return specs;
}

export function createInkMistSystem(heightAt) {
  const specs = buildMistCloudSpecs(heightAt);
  const geometry = new T.PlaneGeometry(1, 1);
  const paramArray = new Float32Array(specs.length * 4);

  const material = new T.ShaderMaterial({
    uniforms: {
      uSceneDepth: { value: null },
      uInvResolution: { value: new T.Vector2(1 / 640, 1 / 360) },
      uCameraNear: { value: meters(0.1) },
      uCameraFar: { value: 320 },
      uCameraPos: { value: new T.Vector3() },
      uTime: { value: 0 },
      uOpacity: { value: 1 },
    },
    vertexShader: mistVertex,
    fragmentShader: mistFragment,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    side: T.DoubleSide,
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
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(s.width, s.height, 1);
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
      material.uniforms.uCameraNear.value = camera.near;
      material.uniforms.uCameraFar.value = camera.far;
      material.uniforms.uCameraPos.value.copy(camera.position);
      material.uniforms.uInvResolution.value.set(1 / Math.max(1, targetWidth), 1 / Math.max(1, targetHeight));
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
