import {
  Box3, BufferAttribute, BufferGeometry, CylinderGeometry, DoubleSide, InstancedMesh, Line3,
  Matrix4, Mesh, Ray, SkinnedMesh, Vector3,
} from 'three';
import { MeshBVH } from 'three-mesh-bvh';

/** @typedef {import('three').Object3D} Object3D */
/** @typedef {Object3D | readonly Object3D[]} Layer */
/** @typedef {{walkable?: Layer, blockers?: Layer}} Layers */

/** @param {Object3D} node */
function excluded(node) {
  const d = node.userData;
  return d.collision === false || d.dynamic || d.staticEmbankment === false ||
    d.plantKind || d.plantGround || d.plantLevels ||
    d.farPlant || d.treeDetail != null || d.sprayLayer || d.grass || d.vegetation ||
    node instanceof SkinnedMesh || (node instanceof Mesh && !!node.geometry.attributes.plantFlex);
}

// Terrain tiles share a large position buffer. Copy only the referenced triangles,
// leaving render indices, material groups and shared geometry untouched.
/** @param {Layer} roots @param {Set<Object3D>} seen */
function buildTree(roots, seen, markSolids = false) {
  /** @type {Array<{node: Mesh, index: BufferAttribute | null, position: BufferAttribute | import('three').InterleavedBufferAttribute, start: number, count: number}>} */
  const parts = [];
  let vertices = 0;
  /** @param {Object3D} node */
  function collect(node) {
    if (seen.has(node) || excluded(node)) return;
    seen.add(node);
    node.updateWorldMatrix(false, false);
    if (node instanceof Mesh) {
      const { index, attributes, drawRange } = node.geometry;
      const position = attributes.position;
      if (position) {
        const start = drawRange.start;
        const end = Math.min(start + drawRange.count, index?.count ?? position.count);
        const count = 3 * Math.floor((end - start) / 3);
        if (count > 0) {
          parts.push({ node, index, position, start, count });
          vertices += count * (node instanceof InstancedMesh ? node.count : 1);
        }
      }
    }
    for (const child of node.children) collect(child);
  }
  for (const root of Array.isArray(roots) ? roots : [roots]) {
    let ancestor = root.parent;
    while (ancestor && !excluded(ancestor)) ancestor = ancestor.parent;
    if (ancestor) continue;
    root.parent?.updateWorldMatrix(true, false);
    collect(root);
  }
  if (!vertices) return null;

  const data = new Float32Array(vertices * 3);
  const closed = markSolids ? new Uint8Array(vertices / 3) : null;
  const point = new Vector3(), world = new Matrix4();
  let offset = 0;
  for (const { node, index, position, start, count } of parts) {
    const instances = node instanceof InstancedMesh ? node.count : 1;
    for (let i = 0; i < instances; i++) {
      if (node instanceof InstancedMesh) {
        node.getMatrixAt(i, world);
        world.premultiply(node.matrixWorld);
      } else world.copy(node.matrixWorld);
      const flip = world.determinant() < 0;
      const g = node.geometry;
      if (closed) {
        // Batched architecture keeps closed components as index ranges. Open
        // wall sheets still collide on both sides but have no solid interior.
        const solid = g.type === 'BoxGeometry' || g.type === 'ExtrudeGeometry' ||
          (g instanceof CylinderGeometry && !g.parameters.openEnded) || node.userData.closed === true;
        const spans = g.userData.closedSpans ?? (solid ? [[0, index?.count ?? position.count]] : []);
        for (const [lo, hi] of spans) {
          if (lo >= start && hi <= start + count) closed.fill(1, offset / 9 + (lo - start) / 3, offset / 9 + (hi - start) / 3);
        }
      }
      const deck = !markSolids && !node.userData.pavingOnly && node.userData.staticEmbankment && g.attributes.roadProfile;
      for (let j = 0; j < count; j++) {
        // Only the middle two strips of each six-strip embankment are paved.
        if (deck && ((start + j) % 36 < 12 || (start + j) % 36 >= 24)) continue;
        const k = start + (flip ? j + 2 - 2 * (j % 3) : j);
        point.fromBufferAttribute(position, index ? index.getX(k) : k).applyMatrix4(world).toArray(data, offset);
        offset += 3;
      }
    }
  }
  if (!offset) return null;
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(offset === data.length ? data : data.slice(0, offset), 3));
  if (closed?.includes(1)) geometry.userData.closed = closed;
  return new MeshBVH(geometry, { indirect: true });
}

