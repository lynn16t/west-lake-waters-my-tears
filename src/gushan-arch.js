import * as T from 'three';
import { replaceShell } from './model-assets.js';
import { architectureMaterial } from './architecture-materials.js';
import { auditBuilding, batchMasonry, box, entranceSteps, link, mesh, pigment, shorePlaque, stoneFooting } from './scenery.js';
import { meters } from './world.js';

const TAU = Math.PI * 2;

/**
 * Jiangnan classical architecture palette derived from Yingzao Fayuan (《营造法原》)
 * and West Lake Gushan Island heritage surveys (粉墙黛瓦 · 栗壳木构 · 青石台基).
 */
export function createGushanPalette(base) {
  return {
    ...base,
    darkTile: architectureMaterial(0x3f474f, 'roof-tile', { side: T.DoubleSide }),
    ridge: pigment(0x51595f),
    whiteRidge: pigment(0xd8d4c8),
    plaster: architectureMaterial(0xede8dc, 'plaster'),
    chestnut: architectureMaterial(0x4c3123, 'wood-timber'),
    vermilion: architectureMaterial(0x8c352a, 'wood-timber'),
    granite: architectureMaterial(0x8e938e, 'stone-masonry'),
    bluestone: architectureMaterial(0x7c8284, 'stone-masonry'),
    marble: architectureMaterial(0xb2b1a6, 'rock', { map: null, roughness: 0.82, normalScale: new T.Vector2(.34,.34) }),
    gold: pigment(0xc9a452, { roughness: 0.42, metalness: 0.45 }),
    lattice: pigment(0x35251c, { roughness: 0.68 }),
    glass: pigment(0x425256, { roughness: 0.32, metalness: 0.15 }),
    lantern: new T.MeshStandardMaterial({
      color: 0xc8372d,
      emissive: 0x8f2419,
      emissiveIntensity: 0.45,
      roughness: 0.55,
    }),
  };
}

export function placeGushanRoot(parent, pos, elevation, angle = 0, name = '孤山建筑', minY = 0.75) {
  const root = new T.Group();
  root.userData.structure = name;
  root.position.set(pos[0], Math.max(meters(minY), elevation(pos[0], pos[1])), pos[1]);
  root.rotation.y = angle;
  root.scale.setScalar(meters(1));
  parent.add(root);
  return root;
}

/**
 * Parametric Jiangnan concave curved roof (举折 / 提栈 y(u) = H*(1-u)^p) with
 * upturned flying corners (嫩戗发戗) for hip-and-gable (歇山), gable (硬山), or spire (攒尖) roofs.
 */
