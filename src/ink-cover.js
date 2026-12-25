// Interactive Art-Of-Ink WebGL2 2D Navier-Stokes ink fluid cover.
// Ported from clouder118/Art-Of-Ink (PixelFlow DwFluid2D + addDensity.frag blend_mode 6):
// - Stage 0 ('title'): Ancient West Lake scroll with calligraphy title; first wipe sweeps the title away into ink wisps.
// - Stage 1 ('appreciate'): Pure high-res ancient West Lake painting with interactive ink ripples.
// - Fast left-to-right horizontal swipe in Stage 1: fades straight into the preloaded 3D West Lake scene.

const COVER_IMAGE_URL = `${import.meta.env?.BASE_URL ?? '/'}assets/cover-westlake.webp`;
const TITLE_CALLIGRAPHY_URL = `${import.meta.env?.BASE_URL ?? '/'}assets/title-sushi-xihuliuying.png`;

/**
 * Determine whether a pointer gesture qualifies as the first title-erasing wipe.
 * @param {{ travel: number, titleTravel: number }} metrics
 */
export function shouldEraseTitle({ travel, titleTravel }) {
  return titleTravel >= 75 || travel >= 135;
}

/**
 * Determine whether a pointer gesture in appreciate mode is a full left-to-right sweep across the painting.
 * Shorter, centered, or meandering strokes stay in appreciate mode for playful ink interaction.
 * @param {{ startX?: number, endX?: number, dx: number, dy: number, travel?: number, dtMs: number, width: number, live?: boolean }} gesture
 */
export function isHorizontalEnterSwipe({ startX, endX, dx, dy, travel, dtMs, width, live = false }) {
  if (dx <= 0 || dtMs <= 0 || width <= 0) return false;
  if (dtMs > 2200) return false;
  const minRatio = live ? 0.72 : 0.62;
  if (dx < width * minRatio) return false;
  if (typeof startX === 'number' && startX / width > 0.24) return false;
  if (typeof endX === 'number' && endX / width < (live ? 0.88 : 0.78)) return false;
  if (Math.abs(dx) < Math.abs(dy) * 2.2) return false;
  if (typeof travel === 'number' && travel > dx * 1.45) return false;
  const vx = dx / Math.max(16, dtMs);
  return vx >= (live ? 0.45 : 0.35);
}

const VERT_SRC = `#version 300 es
precision highp float;
const vec2 POS[3] = vec2[](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));
out vec2 vUv;
void main() {
  vec2 p = POS[gl_VertexID];
  vUv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}`;

const SPLAT_VEL_SRC = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;
uniform sampler2D uVelocity;
uniform vec2 uPoint;
uniform vec2 uForce;
uniform float uRadius;
uniform float uAspect;
void main() {
  vec2 vel = texture(uVelocity, vUv).xy;
  vec2 d = vUv - uPoint;
  d.x *= uAspect;
  float influence = exp(-dot(d, d) / max(1e-5, uRadius * uRadius));
  fragColor = vec4(vel + uForce * influence, 0.0, 1.0);
}`;

const CURL_SRC = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;
uniform sampler2D uVelocity;
uniform vec2 uTexel;
void main() {
  float L = texture(uVelocity, vUv - vec2(uTexel.x, 0.0)).y;
  float R = texture(uVelocity, vUv + vec2(uTexel.x, 0.0)).y;
  float T = texture(uVelocity, vUv + vec2(0.0, uTexel.y)).x;
  float B = texture(uVelocity, vUv - vec2(0.0, uTexel.y)).x;
  fragColor = vec4(0.5 * (R - L - T + B), 0.0, 0.0, 1.0);
}`;

