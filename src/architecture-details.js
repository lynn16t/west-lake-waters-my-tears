import * as T from 'three';
import { box, link, mesh } from './scenery.js';

// Small carvings enter the existing near-camera batch and leave the shadow pass.
export function ornament(part) {
  part.userData.closeDetail = true;
  part.userData.gazePass = true;
  part.castShadow = false;
  return part;
}

function bar(parent, material, a, b, z, thickness, depth, detail = false) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const part = box(parent, material, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, z,
    Math.hypot(dx, dy), thickness, depth);
  part.rotation.z = Math.atan2(dy, dx);
  return detail ? ornament(part) : part;
}

function contour(cx, cy, width, height, profile) {
  const count = profile === 'octagon' ? 8 : profile === 'circle' ? 32 : 16;
  const spin = profile === 'octagon' ? TAU / 16 : 0;
  return Array.from({ length: count }, (_, i) => {
    const a = spin + i * TAU / count;
    const r = profile === 'quatrefoil' ? .89 + .11 * Math.cos(4 * a) : 1;
    return [cx + Math.cos(a) * width * r / 2, cy + Math.sin(a) * height * r / 2];
  });
}

const TAU = Math.PI * 2;

function trace(path, outline, reverse = false) {
  const points = reverse ? [...outline].reverse() : outline;
  path.moveTo(...points[0]);
  for (const p of points.slice(1)) path.lineTo(...p);
  path.closePath();
  return path;
}

function extrusion(parent, material, outline, cutouts, depth, z) {
  const shape = trace(new T.Shape(), outline);
  shape.holes = cutouts.map(hole => trace(new T.Path(), hole, true));
  return mesh(parent, new T.ExtrudeGeometry(shape, { depth, bevelEnabled: false }), material, 0, 0, z);
}

function opening(parent, palette, x, y, z, width, height, depth, profile, { grille = true, trim = .18 } = {}) {
  const outline = contour(x, y, width, height, profile);
  const inner = contour(x, y, width - trim, height - trim, profile);
  extrusion(parent, palette.stoneLight, outline, [inner], depth + .12, z - depth / 2 - .06);
  if (grille) {
    // Join the inner perimeter around a small diamond to keep the flower window open.
    const center = [[x, y + height * .19], [x + width * .19, y], [x, y - height * .19], [x - width * .19, y]];
    for (let i = 0; i < 4; i++) {
      bar(parent, palette.timber, center[i], center[(i + 1) % 4], z, .048, .074);
      const a = Math.PI / 2 - i * Math.PI / 2;
      const inset = profile === 'octagon' ? .92 : .98;
      const end = [x + Math.cos(a) * (width - trim) * inset / 2, y + Math.sin(a) * (height - trim) * inset / 2];
      bar(parent, palette.timber, center[i], end, z, .049, .076);
    }
    for (const sign of [-1, 1]) {
      const at = [x + sign * (width - trim) * .29, y];
      const left = [x + sign * (width - trim) * .41, y + height * .15];
      const right = [left[0], y - height * .15];
      bar(parent, palette.timber, left, at, z, .035, .064, true);
      bar(parent, palette.timber, at, right, z, .035, .064, true);
    }
  }
  return outline;
}

export function wallSkirt(parent, palette, width, depth, y, height, x = 0, z = 0) {
  box(parent, palette.stone, x, y + height * .5, z, width + .10, height, depth + .10);
  box(parent, palette.stoneLight, x, y + height + .016, z, width + .19, .105, depth + .19);
}

