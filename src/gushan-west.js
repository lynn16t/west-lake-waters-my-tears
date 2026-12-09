import * as T from 'three';
import { gardenWall } from './architecture-details.js';
import {
  buildJiangnanHall,
  buildJiangnanPavilion,
  buildOctagonalSutraPagoda,
  createGushanPalette,
  placeGushanRoot,
} from './gushan-arch.js';
import { auditWall, batchMasonry, box, link, mesh, pigment, shorePlaque, stoneFooting } from './scenery.js';
import { meters } from './world.js';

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
 * Flat grading pads for Western & South-Western Gushan Island landmarks
 * (all strictly west of x = -11.55, dry land, non-overlapping at centers, 5 <= transition <= 12).
 * Includes the 6 key lakeside pads plus 7 hillside terrace pads so every slope structure
 * rests on a level plinth without exceeding dry-land grade tolerances.
 */
export const gushanWestPads = [
  // Key lakeside & bridgehead complexes
  pad('mucai-pad', [-19.55, -23.46], 10, 10, 1.35, 5, -0.5),
  pad('qiujin-pad', [-18.02, -21.15], 14, 14, 2.2, 5, 0),
  pad('yuyue-pad', [-17.15, -19.62], 20, 16, 2.4, 6, 0.18),
  pad('xiling-lower-pad', [-15.65, -19.32], 46, 28, 2.6, 7, 0),
  pad('louwailou-main-pad', [-13.55, -19.26], 46, 24, 2.1, 7, 0),
  pad('louwailou-east-pad', [-12.18, -19.22], 30, 22, 2.0, 7, 0),

  // Upper west-slope & Xiling hillside terraces
  pad('jianting-pad', [-17.35, -20.55], 10, 9, 5.4, 5, -0.95),
  pad('yangxian-pad', [-15.52, -19.98], 10, 10, 6.2, 5, 0),
  pad('sizhao-pad', [-14.88, -20.55], 14, 13, 11.5, 6, 0.20),
  pad('tijin-pad', [-16.05, -20.84], 17, 12, 12.8, 6, 0.12),
  pad('huayan-pad', [-15.55, -21.32], 8, 8, 16.5, 5, 0),
  pad('louwailou-west-pad', [-14.32, -19.68], 18, 14, 3.8, 6, 0),
  pad('louwailou-rear-pad', [-13.45, -20.12], 26, 14, 5.2, 6, 0),
];

/**
 * Qiu Jin Memorial Tomb & White Marble Statue (秋瑾墓 · 巾帼英雄).
 * Local +Z faces West (-X) toward Gushan Road when placed at angle = -Math.PI / 2.
 */
