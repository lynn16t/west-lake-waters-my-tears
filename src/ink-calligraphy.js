import * as T from 'three';
import { baochuSite, towerSite } from './modern-sites.js';
import { meters, metersPerUnit } from './world.js';

// Curated ambient poetic calligraphy anchored gracefully in West Lake's misty sky
export const ambientPoems = [
  {
    id: 'moon-su',
    lines: ['天欲雪，云满湖，', '楼台明灭山有无。'],
    signature: '苏轼',
    seal: '东坡',
    position: [-7.5, -18.5],
    altitudeM: 46,
    heightM: 58,
  },
  {
    id: 'broken-bai',
    lines: ['最爱湖东行不足，', '绿杨阴里白沙堤。'],
    signature: '白居易',
    seal: '乐天',
    position: [8.8, -37.5],
    altitudeM: 44,
    heightM: 56,
  },
  {
    id: 'plum-lin',
    lines: ['疏影横斜水清浅，', '暗香浮动月黄昏。'],
    signature: '林逋',
    seal: '和靖',
    position: [-14.2, -23.0],
    altitudeM: 48,
    heightM: 54,
  },
  {
    id: 'jingci-yang',
    lines: ['接天莲叶无穷碧，', '映日荷花别样红。'],
    signature: '杨万里',
    seal: '诚斋',
    position: [1.5, 33.5],
    altitudeM: 56,
    heightM: 64,
  },
  {
    id: 'leifeng-evening',
    lines: ['雷峰如老衲，', '保俶如美人。'],
    signature: '湖山旧题',
    seal: '夕照',
    position: [towerSite[0] - 4.2, towerSite[1] - 5.0],
    altitudeM: 66,
    heightM: 68,
  },
  {
    id: 'baochu-mist',
    lines: ['云气浮双塔，', '湖光入远岑。'],
    signature: '宝石山',
    seal: '保俶',
    position: [baochuSite[0] + 3.2, baochuSite[1] + 5.0],
    altitudeM: 70,
    heightM: 66,
  },
  {
    id: 'fish-qianlong',
    lines: ['花家山下流花港，', '花著鱼身鱼嘬花。'],
    signature: '花港题诗',
    seal: '花港',
    position: [-17.5, 30.0],
    altitudeM: 42,
    heightM: 52,
  },
  {
    id: 'snow-zhang',
    lines: ['天与云、与山、与水，', '上下一白。'],
    signature: '张岱',
    seal: '陶庵',
    position: [-3.2, -4.5],
    altitudeM: 42,
    heightM: 56,
  },
  {
    id: 'su-causeway',
    lines: ['欲把西湖比西子，', '淡妆浓抹总相宜。'],
    signature: '苏轼',
    seal: '西湖',
    position: [-19.5, 4.0],
    altitudeM: 46,
    heightM: 62,
  },
  {
    id: 'quyuan-lotus',
    lines: ['风荷举翠盖，', '烟水漾清香。'],
    signature: '曲院风荷',
    seal: '风荷',
    position: [-26.5, -22.5],
    altitudeM: 44,
    heightM: 52,
  },
  {
    id: 'santan-moon',
    lines: ['一色湖光万顷秋，', '三潭云影动仙舟。'],
    signature: '三潭印月',
    seal: '印月',
    position: [-5.5, 16.5],
    altitudeM: 44,
    heightM: 54,
  },
];

const calligraphyVertex = /* glsl */ `
uniform float uTime;
uniform float uSeed;
varying vec2 vUv;
varying float vCamDistM;
varying float vViewDepth;

void main() {
  vUv = uv;
  vec3 pos = position;
  // Gentle poetic drift in the mountain breeze
  pos.y += sin(uTime * 0.45 + uSeed * 6.2831) * ${meters(0.75).toFixed(5)};
  pos.x += cos(uTime * 0.32 + uSeed * 4.13) * ${meters(0.35).toFixed(5)};
  vec4 worldPos = modelMatrix * vec4(pos, 1.0);
  vec4 viewPos = viewMatrix * worldPos;
  vViewDepth = -viewPos.z;
  vCamDistM = length(worldPos.xyz - cameraPosition) * ${metersPerUnit.toFixed(6)};
  gl_Position = projectionMatrix * viewPos;
}
`;