export function gardenWall(parent, palette, { width, height, depth = .34, x = 0, z = 0, y = 0,
  angle = 0, moon = false, roof = true, temple = false }) {
  const wall = new T.Group();
  wall.position.set(x, y, z);
  wall.rotation.y = angle;
  parent.add(wall);
  const bottom = moon ? .21 : .05;
  const top = bottom + height;
  const wallMaterial = temple ? palette.temple : palette.wall;
  const holes = [];
  const widths = [];
  if (moon) {
    const diameter=Math.min(2.91,height-.25);
    holes.push(opening(wall,palette,0,bottom+.10+diameter/2,0,diameter,diameter,depth,'circle',{grille:false,trim:.16}));
    const skirt=diameter*.35;
    widths.push([-width/2,-skirt],[skirt,width/2]);
  } else widths.push([-width / 2, width / 2]);
  const count = moon ? 2 : Math.min(3, Math.max(1, Math.floor(width / 4.6)));
  for (let i = 0; i < count; i++) {
    const px = moon ? (i === 0 ? -1 : 1) * width * .29 : ((i + .5) / count - .5) * width;
    const diameter = Math.min(1.28, height * .51, width * .47);
    holes.push(opening(wall, palette, px, bottom + height * (moon ? .51 : .55), 0, diameter,
      diameter * .92, depth, (i + Number(moon)) % 2 ? 'quatrefoil' : 'octagon'));
  }
  extrusion(wall, wallMaterial, [[-width / 2, bottom], [width / 2, bottom], [width / 2, top], [-width / 2, top]],
    holes, depth, -depth / 2);
  for (const [a, b] of widths) wallSkirt(wall, palette, b - a, depth, bottom, moon ? .45 : Math.min(.61, height * .24), (a + b) / 2);
  const posts = moon ? 1 : count;
  for (let i = 0; i <= posts; i++) {
    const px = (i / posts - .5) * (width - .25);
    box(wall, wallMaterial, px, (bottom + top) / 2, 0, .28, height, depth + .13);
    for (const at of [.26, .57, .84]) {
      box(wall, palette.stone, px, bottom + height * at, 0, .30, .097, depth + .15);
    }
  }
  box(wall, palette.ridge, 0, top - .055, 0, width + .14, .14, depth + .22);
  if (!roof) return wall;
  const points = [], indices = [], flow = [], ridge = [];
  for (let i = 0; i <= 12; i++) {
    const t = i / 12 * 2 - 1;
    const px = t * (width / 2 + .20), lift = .22 * Math.abs(t) ** 10;
    const peak = top + .28 + lift;
    ridge.push(new T.Vector3(px, peak + .04, 0));
    const profile = [[-.25, -.34], [-.17, -.18], [0, 0], [-.17, .18], [-.25, .34]];
    for (const [j, [dy, pz]] of profile.entries()) {
      points.push(px, peak + dy, pz * (depth + .49) / .83);
      flow.push(px, j * .22);
      if (i < 12 && j < 4) {
        const a = i * 5 + j;
        indices.push(a, a + 1, a + 5, a + 1, a + 6, a + 5);
      }
    }
  }
  const tiles = new T.BufferGeometry();
  tiles.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  tiles.setAttribute('tileFlow', new T.Float32BufferAttribute(flow, 2));
  tiles.setIndex(indices);
  tiles.computeVertexNormals();
  mesh(wall, tiles, palette.roof);
  mesh(wall, new T.TubeGeometry(new T.CatmullRomCurve3(ridge), 12, .068, 5), palette.ridge);
  return wall;
}

function windowFrame(parent, palette, x, y, z, width, height, door) {
  const timber = palette.timber;
  box(parent, palette.paper, x, y, z - .043, width, height, .073);
  for (const sign of [-1, 1]) {
    box(parent, timber, x + sign * width * .5, y, z + .014, .069, height, .092);
    box(parent, timber, x, y + sign * height * .5, z + .014, width + .05, .069, .092);
  }
  for (const sign of [-1, 1]) {
    ornament(box(parent, timber, x + sign * width * .22, y, z + .015, .033, height, .046));
  }
  ornament(box(parent, timber, x, y, z + .015, .034, height, .046));
  for (const ratio of [-.30, .30]) {
    ornament(box(parent, timber, x, y + ratio * height, z + .021, width, .039, .048));
  }
  const r = Math.min(width * .26, height * .19);
  const points = [[x - r, y], [x, y + r], [x + r, y], [x, y - r]];
  for (let i = 0; i < 4; i++) bar(parent, timber, points[i], points[(i + 1) % 4], z + .044, .032, .026, true);
  if (door) ornament(box(parent, timber, x, y + height * .43, z + .024, width, .044, .045));
}