function buildQiuJinMemorial(parent, palette, elevation, pos, angle = -Math.PI / 2) {
  const root = placeGushanRoot(parent, pos, elevation, angle, '秋瑾墓', 0.85);
  const darkGranite = pigment(0x4b5154, { roughness: 0.78 });
  const evergreen = pigment(0x2d4a34, { roughness: 0.92 });

  // Raised bluestone stepped memorial plaza (9m x 8m)
  stoneFooting(root, palette.bluestone, elevation, { width: 9.0, depth: 8.0, top: 0.42 });
  box(root, palette.stoneLight, 0, 0.46, 0, 9.05, 0.08, 8.05).userData.footing = true;

  // Front approach stairs facing West (+Z local)
  for (let s = 0; s < 3; s++) {
    const stepY = 0.42 - (s + 0.5) * 0.14;
    box(root, palette.stoneLight, 0, stepY, 4.18 + s * 0.34, 3.8, 0.14, 0.36).userData.footing = true;
  }

  // Low flanking bluestone forecourt curbs & corner stone posts
  for (const sx of [-1, 1]) {
    box(root, palette.bluestone, sx * 4.32, 0.72, 1.45, 0.24, 0.44, 4.6);
    box(root, palette.stoneLight, sx * 4.32, 0.96, 1.45, 0.30, 0.07, 4.68);
    box(root, palette.stoneLight, sx * 4.32, 0.92, 3.82, 0.36, 0.84, 0.36);
    box(root, palette.bluestone, sx * 3.12, 0.72, 3.82, 2.2, 0.44, 0.24);
    box(root, palette.stoneLight, sx * 3.12, 0.96, 3.82, 2.28, 0.07, 0.30);
    box(root, palette.stoneLight, sx * 2.02, 0.88, 3.82, 0.34, 0.76, 0.34);
  }

  // Raised inner memorial plinth (5.4m x 5.0m)
  box(root, palette.bluestone, 0, 0.64, -0.15, 5.4, 0.28, 5.0);
  box(root, palette.stoneLight, 0, 0.80, -0.15, 5.52, 0.06, 5.12).userData.footing = true;
  box(root, palette.stoneLight, 0, 0.64, 2.58, 2.6, 0.16, 0.36).userData.footing = true;

  // Dark granite pedestal (2.8m x 2.8m x 1.7m, from y = 0.83 to y = 2.53)
  const pedBase = 0.83;
  box(root, darkGranite, 0, pedBase + 0.12, -0.15, 3.18, 0.24, 3.18);
  box(root, darkGranite, 0, pedBase + 0.88, -0.15, 2.80, 1.32, 2.80);
  box(root, palette.bluestone, 0, pedBase + 1.62, -0.15, 2.98, 0.16, 2.98);
  shorePlaque(root, '巾帼英雄', pedBase + 0.92, 1.29, 2.15);

  // Sculpted 2.7m tall white marble standing statue of Qiu Jin (y = 2.53 to y = 5.23)
  const sy = pedBase + 1.70;
  const sz = -0.15;
  // Marble base plinth
  box(root, palette.marble, 0, sy + 0.08, sz, 1.02, 0.16, 1.02);
  // Flowing floor-length traditional gown & pleated skirt
  mesh(root, new T.CylinderGeometry(0.28, 0.46, 1.32, 12), palette.marble, 0, sy + 0.82, sz);
  // Draped cloak folds behind shoulders
  mesh(root, new T.CylinderGeometry(0.24, 0.42, 1.22, 10), palette.marble, 0, sy + 1.10, sz - 0.10);
  // Upright torso & waist
  mesh(root, new T.CylinderGeometry(0.23, 0.26, 0.68, 10), palette.marble, 0, sy + 1.76, sz);
  // Poised shoulders & high-collared shawl
  mesh(root, new T.SphereGeometry(0.26, 10, 8).scale(1.18, 0.48, 0.62), palette.marble, 0, sy + 2.08, sz);
  mesh(root, new T.CylinderGeometry(0.08, 0.10, 0.14, 8), palette.marble, 0, sy + 2.22, sz);
  // Head & sculpted coiled hair bun
  mesh(root, new T.SphereGeometry(0.155, 12, 10).scale(0.92, 1.12, 0.96), palette.marble, 0, sy + 2.42, sz + 0.01);
  mesh(root, new T.SphereGeometry(0.105, 10, 8), palette.marble, 0, sy + 2.50, sz - 0.10);
  // Arms & iconic sheathed sword silhouette (按剑立像)
  link(root, palette.marble, [0.25, sy + 2.02, sz + 0.02], [0.26, sy + 1.56, sz + 0.20], 0.085, 0.070, 8);
  link(root, palette.marble, [0.26, sy + 1.56, sz + 0.20], [0.11, sy + 1.38, sz + 0.30], 0.070, 0.058, 8);
  link(root, palette.marble, [-0.25, sy + 2.02, sz + 0.02], [-0.22, sy + 1.60, sz + 0.18], 0.085, 0.070, 8);
  link(root, palette.marble, [-0.22, sy + 1.60, sz + 0.18], [0.05, sy + 1.38, sz + 0.30], 0.070, 0.058, 8);
  // Sword blade/scabbard, crossguard, and hilt
  link(root, palette.marble, [0.13, sy + 0.24, sz + 0.36], [0.11, sy + 1.48, sz + 0.31], 0.042, 0.036, 8);
  box(root, palette.marble, 0.11, sy + 1.48, sz + 0.31, 0.24, 0.05, 0.07);
  link(root, palette.marble, [0.11, sy + 1.48, sz + 0.31], [0.10, sy + 1.72, sz + 0.30], 0.032, 0.034, 8);

  // Semicircular low stone screen wall & evergreen hedge arc behind (-Z local)
  const wallR = 3.55;
  const hedgeR = 3.96;
  const segments = 12;
  const sweep = Math.PI * 0.88;
  for (let i = 0; i < segments; i++) {
    const a0 = -sweep * 0.5 + (i / segments) * sweep;
    const a1 = -sweep * 0.5 + ((i + 1) / segments) * sweep;
    const mid = (a0 + a1) * 0.5;
    const segLen = 2 * wallR * Math.sin((a1 - a0) * 0.5) + 0.08;
    const wx = Math.sin(mid) * wallR;
    const wz = -0.35 - Math.cos(mid) * wallR;

    const wallSeg = box(root, palette.bluestone, wx, 1.15, wz, segLen, 1.32, 0.34);
    wallSeg.rotation.y = -mid;
    const capSeg = box(root, palette.stoneLight, wx, 1.85, wz, segLen + 0.04, 0.10, 0.44);
    capSeg.rotation.y = -mid;

    // Evergreen cypress backdrop closely framing the semicircular screen
    const hx = Math.sin(mid) * hedgeR;
    const hz = -0.35 - Math.cos(mid) * hedgeR;
    const hLen = 2 * hedgeR * Math.sin((a1 - a0) * 0.5) + 0.25;
    const hedge = box(root, evergreen, hx, 1.45, hz, hLen, 2.05, 0.72);
    hedge.rotation.y = -mid;
    mesh(root, new T.SphereGeometry(0.56, 8, 6).scale(1.1, 0.85, 0.9), evergreen, hx, 2.48, hz);
  }
  // Screen wall terminal end-piers
  for (const s of [-1, 1]) {
    const endA = s * sweep * 0.5;
    const px = Math.sin(endA) * wallR;
    const pz = -0.35 - Math.cos(endA) * wallR;
    box(root, palette.stoneLight, px, 1.24, pz, 0.46, 1.54, 0.46);
  }

  batchMasonry(root);
  return root;
}