const calligraphyFragment = /* glsl */ `
precision highp float;

uniform sampler2D uMap;
uniform sampler2D uSceneDepth;
uniform vec2 uInvResolution;
uniform float uCameraNear;
uniform float uCameraFar;
uniform float uHasDepth;
uniform float uOpacity;
uniform float uReveal;
uniform float uMinDistM;
uniform float uMaxDistM;
uniform float uTime;
uniform float uSeed;
varying vec2 vUv;
varying float vCamDistM;
varying float vViewDepth;

float linearizeDepth(float depth) {
  float z = depth * 2.0 - 1.0;
  return (2.0 * uCameraNear * uCameraFar) /
    max(0.0001, uCameraFar + uCameraNear - z * (uCameraFar - uCameraNear));
}

void main() {
  vec4 tex = texture2D(uMap, vUv);
  if (tex.a < 0.015) discard;

  // Soft depth occlusion against foreground mountains and pagodas
  float depthMask = 1.0;
  if (uHasDepth > 0.5) {
    vec2 screenUv = gl_FragCoord.xy * uInvResolution;
    float rawDepth = texture2D(uSceneDepth, screenUv).r;
    float sceneZ = rawDepth >= 0.999999 ? uCameraFar : linearizeDepth(rawDepth);
    float delta = sceneZ - vViewDepth;
    if (delta <= -${meters(2).toFixed(5)}) discard;
    depthMask = smoothstep(-${meters(2).toFixed(5)}, ${meters(10).toFixed(5)}, delta);
  }

  // Traditional right-to-left, top-to-bottom ink unfurl reveal
  float columnOrder = 1.0 - vUv.x;
  float strokeProgress = columnOrder * 0.62 + (1.0 - vUv.y) * 0.38;
  float unfurl = smoothstep(strokeProgress - 0.14, strokeProgress + 0.06, uReveal * 1.18);

  // Graceful presence across West Lake viewing distances (clear in mid/far sky, never blocking close walks)
  float nearFade = smoothstep(uMinDistM, uMinDistM + 65.0, vCamDistM);
  float farFade = 1.0 - smoothstep(uMaxDistM * 0.68, uMaxDistM, vCamDistM);
  float breath = 0.88 + 0.12 * sin(uTime * 0.55 + uSeed * 9.0 + vUv.y * 2.2);

  float alpha = tex.a * uOpacity * unfurl * depthMask * nearFade * farFade * breath;
  if (alpha < 0.01) discard;
  // Output premultiplied sRGB for crisp Porter-Duff compositing in ink-post
  gl_FragColor = vec4(tex.rgb * alpha, alpha);
}
`;

export function parseCalligraphyColumns(lines, signature = '') {
  const cleanLines = (Array.isArray(lines) ? lines : String(lines ?? '').split(/\n+/))
    .map(line => line.trim())
    .filter(Boolean);
  const columns = cleanLines.map(text => ({ text, kind: 'verse' }));
  if (signature && signature.trim()) {
    columns.push({ text: signature.trim(), kind: 'signature' });
  }
  return columns;
}

