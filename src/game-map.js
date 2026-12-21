import { chapters, geography } from './history.js';
import {
  buildQueryableFeatures, queryMapFeatures, suFengField,
  bridgeNotes, suBridgesAtStage, suSixBridges, suSurveyPoints, suPosts, suConstructionNpcs, worldStages,
} from './su-campaign-data.js';
import { suCampaignStages, visiblePeopleAtStage } from './su-campaign.js';
import { modernBankDistance } from './lake-layout.js';
import { referenceRoadNetwork } from './road-network.js';
import { modernSites } from './modern-sites.js';
import { modernWater } from './modern-survey.js';
import { scenicStories } from './scenic-stories.js';
import { namedBridges, westlakePeaks } from './westlake-trails.js';
import { metersPerUnit, pathPrefix } from './world.js';

// Full Copernicus GLO-30 DEM extent (-159..160, -129..142) so the relief fills ultrawide screens edge-to-edge.
const MAP_BOUNDS = { minX: -158, maxX: 158, minZ: -126, maxZ: 140 };
const RELIEF_W = 474;
const RELIEF_H = 399;
const CONTOUR_LEVELS = [15, 30, 45, 60, 75, 90, 105, 120, 135, 150, 165, 180, 195, 210, 225, 240, 255, 270];
const MAJOR_STEP = 45;

export function getMapRoadNetwork({ thematicMode=false, network=referenceRoadNetwork() }={}) {
  return thematicMode ? {...network,causeways:network.causeways.filter(line=>line!==network.su)} : network;
}

export const MAP_MARKER_LEGEND = Object.freeze({
  mainGoal: Object.freeze({ label: '主线目标', shape: 'star', color: '#f0c94a' }),
  sight: Object.freeze({ label: '寻访 / 古迹', shape: 'circle', color: '#a84434' }),
  event: Object.freeze({ label: '随机临时事件', shape: 'diamond', color: '#43b8aa' }),
  navigation: Object.freeze({ label: '导航目标', shape: 'ring', color: '#d7a337' }),
});

export function renderMapMarkerLegend() {
  return Object.entries(MAP_MARKER_LEGEND).map(([key, marker]) =>
    `<span class="gm-marker-legend-item" data-marker="${key}"><i class="gm-marker-symbol gm-marker-symbol--${marker.shape}" style="--marker-color:${marker.color}" aria-hidden="true"></i>${marker.label}</span>`
  ).join('');
}