const escapeDirections = [new Vector3(1, 0, 0), new Vector3(-1, 0, 0),
  new Vector3(0, 0, 1), new Vector3(0, 0, -1)];

// Spawn, teleports and rebuilds can put the whole capsule inside masonry,
// where a nearest-surface test alone would push it deeper into the wall.
/** @param {MeshBVH | null} walls @param {Vector3} feet @param {number} height @param {number} r */
function solidExit(walls, feet, height, r) {
  const closed = walls?.geometry.userData.closed;
  if (!walls || !closed) return null;
  const ray = new Ray();
  for (const y of [height / 2, r, height - r]) {
    ray.origin.copy(feet).y += y;
    if (!walls.geometry.boundingBox?.containsPoint(ray.origin)) continue;
    let best = Infinity, exit = null;
    for (const dir of escapeDirections) {
      ray.direction.copy(dir);
      const hits = walls.raycast(ray, DoubleSide, 0, best).sort((a, b) => a.distance - b.distance);
      const hit = hits.find(h => h.faceIndex != null && closed[h.faceIndex]);
      if (!hit?.face) continue;
      const outward = hit.face.normal.dot(dir);
      if (outward <= 0) continue;
      const distance = hit.distance + r / outward;
      if (distance < best) {
        best = distance;
        exit = dir.clone().multiplyScalar(distance);
      }
    }
    if (exit) return exit;
  }
  return null;
}

/**
 * All contact queries use world coordinates and share scratch space per walker.
 * @param {number} radius @param {number} height @param {number} minUp
 */
