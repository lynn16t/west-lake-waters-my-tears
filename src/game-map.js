import { chapters } from './history.js';
import { modernBankDistance } from './lake-layout.js';
import { modernWaterWalks } from './modern-plans.js';
import { modernSites } from './modern-sites.js';
import { modernPaths, modernRoads, modernWater } from './modern-survey.js';
import { scenicStories } from './scenic-stories.js';
import { namedBridges, westlakePeaks, westlakeTrails } from './westlake-trails.js';
import { metersPerUnit } from './world.js';

// Full Copernicus GLO-30 DEM extent (-159..160, -129..142) so the relief fills ultrawide screens edge-to-edge.
const MAP_BOUNDS = { minX: -158, maxX: 158, minZ: -126, maxZ: 140 };
const RELIEF_W = 474;
const RELIEF_H = 399;
const CONTOUR_LEVELS = [15, 30, 45, 60, 75, 90, 105, 120, 135, 150, 165, 180, 195, 210, 225, 240, 255, 270];
const MAJOR_STEP = 45;

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;

function buildReliefAndContours(elevationAt) {
  const { minX, maxX, minZ, maxZ } = MAP_BOUNDS;
  const dx = (maxX - minX) / (RELIEF_W - 1);
  const dz = (maxZ - minZ) / (RELIEF_H - 1);
  const grid = new Float32Array(RELIEF_W * RELIEF_H);
  for (let j = 0; j < RELIEF_H; j++) {
    const z = minZ + j * dz;
    const row = j * RELIEF_W;
    for (let i = 0; i < RELIEF_W; i++) {
      const x = minX + i * dx;
      const h = elevationAt ? elevationAt(x, z) * metersPerUnit : 0;
      grid[row + i] = Number.isFinite(h) ? h : 0;
    }
  }

  // Smooth ink-wash hypsometric + NW hillshade rendered into ImageData (zero grid seams).
  const offscreen = document.createElement('canvas');
  offscreen.width = RELIEF_W;
  offscreen.height = RELIEF_H;
  const ctx = offscreen.getContext('2d');
  const img = ctx.createImageData(RELIEF_W, RELIEF_H);
  const data = img.data;
  const cellM = dx * metersPerUnit;
  for (let j = 0; j < RELIEF_H; j++) {
    const j0 = Math.max(0, j - 1), j1 = Math.min(RELIEF_H - 1, j + 1);
    for (let i = 0; i < RELIEF_W; i++) {
      const i0 = Math.max(0, i - 1), i1 = Math.min(RELIEF_W - 1, i + 1);
      const h = grid[j * RELIEF_W + i];
      const gx = (grid[j * RELIEF_W + i1] - grid[j * RELIEF_W + i0]) / (2 * cellM);
      const gz = (grid[j1 * RELIEF_W + i] - grid[j0 * RELIEF_W + i]) / (2 * cellM);
      // NW directional light vector normalized (-0.58, 0.56, -0.58)
      const inv = 1 / Math.hypot(-gx, 1.35, -gz);
      const shade = clamp((gx * 0.58 + 1.35 * 0.56 + gz * 0.58) * inv, 0.32, 1.15);

      let r, g, b;
      if (h <= 2) {
        r = 244; g = 239; b = 226; // Warm xuan rice paper lowland
      } else if (h <= 38) {
        const t = (h - 2) / 36;
        r = lerp(244, 224, t);
        g = lerp(239, 222, t);
        b = lerp(226, 205, t);
      } else if (h <= 115) {
        const t = (h - 38) / 77;
        r = lerp(224, 184, t);
        g = lerp(222, 196, t);
        b = lerp(205, 181, t);
      } else {
        const t = clamp((h - 115) / 165, 0, 1);
        r = lerp(184, 128, t);
        g = lerp(196, 150, t);
        b = lerp(181, 142, t);
      }
      const lit = h > 3 ? lerp(0.84, 1.07, clamp((shade - 0.35) / 0.72, 0, 1)) : 1;
      const idx = (j * RELIEF_W + i) * 4;
      data[idx] = clamp(Math.round(r * lit), 0, 255);
      data[idx + 1] = clamp(Math.round(g * lit), 0, 255);
      data[idx + 2] = clamp(Math.round(b * lit), 0, 255);
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Marching Squares contour extraction (every 15m minor, every 45m major).
  const contours = CONTOUR_LEVELS.map(level => {
    const segs = [];
    for (let j = 0; j < RELIEF_H - 1; j++) {
      const z0 = minZ + j * dz, z1 = z0 + dz;
      const r0 = j * RELIEF_W, r1 = (j + 1) * RELIEF_W;
      for (let i = 0; i < RELIEF_W - 1; i++) {
        const tl = grid[r0 + i], tr = grid[r0 + i + 1];
        const bl = grid[r1 + i], br = grid[r1 + i + 1];
        const mask = (tl >= level ? 8 : 0) | (tr >= level ? 4 : 0) | (br >= level ? 2 : 0) | (bl >= level ? 1 : 0);
        if (mask === 0 || mask === 15) continue;
        const x0 = minX + i * dx, x1 = x0 + dx;
        const top = () => [lerp(x0, x1, (level - tl) / (tr - tl || 1e-6)), z0];
        const right = () => [x1, lerp(z0, z1, (level - tr) / (br - tr || 1e-6))];
        const bottom = () => [lerp(x0, x1, (level - bl) / (br - bl || 1e-6)), z1];
        const left = () => [x0, lerp(z0, z1, (level - tl) / (bl - tl || 1e-6))];
        const push = (a, b) => segs.push(a[0], a[1], b[0], b[1]);
        switch (mask) {
          case 1: case 14: push(left(), bottom()); break;
          case 2: case 13: push(bottom(), right()); break;
          case 3: case 12: push(left(), right()); break;
          case 4: case 11: push(top(), right()); break;
          case 5: push(left(), top()); push(bottom(), right()); break;
          case 6: case 9: push(top(), bottom()); break;
          case 7: case 8: push(left(), top()); break;
          case 10: push(left(), bottom()); push(top(), right()); break;
        }
      }
    }
    return { level, major: level % MAJOR_STEP === 0, segs: Float32Array.from(segs) };
  });

  return { offscreen, contours };
}

function niceScaleMeters(rawMeters) {
  const candidates = [50, 100, 200, 300, 500, 1000, 1500, 2000, 3000];
  let best = candidates[0];
  for (const c of candidates) {
    if (c <= rawMeters * 1.15) best = c;
  }
  return best;
}

export function createGameMap({
  theater,
  getScene,
  getNavigation,
  onSelectSite,
  onSelectChapter,
  onFlyPoint,
  onOpenChange,
}) {
  const modal = document.createElement('div');
  modal.id = 'game-map-modal';
  modal.className = 'game-map-modal';
  modal.hidden = true;
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.setAttribute('aria-label', '西湖湖山实测全图');
  modal.innerHTML = `
    <div class="game-map-frame">
      <header class="game-map-header">
        <div class="game-map-title">
          <span class="game-map-seal" aria-hidden="true">舆图</span>
          <div>
            <h2>西湖湖山实测舆图</h2>
            <p>Copernicus GLO-30 实测等高线 · OSM 环湖路网与 ${westlakeTrails.length} 条西湖步道 · 滚轮缩放 · 拖拽漫游 · 点击选点飞抵</p>
          </div>
        </div>
        <div class="game-map-actions">
          <button type="button" class="gm-btn" data-gm="zoom-in" title="放大（+）">放大 +</button>
          <button type="button" class="gm-btn" data-gm="zoom-out" title="缩小（-）">缩小 −</button>
          <button type="button" class="gm-btn" data-gm="locate" title="居中至当前位置">定位我</button>
          <button type="button" class="gm-btn" data-gm="reset" title="回到全湖视角">全湖复原</button>
          <button type="button" class="gm-btn gm-close" data-gm="close" title="关闭舆图（M / Esc）">关闭舆图 <kbd>M</kbd></button>
        </div>
      </header>
      <div class="game-map-stage">
        <canvas id="game-map-canvas" aria-label="西湖全屏等高线与实测步道交互舆图"></canvas>
        <aside class="game-map-layers" aria-label="图层开关">
          <strong>图层考订</strong>
          <label><input type="checkbox" data-layer="contours" checked><span>等高线与群峰</span></label>
          <label><input type="checkbox" data-layer="roads" checked><span>环湖主路与长堤</span></label>
          <label><input type="checkbox" data-layer="trails" checked><span>西湖实测步道 (${westlakeTrails.length})</span></label>
          <label><input type="checkbox" data-layer="bridges" checked><span>实测名桥 (${namedBridges.length})</span></label>
          <label><input type="checkbox" data-layer="sights" checked><span>十景与园林</span></label>
          <label><input type="checkbox" data-layer="people" checked><span>历代人物</span></label>
        </aside>
        <div class="game-map-compass" aria-hidden="true"><span>北</span><i></i></div>
        <div class="game-map-readout" id="gm-readout">
          <span id="gm-cursor-info">移动光标查看实测高程</span>
          <span class="gm-scale"><i id="gm-scale-bar"></i><b id="gm-scale-text">500 米</b></span>
        </div>
        <article class="game-map-card" id="gm-card" hidden>
          <button type="button" class="gm-card-close" data-gm="clear-selection" aria-label="关闭选点">×</button>
          <p class="gm-card-kicker" id="gm-card-kicker"></p>
          <h3 id="gm-card-title"></h3>
          <p class="gm-card-note" id="gm-card-note"></p>
          <div class="gm-card-buttons">
            <button type="button" class="gm-primary" data-gm="fly">立即飞抵</button>
            <button type="button" class="gm-secondary" data-gm="route">沿湖导航</button>
          </div>
        </article>
      </div>
    </div>
  `;
  theater.append(modal);

  const canvas = modal.querySelector('#game-map-canvas');
  const ctx = canvas.getContext('2d');
  const card = modal.querySelector('#gm-card');
  const readout = modal.querySelector('#gm-cursor-info');
  const scaleBar = modal.querySelector('#gm-scale-bar');
  const scaleText = modal.querySelector('#gm-scale-text');

  const layers = {
    contours: true,
    roads: true,
    trails: true,
    bridges: true,
    sights: true,
    people: true,
  };

  let isOpen = false;
  let reliefCache = null;
  let view = { cx: -8, cz: 0, zoom: 1.85 };
  let dragging = null;
  let selection = null;
  let hovered = null;
  let hitTargets = [];

  const getElevationFn = () => {
    const sc = getScene();
    return sc?.terrain?.modern?.elevation ?? sc?.terrain?.modern?.heightAt ?? null;
  };

  function ensureRelief() {
    if (reliefCache) return reliefCache;
    const fn = getElevationFn();
    if (!fn) return null;
    reliefCache = buildReliefAndContours(fn);
    return reliefCache;
  }

  function resizeCanvas() {
    const rect = canvas.parentElement.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(300, Math.round(rect.width * dpr));
    const h = Math.max(240, Math.round(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
  }

  function baseScale() {
    const spanX = MAP_BOUNDS.maxX - MAP_BOUNDS.minX;
    const spanZ = MAP_BOUNDS.maxZ - MAP_BOUNDS.minZ;
    return Math.max(canvas.width / spanX, canvas.height / spanZ);
  }

  function worldToScreen(x, z) {
    const s = baseScale() * view.zoom;
    return [
      canvas.width * 0.5 + (x - view.cx) * s,
      canvas.height * 0.5 + (z - view.cz) * s,
    ];
  }

  function screenToWorld(sx, sy) {
    const s = baseScale() * view.zoom;
    return [
      view.cx + (sx - canvas.width * 0.5) / s,
      view.cz + (sy - canvas.height * 0.5) / s,
    ];
  }

  function clampCenter() {
    const s = baseScale() * view.zoom;
    const halfW = canvas.width * 0.5 / s;
    const halfH = canvas.height * 0.5 / s;
    view.cx = clamp(view.cx, MAP_BOUNDS.minX + Math.min(halfW, 120), MAP_BOUNDS.maxX - Math.min(halfW, 120));
    view.cz = clamp(view.cz, MAP_BOUNDS.minZ + Math.min(halfH, 100), MAP_BOUNDS.maxZ - Math.min(halfH, 100));
  }

  function updateScaleBar() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pxPerUnit = (baseScale() * view.zoom) / dpr;
    const targetCssPx = 110;
    const rawMeters = (targetCssPx / pxPerUnit) * metersPerUnit;
    const niceM = niceScaleMeters(rawMeters);
    const cssPx = (niceM / metersPerUnit) * pxPerUnit;
    scaleBar.style.width = `${Math.round(cssPx)}px`;
    scaleText.textContent = niceM >= 1000 ? `${niceM / 1000} 公里` : `${niceM} 米`;
  }

  function drawPolyline(pts, close = false) {
    if (!pts || pts.length < 2) return;
    const [x0, y0] = worldToScreen(pts[0][0], pts[0][1]);
    ctx.moveTo(x0, y0);
    for (let i = 1; i < pts.length; i++) {
      const [x, y] = worldToScreen(pts[i][0], pts[i][1]);
      ctx.lineTo(x, y);
    }
    if (close) ctx.closePath();
  }

  function drawLabelPill(text, sx, sy, { bg = '#f7f1e3eb', border = '#a49982', color = '#2f2922', font, offsetY = -14, placed = null, force = false }) {
    ctx.font = font;
    const padX = 6, h = 19;
    const w = ctx.measureText(text).width + padX * 2;
    const x = sx - w / 2, y = sy + offsetY - h / 2;
    if (placed && !force) {
      const pad = 3;
      if (placed.some(b => !(x + w + pad < b.x || x - pad > b.x + b.w || y + h + pad < b.y || y - pad > b.y + b.h))) {
        return false;
      }
      placed.push({ x, y, w, h });
    }
    ctx.fillStyle = bg;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = border;
    ctx.lineWidth = 1;
    ctx.strokeRect(x, y, w, h);
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, sx, sy + offsetY + 0.5);
    return true;
  }

  function draw() {
    if (!isOpen) return;
    resizeCanvas();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const { width: W, height: H } = canvas;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#f2ebdc';
    ctx.fillRect(0, 0, W, H);

    // 1. Smooth ink-wash DEM hillshade relief layer
    const cache = ensureRelief();
    if (cache) {
      const [lx, ty] = worldToScreen(MAP_BOUNDS.minX, MAP_BOUNDS.minZ);
      const [rx, by] = worldToScreen(MAP_BOUNDS.maxX, MAP_BOUNDS.maxZ);
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(cache.offscreen, lx, ty, rx - lx, by - ty);
      ctx.restore();
    }

    // 2. Crisp Marching Squares topographic contours
    if (layers.contours && cache) {
      ctx.save();
      ctx.lineCap = 'round';
      for (const { major, segs } of cache.contours) {
        if (!segs.length) continue;
        if (!major && view.zoom < 1.15) continue;
        ctx.beginPath();
        for (let k = 0; k < segs.length; k += 4) {
          const [x0, y0] = worldToScreen(segs[k], segs[k + 1]);
          const [x1, y1] = worldToScreen(segs[k + 2], segs[k + 3]);
          ctx.moveTo(x0, y0);
          ctx.lineTo(x1, y1);
        }
        ctx.strokeStyle = major ? 'rgba(66, 78, 66, 0.36)' : 'rgba(88, 96, 82, 0.18)';
        ctx.lineWidth = (major ? 1.1 : 0.65) * dpr;
        ctx.stroke();
      }
      ctx.restore();
    }

    // 3. Real OSM West Lake water bodies (with island holes via evenodd fill)
    ctx.save();
    for (const rings of modernWater) {
      ctx.beginPath();
      for (const ring of rings) drawPolyline(ring, true);
      ctx.fillStyle = '#a8c7be';
      ctx.fill('evenodd');
      ctx.strokeStyle = '#5d867c';
      ctx.lineWidth = Math.max(0.9, 0.85 * Math.sqrt(view.zoom)) * dpr;
      ctx.stroke();
    }
    ctx.restore();

    // 4. 560 Surveyed OSM West Lake Footpaths & Waterfront Walks
    if (layers.trails) {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      for (const trail of westlakeTrails) drawPolyline(trail, false);
      ctx.strokeStyle = view.zoom >= 2.5 ? 'rgba(136, 94, 56, 0.74)' : 'rgba(144, 102, 62, 0.48)';
      ctx.lineWidth = clamp(0.65 + view.zoom * 0.22, 0.75, 2.2) * dpr;
      ctx.setLineDash([3.5 * dpr, 2.5 * dpr]);
      ctx.stroke();

      ctx.setLineDash([]);
      ctx.beginPath();
      for (const walk of modernWaterWalks) drawPolyline(walk.points, Boolean(walk.closed));
      ctx.strokeStyle = 'rgba(98, 76, 52, 0.78)';
      ctx.lineWidth = clamp(1.1 + view.zoom * 0.25, 1.2, 2.8) * dpr;
      ctx.stroke();
      ctx.restore();
    }

    // 5. Main Lakeside Arterials & Three Famous Causeways
    if (layers.roads) {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const drawRoadSet = (lines, outerW, innerW, outerColor, innerColor) => {
        ctx.beginPath();
        for (const pts of lines) drawPolyline(pts, false);
        ctx.strokeStyle = outerColor;
        ctx.lineWidth = outerW * dpr;
        ctx.stroke();
        ctx.strokeStyle = innerColor;
        ctx.lineWidth = innerW * dpr;
        ctx.stroke();
      };
      const wScale = clamp(Math.sqrt(view.zoom), 0.9, 2.4);
      drawRoadSet(modernRoads.parks, 2.2 * wScale, 1.1 * wScale, '#9f947c', '#efe9d8');
      drawRoadSet([
        ...modernRoads.beishan,
        [modernRoads.beishan[3].at(-1), modernRoads.beishan[4].at(-1)],
        ...modernRoads.nanshan,
      ], 4.2 * wScale, 2.5 * wScale, '#7f7562', '#f4eee0');
      drawRoadSet([modernPaths.yang, modernPaths.su, modernPaths.bai], 3.8 * wScale, 2.2 * wScale, '#637a6d', '#ebe4cf');
      ctx.restore();
    }

    hitTargets = [];
    const placedLabels = [];
    const nav = getNavigation();

    // 6. Active Route Dashed Line
    if (nav?.destination) {
      const [px, py] = worldToScreen(nav.x, nav.z);
      const [dx, dy] = worldToScreen(nav.destination.position[0], nav.destination.position[2]);
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(dx, dy);
      ctx.strokeStyle = '#974234';
      ctx.lineWidth = 2 * dpr;
      ctx.setLineDash([6 * dpr, 4 * dpr]);
      ctx.stroke();
      ctx.restore();
    }

    // 7. Peaks (with elevation)
    if (layers.contours) {
      ctx.save();
      ctx.font = `600 ${Math.round(11 * dpr)}px "Noto Serif SC", "Songti SC", serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      for (const peak of westlakePeaks) {
        const [sx, sy] = worldToScreen(peak.pos[0], peak.pos[1]);
        if (sx < -40 || sx > W + 40 || sy < -40 || sy > H + 40) continue;
        const r = 4.2 * dpr;
        ctx.fillStyle = '#4c6358';
        ctx.beginPath();
        ctx.moveTo(sx, sy - r);
        ctx.lineTo(sx - r * 0.95, sy + r * 0.75);
        ctx.lineTo(sx + r * 0.95, sy + r * 0.75);
        ctx.closePath();
        ctx.fill();
        const tag = peak.ele ? `${peak.name} ${peak.ele}m` : peak.name;
        ctx.fillStyle = '#3e4d45';
        ctx.fillText(tag, sx, sy - r - 2 * dpr);
        hitTargets.push({
          kind: 'peak',
          id: `peak-${peak.name}`,
          title: peak.name,
          kicker: peak.ele ? `西湖群峰 · 海拔 ${peak.ele} 米` : '西湖群峰',
          note: '环湖群山实测山峰点，可直飞山麓高空俯瞰湖山全景。',
          x: peak.pos[0],
          z: peak.pos[1],
          sx,
          sy,
          radius: 12 * dpr,
        });
      }
      ctx.restore();
    }

    // 8. Named Bridges (11 OSM Surveyed Bridges)
    if (layers.bridges) {
      ctx.save();
      const showBridgeLabels = view.zoom >= 2.15;
      ctx.font = `600 ${Math.round(10.5 * dpr)}px "Noto Serif SC", serif`;
      for (const b of namedBridges) {
        const [sx, sy] = worldToScreen(b.pos[0], b.pos[1]);
        if (sx < -30 || sx > W + 30 || sy < -30 || sy > H + 30) continue;
        const active = selection?.id === `bridge-${b.name}` || hovered?.id === `bridge-${b.name}`;
        ctx.fillStyle = active ? '#b05638' : '#7b6246';
        ctx.strokeStyle = '#fbf6ea';
        ctx.lineWidth = 1.5 * dpr;
        ctx.beginPath();
        ctx.arc(sx, sy, (active ? 5.2 : 3.8) * dpr, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        if (showBridgeLabels || active) {
          ctx.fillStyle = '#5a432d';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'top';
          ctx.fillText(b.name, sx, sy + 6 * dpr);
        }
        hitTargets.push({
          kind: 'bridge',
          id: `bridge-${b.name}`,
          title: b.name,
          kicker: '西湖实测名桥 · OSM 坐标',
          note: `实测定位桥梁节点，点击「立即飞抵」可低空俯瞰${b.name}及周边堤岸。`,
          x: b.pos[0],
          z: b.pos[1],
          sx,
          sy,
          radius: 12 * dpr,
        });
      }
      ctx.restore();
    }

    // 9. Modern Scenic Sights & Gardens
    if (layers.sights) {
      ctx.save();
      const font = `700 ${Math.round(11.5 * dpr)}px "Noto Serif SC", "Songti SC", serif`;
      for (const site of modernSites) {
        const [sx, sy] = worldToScreen(site.position[0], site.position[1]);
        if (sx < -40 || sx > W + 40 || sy < -40 || sy > H + 40) continue;
        const active = selection?.id === site.id || hovered?.id === site.id;
        const r = (active ? 7.2 : 5.6) * dpr;
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = active ? '#1f5349' : '#2f665e';
        ctx.strokeStyle = '#f6eedc';
        ctx.lineWidth = 1.6 * dpr;
        ctx.fillRect(-r * 0.72, -r * 0.72, r * 1.44, r * 1.44);
        ctx.strokeRect(-r * 0.72, -r * 0.72, r * 1.44, r * 1.44);
        ctx.restore();

        if (view.zoom >= 1.15 || active) {
          drawLabelPill(site.name, sx, sy, {
            bg: active ? '#28584f' : '#f7f1e3eb',
            border: active ? '#1c3f38' : '#8da297',
            color: active ? '#fcf6e8' : '#22453e',
            font,
            offsetY: -16 * dpr,
            placed: placedLabels,
            force: active,
          });
        }
        const story = scenicStories[site.id];
        hitTargets.push({
          kind: 'sight',
          id: site.id,
          title: site.name,
          kicker: '西湖实景名胜',
          note: site.note ?? story?.note ?? '今景实测建成的西湖园林与名胜节点。',
          x: site.position[0],
          z: site.position[1],
          sx,
          sy,
          radius: 15 * dpr,
        });
      }
      ctx.restore();
    }

    // 10. Historical Characters (Vermilion Seals)
    if (layers.people) {
      ctx.save();
      const font = `700 ${Math.round(11 * dpr)}px "Noto Serif SC", "Songti SC", serif`;
      for (const ch of chapters) {
        if (ch.id === 'today') continue;
        const [sx, sy] = worldToScreen(ch.position[0], ch.position[2]);
        if (sx < -40 || sx > W + 40 || sy < -40 || sy > H + 40) continue;
        const active = selection?.id === ch.id || hovered?.id === ch.id;
        const r = (active ? 7 : 5.4) * dpr;
        ctx.fillStyle = active ? '#a84434' : '#8b3e33';
        ctx.strokeStyle = '#f5e6d2';
        ctx.lineWidth = 1.5 * dpr;
        ctx.fillRect(sx - r * 0.85, sy - r * 0.85, r * 1.7, r * 1.7);
        ctx.strokeRect(sx - r * 0.85, sy - r * 0.85, r * 1.7, r * 1.7);
        if (view.zoom >= 1.45 || active) {
          drawLabelPill(`${ch.person}`, sx, sy, {
            bg: active ? '#8b3e33' : '#f8f0e2ee',
            border: '#b57b6c',
            color: active ? '#fff4e6' : '#6c2c22',
            font,
            offsetY: 16 * dpr,
            placed: placedLabels,
            force: active,
          });
        }
        hitTargets.push({
          kind: 'person',
          id: ch.id,
          title: `${ch.person} · ${ch.title}`,
          kicker: `${ch.era}（${ch.date}） · ${ch.place}`,
          note: ch.quote || ch.history || '',
          x: ch.position[0],
          z: ch.position[2],
          sx,
          sy,
          radius: 14 * dpr,
        });
      }
      ctx.restore();
    }

    // 11. Selected Arbitrary Point Pin
    if (selection?.kind === 'point') {
      const [sx, sy] = worldToScreen(selection.x, selection.z);
      ctx.save();
      ctx.strokeStyle = '#8b3e33';
      ctx.lineWidth = 2 * dpr;
      ctx.beginPath();
      ctx.arc(sx, sy, 9 * dpr, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#8b3e33';
      ctx.beginPath();
      ctx.arc(sx, sy, 3.2 * dpr, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 12. Player Position & Live Viewing Cone
    if (nav) {
      const [px, py] = worldToScreen(nav.x, nav.z);
      // Scene yaw=0 looks toward -Z (North, -Y on canvas); yaw increases CCW.
      const dirX = -Math.sin(nav.yaw);
      const dirY = -Math.cos(nav.yaw);
      const angle = Math.atan2(dirY, dirX);
      ctx.save();
      ctx.translate(px, py);
      const coneR = 30 * dpr;
      const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, coneR);
      grad.addColorStop(0, 'rgba(151, 66, 52, 0.42)');
      grad.addColorStop(1, 'rgba(151, 66, 52, 0.0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, coneR, angle - 0.48, angle + 0.48);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#faf4e6';
      ctx.beginPath();
      ctx.arc(0, 0, 6.2 * dpr, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#9b3d2f';
      ctx.beginPath();
      ctx.arc(0, 0, 4.2 * dpr, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    updateScaleBar();
  }

  function renderCard() {
    if (!selection) {
      card.hidden = true;
      return;
    }
    const nav = getNavigation();
    let distText = '';
    if (nav) {
      const d = Math.hypot(nav.x - selection.x, nav.z - selection.z) * metersPerUnit;
      distText = ` · 距当前 ${d >= 1000 ? `${(d / 1000).toFixed(2)} 公里` : `${Math.round(d)} 米`}`;
    }
    card.querySelector('#gm-card-kicker').textContent = `${selection.kicker}${distText}`;
    card.querySelector('#gm-card-title').textContent = selection.title;
    card.querySelector('#gm-card-note').textContent = selection.note;
    card.hidden = false;
  }

  function pickTarget(sx, sy) {
    let best = null, bestD = Infinity;
    for (const item of hitTargets) {
      const d = Math.hypot(sx - item.sx, sy - item.sy);
      if (d <= item.radius && d < bestD) {
        best = item;
        bestD = d;
      }
    }
    return best;
  }

  function zoomBy(factor, anchorSx = canvas.width * 0.5, anchorSy = canvas.height * 0.5) {
    const [wx, wz] = screenToWorld(anchorSx, anchorSy);
    view.zoom = clamp(view.zoom * factor, 1.0, 9.5);
    const s = baseScale() * view.zoom;
    view.cx = wx - (anchorSx - canvas.width * 0.5) / s;
    view.cz = wz - (anchorSy - canvas.height * 0.5) / s;
    clampCenter();
    draw();
  }

  function open() {
    if (isOpen) return;
    isOpen = true;
    modal.hidden = false;
    theater.dataset.gamemap = 'true';
    onOpenChange?.(true);
    requestAnimationFrame(() => draw());
  }

  function close() {
    if (!isOpen) return;
    isOpen = false;
    modal.hidden = true;
    theater.dataset.gamemap = 'false';
    onOpenChange?.(false);
  }

  function toggle() {
    if (isOpen) close();
    else open();
  }

  // Event bindings
  modal.addEventListener('click', event => {
    const btn = event.target.closest('[data-gm]');
    if (!btn) return;
    const action = btn.dataset.gm;
    if (action === 'close') close();
    else if (action === 'zoom-in') zoomBy(1.32);
    else if (action === 'zoom-out') zoomBy(1 / 1.32);
    else if (action === 'reset') {
      view = { cx: -8, cz: 0, zoom: 1.85 };
      draw();
    } else if (action === 'locate') {
      const nav = getNavigation();
      if (nav) {
        view.cx = nav.x;
        view.cz = nav.z;
        view.zoom = Math.max(view.zoom, 3.2);
        clampCenter();
        draw();
      }
    } else if (action === 'clear-selection') {
      selection = null;
      renderCard();
      draw();
    } else if ((action === 'fly' || action === 'route') && selection) {
      const target = selection;
      const routeOnly = action === 'route';
      close();
      if (target.kind === 'sight') onSelectSite?.(target.id, !routeOnly);
      else if (target.kind === 'person') onSelectChapter?.(target.id, !routeOnly);
      else onFlyPoint?.(target.x, target.z, target.title, routeOnly);
    }
  });

  modal.querySelectorAll('[data-layer]').forEach(input => {
    input.addEventListener('change', () => {
      layers[input.dataset.layer] = input.checked;
      draw();
    });
  });

  canvas.addEventListener('wheel', event => {
    event.preventDefault();
    const rect = canvas.getBoundingClientRect();
    const sx = (event.clientX - rect.left) * (canvas.width / rect.width);
    const sy = (event.clientY - rect.top) * (canvas.height / rect.height);
    zoomBy(event.deltaY < 0 ? 1.22 : 1 / 1.22, sx, sy);
  }, { passive: false });

  canvas.addEventListener('pointerdown', event => {
    if (event.button !== 0) return;
    canvas.setPointerCapture(event.pointerId);
    dragging = {
      id: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      cx: view.cx,
      cz: view.cz,
      moved: false,
    };
  });

  canvas.addEventListener('pointermove', event => {
    const rect = canvas.getBoundingClientRect();
    const sx = (event.clientX - rect.left) * (canvas.width / rect.width);
    const sy = (event.clientY - rect.top) * (canvas.height / rect.height);
    if (dragging && dragging.id === event.pointerId) {
      const dxPx = (event.clientX - dragging.startX) * (canvas.width / rect.width);
      const dyPx = (event.clientY - dragging.startY) * (canvas.height / rect.height);
      if (Math.hypot(dxPx, dyPx) > 4) dragging.moved = true;
      const s = baseScale() * view.zoom;
      view.cx = dragging.cx - dxPx / s;
      view.cz = dragging.cz - dyPx / s;
      clampCenter();
      draw();
      return;
    }
    const [wx, wz] = screenToWorld(sx, sy);
    const fn = getElevationFn();
    const water = modernBankDistance(wx, wz) <= 0;
    const ele = fn ? Math.round(fn(wx, wz) * metersPerUnit) : 0;
    readout.textContent = water
      ? `西湖水面 · 坐标 (${wx.toFixed(1)}, ${wz.toFixed(1)})`
      : `实测高程 ${Math.max(0, ele)} 米 · 坐标 (${wx.toFixed(1)}, ${wz.toFixed(1)})`;

    const hit = pickTarget(sx, sy);
    if (hit?.id !== hovered?.id) {
      hovered = hit;
      canvas.style.cursor = hit ? 'pointer' : 'grab';
      draw();
    }
  });

  canvas.addEventListener('pointerup', event => {
    if (!dragging || dragging.id !== event.pointerId) return;
    const wasDrag = dragging.moved;
    dragging = null;
    if (wasDrag) return;
    const rect = canvas.getBoundingClientRect();
    const sx = (event.clientX - rect.left) * (canvas.width / rect.width);
    const sy = (event.clientY - rect.top) * (canvas.height / rect.height);
    const hit = pickTarget(sx, sy);
    if (hit) {
      selection = hit;
    } else {
      const [wx, wz] = screenToWorld(sx, sy);
      const fn = getElevationFn();
      const water = modernBankDistance(wx, wz) <= 0;
      const ele = fn ? Math.round(fn(wx, wz) * metersPerUnit) : 0;
      selection = {
        kind: 'point',
        id: `pt-${wx.toFixed(1)}-${wz.toFixed(1)}`,
        title: water ? '西湖湖面选点' : '环湖步道 / 岸线选点',
        kicker: water ? '西湖水域' : `实测地面高程 ${Math.max(0, ele)} 米`,
        note: '可立即低空飞抵此处俯瞰周边景致，或开启沿湖罗盘自动导航前往。',
        x: wx,
        z: wz,
      };
    }
    renderCard();
    draw();
  });

  window.addEventListener('resize', () => {
    if (isOpen) draw();
  });

  return {
    open,
    close,
    toggle,
    isOpen: () => isOpen,
    refresh: () => { if (isOpen) draw(); },
  };
}