const VORTICITY_SRC = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;
uniform sampler2D uVelocity;
uniform sampler2D uCurl;
uniform vec2 uTexel;
uniform float uCurlStrength;
uniform float uDt;
void main() {
  float L = texture(uCurl, vUv - vec2(uTexel.x, 0.0)).x;
  float R = texture(uCurl, vUv + vec2(uTexel.x, 0.0)).x;
  float T = texture(uCurl, vUv + vec2(0.0, uTexel.y)).x;
  float B = texture(uCurl, vUv - vec2(0.0, uTexel.y)).x;
  float C = texture(uCurl, vUv).x;
  vec2 force = 0.5 * vec2(abs(T) - abs(B), abs(L) - abs(R));
  force /= length(force) + 1e-4;
  force *= uCurlStrength * C;
  vec2 vel = texture(uVelocity, vUv).xy;
  fragColor = vec4(vel + force * uDt, 0.0, 1.0);
}`;

const DIVERGENCE_SRC = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;
uniform sampler2D uVelocity;
uniform vec2 uTexel;
void main() {
  float L = texture(uVelocity, vUv - vec2(uTexel.x, 0.0)).x;
  float R = texture(uVelocity, vUv + vec2(uTexel.x, 0.0)).x;
  float T = texture(uVelocity, vUv + vec2(0.0, uTexel.y)).y;
  float B = texture(uVelocity, vUv - vec2(0.0, uTexel.y)).y;
  vec2 C = texture(uVelocity, vUv).xy;
  if (vUv.x - uTexel.x < 0.0) L = -C.x;
  if (vUv.x + uTexel.x > 1.0) R = -C.x;
  if (vUv.y + uTexel.y > 1.0) T = -C.y;
  if (vUv.y - uTexel.y < 0.0) B = -C.y;
  fragColor = vec4(0.5 * (R - L + T - B), 0.0, 0.0, 1.0);
}`;

const PRESSURE_SRC = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;
uniform sampler2D uPressure;
uniform sampler2D uDivergence;
uniform vec2 uTexel;
void main() {
  float L = texture(uPressure, vUv - vec2(uTexel.x, 0.0)).x;
  float R = texture(uPressure, vUv + vec2(uTexel.x, 0.0)).x;
  float T = texture(uPressure, vUv + vec2(0.0, uTexel.y)).x;
  float B = texture(uPressure, vUv - vec2(0.0, uTexel.y)).x;
  float div = texture(uDivergence, vUv).x;
  fragColor = vec4((L + R + B + T - div) * 0.25, 0.0, 0.0, 1.0);
}`;

const GRADIENT_SUB_SRC = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;
uniform sampler2D uPressure;
uniform sampler2D uVelocity;
uniform vec2 uTexel;
void main() {
  float L = texture(uPressure, vUv - vec2(uTexel.x, 0.0)).x;
  float R = texture(uPressure, vUv + vec2(uTexel.x, 0.0)).x;
  float T = texture(uPressure, vUv + vec2(0.0, uTexel.y)).x;
  float B = texture(uPressure, vUv - vec2(0.0, uTexel.y)).x;
  vec2 vel = texture(uVelocity, vUv).xy - vec2(R - L, T - B);
  fragColor = vec4(vel, 0.0, 1.0);
}`;

const ADVECT_SRC = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;
uniform sampler2D uVelocity;
uniform sampler2D uSource;
uniform vec2 uTexel;
uniform float uDt;
uniform float uDissipation;
uniform int uIsColor;
void main() {
  vec2 vel = texture(uVelocity, vUv).xy;
  vec2 coord = clamp(vUv - uDt * vel * uTexel, vec2(0.001), vec2(0.999));
  vec4 sampled = texture(uSource, coord);
  if (uIsColor == 1) {
    // Preserve Song-dynasty antique paper ground tone (#d4cdab) during ink dissipation
    vec3 paper = vec3(0.831, 0.804, 0.671);
    fragColor = vec4(mix(paper, sampled.rgb, uDissipation), 1.0);
  } else {
    fragColor = sampled * uDissipation;
  }
}`;

// Faithful port of Art-Of-Ink's data/addDensity.frag (blend_mode 6: alpha-modulated mix)
const ADD_DENSITY_SRC = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;
uniform sampler2D uSrc;
uniform sampler2D uExt;
uniform float uMixValue;
void main() {
  vec4 dataSrc = texture(uSrc, vUv);
  vec4 dataExt = texture(uExt, vUv);
  float m = clamp(uMixValue * dataExt.a, 0.0, 1.0);
  fragColor = vec4(mix(dataSrc.rgb, dataExt.rgb, m), 1.0);
}`;