function capsuleQueries(radius, height, minUp) {
  let decks=null;
  const bounds = new Box3(), axis = new Line3(), vertical = new Ray(new Vector3(), new Vector3(0, 1, 0));
  const surface = new Vector3(), center = new Vector3(), normal = new Vector3();
  const contact = { normal: new Vector3(), depth: 0 };
  const eps = radius * 1e-5;
  /** @param {Box3} box */
  const intersectsBounds = box => bounds.intersectsBox(box);

  // Test the axis crossing a face as well as endpoint and edge distances.
  // Extending the axis also tests the complete path of a vertical snap or lift.
  /** @param {import('three-mesh-bvh').ExtendedTriangle} tri */
  function hitTriangle(tri) {
    tri.getNormal(normal);
    if (!normal.lengthSq()) return;
    let depth;
    if (vertical.intersectTriangle(tri.a, tri.b, tri.c, false, surface) && surface.y < axis.end.y) {
      axis.getCenter(center).sub(surface);
      if (normal.dot(center) < 0) normal.negate();
      depth = radius + Math.abs(normal.y) * Math.min(surface.y - axis.start.y, axis.end.y - surface.y);
    } else {
      const distance = tri.closestPointToSegment(axis, surface, center);
      depth = radius - distance;
      if (depth <= contact.depth) return;
      if (distance > eps) normal.subVectors(center, surface).divideScalar(distance);
    }
    if (depth > contact.depth) {
      contact.depth = depth;
      contact.normal.copy(normal);
    }
  }
  const penetration = { intersectsBounds, intersectsTriangle: hitTriangle };
  /** @param {MeshBVH | null} ground @param {MeshBVH | null} walls @param {Vector3} feet */
  function overlap(ground, walls, feet, extraHeight = 0) {
    axis.start.copy(feet).y += radius;
    axis.end.copy(feet).y += height - radius + extraHeight;
    vertical.origin.copy(axis.start);
    bounds.set(axis.start, axis.end).expandByScalar(radius);
    contact.depth = eps;
    walls?.shapecast(penetration);
    ground?.shapecast(penetration);
    decks?.shapecast(penetration);
    return contact.depth > eps ? contact : null;
  }

  // Sweep the lower hemisphere down. Its first touch can be on a face,
  // a tread edge or a vertex. A center ray alone misses the latter two.
  const support = { y: -Infinity, top: -Infinity, sloped: false };
  const foot = new Vector3();
  let highest = 0, lowest = 0;
  /** @param {number} y @param {number} top */
  function accept(y, top) {
    if (y > support.y && y >= lowest && y <= highest) {
      support.y = y;
      support.top = top;
      support.sloped = normal.y < 1 - 1e-10;
    }
  }
  /** @param {Vector3} a @param {Vector3} b */
  function edge(a, b) {
    // Maximize edge height + the hemisphere's vertical reach along the edge.
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
    const lengthSq = dx * dx + dz * dz;
    if (!lengthSq) return;
    const x = foot.x - a.x, z = foot.z - a.z;
    const cross = x * dz - z * dx;
    const chordSq = radius * radius - cross * cross / lengthSq;
    if (chordSq <= 0) return;
    const t = Math.max(0, Math.min(1, (x * dx + z * dz) / lengthSq +
      dy * Math.sqrt(chordSq / (lengthSq * (lengthSq + dy * dy)))));
    const reachSq = radius * radius - (x - t * dx) ** 2 - (z - t * dz) ** 2;
    const top = a.y + dy * t;
    if (reachSq <= 0) return;
    accept(top + Math.sqrt(reachSq) - radius, top);
  }
  /** @param {import('three').Triangle} tri */
  function supportTriangle(tri) {
    tri.getNormal(normal);
    if (normal.y < minUp) return;
    const { a, b, c } = tri;
    const planeY = a.y - ((foot.x - a.x) * normal.x + (foot.z - a.z) * normal.z) / normal.y;
    const y = planeY + radius * (1 / normal.y - 1);
    if (y < lowest || y <= support.y) return;
    surface.set(foot.x, y + radius, foot.z).addScaledVector(normal, -radius);
    if (tri.containsPoint(surface)) accept(y, y);
    else {
      edge(a, b);
      edge(b, c);
      edge(c, a);
    }
  }
  const sweep = { intersectsBounds, intersectsTriangle: supportTriangle };
  /** @param {MeshBVH | null} tree @param {Vector3} p @param {number} up @param {number} down */
  function floor(tree, p, up, down) {
    foot.copy(p);
    highest = p.y + up + eps;
    lowest = p.y - down - eps;
    bounds.min.set(p.x - radius, lowest, p.z - radius);
    bounds.max.set(p.x + radius, highest + radius, p.z + radius);
    support.y = -Infinity;
    tree?.shapecast(sweep);
    decks?.shapecast(sweep);
    return support.y > -Infinity ? support : null;
  }
  function setDecks(next) {
    decks?.geometry.dispose();
    decks=next;
  }
  return { floor, overlap, eps, setDecks };
}

const movementKeys = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown',
  'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight', 'Space']);

/**
 * Create an independent Y-up walker. Position is the capsule bottom in world
 * coordinates. All other lengths and speeds use metres and seconds. Pass
 * unitsPerMeter: meters(1) for the lake. The host retains camera rotation.
 * @param {Layers & {
 *   position?: Vector3, camera?: import('three').Camera, mode?: 'first' | 'third',
 *   keys?: ReadonlySet<string>, eventTarget?: EventTarget | null, enabled?: boolean,
 *   unitsPerMeter?: number, radius?: number, height?: number, eyeHeight?: number,
 *   stepHeight?: number, snapDistance?: number, maxSlopeDeg?: number,
 *   speed?: number, sprintSpeed?: number, gravity?: number, followDistance?: number
 * }} [options]
 */