export function drawMapMarker(context, category, sx, sy, { radius = 5, scale = 1, phase = 0 } = {}) {
  const marker = MAP_MARKER_LEGEND[category];
  if (!marker || !context) return false;
  const r = radius * scale;
  context.save();
  context.translate(sx, sy);
  context.fillStyle = marker.color;
  context.strokeStyle = '#fff4df';
  context.lineWidth = Math.max(1, scale * 1.35);
  context.beginPath();
  if (marker.shape === 'star') {
    for (let i = 0; i < 10; i++) {
      const angle = -Math.PI / 2 + i * Math.PI / 5;
      const pointRadius = i % 2 === 0 ? r : r * 0.46;
      const x = Math.cos(angle) * pointRadius;
      const y = Math.sin(angle) * pointRadius;
      if (i === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    }
    context.closePath();
    context.fill();
    context.stroke();
  } else if (marker.shape === 'circle') {
    context.arc(0, 0, r * 0.72, 0, Math.PI * 2);
    context.fill();
    context.stroke();
  } else if (marker.shape === 'diamond') {
    const pulse = 0.72 + 0.28 * (0.5 + 0.5 * Math.sin(phase));
    context.globalAlpha = pulse * 0.55;
    context.arc(0, 0, r * 1.65, 0, Math.PI * 2);
    context.strokeStyle = marker.color;
    context.lineWidth = Math.max(1, scale * 1.2);
    context.stroke();
    context.globalAlpha = 1;
    context.rotate(Math.PI / 4);
    context.fillRect(-r * 0.67, -r * 0.67, r * 1.34, r * 1.34);
    context.strokeRect(-r * 0.67, -r * 0.67, r * 1.34, r * 1.34);
  } else {
    context.arc(0, 0, r * 1.75, 0, Math.PI * 2);
    context.strokeStyle = marker.color;
    context.lineWidth = Math.max(2, scale * 2.2);
    context.stroke();
    context.beginPath();
    context.arc(0, 0, r * 1.28, 0, Math.PI * 2);
    context.strokeStyle = '#fff4df';
    context.lineWidth = Math.max(1, scale);
    context.stroke();
  }
  context.restore();
  return true;
}

export function createMapNavTargetController(onNavTargetChange) {
  let activeTarget = null;
  const normalizeTarget = target => {
    if (!target || target.id == null) return null;
    const pos = Array.isArray(target.pos) ? target.pos : [target.x, target.z];
    if (pos.length < 2 || !pos.slice(0, 2).every(Number.isFinite)) return null;
    const marker = target.category === MAP_MARKER_LEGEND.mainGoal.label ? MAP_MARKER_LEGEND.mainGoal
      : target.category === MAP_MARKER_LEGEND.event.label ? MAP_MARKER_LEGEND.event
      : target.category === MAP_MARKER_LEGEND.navigation.label ? MAP_MARKER_LEGEND.navigation
      : MAP_MARKER_LEGEND.sight;
    return Object.freeze({
      id: String(target.id),
      name: String(target.name ?? target.title ?? target.id),
      category: String(target.category ?? marker.label),
      color: String(target.color ?? marker.color),
      pos: Object.freeze([pos[0], pos[1]]),
      sceneBucket: String(target.sceneBucket ?? 'modern'),
    });
  };
  const publish = target => {
    activeTarget = normalizeTarget(target);
    onNavTargetChange?.(activeTarget);
    return activeTarget;
  };
  const clearActiveNavTarget = () => {
    if (!activeTarget) return null;
    return publish(null);
  };
  const setActiveNavTarget = target => {
    if (target == null) return clearActiveNavTarget();
    const next = normalizeTarget(target);
    if (!next) return activeTarget;
    if (activeTarget?.id === next.id) return activeTarget;
    return publish(next);
  };
  const pickAt = (targets, sx, sy) => {
    let nearest = null;
    let distance = Infinity;
    for (const target of targets ?? []) {
      const d = Math.hypot(sx - target.sx, sy - target.sy);
      if (d <= target.radius && d < distance) {
        nearest = target;
        distance = d;
      }
    }
    return nearest;
  };
  return {
    getActiveNavTarget: () => activeTarget,
    setActiveNavTarget,
    clearActiveNavTarget,
    handleContextMenu(event, targets, sx, sy) {
      event?.preventDefault?.();
      const hit = pickAt(targets, sx, sy);
      if (!hit) return null;
      const markerCategory = hit.category === MAP_MARKER_LEGEND.mainGoal.label || hit.isMainGoal ? MAP_MARKER_LEGEND.mainGoal
        : hit.category === MAP_MARKER_LEGEND.event.label || hit.kind === 'event' ? MAP_MARKER_LEGEND.event
        : MAP_MARKER_LEGEND.sight;
      const target = hit.navTarget ?? {
        id: hit.id,
        name: hit.name ?? hit.title ?? hit.id,
        category: markerCategory.label,
        color: hit.color ?? markerCategory.color,
        pos: hit.pos ?? [hit.x, hit.z],
        sceneBucket: hit.sceneBucket ?? 'modern',
      };
      if (activeTarget?.id === String(target.id)) return clearActiveNavTarget();
      return setActiveNavTarget(target);
    },
  };
}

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
  onNavTargetChange,
  getMapEvents,
  onOpenChange,
  getCampaignState,
  onRecordCampaignFeature,
  onPreviewStage, canPreviewStage, onMeetLin, onVisitFolk,
}) {
  const modal = document.createElement('div');
  modal.id = 'game-map-modal';
  modal.className = 'game-map-modal';
  modal.hidden = true;
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.setAttribute('aria-label', '西湖湖山全图');
  modal.innerHTML = `
    <div class="game-map-frame">
      <header class="game-map-header">
        <div class="game-map-title">
          <span class="game-map-seal" aria-hidden="true">舆图</span>
          <div>
            <h2 id="gm-title">西湖湖山舆图</h2>
            <p id="gm-subtitle">湖岸 · 堤桥 · 山径</p>
          </div>
        </div>
        <div class="game-map-actions">
          <button type="button" class="gm-btn" data-gm="toggle-thematic" aria-pressed="false">基础图</button>
          <button type="button" class="gm-btn" data-gm="zoom-in" title="放大（+）">放大 +</button>
          <button type="button" class="gm-btn" data-gm="zoom-out" title="缩小（-）">缩小 −</button>
          <button type="button" class="gm-btn" data-gm="locate" title="居中至当前位置">定位我</button>
          <button type="button" class="gm-btn" data-gm="reset" title="回到全湖视角">全湖复原</button>
          <button type="button" class="gm-btn gm-close" data-gm="close" title="关闭舆图">关闭舆图</button>
        </div>
      </header>
      <div class="game-map-stage">
        <canvas id="game-map-canvas" aria-label="西湖全屏等高线与步道交互舆图"></canvas>
        <aside class="game-map-layers" aria-label="图层开关">
          <strong>地图图层</strong>
          <label><input type="checkbox" data-layer="contours" checked><span>等高线与群峰</span></label>
          <label><input type="checkbox" data-layer="roads" checked><span>主路、长堤与园路</span></label>
          <label><input type="checkbox" data-layer="trails" checked><span>步道 · 虚线</span></label>
          <label><input type="checkbox" data-layer="bridges" checked><span>名桥 (${namedBridges.length})</span></label>
          <label><input type="checkbox" data-layer="sights" checked><span>十景与园林</span></label>
          <label><input type="checkbox" data-layer="people" checked><span>历代人物</span></label>
          <label><input type="checkbox" data-layer="thematic"><span>治湖专题图层</span></label>
        </aside>
        <div class="game-map-compass" aria-hidden="true"><span>北</span><i></i></div>
        <details class="gm-query" open>
          <summary>属性查询</summary>
          <div class="gm-query-controls">
            <label>类别
              <select data-query="category">
                <option>全部</option><option>桥梁</option><option>拟建留口</option>
                <option>测深点</option><option>民情点</option><option>十景名胜</option><option>历史人物</option>
              </select>
            </label>
            <label>归属
              <select data-query="belong">
                <option>全部</option><option>苏堤</option><option>孤山</option><option>白堤</option><option>沿岸</option>
              </select>
            </label>
            <label>关键词<input data-query="keyword" type="search" placeholder="名称或内容"></label>
            <div>
              <button data-gm="query" type="button">查询</button>
              <button data-gm="query-reset" type="button">重置</button>
            </div>
            <p data-query="count" aria-live="polite">匹配 0 项</p>
            <p data-query="empty" hidden>没有找到相关地点</p>
            <ol data-query="results"></ol>
          </div>
        </details>
        <aside class="gm-legend" hidden>
          <strong>《西湖治湖勘察图》</strong>
          <label>对照分期<select data-stage></select></label>
          <button type="button" class="gm-btn" data-gm="preview">进入三维回看</button>
          <div class="gm-symbols">
            <span><i class="field"></i>葑田推定</span>
            <span><i class="depth"></i>测深点</span>
            <span><i class="water"></i>民情引水</span>
            <span><i class="plan"></i>拟建堤线</span>
            <span><i class="gap"></i>桥孔留口</span>
            <span><i class="built"></i>已成堤桥</span>
          </div>
          <small>OSM · Copernicus GLO-30 · 苏轼《乞开杭州西湖状》</small>
        </aside>
        <aside class="gm-marker-legend" aria-label="地图标记图例">
          <strong>点位图例</strong>
          <div class="gm-marker-legend-items">${renderMapMarkerLegend()}</div>
        </aside>
        <div class="game-map-readout" id="gm-readout">
          <span id="gm-cursor-info">西湖</span>
          <span class="gm-scale"><i id="gm-scale-bar"></i><b id="gm-scale-text">500 米</b></span>
        </div>
        <article class="game-map-card" id="gm-card" hidden>
          <button type="button" class="gm-card-close" data-gm="clear-selection" aria-label="关闭选点">×</button>
          <p class="gm-card-kicker" id="gm-card-kicker"></p>
          <h3 id="gm-card-title"></h3>
          <p class="gm-card-note" id="gm-card-note"></p>
          <p id="gm-feedback" role="status"></p>
          <div class="gm-card-buttons">
            <button type="button" class="gm-primary" data-gm="crane" hidden>拜访林逋 · 放鹤</button>
            <button type="button" class="gm-record" data-gm="record" hidden>记录调查</button>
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
    thematic: false,
  };
  let thematicMode = false;
  let worldStage = 'W4';
  const planned = () => worldStage === 'W1' || worldStage === 'W2';
  const queryPanel = modal.querySelector('.gm-query');
  const compact = matchMedia('(max-width: 780px)');
  queryPanel.open = !compact.matches;
  compact.addEventListener('change', () => {
    queryPanel.open = !compact.matches;
  });

  let isOpen = false;
  let reliefCache = null;
  let view = { cx: -8, cz: 0, zoom: 1.85 };
  let dragging = null;
  let selection = null;
  let hovered = null;
  let hitTargets = [];
  let navActivationPending = false;
  const navTargetController = createMapNavTargetController(target => {
    navActivationPending = Boolean(target);
    onNavTargetChange?.(target);
    draw();
  });

  function mapMarkerFor(item, isMainGoal = false) {
    const category = isMainGoal ? 'mainGoal' : item.kind === 'event' ? 'event' : 'sight';
    const marker = MAP_MARKER_LEGEND[category];
    return {
      category: marker.label,
      color: marker.color,
      isMainGoal,
      pos: [item.x, item.z],
      sceneBucket: item.kind === 'thematic' ? worldStage : item.kind === 'person' ? 'history' : item.kind === 'event' ? 'event' : 'modern',
    };
  }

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

    // 4. Show the raw OSM reference layer underneath the scene roads.
    const network=getMapRoadNetwork({thematicMode,network:getScene()?.world?.roadNetwork});
    if (layers.trails) {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      for (const trail of network.trails) drawPolyline(trail, false);
      ctx.strokeStyle = view.zoom >= 2.5 ? 'rgba(136, 94, 56, 0.74)' : 'rgba(144, 102, 62, 0.48)';
      ctx.lineWidth = clamp(0.65 + view.zoom * 0.22, 0.75, 2.2) * dpr;
      ctx.setLineDash([3.5 * dpr, 2.5 * dpr]);
      ctx.stroke();
      ctx.restore();
    }

    // 5. Use the same road sections and decks as the active 3D scene.
    if (layers.roads) {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      for (const walk of network.waterWalks) drawPolyline(walk.points, Boolean(walk.closed));
      ctx.strokeStyle = 'rgba(98, 76, 52, 0.78)';
      ctx.lineWidth = clamp(1.1 + view.zoom * 0.25, 1.2, 2.8) * dpr;
      ctx.stroke();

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
      drawRoadSet(network.parks, 2.2 * wScale, 1.1 * wScale, '#9f947c', '#efe9d8');
      drawRoadSet(network.arterials, 4.2 * wScale, 2.5 * wScale, '#7f7562', '#f4eee0');
      drawRoadSet(network.causeways, 3.8 * wScale, 2.2 * wScale, '#637a6d', '#ebe4cf');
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
        drawMapMarker(ctx, 'sight', sx, sy, { radius: r });
        const tag = peak.ele ? `${peak.name} ${peak.ele}m` : peak.name;
        ctx.fillStyle = '#3e4d45';
        ctx.fillText(tag, sx, sy - r - 2 * dpr);
        hitTargets.push({
          kind: 'peak',
          id: `peak-${peak.name}`,
          title: peak.name,
          kicker: peak.ele ? `西湖群峰 · 海拔 ${peak.ele} 米` : '西湖群峰',
          note: '',
          x: peak.pos[0],
          z: peak.pos[1],
          ...mapMarkerFor({ kind: 'peak', x: peak.pos[0], z: peak.pos[1] }),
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
        if (thematicMode && (worldStage !== 'W4' || suSixBridges.some(bridge => bridge.name === b.name))) continue;
        const [sx, sy] = worldToScreen(b.pos[0], b.pos[1]);
        if (sx < -30 || sx > W + 30 || sy < -30 || sy > H + 30) continue;
        const active = selection?.id === `bridge-${b.name}` || hovered?.id === `bridge-${b.name}`;
        drawMapMarker(ctx, 'sight', sx, sy, { radius: (active ? 6 : 4.2) * dpr });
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
          kicker: '西湖名桥',
          note: bridgeNotes[b.name],
          x: b.pos[0],
          z: b.pos[1],
          ...mapMarkerFor({ kind: 'bridge', x: b.pos[0], z: b.pos[1] }),
          sx,
          sy,
          radius: 12 * dpr,
        });
      }
      ctx.restore();
    }

    // 9. Modern Scenic Sights & Gardens
    if (layers.sights && (!thematicMode || worldStage === 'W4')) {
      ctx.save();
      const font = `700 ${Math.round(11.5 * dpr)}px "Noto Serif SC", "Songti SC", serif`;
      for (const site of modernSites) {
        const [sx, sy] = worldToScreen(site.position[0], site.position[1]);
        if (sx < -40 || sx > W + 40 || sy < -40 || sy > H + 40) continue;
        const active = selection?.id === site.id || hovered?.id === site.id;
        const r = (active ? 7.2 : 5.6) * dpr;
        drawMapMarker(ctx, 'sight', sx, sy, { radius: r });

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
          note: site.note ?? story?.note ?? '',
          x: site.position[0],
          z: site.position[1],
          ...mapMarkerFor({ kind: 'sight', x: site.position[0], z: site.position[1] }),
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
      const currentChapterId = getScene()?.chapter?.id;
      for (const ch of (thematicMode ? visiblePeopleAtStage(chapters, worldStage) : chapters)) {
        if (ch.id === 'today') continue;
        const [cx,cz]=worldPoint(ch.id,[ch.position[0],ch.position[2]]);
        const [sx, sy] = worldToScreen(cx,cz);
        if (sx < -40 || sx > W + 40 || sy < -40 || sy > H + 40) continue;
        const active = selection?.id === ch.id || hovered?.id === ch.id;
        const isMainGoal = ch.id === currentChapterId;
        const r = (active ? 7 : 5.4) * dpr;
        drawMapMarker(ctx, isMainGoal ? 'mainGoal' : 'sight', sx, sy, { radius: r });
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
          x: cx,
          z: cz,
          ...mapMarkerFor({ kind: 'person', x: cx, z: cz }, isMainGoal),
          sx,
          sy,
          radius: 14 * dpr,
        });
      }
      ctx.restore();
    }

    if (layers.thematic) drawThematicLayer(dpr);

    for (const [index, eventPoint] of (getMapEvents?.() ?? []).entries()) {
      const pos = eventPoint.pos ?? [eventPoint.x, eventPoint.z];
      if (!Array.isArray(pos) || !pos.slice(0, 2).every(Number.isFinite)) continue;
      const [sx, sy] = worldToScreen(pos[0], pos[1]);
      if (sx < -36 || sx > W + 36 || sy < -36 || sy > H + 36) continue;
      drawMapMarker(ctx, 'event', sx, sy, { radius: 5.5 * dpr, phase: (performance.now() / 550) + index });
      hitTargets.push({
        kind: 'event',
        id: String(eventPoint.id ?? `event-${index}`),
        title: String(eventPoint.name ?? eventPoint.title ?? '临时事件'),
        kicker: '随机临时事件',
        note: String(eventPoint.note ?? '湖畔偶遇事件，可前往现场继续探索。'),
        x: pos[0],
        z: pos[1],
        ...mapMarkerFor({ kind: 'event', x: pos[0], z: pos[1] }),
        ...(eventPoint.sceneBucket ? { sceneBucket: eventPoint.sceneBucket } : {}),
        sx,
        sy,
        radius: 15 * dpr,
      });
    }

    const activeNavTarget = navTargetController.getActiveNavTarget();
    if (activeNavTarget) {
      const [sx, sy] = worldToScreen(...activeNavTarget.pos);
      drawMapMarker(ctx, 'navigation', sx, sy, { radius: 8.5 * dpr });
    }

    // 11. Selected Arbitrary Point Pin
    if (selection && ['point', 'thematic'].includes(selection.kind)) {
      const [sx, sy] = worldToScreen(selection.x, selection.z);
      ctx.save();
      ctx.strokeStyle = '#8b3e33';
      ctx.lineWidth = 2 * dpr;
      ctx.beginPath();
      ctx.arc(sx, sy, 13 * dpr, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#8b3e33';
      ctx.beginPath();
      if (selection.kind === 'point') {
        ctx.arc(sx, sy, 3.2 * dpr, 0, Math.PI * 2);
        ctx.fill();
      } else {
        drawLabelPill(selection.title, sx, sy, {
          font: 'bold ' + 14 * dpr + 'px serif', offsetY: -26 * dpr,
          bg: '#8b3e33', border: '#fff7dc', color: '#fff7dc',
        });
      }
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

    const shelter = nav?.shelter;
    if (shelter?.visibleWorlds.includes(worldStage)) {
      const [sx, sy] = worldToScreen(...shelter.entryPos);
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(Math.PI / 4);
      ctx.strokeStyle = '#006974';
      ctx.lineWidth = 2 * dpr;
      ctx.strokeRect(-5 * dpr, -5 * dpr, 10 * dpr, 10 * dpr);
      ctx.restore();
      const action = nav.trackingShelter === shelter.id ? '追踪中' : '避雨';
      drawLabelPill(action + ' · ' + shelter.name + '入口 · ' + shelter.id, sx, sy, {
        font: 'bold ' + 12 * dpr + 'px serif', offsetY: -28 * dpr,
        bg: '#125665', border: '#baf1ed', color: '#fff7dc',
      });
    }
    updateScaleBar();
  }

  // Use the resolved ground anchors (after clearance), even for a right-click route.
  function worldPoint(id,fallback) {
    const scene=getScene();
    if (scene?.campaignStage===worldStage) {
      const feet=scene.residents?.get(id)?.feet;
      if (feet) return [feet.x,feet.z];
    }
    return id==='causeway' && suPosts[worldStage] ? suPosts[worldStage].pos : fallback;
  }

  function featureCard(feature) {
    const state = getCampaignState?.();
    const [x, z] = worldPoint(feature.id,feature.pos);
    let note = feature.note ?? feature.quote ?? feature.credibility;
    if (feature.category === '测深点') {
      const readings = state?.measurements ?? {};
      note = (readings[feature.id]?.label ?? '尚未测深')
        + ' · 测深 ' + Object.keys(readings).length + '/2';
    } else if (feature.category === '民情点') {
      note = feature.callName + '「' + (worldStage==='W3'?feature.after:feature.quote) + '」';
      if (state?.interviews[feature.id]) note += ' · 已采集';
    } else if (feature.category === '拟建留口' && state?.checkedGapIds.includes(feature.id.slice(4))) {
      note += ' · 已核验';
    }
    return {
      kind: feature.category === '十景名胜' ? 'sight' : feature.category === '历史人物' ? 'person' : 'thematic',
      id: feature.id,
      title: feature.callName ? feature.callName+' · '+feature.place : feature.name ?? feature.title,
      kicker: [feature.id==='causeway'?suPosts[worldStage]?.place:feature.role, feature.category, feature.belong].filter(Boolean).join(' · '),
      note,
      x, z,
    };
  }

  function drawThematicLayer(dpr) {
    const state = getCampaignState?.();
    const mark = (feature, sx, sy) => {
      const point = featureCard(feature);
      hitTargets.push({ ...point, ...mapMarkerFor({ kind: 'thematic', x: point.x, z: point.z }), sx, sy, radius: 13 * dpr });
    };
    const stroke = (points, color, width, dash = []) => {
      ctx.beginPath();
      drawPolyline(points);
      ctx.strokeStyle = color;
      ctx.lineWidth = width * dpr;
      ctx.setLineDash(dash.map(length => length * dpr));
      ctx.stroke();
      ctx.setLineDash([]);
    };
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    stroke([...suFengField.polygon, suFengField.polygon[0]], '#73764e', 1.7, [5, 4]);
    ctx.fillStyle = '#74794d38';
    ctx.fill();
    ctx.font = 11 * dpr + 'px serif';
    ctx.fillStyle = '#455541';
    ctx.textAlign = 'right';
    ctx.fillText('北岸葑田', ...worldToScreen(-35, -17));

    const reported = ['M3', 'M4', 'M5', 'M6'].includes(state?.node);
    for (const folk of suConstructionNpcs) {
      if (folk.visibleWorlds && !folk.visibleWorlds.includes(worldStage)) continue;
      const pos=worldPoint(folk.id,folk.pos);
      const [sx, sy] = worldToScreen(...pos);
      const collected = Boolean(state?.interviews[folk.id]);
      if (folk.id.startsWith('FOLK-') && (reported || collected)) stroke([pos, worldPoint('causeway',[-8,0])], '#258575', 1.8, [4, 4]);
      drawMapMarker(ctx, 'sight', sx, sy, { radius: 5 * dpr });
      mark(folk, sx, sy);
    }

    if (planned()) stroke(geography.su, '#a34c38', 2, [7, 5]);
    const progress = worldStage === 'W2' ? (getScene()?.campaignStage === 'W2' ? getScene().construction : .48) : 1;
    if (worldStage !== 'W1' && progress > 0) {
      const alignment = worldStage === 'W4' ? getMapRoadNetwork({network:getScene()?.world?.roadNetwork}).su : geography.su;
      stroke(pathPrefix(alignment, progress), '#a34c38', 3.5);
    }
    for (const bridge of suBridgesAtStage(worldStage)) {
      const [sx, sy] = worldToScreen(...bridge.pos);
      drawMapMarker(ctx, 'sight', sx, sy, { radius: 5 * dpr });
      if (selection?.id !== bridge.id && view.zoom >= 1.65 && !compact.matches) {
        drawLabelPill(bridge.name.replace('拟建留口', ''), sx - 41 * dpr, sy, {
          font: 'bold ' + 13 * dpr + 'px serif', offsetY: 0, color: '#823e2e',
        });
      }
      mark(bridge, sx, sy);
    }
    for (const spot of suSurveyPoints) {
      const [sx, sy] = worldToScreen(...spot.pos);
      drawMapMarker(ctx, 'sight', sx, sy, { radius: 5 * dpr });
      mark(spot, sx, sy);
    }
    ctx.restore();
  }

  const stageSelect = modal.querySelector('[data-stage]');
  const legend = modal.querySelector('.gm-legend');
  const title = modal.querySelector('#gm-title');
  const subtitle = modal.querySelector('#gm-subtitle');
  const toggleButton = modal.querySelector('[data-gm="toggle-thematic"]');
  stageSelect.innerHTML = worldStages.map(stage => '<option value="' + stage.id + '">' + stage.name + '</option>').join('');
  const campaignFeatures = () => buildQueryableFeatures({ worldStage, modernSites, chapters, namedBridges });
  function syncThematicUi() {
    const stage = worldStages.find(item => item.id === worldStage) ?? worldStages[0];
    stageSelect.title = stage.description;
    stageSelect.value = stage.id;
    const preview=modal.querySelector('[data-gm="preview"]');
    preview.hidden=stage.id===(getScene()?.campaignStage??'W4');
    preview.disabled=!canPreviewStage?.();
    preview.textContent=preview.disabled?'主线中仅可对照':stage.id==='W4'?'回到今景':'回看'+stage.name;
    legend.hidden = !thematicMode;
    title.textContent = thematicMode ? '《西湖治湖勘察图》' : '西湖湖山舆图';
    subtitle.textContent = thematicMode ? stage.description : '湖岸 · 堤桥 · 山径';
    toggleButton.textContent = thematicMode ? '返回基础图' : '打开治湖专题图';
    toggleButton.setAttribute('aria-pressed', String(thematicMode));
  }
  function runQuery() {
    const category = modal.querySelector('[data-query="category"]').value;
    const belong = modal.querySelector('[data-query="belong"]').value;
    const keyword = modal.querySelector('[data-query="keyword"]').value;
    const results = queryMapFeatures(campaignFeatures(), { category, belong, keyword, worldStage });
    if (selection?.kind === 'thematic' && !results.some(item => item.id === selection.id)) {
      selection = null;
      renderCard();
      draw();
    }
    modal.querySelector('[data-query="count"]').textContent = '匹配 ' + results.length + ' 项';
    modal.querySelector('[data-query="empty"]').hidden = results.length > 0;
    modal.querySelector('[data-query="results"]').innerHTML = results.map(feature =>
      `<li><button type="button" data-result="${feature.id}">
        ${feature.name ?? feature.title}<small>${feature.category} · ${feature.belong}</small>
      </button></li>`).join('');
  }

  function setWorldStage(stage) {
    if (stage === worldStage || !worldStages.some(item => item.id === stage)) return;
    navTargetController.clearActiveNavTarget();
    worldStage = stage;
    selection = null;
    hovered = null;
    renderCard();
    syncThematicUi();
    runQuery();
    draw();
  }

  function setThematicMode(on) {
    if (thematicMode !== Boolean(on)) {
      selection = hovered = null;
      renderCard();
    }
    thematicMode = Boolean(on);
    layers.thematic = thematicMode;
    modal.querySelector('[data-layer="thematic"]').checked = thematicMode;
    syncThematicUi();
    runQuery();
    draw();
  }

  stageSelect.addEventListener('change', () => setWorldStage(stageSelect.value));
  modal.querySelectorAll('input[data-query]').forEach(input => {
    input.addEventListener('input', runQuery);
  });
  modal.querySelectorAll('select[data-query]').forEach(select => {
    select.addEventListener('change', runQuery);
  });
  syncThematicUi();
  runQuery();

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
    const scene=getScene();
    const mismatch=worldStage!==(scene?.campaignStage??'W4');
    card.querySelector('#gm-card-note').textContent = selection.note ?? '';
    card.querySelector('[data-gm="crane"]').hidden=selection.id!=='plum' || mismatch || !!scene?.loading || scene?.state==='playing';
    const recordButton = card.querySelector('[data-gm="record"]');
    const label = selection.id.startsWith('SURVEY-') ? '现场测深'
      : selection.id.startsWith('FOLK-') ? (scene?.campaignStage==='W3'?'回访故人':'前往访谈')
      : selection.id.startsWith('gap-bridge-') ? '核验此桥留口' : '';
    recordButton.hidden = !label || (selection.id.startsWith('FOLK-') && !scene?.campaignStage);
    recordButton.textContent = label;
    card.querySelector('#gm-feedback').textContent = '';
    if (compact.matches) queryPanel.open = false;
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

  function focusFeature(id) {
    const feature=campaignFeatures().find(item=>item.id===id);
    if (!feature?.pos?.every(Number.isFinite)) return;
    [view.cx,view.cz]=worldPoint(feature.id,feature.pos);
    view.zoom=Math.max(view.zoom,4.5);
    clampCenter();
    selection=featureCard(feature);
    renderCard();
    draw();
  }

  function open() {
    if (isOpen) return;
    isOpen = true;
    setWorldStage(getScene()?.campaignStage??'W4');
    syncThematicUi();
    runQuery();
    modal.hidden = false;
    theater.dataset.gamemap = 'true';
    onOpenChange?.(true);
    requestAnimationFrame(() => draw());
  }

  function close() {
    if (!isOpen) return;
    const routeTarget = navActivationPending ? navTargetController.getActiveNavTarget() : null;
    navActivationPending = false;
    isOpen = false;
    selection = null;
    hovered = null;
    renderCard();
    modal.hidden = true;
    theater.dataset.gamemap = 'false';
    onOpenChange?.(false);
    if (routeTarget) onFlyPoint?.(routeTarget.pos[0], routeTarget.pos[1], routeTarget.name, true,routeTarget.id);
  }

  function toggle() {
    if (isOpen) close();
    else open();
  }

  // Event bindings
  modal.addEventListener('click', event => {
    const resultButton = event.target.closest('[data-result]');
    if (resultButton) {
      focusFeature(resultButton.dataset.result);
      return;
    }
    const btn = event.target.closest('[data-gm]');
    if (!btn) return;
    const action = btn.dataset.gm;
    if (action==='preview' && canPreviewStage?.()) {
      navTargetController.clearActiveNavTarget();
      close();
      onPreviewStage?.(worldStage);
    } else if (action==='crane' && selection?.id==='plum') {
      navTargetController.clearActiveNavTarget();
      close();
      onMeetLin?.();
    } else if (action==='record' && selection?.id.startsWith('FOLK-') && getScene()?.campaignStage) {
      const id=selection.id;
      navTargetController.clearActiveNavTarget();
      close();
      onVisitFolk(id);
    } else if (action === 'record' && selection) {
      const result = onRecordCampaignFeature?.(selection);
      const feedback = card.querySelector('#gm-feedback');
      if (result?.ok === true) {
        const feature = campaignFeatures().find(item => item.id === selection.id);
        if (feature) selection = featureCard(feature);
        renderCard();
        runQuery();
        draw();
      }
      feedback.dataset.error = String(result?.ok !== true);
      feedback.textContent = result?.message ?? '调查未能保存，请重试。';
    } else if (action === 'toggle-thematic') setThematicMode(!thematicMode);
    else if (action === 'query') runQuery();
    else if (action === 'query-reset') {
      modal.querySelector('[data-query="category"]').value = '全部';
      modal.querySelector('[data-query="belong"]').value = '全部';
      modal.querySelector('[data-query="keyword"]').value = '';
      runQuery();
    }
    else if (action === 'close') close();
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
      getScene()?.endWalking?.();
      navTargetController.clearActiveNavTarget();
      close();
      if (getScene()?.campaignStage) onFlyPoint?.(target.x, target.z, target.title, routeOnly,target.id);
      else if (target.kind === 'sight') onSelectSite?.(target.id, !routeOnly);
      else if (target.kind === 'person') onSelectChapter?.(target.id, !routeOnly);
      else onFlyPoint?.(target.x, target.z, target.title, routeOnly,target.id);
    }
  });

  modal.querySelectorAll('[data-layer]').forEach(input => {
    input.addEventListener('change', () => {
      layers[input.dataset.layer] = input.checked;
      if (input.dataset.layer === 'thematic') return setThematicMode(input.checked);
      syncThematicUi();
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

  canvas.addEventListener('contextmenu', event => {
    const rect = canvas.getBoundingClientRect();
    const sx = (event.clientX - rect.left) * (canvas.width / rect.width);
    const sy = (event.clientY - rect.top) * (canvas.height / rect.height);
    navTargetController.handleContextMenu(event, hitTargets, sx, sy);
  });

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
      ? `西湖水面`
      : `高程 ${Math.max(0, ele)} 米`;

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
    } else if (selection && !card.hidden) {
      selection = null;
      renderCard();
      draw();
      return;
    } else {
      const [wx, wz] = screenToWorld(sx, sy);
      const fn = getElevationFn();
      const water = modernBankDistance(wx, wz) <= 0;
      const ele = fn ? Math.round(fn(wx, wz) * metersPerUnit) : 0;
      selection = {
        kind: 'point',
        id: `pt-${wx.toFixed(1)}-${wz.toFixed(1)}`,
        title: water ? '西湖湖面' : '湖畔',
        kicker: water ? '西湖水域' : `地面高程 ${Math.max(0, ele)} 米`,
        note: '',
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
    guideTo(id) {
      open();
      focusFeature(id);
    },
    close,
    toggle,
    isOpen: () => isOpen,
    setWorldStage,
    setThematicMode,
    getActiveNavTarget: navTargetController.getActiveNavTarget,
    setActiveNavTarget: navTargetController.setActiveNavTarget,
    clearActiveNavTarget: navTargetController.clearActiveNavTarget,
    refresh() {
      draw();
    },
  };
}