export function jiangnanRoof(parent, mat, ridgeMat, {
  width,
  depth,
  y,
  rise,
  overhang = 0.95,
  type = 'xieshan', // 'xieshan' | 'yingshan' | 'spire'
  corners = 4,
  upturn = 0.24,
  whiteTrim = null,
}) {
  const group = new T.Group();
  group.position.y = y;
  parent.add(group);

  if (type === 'spire') {
    const rOuter = Math.max(width, depth) * 0.5 + overhang;
    const rings = 9;
    const segs = corners;
    const pos = [], idx = [], uvs = [];
    for (let ring = 0; ring <= rings; ring++) {
      const u = ring / rings; // 0 at apex, 1 at eave
      const r = Math.max(0.03, rOuter * u);
      const baseH = rise * Math.pow(1 - u, 1.62);
      const lift = rise * upturn * Math.pow(Math.max(0, (u - 0.58) / 0.42), 1.8);
      for (let s = 0; s <= segs; s++) {
        const a = (s % segs) * TAU / segs + Math.PI / segs;
        pos.push(Math.cos(a) * r, baseH + lift, Math.sin(a) * r);
        uvs.push(s * 2, u * 3);
        if (ring < rings && s < segs) {
          const a0 = ring * (segs + 1) + s;
          const b0 = a0 + segs + 1;
          idx.push(a0, b0, a0 + 1, a0 + 1, b0, b0 + 1);
        }
      }
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    mesh(group, geo, mat);
    // Hip ridges along corners + finial
    for (let s = 0; s < segs; s++) {
      const a = s * TAU / segs + Math.PI / segs;
      const tipR = rOuter * 1.03;
      const tipY = rise * upturn * 1.04;
      link(group, ridgeMat, [0, rise, 0], [Math.cos(a) * tipR, tipY, Math.sin(a) * tipR], 0.06, 0.045, 5);
    }
    mesh(group, new T.CylinderGeometry(0.07, 0.14, 0.16, 8), ridgeMat, 0, rise + 0.08, 0);
    mesh(group, new T.SphereGeometry(0.11, 8, 6), ridgeMat, 0, rise + 0.22, 0);
    mesh(group, new T.ConeGeometry(0.055, 0.22, 8), ridgeMat, 0, rise + 0.40, 0);
    return group;
  }

  // Rectangular grid roof (xieshan or yingshan) with analytical Jiangnan curvature + corner upturn
  const halfW = width * 0.5 + overhang;
  const halfD = depth * 0.5 + overhang;
  const ridgeHalf = type === 'yingshan'
    ? halfW * 0.99
    : Math.max(0.4, halfW - halfD * 0.62);
  const nx = 14, nz = 10;
  const pos = [], idx = [], uvs = [];
  for (let iz = 0; iz <= nz; iz++) {
    const tz = (iz / nz) * 2 - 1; // -1..1
    const absZ = Math.abs(tz);
    for (let ix = 0; ix <= nx; ix++) {
      const tx = (ix / nx) * 2 - 1; // -1..1
      const x = tx * halfW;
      const z = tz * halfD;
      const dxRidge = Math.max(0, Math.abs(x) - ridgeHalf);
      const uX = type === 'yingshan' ? 0 : dxRidge / Math.max(0.01, halfW - ridgeHalf);
      const u = Math.min(1, Math.max(absZ, uX));
      let py = rise * Math.pow(1 - u, 1.52);
      const cX = Math.max(0, (Math.abs(tx) - 0.62) / 0.38);
      const cZ = Math.max(0, (absZ - 0.62) / 0.38);
      const corner = cX * cZ;
      py += rise * upturn * Math.pow(corner, 1.7);
      const flare = 1 + 0.045 * corner;
      pos.push(x * flare, py, z * flare);
      uvs.push((x + halfW) * 0.75, (z + halfD) * 0.75);
      if (iz < nz && ix < nx) {
        const a = iz * (nx + 1) + ix;
        const b = a + (nx + 1);
        idx.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  mesh(group, geo, mat);

  // Main ridge (正脊) + upturned ridge ends (吻兽 / 清水脊翘尾)
  box(group, ridgeMat, 0, rise + 0.08, 0, ridgeHalf * 2 + 0.25, 0.20, 0.18);
  if (whiteTrim) box(group, whiteTrim, 0, rise + 0.02, 0, ridgeHalf * 2 + 0.12, 0.06, 0.22);
  for (const s of [-1, 1]) {
    box(group, ridgeMat, s * (ridgeHalf + 0.08), rise + 0.22, 0, 0.22, 0.28, 0.20);
  }
  // Gable triangles (山花) for yingshan / xieshan
  if (type === 'yingshan' || type === 'xieshan') {
    const gx = type === 'yingshan' ? width * 0.5 : Math.min(width * 0.46, ridgeHalf + 0.15);
    const gableH = type === 'yingshan' ? rise * 0.96 : rise * 0.52;
    const gableY = type === 'yingshan' ? 0 : rise * 0.45;
    const gableW = type === 'yingshan' ? depth * 0.96 : depth * 0.56;
    const gShape = new T.Shape();
    gShape.moveTo(-gableW / 2, 0);
    gShape.lineTo(gableW / 2, 0);
    gShape.lineTo(0, gableH);
    gShape.closePath();
    const gGeo = new T.ExtrudeGeometry(gShape, { depth: 0.24, bevelEnabled: false });
    gGeo.rotateY(Math.PI / 2).translate(-0.12, 0, 0);
    for (const s of [-1, 1]) {
      const m = mesh(group, gGeo, whiteTrim ?? ridgeMat, s * gx, gableY, 0);
      if (s === 1) m.rotation.y = Math.PI;
    }
  }
  // Trace the actual triangulated roof, including its curvature and corner flare.
  // A straight ridge from the peak to the eave floats above the concave tiles.
  function ridgePoint(sx,sz,t) {
    const x=T.MathUtils.lerp(ridgeHalf,halfW,t);
    const u=(1+sx*x/halfW)*nx/2, v=(1+sz*t)*nz/2;
    const i=Math.min(nx-1,Math.floor(u)), j=Math.min(nz-1,Math.floor(v));
    const a=j*(nx+1)+i,b=a+nx+1,fx=u-i,fz=v-j;
    return [0,1,2].map(k=>{
      const at=n=>pos[3*n+k];
      const coord=fx+fz<=1 ? at(a)*(1-fx-fz)+at(a+1)*fx+at(b)*fz
        : at(b+1)*(fx+fz-1)+at(a+1)*(1-fz)+at(b)*(1-fx);
      return k===1 ? coord+.032 : coord;
    });
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    let prev=ridgePoint(sx,sz,0);
    for(let i=1;i<=nz;i++){
      const next=ridgePoint(sx,sz,i/nz);
      link(group,ridgeMat,prev,next,.068,.068,6);
      prev=next;
    }
  }
  return group;
}

/**
 * Waterside gooseneck bench (美人靠) along a bay span on local Z edge.
 */
export function meirenkao(parent, timberMat, x0, x1, z, y, outwardSign = 1) {
  const len = Math.abs(x1 - x0);
  const cx = (x0 + x1) * 0.5;
  // Seat board
  box(parent, timberMat, cx, y + 0.46, z + outwardSign * 0.14, len, 0.06, 0.40);
  // Slanted gooseneck backrest rail
  box(parent, timberMat, cx, y + 0.90, z + outwardSign * 0.40, len, 0.065, 0.075);
  const ribs = Math.max(3, Math.round(len / 0.22));
  for (let i = 0; i <= ribs; i++) {
    const rx = x0 + (x1 - x0) * (i / ribs);
    link(parent, timberMat, [rx, y + 0.46, z + outwardSign * 0.30], [rx, y + 0.90, z + outwardSign * 0.40], 0.022, 0.022, 4);
  }
}

/**
 * Multi-story Jiangnan classical building (楼外楼 / 柏堂 / 竹阁 / 四照阁 / 浙博馆 / 西湖美术馆).
 */
export function buildJiangnanHall(parent, palette, elevation, {
  name,
  pos,
  angle = 0,
  width,
  depth,
  stories = 1,
  floorH = 3.3,
  plinthH = 0.55,
  bays = Math.max(3, Math.round(width / 3.4)),
  roofType = 'xieshan',
  doubleRoof = false,
  colonnade = true,
  balcony = false,
  lanterns = false,
  plaque = null,
  windowsAllSides = false,
  horseHeadGables = false,
  minY = 0.75,
}) {
  const root = placeGushanRoot(parent, pos, elevation, angle, name, minY);
  const shellStart = root.children.length;

  // Bluestone plinth + ground footing + front stairs
  stoneFooting(root, palette.granite, elevation, { width: width + 1.2, depth: depth + 1.2, top: plinthH - 0.08 });
  box(root, palette.stoneLight, 0, plinthH - 0.04, 0, width + 1.35, 0.08, depth + 1.35).userData.footing = true;
  entranceSteps(root, palette.stoneLight, elevation, {
    edge: depth / 2 + .675, width: Math.min(4.6, width * .28), top: plinthH,
  });

  const hallStart = root.children.length;
  const colDia = Math.max(0.24, Math.min(0.34, floorH * 0.095));
  const baySpan = width / bays;

  for (let st = 0; st < stories; st++) {
    const baseY = plinthH + st * floorH;
    const isTop = st === stories - 1;
    const inset = st > 0 && doubleRoof ? 0.65 : 0;
    const sw = width - inset * 2;
    const sd = depth - inset * 2;
    const sh = st === 0 ? floorH : floorH * 0.88;
    const wallW = sw - (colonnade && st === 0 ? 1.4 : 0.4);
    const wallD = sd - (colonnade && st === 0 ? 1.6 : 0.4);

    // Core plaster body (粉墙)
    box(root, palette.plaster, 0, baseY + sh * 0.5, colonnade && st === 0 ? -0.35 : 0, wallW, sh, wallD);

    // Timber stringcourse / lintel (额枋)
    box(root, palette.chestnut, 0, baseY + sh - 0.18, sd * 0.5, sw + 0.16, 0.26, 0.24);
    box(root, palette.chestnut, 0, baseY + sh - 0.18, -sd * 0.5, sw + 0.16, 0.26, 0.24);

    // Front colonnade & lattice bays (格扇 / 落地长窗)
    const frontZ = sd * 0.5;
    const colCount = bays;
    for (let i = 0; i <= colCount; i++) {
      const cx = -sw * 0.5 + (i / colCount) * sw;
      // Tapered column (收分) + stone drum base (柱础)
      mesh(root, new T.CylinderGeometry(colDia * 0.46, colDia * 0.50, sh, 8), palette.chestnut, cx, baseY + sh * 0.5, frontZ);
      mesh(root, new T.CylinderGeometry(colDia * 0.72, colDia * 0.78, 0.16, 8), palette.stoneLight, cx, baseY + 0.08, frontZ);
      if (windowsAllSides) {
        mesh(root, new T.CylinderGeometry(colDia * 0.46, colDia * 0.50, sh, 8), palette.chestnut, cx, baseY + sh * 0.5, -frontZ);
      }
      if (i < colCount) {
        const bx = cx + sw / colCount * 0.5;
        const bw = sw / colCount - colDia * 1.1;
        // Queti scroll brackets (雀替)
        box(root, palette.chestnut, cx + colDia * 0.7, baseY + sh - 0.40, frontZ, 0.38, 0.22, 0.12);
        box(root, palette.chestnut, cx + sw / colCount - colDia * 0.7, baseY + sh - 0.40, frontZ, 0.38, 0.22, 0.12);
        // Glazed lattice window / door panel
        const paneZ = colonnade && st === 0 ? frontZ - 0.85 : frontZ - 0.08;
        box(root, palette.glass, bx, baseY + sh * 0.52, paneZ, bw * 0.88, sh * 0.68, 0.08);
        box(root, palette.lattice, bx, baseY + sh * 0.52, paneZ + 0.05, bw * 0.88, 0.07, 0.06);
        box(root, palette.lattice, bx, baseY + sh * 0.74, paneZ + 0.05, bw * 0.88, 0.06, 0.06);
        // Optional hanging red palace lanterns under front eaves
        if (lanterns && st === 0 && i % 2 === 0) {
          mesh(root, new T.SphereGeometry(0.20, 8, 6).scale(0.85, 1.15, 0.85), palette.lantern, bx, baseY + sh - 0.58, frontZ + 0.35);
        }
        // Optional upper viewing balcony railing / 美人靠
        if (balcony && st > 0) {
          meirenkao(root, palette.chestnut, cx + 0.18, cx + sw / colCount - 0.18, frontZ + 0.25, baseY, 1);
        }
      }
    }
    if (balcony && st > 0) {
      box(root, palette.chestnut, 0, baseY - 0.06, frontZ + 0.32, sw + 0.5, 0.16, 0.95);
    }
    if (windowsAllSides) {
      for (const sz of [-1, 1]) {
        if (sz === 1) continue;
        box(root, palette.glass, 0, baseY + sh * 0.54, -frontZ + 0.06, sw * 0.82, sh * 0.58, 0.08);
      }
      for (const sx of [-1, 1]) {
        box(root, palette.glass, sx * (sw * 0.5 - 0.06), baseY + sh * 0.54, 0, 0.08, sh * 0.58, sd * 0.78);
      }
    }
    // Waist eave (腰檐) between stories
    if (!isTop && (doubleRoof || stories >= 2)) {
      jiangnanRoof(root, palette.darkTile, palette.ridge, {
        width: sw,
        depth: sd,
        y: baseY + sh - 0.12,
        rise: 0.95,
        overhang: 0.95,
        type: 'xieshan',
        upturn: 0.16,
      });
    }
    // Optional stepped Jiangnan horse-head gable walls (马头墙) for museum/garden wings
    if (horseHeadGables && isTop) {
      for (const sx of [-1, 1]) {
        box(root, palette.plaster, sx * (sw * 0.5 + 0.12), baseY + sh * 0.65, 0, 0.34, sh * 1.15, sd + 0.45);
        box(root, palette.darkTile, sx * (sw * 0.5 + 0.12), baseY + sh * 1.24, 0, 0.54, 0.14, sd + 0.65);
        box(root, palette.plaster, sx * (sw * 0.5 + 0.12), baseY + sh * 1.18, 0, 0.34, 0.95, sd * 0.62);
        box(root, palette.darkTile, sx * (sw * 0.5 + 0.12), baseY + sh * 1.68, 0, 0.54, 0.14, sd * 0.72);
      }
    }
  }

  const topY = plinthH + (stories === 1 ? floorH : floorH + (stories - 1) * floorH * 0.88);
  const topInset = stories > 1 && doubleRoof ? 0.65 : 0;
  const roofStart = root.children.length;
  const roofRise = Math.min(3.4, Math.max(1.55, (depth - topInset * 2) * 0.25));
  jiangnanRoof(root, palette.darkTile, palette.ridge, {
    width: width - topInset * 2,
    depth: depth - topInset * 2,
    y: topY - 0.10,
    rise: roofRise,
    overhang: 1.05,
    type: roofType,
    upturn: roofType === 'yingshan' ? 0.14 : 0.24,
    whiteTrim: palette.whiteRidge,
  });

  if (plaque) {
    shorePlaque(root, plaque, plinthH + floorH - 0.48, depth * 0.5 + 0.26, Math.min(3.8, width * 0.26));
  }

  auditBuilding(root, name, plinthH, width * 0.5 + 0.9, depth * 0.5 + 0.9,
    root.children.slice(roofStart), root.children.slice(shellStart, roofStart));
  if (name.startsWith('浙博') || name==='楼外楼 · 主楼') {
    const museum=name.startsWith('浙博');
    const [w,d,h]=museum ? [26,11.6,3.3] : [28,12.2,3.45];
    replaceShell(root,hallStart,museum?'hall_museum':'hall_louwailou',[0,plinthH,0],
      [width/w,floorH/h,depth/d],model=>shorePlaque(model,plaque,h-.56,d/2+.878,3.07));
  }
  batchMasonry(root);
  return root;
}

/**
 * 4-Pillar 3-Bay 3-Roof Stone Memorial Archway (四柱三间三楼庑殿牌坊, e.g. 光华复旦牌坊).
 */
export function buildStoneArchway(parent, palette, elevation, {
  name = '光华复旦牌坊',
  pos,
  angle = 0,
  width = 11.9,
  height = 7.2,
  plaque = '光华复旦',
}) {
  const root = placeGushanRoot(parent, pos, elevation, angle, name, 0.85);
  const shellStart = root.children.length;
  const centerBay = width * 0.36;
  const sideBay = width * 0.27;
  const xs = [-(centerBay * 0.5 + sideBay), -centerBay * 0.5, centerBay * 0.5, centerBay * 0.5 + sideBay];
  const centerH = height * 0.66;
  const sideH = height * 0.54;

  // Keep the passage at paving height. Only the posts sit on raised bases.
  for (const x of xs) stoneFooting(root, palette.granite, elevation, { x, width: .86, depth: 1.64, top: .20 });
  for (const [i, px] of xs.entries()) {
    const inner = i === 1 || i === 2;
    const h = inner ? centerH : sideH;
    // Pillar + drum clamp-stones (夹杆石)
    box(root, palette.stoneLight, px, 0.22 + h * 0.5, 0, 0.44, h, 0.44);
    box(root, palette.granite, px, 0.62, 0, 0.62, 0.80, 1.35);
    box(root, palette.stoneLight, px, 0.26, 0, 0.82, 0.16, 1.62);
  }
  // Lintels (额枋) & plaque box (字牌)
  box(root, palette.stoneLight, 0, centerH * 0.78, 0, centerBay + 0.4, 0.44, 0.46);
  box(root, palette.stoneLight, 0, centerH * 0.96, 0, centerBay + 0.5, 0.34, 0.48);
  box(root, palette.chestnut, 0, centerH * 0.87, 0, centerBay * 0.58, 0.64, 0.36);
  for (const s of [-1, 1]) {
    const sx = s * (centerBay * 0.5 + sideBay * 0.5);
    box(root, palette.stoneLight, sx, sideH * 0.82, 0, sideBay + 0.3, 0.38, 0.42);
    box(root, palette.stoneLight, sx, sideH * 0.96, 0, sideBay + 0.35, 0.26, 0.44);
  }

  const roofStart = root.children.length;
  // Center elevated roof + 2 flanking roofs (三楼)
  jiangnanRoof(root, palette.darkTile, palette.ridge, {
    width: centerBay + 0.9, depth: 1.55, y: centerH + 0.08, rise: height - centerH - 0.35, overhang: 0.42, type: 'xieshan', upturn: 0.26,
  });
  for (const s of [-1, 1]) {
    const sx = s * (centerBay * 0.5 + sideBay * 0.5);
    const wing = jiangnanRoof(root, palette.darkTile, palette.ridge, {
      width: sideBay + 0.65, depth: 1.35, y: sideH + 0.05, rise: 1.15, overhang: 0.34, type: 'xieshan', upturn: 0.24,
    });
    wing.position.x = sx;
  }
  if (plaque) shorePlaque(root, plaque, centerH * 0.87, 0.24, centerBay * 0.52);

  auditBuilding(root, name, 0.22, width * 0.5 + 0.5, 1.35,
    root.children.slice(roofStart), root.children.slice(shellStart, roofStart));
  batchMasonry(root);
  return root;
}

/**
 * 11-Tier Octagonal Dense-Eave Stone Sutra Pagoda (华严经塔, 13.9m).
 */
export function buildOctagonalSutraPagoda(parent, palette, elevation, {
  name = '西泠印社 · 华严经塔',
  pos,
  height = 13.9,
  tiers = 11,
  baseRadius = 1.95,
}) {
  const root = placeGushanRoot(parent, pos, elevation, 0, name, 1.5);
  const shellStart = root.children.length;
  const mat = palette.stoneLight;
  const trim = palette.granite;

  // Octagonal platform + Sumeru pedestal (须弥座)
  stoneFooting(root, trim, elevation, { width: baseRadius * 2.25, top: 0.45, corners: 8 });
  mesh(root, new T.CylinderGeometry(baseRadius * 0.92, baseRadius * 1.02, 0.35, 8), mat, 0, 0.62, 0);
  mesh(root, new T.CylinderGeometry(baseRadius * 0.72, baseRadius * 0.78, 0.72, 8), trim, 0, 1.15, 0);
  mesh(root, new T.CylinderGeometry(baseRadius * 0.88, baseRadius * 0.76, 0.32, 8), mat, 0, 1.66, 0);

  // Tall 1st shaft (首层塔身, ~2.55m)
  const r1 = baseRadius * 0.64;
  let y = 1.82;
  const h1 = height * 0.185;
  mesh(root, new T.CylinderGeometry(r1 * 0.96, r1, h1, 8), mat, 0, y + h1 * 0.5, 0);
  y += h1;

  const roofStart = root.children.length;
  // 11 octagonal dense-eave tiers (密檐)
  const remainH = height * 0.56;
  const tierH = remainH / tiers;
  for (let i = 0; i < tiers; i++) {
    const r = r1 * Math.pow(0.942, i);
    const eaveR = r * 1.36;
    const sh = i === 0 ? 0.01 : tierH * 0.54;
    if (i > 0) {
      mesh(root, new T.CylinderGeometry(r * 0.97, r, sh, 8), trim, 0, y + sh * 0.5, 0);
      y += sh;
    }
    const eh = tierH * 0.46;
    mesh(root, new T.CylinderGeometry(r * 0.92, eaveR, eh, 8), mat, 0, y + eh * 0.5, 0);
    y += eh;
  }

  // Carved stone finial (塔刹: 覆钵 + 相轮 + 宝珠)
  const topR = r1 * Math.pow(0.942, tiers);
  mesh(root, new T.SphereGeometry(topR * 0.85, 8, 6).scale(1, 0.65, 1), mat, 0, y + 0.22, 0);
  mesh(root, new T.ConeGeometry(topR * 0.42, height * 0.11, 8), trim, 0, y + 0.35 + height * 0.055, 0);
  mesh(root, new T.SphereGeometry(0.14, 8, 6), mat, 0, y + 0.42 + height * 0.11, 0);

  auditBuilding(root, name, 0.45, baseRadius + 0.25, baseRadius + 0.25,
    root.children.slice(roofStart), root.children.slice(shellStart, roofStart));
  batchMasonry(root);
  return root;
}

/**
 * Specialized Jiangnan Pavilion (放鹤亭 16柱重檐歇山 / 慕才亭六角攒尖 / 仰贤亭 / 鉴亭).
 */
export function buildJiangnanPavilion(parent, palette, elevation, {
  name,
  pos,
  angle = 0,
  width = 5.4,
  depth = width,
  eaves = 3.2,
  rise = 2.0,
  corners = 4,
  double = false,
  stonePillars = false,
  crimsonTrim = false,
  tombMound = false,
  rearCliffWall = false,
  sideWallArches = false,
  stepWidth,
  terrace = null, // { width, depth, height }
  stele = false,
  plaque = null,
  minY = 0.75,
}) {
  const root = placeGushanRoot(parent, pos, elevation, angle, name, minY);
  const shellStart = root.children.length;
  const pillarMat = stonePillars ? palette.granite : palette.chestnut;
  const trimMat = crimsonTrim ? palette.vermilion : palette.chestnut;
  const plinthTop = terrace ? terrace.height : 0.45;

  if (terrace) {
    stoneFooting(root, palette.granite, elevation, { width: terrace.width, depth: terrace.depth, top: plinthTop - 0.08 });
    const deck = box(root, palette.stoneLight, 0, plinthTop - 0.04, 0, terrace.width + 0.18, 0.08, terrace.depth + 0.18);
    deck.userData.footing = true;
    deck.userData.plantWalkway = true;
    // Carved lakeside stone balustrade along front & sides
    const tw = terrace.width * 0.5 - 0.15, td = terrace.depth * 0.5 - 0.15;
    for (const [ax, az, bx, bz] of [[-tw, td, -1.5, td], [1.5, td, tw, td], [-tw, -td, -tw, td], [tw, -td, tw, td]]) {
      const len = Math.hypot(bx - ax, bz - az);
      const posts = Math.max(2, Math.round(len / 2.2));
      for (let i = 0; i <= posts; i++) {
        const px = T.MathUtils.lerp(ax, bx, i / posts), pz = T.MathUtils.lerp(az, bz, i / posts);
        box(root, palette.stoneLight, px, plinthTop + 0.45, pz, 0.22, 0.90, 0.22);
      }
      link(root, palette.stoneLight, [ax, plinthTop + 0.80, az], [bx, plinthTop + 0.80, bz], 0.08, 0.08, 4);
      link(root, palette.granite, [ax, plinthTop + 0.32, az], [bx, plinthTop + 0.32, bz], 0.06, 0.06, 4);
    }
  } else {
    stoneFooting(root, palette.granite, elevation, { width: width + 1.2, depth: depth + 1.2, top: plinthTop - 0.06, corners });
    const plinth = box(root, palette.stoneLight, 0, plinthTop - 0.03, 0, width + 1.25, 0.06, depth + 1.25);
    plinth.userData.footing = true;
    plinth.userData.plantWalkway = true;
  }
  entranceSteps(root, palette.stoneLight, elevation, {
    edge: terrace ? terrace.depth / 2 + .09 : depth / 2 + .625,
    width: stepWidth ?? Math.min(2.4, width * .48), top: plinthTop,
  });

  const pavilionStart=root.children.length;
  // Columns
  if (corners >= 6) {
    const rad = width * 0.48;
    for (let i = 0; i < corners; i++) {
      const a = i * TAU / corners + Math.PI / corners;
      const px = Math.cos(a) * rad, pz = Math.sin(a) * rad;
      if (stonePillars) box(root, pillarMat, px, plinthTop + eaves * 0.5, pz, 0.30, eaves, 0.30);
      else mesh(root, new T.CylinderGeometry(0.13, 0.15, eaves, 8), pillarMat, px, plinthTop + eaves * 0.5, pz);
      const nextA = ((i + 1) % corners) * TAU / corners + Math.PI / corners;
      link(root, trimMat, [px, plinthTop + eaves - 0.16, pz],
        [Math.cos(nextA) * rad, plinthTop + eaves - 0.16, Math.sin(nextA) * rad], 0.12, 0.12, 4);
    }
  } else {
    const xs = double ? [-width * 0.46, -width * 0.18, width * 0.18, width * 0.46] : [-width * 0.46, width * 0.46];
    const zs = double ? [-depth * 0.46, -depth * 0.18, depth * 0.18, depth * 0.46] : [-depth * 0.46, depth * 0.46];
    for (const px of xs) for (const pz of zs) {
      const outer = Math.abs(px) > width * 0.3 || Math.abs(pz) > depth * 0.3;
      const inner = Math.abs(px) < width * 0.25 && Math.abs(pz) < depth * 0.25;
      if (double && !outer && !inner) continue;
      const h = inner ? eaves * 1.48 : eaves;
      if (stonePillars) box(root, pillarMat, px, plinthTop + h * 0.5, pz, 0.28, h, 0.28);
      else mesh(root, new T.CylinderGeometry(0.13, 0.15, h, 8), pillarMat, px, plinthTop + h * 0.5, pz);
    }
    for (const sz of [-1, 1]) box(root, trimMat, 0, plinthTop + eaves - 0.16, sz * depth * 0.46, width, 0.22, 0.20);
    for (const sx of [-1, 1]) box(root, trimMat, sx * width * 0.46, plinthTop + eaves - 0.16, 0, 0.20, 0.22, depth);
  }

  if (tombMound) {
    // Circular stone burial mound (苏小小墓) centered under Mucai Pavilion
    mesh(root, new T.CylinderGeometry(1.30, 1.38, 0.85, 18), palette.granite, 0, plinthTop + 0.42, 0);
    mesh(root, new T.SphereGeometry(1.26, 18, 10, 0, TAU, 0, Math.PI * 0.5), palette.stoneLight, 0, plinthTop + 0.82, 0);
    box(root, palette.granite, 0, plinthTop + 1.0, 1.32, 0.62, 1.35, 0.16);
  }
  if (stele) {
    box(root, palette.granite, 0, plinthTop + 0.35, 0, 1.55, 0.70, 0.68);
    box(root, palette.stoneLight, 0, plinthTop + 1.75, 0, 1.15, 2.25, 0.28);
  }
  if (rearCliffWall) {
    box(root, palette.granite, 0, plinthTop + eaves * 0.48, -depth * 0.48, width * 0.98, eaves * 0.94, 0.38);
  }
  if (sideWallArches) {
    for (const sx of [-1, 1]) {
      box(root, palette.plaster, sx * width * 0.46, plinthTop + eaves * 0.48, -depth * 0.28, 0.26, eaves * 0.94, depth * 0.36);
      box(root, palette.plaster, sx * width * 0.46, plinthTop + eaves * 0.48, depth * 0.28, 0.26, eaves * 0.94, depth * 0.36);
      box(root, palette.plaster, sx * width * 0.46, plinthTop + eaves * 0.84, 0, 0.26, eaves * 0.28, depth * 0.36);
    }
    box(root, palette.plaster, 0, plinthTop + eaves * 0.48, -depth * 0.46, width * 0.92, eaves * 0.94, 0.26);
  }

  const roofStart = root.children.length;
  if (double) {
    jiangnanRoof(root, palette.darkTile, palette.ridge, {
      width, depth, y: plinthTop + eaves - 0.12, rise: rise * 0.58, overhang: 0.95, type: 'xieshan', upturn: 0.26,
    });
    box(root, palette.plaster, 0, plinthTop + eaves * 1.28, 0, width * 0.58, eaves * 0.42, depth * 0.58);
    jiangnanRoof(root, palette.darkTile, palette.ridge, {
      width: width * 0.64, depth: depth * 0.64, y: plinthTop + eaves * 1.44, rise: rise * 0.85, overhang: 0.85, type: 'xieshan', upturn: 0.30, whiteTrim: palette.whiteRidge,
    });
  } else {
    jiangnanRoof(root, palette.darkTile, palette.ridge, {
      width, depth, y: plinthTop + eaves - 0.10, rise, overhang: 0.82,
      type: corners >= 6 ? 'spire' : 'xieshan', corners, upturn: 0.28, whiteTrim: palette.whiteRidge,
    });
  }
  if (plaque) shorePlaque(root, plaque, plinthTop + eaves - 0.36, depth * 0.46 + 0.18, Math.min(2.6, width * 0.45));

  const rx = Math.max(width * 0.5 + 0.85, (terrace?.width ?? 0) * 0.5);
  const rz = Math.max(depth * 0.5 + 0.85, (terrace?.depth ?? 0) * 0.5);
  auditBuilding(root, name, plinthTop, rx, rz,
    root.children.slice(roofStart), root.children.slice(shellStart, roofStart));
  if (name==='放鹤亭' || name==='西湖天下景亭') {
    replaceShell(root,pavilionStart,name==='放鹤亭'?'pavilion_fanghe':'pavilion_tianxiajing',
      [0,plinthTop,0],undefined,model=>shorePlaque(model,plaque,eaves-.53,width*.44+.35,2.31));
  }
  batchMasonry(root);
  return root;
}