export function initWalker(options = {}) {
  const {
    camera, mode = 'first', enabled: initialEnabled = true, unitsPerMeter: unit = 1,
    radius = .3, height = 1.8, eyeHeight = 1.65, stepHeight = .35, snapDistance = .4,
    maxSlopeDeg = 45, speed = 3, sprintSpeed = 6, gravity = 9.81, followDistance = 3,
    eventTarget = typeof window === 'undefined' ? null : window,
  } = options;
  if (![unit, radius, height, eyeHeight, stepHeight, snapDistance, maxSlopeDeg, speed,
    sprintSpeed, gravity, followDistance].every(n => Number.isFinite(n) && n >= 0) ||
    !unit || !radius || height < 2 * radius || maxSlopeDeg >= 90) {
    throw new RangeError('无效的步行参数');
  }
  const r = radius * unit, step = stepHeight * unit, snap = snapDistance * unit;
  const slope = maxSlopeDeg * Math.PI / 180;
  const maxGrade = Math.tan(slope);
  const { floor, overlap, eps, setDecks } = capsuleQueries(r, height * unit, Math.cos(slope) - 1e-7);
  const position = options.position?.clone() ?? new Vector3();
  const lastPosition = new Vector3(NaN, NaN, NaN);
  const forward = new Vector3(0, 0, -1), motion = new Vector3(), candidate = new Vector3();
  const cameraRay = new Ray();
  let jumpHeld=false, jumpQueued=false;
  function requestJump() {
    if (enabled && grounded) jumpQueued=true;
  }
  let enabled = initialEnabled, grounded = false, fallSpeed = 0, treadY = 0, onRamp = false;
  /** @type {MeshBVH | null} */
  let ground = null;
  /** @type {MeshBVH | null} */
  let walls = null;

  /** Replace both static layers. A duplicate mesh belongs to blockers. @param {Layers} layers */
  function rebuildCollider({ walkable = [], blockers = [] }) {
    setDecks(null);
    const seen = new Set();
    const nextWalls = buildTree(blockers, seen, true);
    const nextGround = buildTree(walkable, seen);
    walls?.geometry.dispose();
    ground?.geometry.dispose();
    walls = nextWalls;
    ground = nextGround;
    lastPosition.setScalar(NaN);
    grounded = false;
    fallSpeed = 0;
  }

  // Snapshot only visible construction surfaces, with their live draw range and world transform.
  function updateDecks(surfaces) {
    const copies=[];
    for (const surface of surfaces) {
      if (!surface.visible || !surface.parent?.visible || !surface.geometry.drawRange.count) continue;
      surface.updateWorldMatrix(true,false);
      const copy=new Mesh(surface.geometry,surface.material);
      copy.matrixAutoUpdate=false;
      copy.matrixWorld.copy(surface.matrixWorld);
      copy.matrixWorldAutoUpdate=false;
      if (surface.userData.staticEmbankment===false) copy.userData.staticEmbankment=true;
      copies.push(copy);
    }
    setDecks(buildTree(copies,new Set()));
  }

  function syncCamera() {
    if (!camera || !enabled) return;
    cameraRay.origin.copy(position).y += eyeHeight * unit;
    let distance = 0;
    if (mode === 'third') {
      camera.getWorldDirection(cameraRay.direction).negate();
      distance = followDistance * unit;
      for (const tree of [walls, ground]) {
        const hit = tree?.raycastFirst(cameraRay, DoubleSide, 0, distance);
        if (hit) distance = Math.max(0, hit.distance - r * .5);
      }
    }
    cameraRay.at(distance, camera.position);
    camera.parent?.worldToLocal(camera.position);
    camera.updateWorldMatrix(false, false);
  }

  /** Snap at fixed X/Z. Upward recovery is limited to stepHeight.
   * @param {number} [maxDrop] Maximum drop in metres. Defaults to unlimited for spawn.
   */
  function snapToWalkableGround(maxDrop = Infinity) {
    if (!(maxDrop >= 0)) throw new RangeError('贴地距离必须非负');
    const support = floor(ground, position, step, maxDrop * unit);
    grounded = false;
    if (!support || support.top > position.y + step + eps) return false;
    candidate.copy(position).y = support.y;
    // Sweep the whole capsule through the drop so an intervening slab stops a snap.
    if (overlap(ground, walls, candidate, Math.max(0, position.y - candidate.y))) return false;
    if (solidExit(walls, candidate, height * unit, r)) return false;
    position.copy(candidate);
    lastPosition.copy(position);
    setSupport(support);
    syncCamera();
    return true;
  }

  /** @param {ReturnType<typeof floor>} support */
  function setSupport(support) {
    grounded = !!support;
    if (support) {
      treadY = support.top;
      onRamp = support.sloped;
      fallSpeed = 0;
    }
  }

  // Resolve one constraint at a time. Horizontal correction on walls and steep
  // slopes preserves tangential motion without turning the push into a climb.
  /** @param {Vector3} p @param {boolean} lateral */
  function resolve(p, lateral) {
    for (let i = 0; i < 8; i++) {
      const hit = overlap(ground, walls, p);
      if (!hit) return true;
      const { normal, depth } = hit;
      if (lateral) {
        const horizontalSq = normal.x ** 2 + normal.z ** 2;
        if (horizontalSq < 1e-6) return false;
        // A grazing contact on a low curb has an almost vertical normal. Limit
        // its correction to the inward travel so it cannot launch us backwards.
        const inward = (position.x - p.x) * normal.x + (position.z - p.z) * normal.z;
        if (inward <= 0) return false;
        const scale = Math.min(depth, inward) / horizontalSq;
        p.x += normal.x * scale;
        p.z += normal.z * scale;
      } else p.addScaledVector(normal, depth);
    }
    return !overlap(ground, walls, p);
  }

  /** @param {number} dt */
  function move(dt) {
    candidate.copy(position).addScaledVector(motion, dt);
    const slopeRise = motion.length() * dt * maxGrade;
    if (grounded) {
      const support = floor(ground, candidate, Math.max(step, slopeRise), snap);
      if (support) {
        // A tread is measured from the preceding tread, even while the lower
        // hemisphere is still rounding its edge. Only ramps get a slope allowance.
        const ramp = (onRamp || support.sloped) && support.y - position.y <= slopeRise + eps;
        const lift = (ramp ? support.y : support.top) - position.y;
        if (support.y <= position.y + eps || ((ramp || support.top - treadY <= step + eps) &&
          !overlap(ground, walls, position, lift))) {
          candidate.y = support.y;
        }
      }
    }
    if (!resolve(candidate, true)) return;
    // Wall sliding can change the supporting triangle. Recheck at the final X/Z.
    const support = fallSpeed<0 ? null : floor(ground, candidate, eps, grounded ? snap : 0);
    if (support) {
      const drop = candidate.y - support.y;
      candidate.y = support.y;
      if (drop > eps && overlap(ground, walls, candidate, drop)) return;
    }
    setSupport(support);
    position.copy(candidate);
  }

  /** @param {number} dt */
  function fall(dt) {
    fallSpeed = Math.min(50 * unit, fallSpeed + gravity * unit * dt);
    const drop = fallSpeed * dt;
    if (drop<0) {
      candidate.copy(position).y-=drop;
      if (!resolve(candidate,false)) { fallSpeed=0; return; }
      if (candidate.y<position.y-drop-eps) fallSpeed=0;
      position.copy(candidate);
      return;
    }
    const support = floor(ground, position, eps, drop);
    candidate.copy(position).y = support?.y ?? position.y - drop;
    if (!resolve(candidate, false)) return;
    if (support || candidate.y > position.y - drop + eps) {
      fallSpeed = 0;
      setSupport(floor(ground, candidate, eps, eps));
    }
    position.copy(candidate);
  }

  const pressed = new Set();
  const keys = options.keys ?? pressed;
  const target = options.keys ? null : eventTarget;
  /** @param {Event} event */
  function keyDown(event) {
    const key = /** @type {KeyboardEvent} */ (event);
    if (!enabled || key.defaultPrevented || key.metaKey || key.ctrlKey || key.altKey || !movementKeys.has(key.code)) return;
    if (/** @type {HTMLElement | null} */ (key.target)?.closest?.('input, textarea, select, [contenteditable]')) return;
    if (key.code==='Space' || key.code.startsWith('Arrow')) key.preventDefault();
    if (key.code==='Space' && !key.repeat) requestJump();
    pressed.add(key.code);
  }
  /** @param {Event} event */
  function keyUp(event) { pressed.delete(/** @type {KeyboardEvent} */ (event).code); }
  function resetKeys() { pressed.clear(); jumpQueued=false; }
  /** @param {boolean} value */
  function setEnabled(value) {
    enabled = value;
    if (!enabled) {
      resetKeys();
      jumpHeld=false;
      fallSpeed = 0;
    }
  }

  /** @param {number} dt Elapsed seconds. Discard stale time after a suspended tab. */
  function update(dt) {
    if (!enabled || !Number.isFinite(dt) || dt < 0) return;
    dt = Math.min(dt, .25);
    if (camera) {
      camera.getWorldDirection(forward).y = 0;
      if (forward.lengthSq() < 1e-10) forward.set(0, 0, -1);
      forward.normalize();
    }
    const f = Number(keys.has('KeyW') || keys.has('ArrowUp')) - Number(keys.has('KeyS') || keys.has('ArrowDown'));
    const s = Number(keys.has('KeyD') || keys.has('ArrowRight')) - Number(keys.has('KeyA') || keys.has('ArrowLeft'));
    const pace = keys.has('ShiftLeft') || keys.has('ShiftRight') ? sprintSpeed : speed;
    motion.set(f * forward.x - s * forward.z, 0, f * forward.z + s * forward.x).normalize().multiplyScalar(pace * unit);
    if (!lastPosition.equals(position)) {
      const exit = solidExit(walls, position, height * unit, r);
      if (exit) position.add(exit);
      resolve(position, false);
      fallSpeed = 0;
    }
    if (fallSpeed>=0) setSupport(floor(ground, position, eps, eps));
    const jumping=keys.has('Space');
    if ((jumpQueued || (jumping && !jumpHeld)) && grounded && gravity>0) {
      fallSpeed=-Math.sqrt(2*gravity*1.25)*unit;
      grounded=false;
    }
    jumpQueued=false;
    jumpHeld=jumping;
    // Bound displacement by the capsule radius even when sprinting or falling.
    const maxSpeed = Math.max(motion.length(), Math.min(50, Math.abs(fallSpeed) / unit + gravity * dt) * unit);
    const steps = Math.max(1, Math.ceil(dt * 60), Math.ceil(dt * maxSpeed / (.4 * r)));
    for (let i = 0; i < steps; i++) {
      if (motion.lengthSq()) move(dt / steps);
      if (!grounded) fall(dt / steps);
    }
    lastPosition.copy(position);
    syncCamera();
  }

  function dispose() {
    setEnabled(false);
    target?.removeEventListener('keydown', keyDown);
    target?.removeEventListener('keyup', keyUp);
    target?.removeEventListener('blur', resetKeys);
    rebuildCollider({});
  }

  rebuildCollider(options);
  target?.addEventListener('keydown', keyDown);
  target?.addEventListener('keyup', keyUp);
  target?.addEventListener('blur', resetKeys);
  return {
    position, get grounded() { return grounded; }, get enabled() { return enabled; },
    rebuildCollider, updateDecks, snapToWalkableGround, requestJump, update, setEnabled, dispose,
  };
}
