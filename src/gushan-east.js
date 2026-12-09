import * as T from 'three';
import {
  buildJiangnanHall,
  buildJiangnanPavilion,
  buildStoneArchway,
  createGushanPalette,
  placeGushanRoot,
} from './gushan-arch.js';
import { batchMasonry, box, link, mesh, shorePlaque, stoneFooting } from './scenery.js';
import { meters, metersPerUnit } from './world.js';

const pad = (id, center, width, depth, height, transition, angle = 0) => ({
  id,
  center,
  width,
  depth,
  height,
  transition,
  angle,
});

/**
 * Flat grading pads for Central, Eastern & Northern Gushan Island.
 * Every pad keeps 5 <= transition <= 12 and stays clear of Wenlan Pavilion,
 * Pinghu Qiuyue, and all neighboring pad centers.
 */
export const gushanEastPads = [
  pad('zhongshan-arch-pad', [-11.02, -18.88], 18, 14, 1.95, 5, 0.15),
  pad('tianxiajing-pad', [-11.02, -21.75], 12, 12, 11.4, 6, 0.15),
  pad('zhebo-west-pad', [-7.82, -19.98], 36, 22, 3.2, 7, 0.24),
  pad('zhebo-main-pad', [-7.22, -21.28], 36, 24, 5.2, 7, 0.24),
  pad('zhebo-east-pad', [-6.05, -20.68], 28, 20, 3.0, 7, 0.55),
  pad('xihu-art-pad', [-4.75, -22.65], 42, 26, 3.6, 8, 0.76),
  pad('baijuyi-pad', [-5.25, -24.75], 24, 18, 3.4, 6, 0.72),
  pad('fanghe-pad', [-6.25, -28.08], 20, 16, 1.45, 6, Math.PI),
  pad('linshe-pad', [-6.95, -27.45], 20, 16, 2.8, 6, Math.PI),
  pad('jingyi-pad', [-8.25, -25.95], 20, 15, 10.5, 6, 0.10),
  pad('sizhao-pad', [-9.25, -24.45], 12, 12, 20.5, 7, 0),
];

/**
 * Pair of carved white-marble guardian lions on Sumeru pedestals flanking the
 * Zhongshan Park south entrance (中山公园正门石狮).
 */
function buildZhongshanLions(parent, palette, elevation) {
  const root = placeGushanRoot(parent, [-11.02, -19.35], elevation, 0.15, '中山公园 · 正门石狮', 1.2);
  for (const side of [-1, 1]) {
    const sx = side * 3.85;
    // Bluestone footing + multi-tier carved granite & marble Sumeru pedestal (须弥座)
    stoneFooting(root, palette.granite, elevation, { x: sx, width: 1.78, depth: 2.18, top: 0.24 });
    box(root, palette.stoneLight, sx, 0.36, 0, 1.62, 0.24, 2.02);
    box(root, palette.granite, sx, 0.70, 0, 1.32, 0.46, 1.70);
    box(root, palette.marble, sx, 1.02, 0, 1.50, 0.18, 1.88);
    box(root, palette.marble, sx, 1.15, 0, 1.34, 0.10, 1.72);

    // Seated white-marble guardian lion facing +Z (south toward West Lake)
    const lion = new T.Group();
    lion.position.set(sx, 1.20, 0);
    root.add(lion);
    // Haunches & torso
    mesh(lion, new T.SphereGeometry(0.46, 10, 8).scale(0.95, 0.85, 1.22), palette.marble, 0, 0.42, -0.26);
    mesh(lion, new T.SphereGeometry(0.48, 10, 8).scale(0.96, 1.08, 1.04), palette.marble, 0, 0.78, 0.10);
    // Upright forelegs & paws
    for (const fx of [-0.24, 0.24]) {
      mesh(lion, new T.CylinderGeometry(0.11, 0.13, 0.72, 8), palette.marble, fx, 0.38, 0.36);
      mesh(lion, new T.SphereGeometry(0.14, 8, 6).scale(1.0, 0.65, 1.25), palette.marble, fx, 0.09, 0.42);
    }
    // Carved head, mane ruff & snout
    mesh(lion, new T.SphereGeometry(0.36, 10, 8).scale(1.06, 1.02, 0.96), palette.marble, 0, 1.24, 0.24);
    mesh(lion, new T.SphereGeometry(0.28, 10, 8), palette.marble, 0, 1.28, 0.38);
    box(lion, palette.marble, 0, 1.21, 0.56, 0.28, 0.20, 0.20);
    // Curled tail along back
    mesh(lion, new T.CylinderGeometry(0.06, 0.08, 0.48, 6), palette.marble, 0, 0.48, -0.74).rotation.x = 0.45;
    // East lion rests paw on embroidered brocade ball (绣球); west lion guards cub (幼狮)
    if (side > 0) {
      mesh(lion, new T.SphereGeometry(0.18, 10, 8), palette.marble, -0.22, 0.20, 0.56);
    } else {
      mesh(lion, new T.SphereGeometry(0.16, 8, 6).scale(1.0, 0.85, 1.35), palette.marble, 0.22, 0.16, 0.54);
      mesh(lion, new T.SphereGeometry(0.11, 8, 6), palette.marble, 0.22, 0.26, 0.68);
    }
  }
  batchMasonry(root);
  return root;
}

