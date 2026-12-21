import assert from 'node:assert/strict';
import test from 'node:test';
import { BoxGeometry, Group, InstancedMesh, MathUtils, Matrix4, Mesh, PerspectiveCamera, PlaneGeometry, Vector3 } from 'three';
import { initWalker } from '../src/ground-walker.js';

function box(width, height, depth, x, y, z = 0) {
  const mesh = new Mesh(new BoxGeometry(width, height, depth));
  mesh.position.set(x, y, z);
  return mesh;
}

const floor = () => box(20, 1, 20, 0, -.5);
const near = (actual, expected, tolerance = .002) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} ≈ ${expected}`);

function advance(walker, frames = 60, dt = 1 / 60) {
  for (let i = 0; i < frames; i++) walker.update(dt);
}

test('疾跑起跳、空中转向、落地再跳，长按空格不会反复起跳',()=>{
  const keys=new Set(['ShiftRight','KeyW','Space']);
  const walker=initWalker({walkable:floor(),keys,gravity:19,sprintSpeed:14});
  advance(walker,18);
  assert.ok(!walker.grounded && walker.position.y>1.1);
  near(walker.position.z,-4.2);
  keys.delete('KeyW');
  keys.add('KeyD');
  advance(walker,15);
  near(walker.position.x,3.5);
  keys.delete('KeyD');
  advance(walker,40);
  assert.ok(walker.grounded);
  near(walker.position.y,0);
  keys.delete('Space');
  advance(walker,2);
  keys.add('Space');
  advance(walker,18);
  assert.ok(walker.position.y>1.1);
  walker.dispose();
});

test('低矮屋檐下起跳会碰顶落回地面',()=>{
  const walker=initWalker({walkable:floor(),blockers:box(8,.12,8,0,2.35),keys:new Set(['Space'])});
  let peak=0;
  for(let i=0;i<70;i++) {
    walker.update(1/60);
    peak=Math.max(peak,walker.position.y);
  }
  assert.ok(peak>.2 && peak<.51);
  assert.ok(walker.grounded);
  walker.dispose();
});

test('贴地只看指定图层，保留铺装路，跳过植被子树与草地，重建后清除旧地面', () => {
  const scene = new Group(), road = box(8, .2, 8, 0, .1), grove = new Group();
  road.userData.plantWalkway = true;
  const grass = box(8, .1, 8, 0, .25);
  grass.userData.plantGround = true;
  grove.userData.plantKind = 'ezMaple';
  grove.add(box(.4, 3, 2, 1, 1.5));
  scene.position.set(14, .5, 0);
  scene.add(road, grass, grove, box(.4, 3, 2, 2, 1.5));
  const walker = initWalker({ walkable: [road, grass], blockers: grove,
    position: new Vector3(14, 2, 0), keys: new Set(['ArrowRight']) });
  assert.equal(walker.snapToWalkableGround(), true);
  near(walker.position.y, .7);
  advance(walker);
  assert.ok(walker.position.x > 16.5);
  assert.equal(walker.grounded, true);
  walker.rebuildCollider({ walkable: [], blockers: [] });
  assert.equal(walker.snapToWalkableGround(), false);
  assert.equal(walker.grounded, false);
  walker.dispose();
});

test('贴地距离限制生效，空中下落后停在箱体顶面', () => {
  const walker = initWalker({ walkable: floor() });
  walker.position.set(0, 2, 0);
  assert.equal(walker.snapToWalkableGround(.3), false);
  near(walker.position.y, 2);
  advance(walker, 90);
  near(walker.position.y, 0);
  assert.equal(walker.grounded, true);
  walker.dispose();
});

test('胶囊高速冲刺停在薄墙外，斜向输入沿墙滑动', () => {
  const keys = new Set(['KeyD', 'ShiftLeft']);
  const walker = initWalker({ walkable: floor(), blockers: box(.01, 3, 12, 1.3, 1.5),
    keys, radius: .3, sprintSpeed: 40 });
  walker.snapToWalkableGround();
  advance(walker, 6, .05);
  near(walker.position.x, .995, .01);
  keys.delete('ShiftLeft');
  keys.add('KeyW');
  advance(walker, 30);
  assert.ok(walker.position.z < -.6);
  near(walker.position.x, .995, .01);
  near(walker.position.y, 0);
  walker.dispose();
});

test('静止时将已经嵌入墙面的胶囊推离', () => {
  const walker = initWalker({ walkable: floor(), blockers: box(1, 3, 6, 1.5, 1.5), radius: .3 });
  walker.position.set(.83, 0, 0);
  advance(walker, 5);
  near(walker.position.x, .7, .01);
  near(walker.position.y, 0);
  walker.dispose();
});

test('抬脚登上低阶并落回地面，阻止跨越过高台阶、硬质台基和低梁下的台阶', () => {
  for (const kind of ['low', 'high', 'base', 'ceiling']) {
    const height = kind === 'high' ? .5 : .26;
    const step = box(5, height, 8, 3.5, height / 2);
    const walkable = kind === 'base' ? [floor()] : [floor(), step];
    const blockers = kind === 'base' ? [step] : [];
    if (kind === 'ceiling') blockers.push(box(8, .2, 8, 2, 1.98));
    const keys = new Set(['KeyD']);
    const walker = initWalker({ walkable, blockers, keys, height: 1.8, stepHeight: .35 });
    walker.snapToWalkableGround();
    advance(walker);
    if (kind === 'low') {
      assert.ok(walker.position.x > 2);
      near(walker.position.y, height);
      keys.clear();
      keys.add('KeyA');
      advance(walker, 75);
      assert.ok(walker.position.x < .5);
    } else {
      assert.ok(walker.position.x < 1, kind);
    }
    near(walker.position.y, 0);
    assert.equal(walker.grounded, true);
    walker.dispose();
  }
});

test('胶囊沿缓坡上行，坡度超过上限时不能连续抬升', () => {
  for (const degrees of [24, 55]) {
    const angle = MathUtils.degToRad(degrees);
    const ramp = new Mesh(new PlaneGeometry(10, 8));
    ramp.rotation.set(-Math.PI / 2, 0, angle, 'ZXY');
    ramp.position.set(5 * Math.cos(angle), 5 * Math.sin(angle), 0);
    const walker = initWalker({ walkable: [floor(), ramp], keys: new Set(['KeyD']),
      position: new Vector3(-1, 0, 0), radius: .3, maxSlopeDeg: 35 });
    walker.snapToWalkableGround();
    advance(walker);
    if (degrees === 24) {
      assert.ok(walker.position.x > 1);
      // 斜面与下半球相切时，脚底比中轴处的坡面高 r(sec θ − 1)。
      near(walker.position.y, walker.position.x * Math.tan(angle) + .3 * (1 / Math.cos(angle) - 1), .01);
    } else {
      assert.ok(walker.position.x <= .01);
      near(walker.position.y, 0);
    }
    assert.equal(walker.grounded, true);
    walker.dispose();
  }
});

test('方向键与 WASD 等速，斜行归一化，冲刺增速，禁用后停止并可恢复', () => {
  function move(...codes) {
    const keys = new Set(codes);
    const walker = initWalker({ walkable: floor(), keys, speed: 3, sprintSpeed: 6 });
    walker.snapToWalkableGround();
    walker.setEnabled(false);
    advance(walker, 12);
    assert.equal(walker.enabled, false);
    near(walker.position.length(), 0);
    walker.setEnabled(true);
    for (const code of codes) keys.add(code);
    advance(walker);
    const result = walker.position.clone();
    walker.dispose();
    return result;
  }
  const straight = move('KeyW'), diagonal = move('ArrowUp', 'ArrowLeft');
  assert.ok(straight.z < -2.5 && diagonal.x < -1.5 && diagonal.z < -1.5);
  near(diagonal.length(), straight.length(), .01);
  assert.ok(move('KeyS', 'ShiftRight').z > 1.7 * straight.length());
});

test('键盘抬键和窗口失焦都会结束移动', () => {
  const eventTarget = new EventTarget();
  const key = type => eventTarget.dispatchEvent(Object.assign(new Event(type), { code: 'ArrowDown' }));
  const walker = initWalker({ walkable: floor(), eventTarget });
  walker.snapToWalkableGround();
  for (const end of ['keyup', 'blur']) {
    const start = walker.position.z;
    key('keydown');
    advance(walker, 20);
    assert.ok(walker.position.z > start + .3);
    key(end);
    advance(walker, 30);
    const rest = walker.position.z;
    advance(walker, 20);
    near(walker.position.z, rest);
  }
  walker.dispose();
});

test('第一与第三人称均沿相机朝向行走，按世界比例定位相机', () => {
  for (const mode of /** @type {const} */ (['first', 'third'])) {
    const camera = new PerspectiveCamera();
    camera.rotation.y = -Math.PI / 2;
    const walker = initWalker({ walkable: floor(), keys: new Set(['KeyW']),
      mode, camera, unitsPerMeter: .025, eyeHeight: 1.65, speed: 3 });
    walker.snapToWalkableGround();
    advance(walker);
    assert.ok(walker.position.x > .06 && walker.position.x < .08);
    near(walker.position.z, 0);
    if (mode === 'first') {
      near(camera.position.x, walker.position.x);
      near(camera.position.y, 1.65 * .025);
    } else {
      assert.ok(camera.position.x < walker.position.x - .01);
    }
    walker.dispose();
  }
});

test('坡度容差不能放宽直角台阶的高度上限', () => {
  const walkable = [floor(), box(5, .04, 8, 3.5, .02)];
  for (const stepHeight of [0, .03, .04]) {
    const walker = initWalker({ walkable, stepHeight, keys: new Set(['KeyD']) });
    advance(walker);
    const allowed = stepHeight === .04;
    assert.ok(allowed ? walker.position.x > 2 : walker.position.x < 1);
    near(walker.position.y, allowed ? .04 : 0);
    assert.equal(walker.grounded, true);
    walker.dispose();
  }
});

test('开启或关闭抬阶时，斜向贴墙都能沿 30° 坡上行', () => {
  const angle = Math.PI / 6, ramp = new Mesh(new PlaneGeometry(10, 8));
  ramp.rotation.set(-Math.PI / 2, 0, angle, 'ZXY');
  ramp.position.set(5 * Math.cos(angle), 5 * Math.sin(angle), 0);
  for (const stepHeight of [0, .35]) {
    const walker = initWalker({ walkable: [floor(), ramp], blockers: box(14, 10, .02, 0, 3, .01),
      keys: new Set(['KeyD', 'KeyS']), position: new Vector3(-1, 0, -.3), stepHeight });
    advance(walker, 120);
    assert.ok(walker.position.x > 2);
    near(walker.position.z, -.3);
    near(walker.position.y, walker.position.x * Math.tan(angle) + .3 * (1 / Math.cos(angle) - 1));
    assert.equal(walker.grounded, true);
    walker.dispose();
  }
});

test('出生在封闭墙体内时，胶囊沿侧面推出并保持贴地', () => {
  for (const x of [1.05, 1.5]) {
    const walker = initWalker({ walkable: floor(), blockers: box(1, 3, 6, 1.5, 1.5),
      position: new Vector3(x, 0, 0), radius: .3 });
    advance(walker, 5);
    assert.ok(walker.position.x <= .701 || walker.position.x >= 2.299, '初始 x=' + x);
    near(walker.position.y, 0);
    assert.equal(walker.grounded, true);
    walker.dispose();
  }
});

test('单面三角网格从正反两侧都能阻挡冲刺', () => {
  const wall = new Mesh(new PlaneGeometry(6, 3));
  wall.position.y = 1.5;
  for (const sign of [-1, 1]) {
    const walker = initWalker({ walkable: floor(), blockers: wall, position: new Vector3(0, 0, sign),
      keys: new Set([sign > 0 ? 'KeyW' : 'KeyS', 'ShiftRight']), sprintSpeed: 30 });
    advance(walker, 3, .1);
    near(walker.position.z, sign * .3);
    walker.dispose();
  }
});

test('贴地路径经过硬质台基时保留原位', () => {
  const walker = initWalker({ walkable: floor(), blockers: box(4, .1, 4, 0, 3),
    position: new Vector3(0, 5, 0) });
  assert.equal(walker.snapToWalkableGround(), false);
  near(walker.position.y, 5);
  assert.equal(walker.grounded, false);
  walker.dispose();
});

test('在不同帧率下连续上下六级台阶', () => {
  const stairs = Array.from({ length: 6 }, (_, i) => {
    const width = i === 5 ? 2 : .3, height = .18 * (i + 1);
    return box(width, height, 4, 1 + .3 * i + width / 2, height / 2);
  });
  for (const fps of [15, 60, 144]) {
    const keys = new Set(['KeyD']);
    const walker = initWalker({ walkable: [floor(), ...stairs], keys, speed: 3 });
    advance(walker, fps, 1 / fps);
    near(walker.position.x, 3);
    near(walker.position.y, 6 * .18);
    assert.equal(walker.grounded, true);
    keys.delete('KeyD');
    keys.add('KeyA');
    advance(walker, fps, 1 / fps);
    near(walker.position.x, 0);
    near(walker.position.y, 0);
    assert.equal(walker.grounded, true);
    walker.dispose();
  }
});

test('冲刺擦过低台基边沿时停在原侧，不向后弹开', () => {
  const walker = initWalker({ walkable: floor(), blockers: box(5, .017, 8, 3.787, .0085),
    keys: new Set(['KeyD', 'ShiftLeft']) });
  for (let i = 0; i < 30; i++) {
    const before = walker.position.x;
    walker.update(1 / 60);
    assert.ok(walker.position.x >= before - 1e-6);
  }
  assert.ok(walker.position.x > 1 && walker.position.x < 1.287);
  near(walker.position.y, 0);
  walker.dispose();
});

test('关闭抬阶后仍可从缓坡连续走上齐平路面', () => {
  const angle = .1, ramp = new Mesh(new PlaneGeometry(1, 5));
  const run = Math.cos(angle), rise = Math.sin(angle);
  ramp.rotation.set(-Math.PI / 2, 0, angle, 'ZXY');
  ramp.position.set(run / 2, rise / 2, 0);
  const walker = initWalker({ walkable: [floor(), ramp, box(5, rise, 5, run + 2.5, rise / 2)],
    position: new Vector3(-.5, 0, 0), keys: new Set(['KeyD']), stepHeight: 0 });
  advance(walker);
  near(walker.position.x, 2.5);
  near(walker.position.y, rise);
  assert.equal(walker.grounded, true);
  walker.dispose();
});

test('保留实例变换和原始索引，第三人称相机遇墙收近，重建后恢复跟随距离', () => {
  const geometry = new BoxGeometry(5, 3, .1);
  const indices = geometry.index.array.slice();
  const walls = new InstancedMesh(geometry, undefined, 2);
  walls.setMatrixAt(0, new Matrix4().makeTranslation(0, 1.5, 1));
  walls.setMatrixAt(1, new Matrix4().makeTranslation(0, 1.5, -2));
  const camera = new PerspectiveCamera(), keys = new Set();
  const walkable = floor();
  const walker = initWalker({ camera, keys, walkable, blockers: walls, mode: 'third', followDistance: 3 });
  assert.ok(walker.snapToWalkableGround());
  assert.ok(camera.position.z > 0 && camera.position.z < .95);
  keys.add('KeyW');
  advance(walker);
  near(walker.position.z, -1.65);
  walker.rebuildCollider({ walkable });
  assert.ok(walker.snapToWalkableGround());
  near(camera.position.z - walker.position.z, 3);
  walker.dispose();
  assert.deepEqual(geometry.index.array, indices);
});

test('施工面按可见区段及桥梁实时升降更新，撤除后继续使用原地形',()=>{
  const root=new Group();
  const deck=new Mesh(new PlaneGeometry(4,2,2,1).rotateX(-Math.PI/2));
  root.add(deck);
  root.position.y=1;
  const walker=initWalker({walkable:floor(),eventTarget:null});
  function snap(x,y) {
    walker.position.set(x,y,0);
    return walker.snapToWalkableGround(.1);
  }
  deck.geometry.setDrawRange(0,6);
  walker.updateDecks([deck]);
  assert.ok(snap(-1,1));
  assert.equal(snap(1,1),false);
  deck.geometry.setDrawRange(0,12);
  root.position.y=1.8;
  walker.updateDecks([deck]);
  assert.ok(snap(1,1.8));
  assert.equal(snap(-1,1),false);
  root.visible=false;
  walker.updateDecks([deck]);
  assert.equal(snap(1,1.8),false);
  assert.ok(snap(1,0));
  walker.dispose();
});