/**
 * Xiling Seal Art Society Entrance Moon Gate Wall (西泠印社社门月洞墙).
 * 13m wide x ~3.3m tall whitewashed wall with dark tile coping, Ø 2.6m circular Moon Gate, and plaque.
 */
function buildXilingMoonGate(parent, palette, elevation, pos) {
  const root = placeGushanRoot(parent, pos, elevation, 0, '西泠印社 · 社门月洞墙', 0.85);
  const wallPalette = {
    ...palette,
    wall: palette.plaster,
    roof: palette.darkTile,
    timber: palette.chestnut,
    stone: palette.granite,
  };
  const width = 13.0;
  const height = 2.85; // bottom (0.21) + 2.85 + tile coping (~0.28) = 3.34m; moon Ø = 2.60m
  gardenWall(root, wallPalette, { width, height, depth: 0.36, moon: true, roof: true });

  const wing = (width - 2.75) * 0.5;
  for (const side of [-1, 1]) {
    stoneFooting(root, palette.granite, elevation, {
      x: side * (width * 0.5 - wing * 0.5),
      width: wing,
      depth: 0.52,
      top: 0.21,
    });
    box(root, palette.stoneLight, 0, 0.11, side * 0.34, 2.35, 0.12, 0.32).userData.footing = true;
  }
  // Carved granite Moon Gate threshold slab
  box(root, palette.stoneLight, 0, 0.13, 0, 2.20, 0.22, 0.44).userData.footing = true;
  shorePlaque(root, '西泠印社', 3.04, 0.28, 2.75);

  auditWall(root, '西泠印社 · 社门月洞墙');
  batchMasonry(root);
  return root;
}

/**
 * Louwailou Lakeside Boat Dock & Approach Pier (楼外楼码头).
 * Projects south from Gushan Road ([-12.18, -18.55]) out over West Lake at [-12.18, -18.22].
 * Intentionally NOT passed to auditBuilding because it is a water pier.
 */