/**
 * Qing Imperial Palace grand stone staircase & granite balustrades ascending
 * Gushan's south slope along the Zhongshan Park axis ([-11.02, -19.45] -> [-11.02, -20.95]).
 * Built strictly clear of Wenlan Pavilion (x >= -10.65); no auditBuilding on open stairs.
 */
function buildZhongshanGrandStairs(parent, palette, elevation) {
  const startZ = -19.46;
  const endZ = -20.94;
  const midZ = (startZ + endZ) * 0.5;
  const axisX = -11.02;
  const root = placeGushanRoot(parent, [axisX, midZ], elevation, 0, '中山公园 · 清行宫大台阶', 1.2);
  const localY = (wz) => (elevation(axisX, wz) - root.position.y) * metersPerUnit;
  const localZ = (wz) => (wz - midZ) * metersPerUnit;

  // Three terraced flights with level stone landings hugging the Gushan south slope
  const flights = [
    [-19.48, -19.84],
    [-19.98, -20.36],
    [-20.50, -20.90],
  ];
  const landings = [
    [-19.84, -19.98],
    [-20.36, -20.50],
    [-20.90, -20.98],
  ];
  const stairW = 6.2;
  const railX = stairW * 0.5 + 0.26;

  for (const [zFrom, zTo] of flights) {
    const z0 = localZ(zFrom); // southern (lower) local z (+Z)
    const z1 = localZ(zTo);   // northern (higher) local z (-Z)
    const y0 = localY(zFrom);
    const y1 = Math.max(y0 + 0.65, localY(zTo));
    const runLen = Math.abs(z0 - z1);
    const rise = y1 - y0;
    const steps = Math.max(6, Math.min(22, Math.round(rise / 0.22)));
    const treadD = runLen / steps;
    const riserH = rise / steps;

    for (let i = 0; i < steps; i++) {
      const sz = T.MathUtils.lerp(z0, z1, (i + 0.5) / steps);
      const sy = y0 + (i + 1) * riserH;
      stoneFooting(root, palette.granite, elevation, { z: sz, width: stairW, depth: treadD + 0.08, top: sy - 0.04 });
      box(root, palette.stoneLight, 0, sy - 0.02, sz, stairW + 0.08, 0.08, treadD + 0.10).userData.footing = true;
    }

    // Central carved imperial stone ramp panel (丹陛御道)
    const slopeAngle = Math.atan2(rise, runLen);
    const rampLen = Math.hypot(runLen, rise);
    const ramp = box(root, palette.marble, 0, (y0 + y1) * 0.5 + 0.06, (z0 + z1) * 0.5, 1.48, 0.14, rampLen);
    ramp.rotation.x = slopeAngle;

    // Flanking low granite balustrades + lotus-finial wangzhu posts (望柱)
    const postCount = Math.max(3, Math.round(runLen / 3.4));
    for (const side of [-1, 1]) {
      const rx = side * railX;
      const curb = box(root, palette.granite, rx, (y0 + y1) * 0.5 + 0.10, (z0 + z1) * 0.5, 0.42, 0.52, rampLen + 0.2);
      curb.rotation.x = slopeAngle;
      link(root, palette.stoneLight, [rx, y0 + 0.88, z0], [rx, y1 + 0.88, z1], 0.095, 0.095, 4);
      link(root, palette.granite, [rx, y0 + 0.46, z0], [rx, y1 + 0.46, z1], 0.065, 0.065, 4);
      for (let p = 0; p <= postCount; p++) {
        const t = p / postCount;
        const pz = T.MathUtils.lerp(z0, z1, t);
        const py = T.MathUtils.lerp(y0, y1, t);
        box(root, palette.stoneLight, rx, py + 0.52, pz, 0.24, 1.04, 0.24);
        mesh(root, new T.SphereGeometry(0.13, 8, 6), palette.marble, rx, py + 1.12, pz);
      }
    }
  }

  for (const [zFrom, zTo] of landings) {
    const z0 = localZ(zFrom);
    const z1 = localZ(zTo);
    const depth = Math.abs(z0 - z1) + 0.25;
    const zMid = (z0 + z1) * 0.5;
    const yMid = Math.max(localY(zFrom), localY(zTo)) + 0.04;
    stoneFooting(root, palette.granite, elevation, { z: zMid, width: stairW + 1.2, depth, top: yMid - 0.04 });
    box(root, palette.stoneLight, 0, yMid - 0.01, zMid, stairW + 1.32, 0.09, depth + 0.12).userData.footing = true;
    for (const side of [-1, 1]) {
      const rx = side * (stairW * 0.5 + 0.46);
      box(root, palette.granite, rx, yMid + 0.36, zMid, 0.32, 0.72, depth);
      box(root, palette.stoneLight, rx, yMid + 0.78, zMid, 0.38, 0.12, depth + 0.08);
    }
  }

  batchMasonry(root);
  return root;
}