export function renderCalligraphyTexture(lines, signature = '', seal = '西湖') {
  const columns = parseCalligraphyColumns(lines, signature);
  const colCount = Math.max(1, columns.length);
  const maxChars = Math.max(4, ...columns.map(c => c.text.length));
  const width = Math.min(1024, Math.max(320, colCount * 144 + 120));
  const height = Math.min(1024, Math.max(512, maxChars * 82 + 190));

  if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
    const tex = new T.Texture();
    return { texture: tex, aspect: width / height, columns };
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext?.('2d');
  if (!ctx) {
    const tex = new T.Texture();
    return { texture: tex, aspect: width / height, columns };
  }

  ctx.clearRect?.(0, 0, width, height);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const padX = 72;
  const colStep = colCount > 1 ? (width - padX * 2) / (colCount - 1) : 0;

  // Traditional Chinese scroll order: right-to-left vertical columns
  columns.forEach((col, colIndex) => {
    const x = colCount === 1 ? width * 0.5 : width - padX - colIndex * colStep;
    const isSig = col.kind === 'signature';
    const fontSize = isSig ? 44 : 68;
    const stepY = isSig ? 56 : 78;
    const startY = isSig ? height * 0.30 : 88;
    ctx.font = `${isSig ? 600 : 700} ${fontSize}px "STKaiti", "KaiTi", "FangSong", "Noto Serif SC", "Songti SC", serif`;

    const chars = Array.from(col.text);
    chars.forEach((ch, charIndex) => {
      const y = startY + charIndex * stepY;
      const weight = 0.78 + 0.20 * Math.sin(colIndex * 2.1 + charIndex * 1.45);
      const jitterX = Math.sin(colIndex * 3.7 + charIndex * 2.3) * 2.2;
      // Soft outer warm-paper halo + ink wash bleed so dark strokes read cleanly against both sky and hill mist
      ctx.fillStyle = `rgba(246, 240, 229, ${(weight * 0.30).toFixed(3)})`;
      ctx.fillText(ch, x + jitterX - 1.5, y + 1.5);
      ctx.fillStyle = `rgba(46, 38, 31, ${(weight * 0.32).toFixed(3)})`;
      ctx.fillText(ch, x + jitterX + 1.6, y + 1.4);
      ctx.fillStyle = `rgba(34, 28, 22, ${(weight * (isSig ? 0.84 : 0.94)).toFixed(3)})`;
      ctx.fillText(ch, x + jitterX, y);
    });

    // Small square traditional vermilion seal (朱印) below signature column
    if (isSig && seal) {
      const sealY = Math.min(height - 72, startY + chars.length * stepY + 34);
      const box = 56;
      ctx.save?.();
      ctx.translate?.(x, sealY);
      ctx.rotate?.(-0.05);
      ctx.fillStyle = 'rgba(174, 46, 34, 0.92)';
      ctx.fillRect(-box / 2, -box / 2, box, box);
      ctx.strokeStyle = 'rgba(246, 236, 220, 0.80)';
      ctx.lineWidth = 2.6;
      ctx.strokeRect(-box / 2 + 4, -box / 2 + 4, box - 8, box - 8);
      ctx.fillStyle = 'rgba(250, 244, 233, 0.96)';
      ctx.font = '700 22px "Songti SC", "Noto Serif SC", serif';
      const sealChars = Array.from(seal).slice(0, 2);
      if (sealChars.length === 2) {
        ctx.fillText(sealChars[0], 0, -12);
        ctx.fillText(sealChars[1], 0, 12);
      } else if (sealChars.length === 1) {
        ctx.fillText(sealChars[0], 0, 0);
      }
      ctx.restore?.();
    }
  });

  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.NoColorSpace; // Output directly into post-tonemap sRGB composite target
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return { texture, aspect: width / height, columns };
}

function makeCalligraphyPlane({ lines, signature, seal, heightM, minDistM = 45, maxDistM = 1350, seed = 0 }) {
  const { texture, aspect } = renderCalligraphyTexture(lines, signature, seal);
  const geometry = new T.PlaneGeometry(meters(heightM * aspect), meters(heightM));
  const material = new T.ShaderMaterial({
    uniforms: {
      uMap: { value: texture },
      uSceneDepth: { value: null },
      uInvResolution: { value: new T.Vector2(1 / 1280, 1 / 720) },
      uCameraNear: { value: meters(0.1) },
      uCameraFar: { value: 320 },
      uHasDepth: { value: 0 },
      uOpacity: { value: 0.78 },
      uReveal: { value: 1 },
      uMinDistM: { value: minDistM },
      uMaxDistM: { value: maxDistM },
      uTime: { value: 0 },
      uSeed: { value: seed },
    },
    vertexShader: calligraphyVertex,
    fragmentShader: calligraphyFragment,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    side: T.DoubleSide,
    blending: T.CustomBlending,
    blendSrc: T.OneFactor,
    blendDst: T.OneMinusSrcAlphaFactor,
    blendSrcAlpha: T.OneFactor,
    blendDstAlpha: T.OneMinusSrcAlphaFactor,
  });
  const mesh = new T.Mesh(geometry, material);
  mesh.renderOrder = 4;
  mesh.userData.gazePass = true;
  return { mesh, material, texture, geometry };
}