export function hallFront(parent, palette, { width, depth, height, bays, temple = false, openDoor = false }) {
  const z = depth * .30, bay = width * .92 / bays;
  const base = .22, lintel = height - .44, aperture = lintel - base;
  const wallMaterial = temple ? palette.temple : palette.wall;
  const timber = palette.timber;
  box(parent, timber, 0, lintel + .095, z, width * .92, .20, .26);
  box(parent, palette.ridge, 0, lintel + .235, z, width * .92, .084, .29);
  for (let i = 0; i <= bays; i++) {
    const x = (i - bays / 2) * bay;
    box(parent, timber, x, (base + lintel) / 2, z, .19, aperture, .29);
    box(parent, palette.stoneLight, x, base + .096, z, .32, .192, .36);
    box(parent, timber, x, lintel - .045, z + .13, .33, .13, .13);
  }
  for (let i = 0; i < bays; i++) {
    const x = (i + .5 - bays / 2) * bay, span = bay - .18;
    const central = i === Math.floor(bays / 2);
    if (central) {
      const leaves = span > 4.3 ? 6 : 4;
      const clear = Math.min(span - .07, leaves * 1.05);
      const leaf = clear / leaves;
      const pier = (span - clear) / 2;
      if (pier > .06) for (const sign of [-1, 1]) {
        const px = x + sign * (clear + pier) / 2;
        box(parent, wallMaterial, px, (base + lintel) / 2, z - .003, pier, aperture, .27);
        wallSkirt(parent, palette, pier, .26, base, .59, px, z);
      }
      box(parent, palette.stoneLight, x, base + .04, z, clear + .14, .09, .37);
      if (openDoor) {
        // A low stone threshold and a lattice transom leave the centre bay clear.
        const head = Math.min(lintel - .42, 2.85);
        box(parent, timber, x, head, z, clear + .12, .14, .28);
        windowFrame(parent, palette, x, (head + lintel) / 2, z + .05, clear - .09, lintel - head - .13, false);
        for (const sign of [-1, 1]) {
          const jamb = x + sign * (clear / 2 - .045);
          box(parent, timber, jamb, (base + head) / 2, z, .12, head - base, .32);
          box(parent, palette.stoneLight, jamb, base + .13, z, .20, .26, .37);
        }
        continue;
      }
      const separator = base + aperture * .47;
      for (let panel = 0; panel < leaves; panel++) {
        const px = x + (panel + .5 - leaves / 2) * leaf;
        const lower = separator - base;
        box(parent, timber, px, base + lower / 2, z, leaf - .021, lower, .14);
        ornament(box(parent, timber, px, base + lower * .36, z + .084, leaf * .72, lower * .55, .039));
        box(parent, timber, px, separator - .115, z + .082, leaf * .95, .18, .066);
        windowFrame(parent, palette, px, (separator + lintel) / 2, z + .021, leaf - .074, lintel - separator - .07, true);
        ornament(box(parent, palette.brass, px, separator - .12, z + .13, temple ? .062 : .038, .076, .034));
        if (temple) for (const offset of [-.25, .25]) for (const row of [.22, .34, .46]) {
          ornament(box(parent, palette.brass, px + leaf * offset, base + lower * row, z + .11, .035, .039, .035));
        }
      }
    } else {
      const sill = base + aperture * .30;
      const glazed = Math.min(span - .20, 2.78);
      const jamb = (span - glazed) / 2;
      box(parent, wallMaterial, x, (base + sill) / 2, z, span, sill - base, .30);
      wallSkirt(parent, palette, span, .30, base, Math.min(.59, sill - base - .05), x, z);
      box(parent, timber, x, sill + .019, z + .021, glazed + .19, .12, .37);
      for (const sign of [-1, 1]) {
        const px = x + sign * (glazed + jamb) / 2;
        box(parent, wallMaterial, px, (sill + lintel) / 2, z, jamb, lintel - sill, .30);
      }
      const leaves = glazed > 2.05 ? 3 : 2;
      for (let pane = 0; pane < leaves; pane++) {
        windowFrame(parent, palette, x + (pane + .5 - leaves / 2) * glazed / leaves,
          (sill + lintel) / 2 + .015, z + .124, glazed / leaves - .057, lintel - sill - .11, false);
      }
    }
  }
}

export function pillarBase(parent, palette, x, z, y, radius) {
  box(parent, palette.stone, x, y + .058, z, radius * 3.02, .115, radius * 3.02);
  mesh(parent, new T.CylinderGeometry(radius * 1.12, radius * 1.40, .15, 8), palette.stoneLight, x, y + .16, z);
}

export function pavilionBay(parent, palette, a, b, eaves, column, seat = false, base = .20) {
  const [ax, az] = a, [bx, bz] = b;
  const span = Math.hypot(bx - ax, bz - az);
  const frame = new T.Group();
  frame.position.set((ax + bx) / 2, 0, (az + bz) / 2);
  frame.rotation.y = -Math.atan2(bz - az, bx - ax);
  parent.add(frame);
  const timber = palette.timber, clear = span - 2 * column;
  if (clear < .28) return;
  const level = eaves - .39;
  box(frame, timber, 0, level, 0, clear, .085, .12);
  const spacing = Math.min(.46, clear / 5);
  const repeats = Math.min(7, Math.floor(clear / spacing));
  for (let i = 0; i < repeats; i++) {
    const x = (i + .5 - repeats / 2) * spacing;
    bar(frame, timber, [x - spacing * .43, level], [x, level - .14], 0, .047, .095, true);
    bar(frame, timber, [x, level - .14], [x + spacing * .43, level], 0, .047, .095, true);
  }
  for (const sign of [-1, 1]) {
    const x = sign * clear / 2;
    bar(frame, timber, [x, eaves - .64], [x - sign * Math.min(.55, clear * .29), eaves - .25], 0, .145, .20);
    bar(frame, timber, [x, eaves - .76], [x - sign * Math.min(.30, clear * .21), eaves - .43], 0, .086, .14, true);
  }
  if (!seat) return;
  const length = clear - .04;
  box(frame, timber, 0, base + .43, .12, length, .11, .44);
  box(frame, timber, 0, base + .95, -.085, length, .10, .16);
  box(frame, timber, 0, base + .57, -.025, length, .074, .10);
  const rails = Math.max(2, Math.ceil(length / .48));
  for (let i = 0; i <= rails; i++) {
    const x = (i / rails - .5) * length * .92;
    link(frame, timber, [x, base + .44, .007], [x, base + .95, -.085], .039, .036, 4);
    if (i % Math.max(1, Math.ceil(rails / 2)) === 0) box(frame, timber, x, base + .20, .09, .09, .38, .125);
  }
}