const DISPLAY_SRC = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;
uniform sampler2D uDensity;
uniform float uEdgeVignette;
void main() {
  vec3 ink = texture(uDensity, vUv).rgb;
  vec2 d = vUv - 0.5;
  float vig = 1.0 - dot(d, d) * uEdgeVignette;
  fragColor = vec4(ink * vig, 1.0);
}`;

function compileShader(gl, type, src) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, src);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error('InkCover shader error: ' + log);
  }
  return shader;
}

function createProgram(gl, fragSrc) {
  const vs = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fragSrc);
  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    throw new Error('InkCover link error: ' + gl.getProgramInfoLog(prog));
  }
  const uniforms = {};
  const count = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < count; i++) {
    const info = gl.getActiveUniform(prog, i);
    uniforms[info.name] = gl.getUniformLocation(prog, info.name);
  }
  return { prog, uniforms };
}

function createFbo(gl, width, height, internalFormat, format, type) {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, internalFormat, width, height, 0, format, type, null);
  const fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  return { tex, fbo, width, height };
}

function createDoubleFbo(gl, width, height, internalFormat, format, type) {
  let read = createFbo(gl, width, height, internalFormat, format, type);
  let write = createFbo(gl, width, height, internalFormat, format, type);
  return {
    width,
    height,
    get read() { return read; },
    get write() { return write; },
    swap() { const t = read; read = write; write = t; },
    dispose() {
      gl.deleteFramebuffer(read.fbo); gl.deleteTexture(read.tex);
      gl.deleteFramebuffer(write.fbo); gl.deleteTexture(write.tex);
    },
  };
}

function renderPaintingCanvas(img, titleImg, width, height, withTitle) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#d4cdab';
  ctx.fillRect(0, 0, width, height);

  if (img && img.naturalWidth > 0) {
    // Full-bleed edge-to-edge cover (no letterbox bars).
    // Anchor the left crop just past the left collector seals (x = 6.5%) so Leifeng Pagoda
    // sits cleanly on the left third, Su Causeway spans the upper horizon, open lake water
    // holds the calligraphy center, and Gushan enters on wider viewports.
    const scale = Math.max(width / img.naturalWidth, height / img.naturalHeight);
    const dw = img.naturalWidth * scale;
    const dh = img.naturalHeight * scale;
    const maxShiftX = Math.max(0, dw - width);
    const dx = -Math.min(maxShiftX, dw * 0.065);
    const dy = (height - dh) * 0.5;
    ctx.drawImage(img, dx, dy, dw, dh);
  }

  if (withTitle) {
    // Place Su Shi calligraphy gracefully in the open-lake negative space right of Leifeng Pagoda
    const cx = width * 0.54;
    const cy = height * 0.53;
    const rx = Math.min(width * 0.30, 420);
    const ry = Math.min(height * 0.24, 200);
    ctx.save();
    const grad = ctx.createRadialGradient(cx, cy, ry * 0.1, cx, cy, Math.max(rx, ry) * 1.1);
    grad.addColorStop(0, 'rgba(212, 205, 171, 0.48)');
    grad.addColorStop(0.65, 'rgba(212, 205, 171, 0.20)');
    grad.addColorStop(1, 'rgba(212, 205, 171, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    const titleSize = Math.round(Math.max(48, Math.min(width * 0.068, height * 0.122, 96)));
    let sealX;
    let sealY;
    const sealSize = Math.round(Math.max(24, titleSize * 0.34));
    let subY;

    if (titleImg && titleImg.naturalWidth > 0) {
      // Authentic Su Shi Traditional calligraphy composite: 西 湖 留 影
      const targetW = Math.round(Math.max(250, Math.min(width * 0.38, height * 0.66, 540)));
      const targetH = Math.round(targetW * (titleImg.naturalHeight / titleImg.naturalWidth));
      const drawX = Math.round(cx - targetW * 0.5);
      const drawY = Math.round(cy - targetH * 0.62);
      ctx.drawImage(titleImg, drawX, drawY, targetW, targetH);
      sealX = drawX + targetW + Math.round(sealSize * 0.26);
      sealY = drawY + Math.round((targetH - sealSize) * 0.54);
      subY = drawY + targetH + Math.round(Math.max(22, targetH * 0.22));
    } else {
      // Graceful Traditional brush-serif fallback while calligraphy PNG decodes
      ctx.font = `600 ${titleSize}px "STKaiti", "KaiTi", "Songti SC", "STSong", "Noto Serif SC", Georgia, serif`;
      ctx.fillStyle = '#221f19';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const chars = ['西', '湖', '留', '影'];
      const gap = titleSize * 1.24;
      const startX = cx - gap * 1.5;
      chars.forEach((ch, i) => {
        ctx.fillText(ch, startX + i * gap, cy - titleSize * 0.12);
      });
      sealX = startX + 3 * gap + titleSize * 0.72;
      sealY = cy - titleSize * 0.12 - sealSize * 0.46;
      subY = cy + titleSize * 0.68;
    }

    // Subtle vermilion artist seal next to title
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#9b2d22';
    ctx.fillRect(sealX, sealY, sealSize, sealSize);
    ctx.strokeStyle = 'rgba(232, 224, 198, 0.78)';
    ctx.lineWidth = Math.max(1.2, sealSize * 0.055);
    ctx.strokeRect(sealX + 2.2, sealY + 2.2, sealSize - 4.4, sealSize - 4.4);
    ctx.fillStyle = '#efe8d5';
    ctx.font = `700 ${Math.round(sealSize * 0.38)}px "Songti SC", "STSong", "SimSun", serif`;
    ctx.fillText('西留', sealX + sealSize * 0.5, sealY + sealSize * 0.33);
    ctx.fillText('湖影', sealX + sealSize * 0.5, sealY + sealSize * 0.72);

    // Subtitle below title
    const subSize = Math.round(Math.max(15, Math.min(titleSize * 0.24, 22)));
    ctx.font = `400 ${subSize}px "Songti SC", "STSong", "Noto Serif SC", "SimSun", serif`;
    ctx.fillStyle = 'rgba(42, 38, 30, 0.84)';
    ctx.fillText('一 卷 湖 山  ·  千 年 相 逢', cx, subY);
    ctx.restore();
  }

  return canvas;
}

function uploadCanvasTexture(gl, existingTex, canvas) {
  const tex = existingTex ?? gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  return tex;
}

/**
 * Mount the interactive Art-Of-Ink fullscreen cover while the 3D scene preloads in the background.
 * @param {object} options
 * @param {HTMLElement} options.container
 * @param {boolean} [options.reduced]
 * @param {() => void} [options.onEnter]
 */
export function createInkCover({ container, reduced = false, onEnter } = {}) {
  const root = document.createElement('section');
  root.className = 'ink-cover';
  root.dataset.stage = 'title';
  root.dataset.ready = 'false';
  root.setAttribute('aria-label', '西湖留影 · 水墨封面');
  root.innerHTML = `
    <canvas class="ink-cover__canvas" aria-hidden="true"></canvas>
    <div class="ink-cover__hint" aria-live="polite">
      <span class="ink-cover__hint-text">按住划拭 · 散题赏画</span>
    </div>
    <div class="ink-cover__status" role="status" aria-live="polite">
      <span class="ink-cover__spinner" aria-hidden="true"></span>
      <span class="ink-cover__status-text">载入湖山</span>
    </div>
  `;
  container.append(root);

  const canvas = root.querySelector('.ink-cover__canvas');
  const hintEl = root.querySelector('.ink-cover__hint');
  const hintText = root.querySelector('.ink-cover__hint-text');
  const statusText = root.querySelector('.ink-cover__status-text');

  let stage = 'title'; // 'title' | 'appreciate' | 'entering' | 'dismissed'
  let appreciateAt = 0;
  let sceneReady = false;
  let pendingEnter = false;
  let disposed = false;
  let rafId = 0;

  let gl = null;
  let programs = null;
  let velocity = null;
  let density = null;
  let divergence = null;
  let curl = null;
  let pressure = null;
  let texTitle = null;
  let texPure = null;
  let paintingImg = null;
  let titleImg = null;
  let fluidStep = 0;
  let viewW = 1;
  let viewH = 1;
  let simW = 256;
  let simH = 144;
  let fallback2d = null;
  let fallbackFade = 1;

  const splats = [];

  function initWebGL() {
    if (reduced) return false;
    const ctx = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: false,
      powerPreference: 'high-performance',
    });
    if (!ctx) return false;
    const extFloat = ctx.getExtension('EXT_color_buffer_float');
    const extHalf = ctx.getExtension('EXT_color_buffer_half_float');
    ctx.getExtension('OES_texture_float_linear');
    ctx.getExtension('OES_texture_half_float_linear');
    if (!extFloat && !extHalf) return false;

    gl = ctx;
    programs = {
      splatVel: createProgram(gl, SPLAT_VEL_SRC),
      curl: createProgram(gl, CURL_SRC),
      vorticity: createProgram(gl, VORTICITY_SRC),
      divergence: createProgram(gl, DIVERGENCE_SRC),
      pressure: createProgram(gl, PRESSURE_SRC),
      gradientSub: createProgram(gl, GRADIENT_SUB_SRC),
      advect: createProgram(gl, ADVECT_SRC),
      addDensity: createProgram(gl, ADD_DENSITY_SRC),
      display: createProgram(gl, DISPLAY_SRC),
    };
    return true;
  }

  function allocateBuffers() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.35);
    const cssW = Math.max(320, root.clientWidth || window.innerWidth);
    const cssH = Math.max(240, root.clientHeight || window.innerHeight);
    viewW = Math.min(1600, Math.round(cssW * dpr));
    viewH = Math.min(1000, Math.round(cssH * dpr));
    canvas.width = viewW;
    canvas.height = viewH;

    if (!gl) {
      drawFallback2D();
      return;
    }

    simW = Math.max(256, Math.round(viewW * 0.35));
    simH = Math.max(144, Math.round(viewH * 0.35));

    velocity?.dispose();
    density?.dispose();
    pressure?.dispose();
    if (divergence) { gl.deleteFramebuffer(divergence.fbo); gl.deleteTexture(divergence.tex); }
    if (curl) { gl.deleteFramebuffer(curl.fbo); gl.deleteTexture(curl.tex); }

    const velFormat = gl.RGBA16F;
    const velType = gl.HALF_FLOAT;
    velocity = createDoubleFbo(gl, simW, simH, velFormat, gl.RGBA, velType);
    pressure = createDoubleFbo(gl, simW, simH, velFormat, gl.RGBA, velType);
    divergence = createFbo(gl, simW, simH, velFormat, gl.RGBA, velType);
    curl = createFbo(gl, simW, simH, velFormat, gl.RGBA, velType);
    density = createDoubleFbo(gl, viewW, viewH, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE);

    rebuildSourceTextures();
    fluidStep = 0;
  }

  function rebuildSourceTextures(resetFluid = true) {
    if (!gl) {
      drawFallback2D();
      return;
    }
    const pureCanvas = renderPaintingCanvas(paintingImg, titleImg, viewW, viewH, false);
    const titleCanvas = renderPaintingCanvas(paintingImg, titleImg, viewW, viewH, true);
    texPure = uploadCanvasTexture(gl, texPure, pureCanvas);
    texTitle = uploadCanvasTexture(gl, texTitle, titleCanvas);
    if (resetFluid) fluidStep = 0;
  }

  function drawFallback2D() {
    if (!fallback2d) fallback2d = canvas.getContext('2d');
    if (!fallback2d) return;
    const src = renderPaintingCanvas(paintingImg, titleImg, viewW, viewH, stage === 'title');
    fallback2d.clearRect(0, 0, viewW, viewH);
    fallback2d.drawImage(src, 0, 0);
  }

  function blit(target) {
    if (target) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, target.fbo);
      gl.viewport(0, 0, target.width, target.height);
    } else {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, viewW, viewH);
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function bindTex(unit, tex) {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, tex);
  }

  function stepFluid(dt) {
    if (!gl || !velocity || !density || !texTitle || !texPure) return;

    // 1. Apply queued pointer velocity splats
    if (splats.length) {
      const { prog, uniforms } = programs.splatVel;
      gl.useProgram(prog);
      const aspect = viewW / viewH;
      while (splats.length) {
        const s = splats.shift();
        bindTex(0, velocity.read.tex);
        gl.uniform1i(uniforms.uVelocity, 0);
        gl.uniform2f(uniforms.uPoint, s.x, s.y);
        gl.uniform2f(uniforms.uForce, s.vx, s.vy);
        gl.uniform1f(uniforms.uRadius, s.radius);
        gl.uniform1f(uniforms.uAspect, aspect);
        blit(velocity.write);
        velocity.swap();
      }
    }

    // 2. Vorticity confinement (crisp curling ink tendrils right behind the brush)
    {
      const { prog, uniforms } = programs.curl;
      gl.useProgram(prog);
      bindTex(0, velocity.read.tex);
      gl.uniform1i(uniforms.uVelocity, 0);
      gl.uniform2f(uniforms.uTexel, 1 / simW, 1 / simH);
      blit(curl);
    }
    {
      const { prog, uniforms } = programs.vorticity;
      gl.useProgram(prog);
      bindTex(0, velocity.read.tex);
      bindTex(1, curl.tex);
      gl.uniform1i(uniforms.uVelocity, 0);
      gl.uniform1i(uniforms.uCurl, 1);
      gl.uniform2f(uniforms.uTexel, 1 / simW, 1 / simH);
      gl.uniform1f(uniforms.uCurlStrength, 26.0);
      gl.uniform1f(uniforms.uDt, dt);
      blit(velocity.write);
      velocity.swap();
    }

    // 3. Divergence & Jacobi pressure solve (incompressible ink swirls)
    {
      const { prog, uniforms } = programs.divergence;
      gl.useProgram(prog);
      bindTex(0, velocity.read.tex);
      gl.uniform1i(uniforms.uVelocity, 0);
      gl.uniform2f(uniforms.uTexel, 1 / simW, 1 / simH);
      blit(divergence);
    }
    {
      const { prog, uniforms } = programs.pressure;
      gl.useProgram(prog);
      bindTex(1, divergence.tex);
      gl.uniform1i(uniforms.uDivergence, 1);
      gl.uniform2f(uniforms.uTexel, 1 / simW, 1 / simH);
      for (let i = 0; i < 14; i++) {
        bindTex(0, pressure.read.tex);
        gl.uniform1i(uniforms.uPressure, 0);
        blit(pressure.write);
        pressure.swap();
      }
    }
    {
      const { prog, uniforms } = programs.gradientSub;
      gl.useProgram(prog);
      bindTex(0, pressure.read.tex);
      bindTex(1, velocity.read.tex);
      gl.uniform1i(uniforms.uPressure, 0);
      gl.uniform1i(uniforms.uVelocity, 1);
      gl.uniform2f(uniforms.uTexel, 1 / simW, 1 / simH);
      blit(velocity.write);
      velocity.swap();
    }

    // 4. Advect velocity (brisk viscous damping so wake curls vividly yet settles right behind cursor)
    const stepScale = dt * 60;
    {
      const { prog, uniforms } = programs.advect;
      gl.useProgram(prog);
      bindTex(0, velocity.read.tex);
      bindTex(1, velocity.read.tex);
      gl.uniform1i(uniforms.uVelocity, 0);
      gl.uniform1i(uniforms.uSource, 1);
      gl.uniform2f(uniforms.uTexel, 1 / simW, 1 / simH);
      gl.uniform1f(uniforms.uDt, dt);
      const velDecay = stage === 'entering' ? 0.94 : 0.89;
      gl.uniform1f(uniforms.uDissipation, Math.pow(velDecay, stepScale));
      gl.uniform1i(uniforms.uIsColor, 0);
      blit(velocity.write);
      velocity.swap();
    }

    // 5. Advect ink density (preserve rich ink tone during brief trail wake)
    {
      const { prog, uniforms } = programs.advect;
      gl.useProgram(prog);
      bindTex(0, velocity.read.tex);
      bindTex(1, density.read.tex);
      gl.uniform1i(uniforms.uVelocity, 0);
      gl.uniform1i(uniforms.uSource, 1);
      gl.uniform2f(uniforms.uTexel, 1 / viewW, 1 / viewH);
      gl.uniform1f(uniforms.uDt, dt);
      gl.uniform1f(uniforms.uDissipation, Math.pow(0.996, stepScale));
      gl.uniform1i(uniforms.uIsColor, 1);
      blit(density.write);
      density.swap();
    }

    // 6. Continuous painting density restoration (Art-Of-Ink addDensity.frag blend_mode 6)
    // Restores the crisp painting promptly right behind the moving brush wake (~0.35-0.55s recovery).
    {
      const { prog, uniforms } = programs.addDensity;
      gl.useProgram(prog);
      bindTex(0, density.read.tex);
      bindTex(1, stage === 'title' ? texTitle : texPure);
      gl.uniform1i(uniforms.uSrc, 0);
      gl.uniform1i(uniforms.uExt, 1);
      const clearingTitle = stage === 'appreciate' && (performance.now() - appreciateAt) < 1800;
      const baseMix = stage === 'entering' ? 0.004 : clearingTitle ? 0.072 : 0.045;
      const mixValue = fluidStep === 0 ? 1.0 : 1 - Math.pow(1 - baseMix, stepScale);
      gl.uniform1f(uniforms.uMixValue, mixValue);
      blit(density.write);
      density.swap();
      fluidStep++;
    }

    // 7. Present to screen
    {
      const { prog, uniforms } = programs.display;
      gl.useProgram(prog);
      bindTex(0, density.read.tex);
      gl.uniform1i(uniforms.uDensity, 0);
      gl.uniform1f(uniforms.uEdgeVignette, 0.14);
      blit(null);
    }
  }

  let lastTime = performance.now();
  function loop(now) {
    if (disposed) return;
    const dt = Math.min(0.033, Math.max(0.004, (now - lastTime) / 1000));
    lastTime = now;
    if (!document.hidden && gl) {
      stepFluid(dt);
    }
    rafId = requestAnimationFrame(loop);
  }

  function injectSweepWave() {
    if (!gl) return;
    for (let i = 0; i < 9; i++) {
      const y = 0.12 + (i / 8) * 0.76;
      splats.push({ x: 0.25 + (i % 3) * 0.18, y, vx: 135, vy: (i % 2 ? 1 : -1) * 14, radius: 0.16 });
    }
  }

  function enterAppreciateStage() {
    if (stage !== 'title') return;
    stage = 'appreciate';
    appreciateAt = performance.now();
    root.dataset.stage = 'appreciate';
    hintText.textContent = '自左至右贯穿划过 · 步入湖山';
    hintEl.classList.remove('is-pulse');
    void hintEl.offsetWidth;
    hintEl.classList.add('is-pulse');
    if (!gl) drawFallback2D();
  }

  function beginFadeOut() {
    if (stage === 'entering' || stage === 'dismissed') return;
    stage = 'entering';
    pendingEnter = false;
    root.dataset.stage = 'entering';
    injectSweepWave();
    root.classList.add('is-leaving');
    onEnter?.();
    const finish = () => {
      if (stage === 'dismissed') return;
      stage = 'dismissed';
      root.dataset.stage = 'dismissed';
      dispose();
    };
    setTimeout(finish, reduced ? 120 : 880);
  }

  function requestEnter() {
    if (stage === 'entering' || stage === 'dismissed') return;
    if (sceneReady) {
      beginFadeOut();
    } else {
      pendingEnter = true;
      stage = 'appreciate';
      root.dataset.stage = 'waiting';
      statusText.textContent = '画卷将展 · 稍候入景';
      injectSweepWave();
    }
  }

  // Pointer interaction: Art-Of-Ink fluid drag + 2-stage gesture state machine
  let pointer = null;

  function onPointerDown(event) {
    if (stage === 'entering' || stage === 'dismissed') return;
    if (event.button !== undefined && event.button !== 0 && event.pointerType === 'mouse') return;
    event.preventDefault();
    try { canvas.setPointerCapture?.(event.pointerId); } catch {}
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    pointer = {
      id: event.pointerId,
      startX: x,
      startY: y,
      lastX: x,
      lastY: y,
      startTime: performance.now(),
      travel: 0,
      titleTravel: 0,
      erasedTitleInStroke: false,
    };
  }

  function onPointerMove(event) {
    if (!pointer || event.pointerId !== pointer.id) return;
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    const dx = x - pointer.lastX;
    const dy = y - pointer.lastY;
    const seg = Math.hypot(dx, dy);
    if (seg < 0.5) return;

    // Inject Art-Of-Ink velocity splat (vscale = 15 adapted to normalized UV grid)
    const u = x / Math.max(1, rect.width);
    const v = 1 - y / Math.max(1, rect.height);
    const forceScale = 5.4;
    splats.push({
      x: u,
      y: v,
      vx: Math.max(-180, Math.min(180, dx * forceScale)),
      vy: Math.max(-180, Math.min(180, -dy * forceScale)),
      radius: stage === 'title' ? 0.058 : 0.044,
    });

    pointer.travel += seg;
    if (u > 0.18 && u < 0.82 && v > 0.30 && v < 0.74) {
      pointer.titleTravel += seg;
    }
    pointer.lastX = x;
    pointer.lastY = y;

    if (stage === 'title') {
      if (shouldEraseTitle({ travel: pointer.travel, titleTravel: pointer.titleTravel })) {
        pointer.erasedTitleInStroke = true;
        enterAppreciateStage();
      }
    } else if (stage === 'appreciate' && !pointer.erasedTitleInStroke) {
      const dtMs = performance.now() - pointer.startTime;
      const totalDx = x - pointer.startX;
      const totalDy = y - pointer.startY;
      if (isHorizontalEnterSwipe({
        startX: pointer.startX,
        endX: x,
        dx: totalDx,
        dy: totalDy,
        travel: pointer.travel,
        dtMs,
        width: rect.width,
        live: true,
      })) {
        pointer = null;
        requestEnter();
      }
    }
  }

  function onPointerUp(event) {
    if (!pointer || event.pointerId !== pointer.id) return;
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    const dtMs = performance.now() - pointer.startTime;
    const totalDx = x - pointer.startX;
    const totalDy = y - pointer.startY;
    const startX = pointer.startX;
    const travel = pointer.travel;
    const erasedThisStroke = pointer.erasedTitleInStroke;
    const wasAppreciate = stage === 'appreciate';
    pointer = null;

    if (wasAppreciate && !erasedThisStroke && isHorizontalEnterSwipe({
      startX,
      endX: x,
      dx: totalDx,
      dy: totalDy,
      travel,
      dtMs,
      width: rect.width,
      live: false,
    })) {
      requestEnter();
    }
  }

  let resizeTimer = 0;
  function onResize() {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => { if (!disposed) allocateBuffers(); }, 120);
  }

  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerUp);
  window.addEventListener('resize', onResize);

  // Initialize WebGL2 fluid (or 2D fallback) and load high-res ancient West Lake painting
  initWebGL();
  allocateBuffers();

  const img = new Image();
  img.decoding = 'async';
  img.onload = () => {
    if (disposed) return;
    paintingImg = img;
    rebuildSourceTextures(true);
  };
  img.src = COVER_IMAGE_URL;

  const calligraphy = new Image();
  calligraphy.decoding = 'async';
  calligraphy.onload = () => {
    if (disposed) return;
    titleImg = calligraphy;
    rebuildSourceTextures(stage === 'title');
  };
  calligraphy.src = TITLE_CALLIGRAPHY_URL;

  if (gl) rafId = requestAnimationFrame(loop);

  function setStatus(label, { ready = false, error = false } = {}) {
    if (disposed) return;
    if (ready) {
      sceneReady = true;
      root.dataset.ready = 'true';
      statusText.textContent = label || '湖山已备';
      if (pendingEnter) beginFadeOut();
    } else if (error) {
      root.dataset.ready = 'error';
      statusText.textContent = label || '载入受阻';
    } else if (!pendingEnter) {
      statusText.textContent = label || '载入湖山';
    }
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    cancelAnimationFrame(rafId);
    clearTimeout(resizeTimer);
    canvas.removeEventListener('pointerdown', onPointerDown);
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerUp);
    window.removeEventListener('pointercancel', onPointerUp);
    window.removeEventListener('resize', onResize);
    if (gl) {
      velocity?.dispose();
      density?.dispose();
      pressure?.dispose();
      if (divergence) { gl.deleteFramebuffer(divergence.fbo); gl.deleteTexture(divergence.tex); }
      if (curl) { gl.deleteFramebuffer(curl.fbo); gl.deleteTexture(curl.tex); }
      if (texTitle) gl.deleteTexture(texTitle);
      if (texPure) gl.deleteTexture(texPure);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      gl = null;
    }
    root.remove();
  }

  return {
    root,
    isActive: () => stage !== 'dismissed' && stage !== 'entering',
    get stage() { return stage; },
    setStatus,
    eraseTitle: enterAppreciateStage,
    dismiss: beginFadeOut,
    dispose,
  };
}