/**
 * Zhongshan Pier (中山码头): stone lakefront boat pier extending south from
 * Gushan Road (孤山路) over West Lake facing Three Pools Mirroring the Moon.
 * No auditBuilding called because the jetty projects over open water.
 */
function buildZhongshanPier(parent, palette) {
  const deckH = 0.86;
  const root = placeGushanRoot(parent, [-11.02, -18.18], () => meters(deckH), 0.15, '中山码头', 0);

  // Stone approach causeway joining dry shore (z = -15.2) out to lake pier head (z = +2.4)
  const causeLen = 17.6;
  const causeMidZ = -6.4;
  const causeW = 5.4;
  box(root, palette.granite, 0, -1.12, causeMidZ, causeW, 2.24, causeLen);
  const causeTop = box(root, palette.stoneLight, 0, 0.05, causeMidZ, causeW + 0.24, 0.12, causeLen + 0.16);
  causeTop.userData.footing = true;

  // T-shaped lakeside boat boarding apron (z = +2.4 .. +7.8, width 14.8m)
  const headW = 14.8;
  const headD = 5.4;
  const headMidZ = 5.1;
  box(root, palette.granite, 0, -1.16, headMidZ, headW, 2.32, headD);
  const headTop = box(root, palette.stoneLight, 0, 0.05, headMidZ, headW + 0.28, 0.12, headD + 0.24);
  headTop.userData.footing = true;

  // Timber bumper fender beam along south lakeside mooring edge
  box(root, palette.chestnut, 0, -0.18, headMidZ + headD * 0.5 + 0.12, headW - 0.6, 0.26, 0.22);

  // Granite balustrade along both flanks of the causeway & north/side returns of the pier head
  const railSegments = [
    [-causeW * 0.5 + 0.16, -14.8, -causeW * 0.5 + 0.16, 2.2],
    [causeW * 0.5 - 0.16, -14.8, causeW * 0.5 - 0.16, 2.2],
    [-headW * 0.5 + 0.18, 2.55, -causeW * 0.5 + 0.16, 2.55],
    [causeW * 0.5 - 0.16, 2.55, headW * 0.5 - 0.18, 2.55],
    [-headW * 0.5 + 0.18, 2.55, -headW * 0.5 + 0.18, 7.55],
    [headW * 0.5 - 0.18, 2.55, headW * 0.5 - 0.18, 7.55],
  ];
  for (const [ax, az, bx, bz] of railSegments) {
    const len = Math.hypot(bx - ax, bz - az);
    const posts = Math.max(2, Math.round(len / 2.6));
    for (let i = 0; i <= posts; i++) {
      const px = T.MathUtils.lerp(ax, bx, i / posts);
      const pz = T.MathUtils.lerp(az, bz, i / posts);
      box(root, palette.stoneLight, px, 0.52, pz, 0.22, 0.92, 0.22);
    }
    link(root, palette.stoneLight, [ax, 0.88, az], [bx, 0.88, bz], 0.085, 0.085, 4);
    link(root, palette.granite, [ax, 0.38, az], [bx, 0.38, bz], 0.06, 0.06, 4);
  }

  // Mooring bollards (系缆石柱) along south boat-boarding edge + lakeside lantern posts
  for (const bx of [-6.4, -3.2, 3.2, 6.4]) {
    mesh(root, new T.CylinderGeometry(0.14, 0.18, 0.58, 8), palette.bluestone, bx, 0.38, headMidZ + headD * 0.5 - 0.38);
    mesh(root, new T.CylinderGeometry(0.18, 0.14, 0.10, 8), palette.stoneLight, bx, 0.68, headMidZ + headD * 0.5 - 0.38);
  }
  for (const lx of [-headW * 0.5 + 0.42, headW * 0.5 - 0.42]) {
    box(root, palette.granite, lx, 1.35, 2.75, 0.24, 2.55, 0.24);
    mesh(root, new T.SphereGeometry(0.18, 8, 6), palette.lantern, lx, 2.74, 2.75);
  }

  // Pier entrance stone stele plaque at the shoreline abutment
  const stele = new T.Group();
  stele.position.set(-causeW * 0.5 - 1.05, 0, -8.4);
  root.add(stele);
  box(stele, palette.granite, 0, -0.55, 0, 2.0, 1.3, 0.62);
  box(stele, palette.granite, 0, 1.05, 0, 1.85, 2.1, 0.34);
  box(stele, palette.stoneLight, 0, 2.16, 0, 1.98, 0.14, 0.44);
  shorePlaque(stele, '中山码头', 1.55, 0.19, 1.45);

  batchMasonry(root);
  return root;
}