function buildLouwailouDock(parent, palette, elevation, pos) {
  const deckLevel = 0.85;
  const root = placeGushanRoot(parent, pos, elevation, 0, '楼外楼码头', deckLevel);
  // Ensure the pier deck stays cleanly at y = 0.85m above water level
  root.position.y = meters(deckLevel);

  const deckW = 11.4;
  const deckD = 8.5;
  const deckZ = 2.8; // spans z_local = -1.45m .. +7.05m over West Lake
  const pierW = 4.2;
  const pierLen = 16.0; // connects z_local = -13.2m (Gushan Rd at -18.55) to z_local = +2.8m
  const pierZ = -5.2;

  // Approach pier stone slab & coping
  box(root, palette.stoneLight, 0, -0.06, pierZ, pierW, 0.14, pierLen).userData.footing = true;
  box(root, palette.granite, 0, -0.26, pierZ, pierW + 0.18, 0.30, pierLen + 0.12);

  // Smooth granite landing steps bridging Gushan Road down to pier deck height
  const shoreLift = Math.max(0, (elevation(pos[0], -18.55) - root.position.y) / meters(1));
  if (shoreLift > 0.06) {
    const steps = Math.max(2, Math.min(5, Math.ceil(shoreLift / 0.16)));
    for (let i = 0; i < steps; i++) {
      const h = shoreLift * (1 - i / steps);
      box(root, palette.stoneLight, 0, h * 0.5, -13.2 + i * 0.45 + 0.22, pierW, h + 0.08, 0.48).userData.footing = true;
    }
  }

  // Main lakeside boat dock deck (11.4m x 8.5m at y = 0.85m above water)
  box(root, palette.stoneLight, 0, -0.06, deckZ, deckW, 0.14, deckD).userData.footing = true;
  box(root, palette.granite, 0, -0.28, deckZ, deckW + 0.24, 0.34, deckD + 0.24);
  // Timber rubbing fender rails along the lakefront edges
  box(root, palette.chestnut, 0, -0.20, deckZ + deckD * 0.5 + 0.16, deckW + 0.32, 0.22, 0.14);
  for (const sx of [-1, 1]) {
    box(root, palette.chestnut, sx * (deckW * 0.5 + 0.16), -0.20, deckZ, 0.14, 0.22, deckD + 0.32);
  }

  // Submerged granite support piers reaching down into the lakebed
  for (const pz of [-10.0, -6.2, -2.4]) {
    for (const sx of [-1, 1]) {
      box(root, palette.granite, sx * 1.55, -1.55, pz, 0.72, 2.55, 0.72);
    }
  }
  for (const pz of [deckZ - 3.1, deckZ + 3.1]) {
    for (const px of [-4.6, 0, 4.6]) {
      box(root, palette.granite, px, -1.55, pz, 0.82, 2.55, 0.82);
    }
  }

  // Helper for timber railings between stone posts
  const railSpan = (x0, z0, x1, z1) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const posts = Math.max(2, Math.round(len / 2.2));
    for (let i = 0; i <= posts; i++) {
      const px = T.MathUtils.lerp(x0, x1, i / posts);
      const pz = T.MathUtils.lerp(z0, z1, i / posts);
      const end = i === 0 || i === posts;
      box(root, end ? palette.stoneLight : palette.chestnut, px, end ? 0.52 : 0.48, pz,
        end ? 0.22 : 0.10, end ? 1.04 : 0.96, end ? 0.22 : 0.10);
    }
    link(root, palette.chestnut, [x0, 0.92, z0], [x1, 0.92, z1], 0.055, 0.055, 4);
    link(root, palette.chestnut, [x0, 0.50, z0], [x1, 0.50, z1], 0.036, 0.036, 4);
    link(root, palette.chestnut, [x0, 0.18, z0], [x1, 0.18, z1], 0.036, 0.036, 4);
  };

  // Approach pier railings along both west & east flanks
  const deckNorth = deckZ - deckD * 0.5;
  const deckSouth = deckZ + deckD * 0.5;
  for (const sx of [-1, 1]) {
    railSpan(sx * (pierW * 0.5 - 0.14), -12.6, sx * (pierW * 0.5 - 0.14), deckNorth + 0.14);
    // North shoulders of main boat dock
    railSpan(sx * (pierW * 0.5 - 0.14), deckNorth + 0.14, sx * (deckW * 0.5 - 0.16), deckNorth + 0.14);
    // Partial side railings leaving southern lakefront wide open for boat boarding
    railSpan(sx * (deckW * 0.5 - 0.16), deckNorth + 0.14, sx * (deckW * 0.5 - 0.16), deckNorth + 3.2);
  }

  // Pierhead lantern posts & stone mooring bollards at south corners
  for (const sx of [-1, 1]) {
    const lx = sx * (deckW * 0.5 - 0.48);
    const lz = deckSouth - 0.48;
    box(root, palette.granite, lx, 0.28, lz, 0.44, 0.56, 0.44);
    mesh(root, new T.CylinderGeometry(0.08, 0.10, 2.55, 8), palette.chestnut, lx, 1.55, lz);
    box(root, palette.chestnut, lx - sx * 0.28, 2.74, lz, 0.64, 0.08, 0.08);
    mesh(root, new T.SphereGeometry(0.18, 8, 6).scale(0.85, 1.18, 0.85), palette.lantern, lx - sx * 0.52, 2.48, lz);
    // Mooring bollard
    mesh(root, new T.CylinderGeometry(0.12, 0.16, 0.42, 8), palette.bluestone, sx * 3.1, 0.21, deckSouth - 0.36);
  }

  batchMasonry(root);
  return root;
}