export function createInkCalligraphy(heightAt) {
  const scene = new T.Scene();
  const root = new T.Group();
  root.name = 'ink-calligraphy';
  scene.add(root);
  const ambientItems = [];

  ambientPoems.forEach((poem, index) => {
    const item = makeCalligraphyPlane({
      lines: poem.lines,
      signature: poem.signature,
      seal: poem.seal,
      heightM: poem.heightM,
      minDistM: 42,
      maxDistM: 1400,
      seed: (index + 1) * 0.173,
    });
    const [x, z] = poem.position;
    const base = heightAt ? Math.max(0, heightAt(x, z)) : 0;
    item.mesh.position.set(x, base + meters(poem.altitudeM), z);
    root.add(item.mesh);
    ambientItems.push({ ...item, poem });
  });

  // Dynamic hero calligraphy plane unfurling when a historical chapter or scenic poem plays
  let activeHero = null;
  let activeKey = null;

  function setActivePoem(spec) {
    const key = spec ? `${spec.text}|${spec.signature ?? ''}|${spec.seal ?? ''}` : null;
    if (key === activeKey) return;
    activeKey = key;
    if (activeHero) {
      root.remove(activeHero.mesh);
      activeHero.geometry.dispose();
      activeHero.material.dispose();
      activeHero.texture.dispose();
      activeHero = null;
    }
    if (!spec || !spec.text) return;
    const lines = String(spec.text)
      .split(/[\n。；！？]+/)
      .map(s => s.trim())
      .filter(Boolean)
      .slice(0, 3);
    if (!lines.length) return;
    activeHero = makeCalligraphyPlane({
      lines,
      signature: spec.signature ?? '',
      seal: spec.seal ?? '留影',
      heightM: spec.heightM ?? 11,
      minDistM: 3,
      maxDistM: 480,
      seed: 0.618,
    });
    activeHero.material.uniforms.uOpacity.value = 0.90;
    activeHero.material.uniforms.uReveal.value = 0.18;
    if (spec.position) {
      activeHero.mesh.position.set(spec.position[0], spec.position[1], spec.position[2]);
    }
    root.add(activeHero.mesh);
  }

  function faceCameraHorizontally(mesh, cameraPos) {
    const dx = cameraPos.x - mesh.position.x;
    const dz = cameraPos.z - mesh.position.z;
    if (dx * dx + dz * dz > 1e-8) {
      mesh.rotation.set(0, Math.atan2(dx, dz), 0);
    }
  }

  function applyDepthUniforms(material, depthTexture, camera, width, height) {
    const u = material.uniforms;
    u.uSceneDepth.value = depthTexture;
    u.uHasDepth.value = depthTexture ? 1 : 0;
    u.uCameraNear.value = camera.near;
    u.uCameraFar.value = camera.far;
    u.uInvResolution.value.set(1 / Math.max(1, width), 1 / Math.max(1, height));
  }

  return {
    scene,
    root,
    ambientItems,
    setActivePoem,
    getActiveHero: () => activeHero,
    setDepthContext(depthTexture, camera, width, height) {
      for (const item of ambientItems) applyDepthUniforms(item.material, depthTexture, camera, width, height);
      if (activeHero) applyDepthUniforms(activeHero.material, depthTexture, camera, width, height);
    },
    update(time, camera, inkMix = 1, activeProgress = 1) {
      root.visible = inkMix > 0.02;
      if (!root.visible || !camera) return;
      const camPos = camera.position;
      for (const item of ambientItems) {
        faceCameraHorizontally(item.mesh, camPos);
        item.material.uniforms.uTime.value = time;
        item.material.uniforms.uOpacity.value = 0.74 * inkMix;
      }
      if (activeHero) {
        faceCameraHorizontally(activeHero.mesh, camPos);
        activeHero.material.uniforms.uTime.value = time;
        activeHero.material.uniforms.uOpacity.value = 0.92 * inkMix;
        activeHero.material.uniforms.uReveal.value = T.MathUtils.clamp(0.18 + activeProgress * 0.92, 0, 1);
      }
    },
    dispose() {
      setActivePoem(null);
      for (const item of ambientItems) {
        item.geometry.dispose();
        item.material.dispose();
        item.texture.dispose();
      }
    },
  };
}