/**
 * Builds all Central, Eastern & Northern Gushan Island architecture:
 *   1. 「光华复旦」石牌坊 · 中山公园正门石狮 · 清行宫大台阶 · 中山码头 · 西湖天下景亭
 *   2. 浙江省博物馆孤山馆区（临湖西馆、陶瓷馆、漆器馆）· 浙江西湖美术馆 · 白居易纪念馆
 *   3. 放鹤亭 · 林社 · 敬一书院 · 四照亭
 * Plus connecting flagstone entrance walks appended to `roads`.
 */
export function buildGushanEast(root, basePalette, elevation, roads) {
  const palette = createGushanPalette(basePalette);
  const group = new T.Group();
  group.name = '孤山东北建筑群';
  root.add(group);

  // 1. Zhongshan Park axis, archway, guardian lions, Qing Palace grand stairs, pier & upper pavilion
  buildStoneArchway(group, palette, elevation, {
    name: '光华复旦牌坊',
    pos: [-11.02, -18.88],
    angle: 0.15,
    width: 11.9,
    height: 7.2,
    plaque: '光华复旦',
  });
  buildZhongshanLions(group, palette, elevation);
  buildZhongshanGrandStairs(group, palette, elevation);
  buildZhongshanPier(group, palette);
  buildJiangnanPavilion(group, palette, elevation, {
    name: '西湖天下景亭',
    pos: [-11.02, -21.75],
    angle: 0.15,
    width: 4.8,
    depth: 4.8,
    eaves: 2.9,
    rise: 1.9,
    plaque: '西湖天下景',
  });

  // 2. Zhejiang Provincial Museum Gushan Campus & Zhejiang West Lake Art Museum (粉墙黛瓦)
  buildJiangnanHall(group, palette, elevation, {
    name: '浙博临湖西馆',
    pos: [-7.82, -19.98],
    angle: 0.24,
    width: 26.0,
    depth: 11.6,
    stories: 2,
    floorH: 3.3,
    bays: 7,
    roofType: 'yingshan',
    horseHeadGables: true,
    colonnade: true,
    plaque: '浙江省博物馆',
  });
  buildJiangnanHall(group, palette, elevation, {
    name: '浙博中院主馆（陶瓷馆）',
    pos: [-7.22, -21.28],
    angle: 0.24,
    width: 24.0,
    depth: 13.0,
    stories: 2,
    floorH: 3.5,
    bays: 6,
    roofType: 'xieshan',
    doubleRoof: true,
    horseHeadGables: true,
    colonnade: true,
    plaque: '陶瓷馆',
  });
  buildJiangnanHall(group, palette, elevation, {
    name: '浙博漆器馆',
    pos: [-6.05, -20.68],
    angle: 0.55,
    width: 18.5,
    depth: 10.6,
    stories: 2,
    floorH: 3.2,
    bays: 5,
    roofType: 'yingshan',
    horseHeadGables: true,
    colonnade: true,
    plaque: '漆器馆',
  });
  buildJiangnanHall(group, palette, elevation, {
    name: '浙江西湖美术馆',
    pos: [-4.75, -22.65],
    angle: 0.76,
    width: 31.0,
    depth: 15.2,
    stories: 3,
    floorH: 3.2,
    bays: 8,
    roofType: 'xieshan',
    horseHeadGables: true,
    colonnade: true,
    windowsAllSides: true,
    plaque: '浙江西湖美术馆',
  });
  buildJiangnanHall(group, palette, elevation, {
    name: '白居易纪念馆',
    pos: [-5.25, -24.75],
    angle: 0.72,
    width: 15.0,
    depth: 9.2,
    stories: 1,
    floorH: 3.4,
    bays: 4,
    roofType: 'yingshan',
    colonnade: true,
    plaque: '白居易纪念馆',
  });

  // 3. Northern Gushan Shore & Hilltop Classical Landmarks
  buildJiangnanPavilion(group, palette, elevation, {
    name: '放鹤亭',
    pos: [-6.25, -28.08],
    angle: Math.PI,
    width: 8.6,
    depth: 8.6,
    eaves: 3.2,
    rise: 2.3,
    corners: 4,
    double: true,
    stele: true,
    terrace: { width: 14.5, depth: 10.5, height: 1.0 },
    plaque: '放鹤亭',
  });
  buildJiangnanHall(group, palette, elevation, {
    name: '林社',
    pos: [-6.95, -27.45],
    angle: Math.PI,
    width: 14.0,
    depth: 8.6,
    stories: 1,
    bays: 4,
    roofType: 'yingshan',
    colonnade: true,
    plaque: '林社',
  });
  buildJiangnanHall(group, palette, elevation, {
    name: '敬一书院',
    pos: [-8.25, -25.95],
    angle: 0.10,
    width: 13.5,
    depth: 8.8,
    stories: 1,
    bays: 4,
    roofType: 'yingshan',
    colonnade: true,
    plaque: '敬一书院',
  });
  buildJiangnanPavilion(group, palette, elevation, {
    name: '四照亭',
    pos: [-9.25, -24.45],
    angle: 0,
    width: 5.2,
    depth: 5.2,
    eaves: 3.0,
    rise: 2.2,
    corners: 6,
    plaque: '四照亭',
  });

  // Short connecting flagstone entrance walks joining Gushan loop & inner paths
  if (roads) {
    const walks = [
      // Zhongshan Park south entry from 孤山路 through 光华复旦牌坊 to guardian lions & stairs
      [4.6, [[-11.02, -18.58], [-11.02, -18.88], [-11.02, -19.38]]],
      // Upper terrace walk from top of Qing Palace grand stairs to 西湖天下景亭
      [2.8, [[-11.02, -20.96], [-11.01, -21.32], [-11.005, -21.65]]],
      // 浙博临湖西馆 front entrance from 孤山路
      [4.2, [[-7.80, -19.27], [-7.774, -19.79]]],
      // 浙博中院主馆（陶瓷馆）central courtyard approach between West & East wings
      [3.6, [[-7.08, -19.44], [-7.14, -20.32], [-7.17, -21.07]]],
      // 浙博漆器馆 entrance from 孤山路
      [3.6, [[-5.89, -19.83], [-5.955, -20.525]]],
      // 浙江西湖美术馆 broad entrance plaza from 孤山路
      [4.8, [[-4.172, -21.654], [-4.39, -22.09], [-4.585, -22.476]]],
      // 白居易纪念馆 entrance extending northeast inner path
      [3.0, [[-5.26, -24.07], [-5.141, -24.626]]],
      // 林社 entrance from 孤山后山路
      [3.0, [[-6.842, -28.316], [-6.95, -27.607]]],
      // Garden path linking 林社 courtyard to south flank of 放鹤亭
      [2.4, [[-6.95, -27.607], [-6.58, -27.79], [-6.25, -27.925]]],
      // 敬一书院 branch from north-central inner hillside trail
      [2.6, [[-7.92, -26.15], [-8.08, -25.95], [-8.234, -25.791]]],
      // 四照亭 hilltop ridge branch from central trail
      [2.2, [[-7.40, -24.10], [-8.28, -24.28], [-9.15, -24.45]]],
    ];
    for (const [width, points] of walks) {
      roads.push({ points, width: meters(width), kind: 'flagstone', squareEnds: true, connect: false, levelAcross: true });
    }
  }

  return group;
}