/**
 * Builds all Western & South-Western Gushan Island heritage landmarks
 * (Xiling Bridgehead, Qiu Jin Memorial, Yu Quyuan Hall, Xiling Seal Art Society,
 * and the Louwailou lakeside complex + boat dock) plus connecting flagstone entrance walks.
 */
export function buildGushanWest(root, basePalette, elevation, roads) {
  const palette = createGushanPalette(basePalette);
  const group = new T.Group();
  group.name = '孤山西麓建筑群';
  root.add(group);

  // 1. 慕才亭 & 苏小小墓 (Xiling Bridge NW bridgehead — positioned cleanly on dry land clear of bridge deck)
  buildJiangnanPavilion(group, palette, elevation, {
    name: '慕才亭 · 苏小小墓',
    pos: [-19.55, -23.46],
    angle: -0.5,
    corners: 6,
    width: 5.6,
    eaves: 3.1,
    rise: 2.3,
    stonePillars: true,
    crimsonTrim: true,
    tombMound: true,
    plaque: '慕才亭',
  });

  // 2. 秋瑾墓 (Facing West toward Gushan Road)
  buildQiuJinMemorial(group, palette, elevation, [-18.02, -21.15], -Math.PI / 2);

  // 3. 鉴亭 (Rocky west slope facing SW)
  buildJiangnanPavilion(group, palette, elevation, {
    name: '鉴亭',
    pos: [-17.35, -20.55],
    angle: -0.95,
    width: 5.0,
    depth: 4.0,
    eaves: 2.9,
    rise: 1.5,
    stonePillars: true,
    rearCliffWall: true,
    plaque: '鉴亭',
  });

  // 4. 俞曲园纪念馆 (SW corner north of Gushan Road)
  buildJiangnanHall(group, palette, elevation, {
    name: '俞曲园纪念馆',
    pos: [-17.15, -19.62],
    angle: 0.18,
    width: 14.5,
    depth: 9.0,
    stories: 1,
    roofType: 'yingshan',
    colonnade: true,
    plaque: '俞曲园纪念馆',
  });

  // 5. 西泠印社建筑群 (x: -16.1 .. -14.8)
  buildXilingMoonGate(group, palette, elevation, [-15.48, -18.88]);

  buildJiangnanHall(group, palette, elevation, {
    name: '西泠印社 · 柏堂',
    pos: [-15.42, -19.42],
    angle: 0,
    width: 11.6,
    depth: 7.6,
    stories: 1,
    bays: 3,
    roofType: 'yingshan',
    colonnade: true,
    plaque: '西泠印社',
  });

  buildJiangnanHall(group, palette, elevation, {
    name: '西泠印社 · 竹阁',
    pos: [-16.05, -19.28],
    angle: 0.08,
    width: 9.2,
    depth: 6.4,
    stories: 1,
    bays: 3,
    roofType: 'yingshan',
    plaque: '竹阁',
  });

  buildJiangnanPavilion(group, palette, elevation, {
    name: '西泠印社 · 仰贤亭',
    pos: [-15.52, -19.98],
    angle: 0,
    width: 4.5,
    depth: 4.5,
    eaves: 2.8,
    rise: 1.8,
    sideWallArches: true,
    plaque: '仰贤亭',
  });

  buildJiangnanHall(group, palette, elevation, {
    name: '西泠印社 · 四照阁',
    pos: [-14.88, -20.55],
    angle: 0.20,
    width: 8.8,
    depth: 7.8,
    stories: 2,
    floorH: 2.9,
    roofType: 'yingshan',
    windowsAllSides: true,
    colonnade: false,
    plaque: '四照阁',
  });

  buildJiangnanHall(group, palette, elevation, {
    name: '西泠印社 · 观乐楼题襟馆',
    pos: [-16.05, -20.84],
    angle: 0.12,
    width: 12.2,
    depth: 7.2,
    stories: 1,
    plinthH: 1.0,
    roofType: 'yingshan',
    colonnade: true,
    plaque: '题襟馆',
  });

  buildOctagonalSutraPagoda(group, palette, elevation, {
    name: '西泠印社 · 华严经塔',
    pos: [-15.55, -21.32],
    height: 13.9,
    tiers: 11,
    baseRadius: 1.95,
  });

  // 6. 楼外楼临湖建筑群 (x: -14.4 .. -11.8, Hero South-Shore Complex)
  buildJiangnanHall(group, palette, elevation, {
    name: '楼外楼 · 主楼',
    pos: [-13.55, -19.22],
    angle: 0,
    width: 28.0,
    depth: 12.2,
    stories: 2,
    floorH: 3.45,
    bays: 7,
    roofType: 'xieshan',
    doubleRoof: true,
    colonnade: true,
    balcony: true,
    lanterns: true,
    plaque: '樓外樓',
  });

  buildJiangnanHall(group, palette, elevation, {
    name: '楼外楼 · 西院（30号楼）',
    pos: [-14.32, -19.68],
    angle: 0,
    width: 13.0,
    depth: 9.2,
    stories: 2,
    floorH: 3.1,
    roofType: 'yingshan',
    horseHeadGables: true,
    colonnade: true,
  });

  buildJiangnanHall(group, palette, elevation, {
    name: '楼外楼 · 后楼',
    pos: [-13.45, -20.12],
    angle: 0,
    width: 21.0,
    depth: 9.4,
    stories: 2,
    floorH: 3.0,
    roofType: 'yingshan',
    colonnade: false,
  });

  buildJiangnanHall(group, palette, elevation, {
    name: '楼外楼 · 东楼',
    pos: [-12.18, -19.22],
    angle: 0,
    width: 20.0,
    depth: 11.4,
    stories: 2,
    floorH: 3.3,
    bays: 5,
    roofType: 'xieshan',
    colonnade: true,
    balcony: true,
    lanterns: true,
    plaque: '楼外楼 · 东楼',
  });

  buildLouwailouDock(group, palette, elevation, [-12.18, -18.22]);

  // Short connecting flagstone entrance walks joining landmarks into Gushan Road & scenic paths
  if (roads) {
    const walks = [
      // 慕才亭 branch off Xiling Bridge north approach
      { points: [[-19.32, -23.75], [-19.48, -23.58]], width: 2.4 },
      // 秋瑾墓 forecourt approach from Gushan Road
      { points: [[-18.354, -21.15], [-18.14, -21.15]], width: 3.4 },
      // 鉴亭 spur from west-hill scenic path
      { points: [[-17.48, -20.775], [-17.42, -20.66]], width: 2.0 },
      // 俞曲园纪念馆 entrance walk from Gushan Road
      { points: [[-17.15, -18.83], [-17.15, -19.44]], width: 3.2 },
      // 西泠印社 Moon Gate entry axis from Gushan Road up to Baitang
      { points: [[-15.48, -18.57], [-15.48, -19.24]], width: 2.4 },
      // 竹阁 courtyard branch west from Xiling entry axis
      { points: [[-15.48, -19.10], [-15.94, -19.12]], width: 2.2 },
      // 仰贤亭 & 四照阁 hillside spurs off Xiling central stair path
      { points: [[-15.084, -19.98], [-15.42, -19.98]], width: 2.2 },
      { points: [[-15.192, -20.55], [-15.04, -20.55]], width: 2.2 },
      // 观乐楼·题襟馆 & 华严经塔 summit spurs off west-hill path
      { points: [[-16.05, -21.16], [-16.05, -20.99]], width: 2.2 },
      { points: [[-15.80, -21.25], [-15.63, -21.30]], width: 2.2 },
      // 楼外楼 Main Hall, West Courtyard, and East Hall entries off Gushan Road
      { points: [[-13.55, -18.568], [-13.55, -19.01]], width: 4.8 },
      { points: [[-14.32, -18.568], [-14.32, -19.50]], width: 3.2 },
      { points: [[-12.18, -18.548], [-12.18, -19.02]], width: 4.2 },
    ];
    for (const { points, width } of walks) {
      roads.push({
        points,
        width: meters(width),
        kind: 'flagstone',
        squareEnds: true,
        levelAcross: true,
      });
    }
  }

  return group;
}
