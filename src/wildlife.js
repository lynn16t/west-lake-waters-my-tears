import { loadModel } from './model-assets.js';
import * as T from 'three';
import { inLake, meters } from './world.js';

const wash = color => {
  const material = new T.MeshLambertMaterial({
    color,
    emissive: color,
    emissiveIntensity: 0.18,
    side: T.DoubleSide,
  });
  material.userData.shared = true;
  return material;
};
const pale = wash(0xb3b3a5);
const white = wash(0xf3efe2);
const dark = wash(0x232629);
const grey = wash(0x6e6c61);
const ochre = wash(0x918272);
const crimson = wash(0xc83428);
const sphere = new T.SphereGeometry(1,8,5);
sphere.userData.shared = true;
const smoothSphere = new T.SphereGeometry(1, 14, 10);
smoothSphere.userData.shared = true;

function ink(parent,material,x,y,z,sx,sy,sz) {
  const part = new T.Mesh(sphere,material);
  part.position.set(x,y,z);
  part.scale.set(sx,sy,sz);
  parent.add(part);
  return part;
}

function wingStroke(parent,material,points) {
  const outline = new T.Shape();
  points.forEach(([x,z],i)=>i ? outline.lineTo(x,z) : outline.moveTo(x,z));
  const geometry = new T.ShapeGeometry(outline);
  geometry.rotateX(-Math.PI/2);
  const wash = new T.Mesh(geometry,material);
  parent.add(wash);
  return wash;
}

function buildRedCrownedCrane(root, wings) {
  // Aerodynamic white torso + breast contour
  const torso = new T.Mesh(smoothSphere, white);
  torso.position.set(0, 0.082, 0.01);
  torso.scale.set(0.145, 0.118, 0.34);
  root.add(torso);

  const breast = new T.Mesh(smoothSphere, white);
  breast.position.set(0, 0.072, -0.20);
  breast.scale.set(0.105, 0.095, 0.16);
  root.add(breast);

  // Characteristic black tertial tail bustle of Grus japonensis
  const tail = new T.Mesh(smoothSphere, dark);
  tail.position.set(0, 0.095, 0.34);
  tail.rotation.x = 0.22;
  tail.scale.set(0.088, 0.056, 0.175);
  root.add(tail);

  // Graceful S-curved neck: ink-black lower/throat plume + white upper neck
  const lowerNeckCurve = new T.CatmullRomCurve3([
    new T.Vector3(0, 0.085, -0.25),
    new T.Vector3(0, 0.105, -0.37),
    new T.Vector3(0, 0.155, -0.47),
  ]);
  root.add(new T.Mesh(new T.TubeGeometry(lowerNeckCurve, 8, 0.041, 8, false), dark));

  const upperNeckCurve = new T.CatmullRomCurve3([
    new T.Vector3(0, 0.148, -0.45),
    new T.Vector3(0, 0.188, -0.55),
    new T.Vector3(0, 0.195, -0.64),
  ]);
  root.add(new T.Mesh(new T.TubeGeometry(upperNeckCurve, 8, 0.032, 8, false), white));

  // Refined head + signature cinnabar-red crown (丹顶) + dark eye accents + slender crane beak
  const head = new T.Mesh(smoothSphere, white);
  head.position.set(0, 0.196, -0.675);
  head.scale.set(0.044, 0.042, 0.062);
  root.add(head);

  const crown = new T.Mesh(smoothSphere, crimson);
  crown.position.set(0, 0.224, -0.668);
  crown.scale.set(0.028, 0.020, 0.038);
  root.add(crown);

  for (const ex of [-0.034, 0.034]) {
    const eye = new T.Mesh(sphere, dark);
    eye.position.set(ex, 0.200, -0.692);
    eye.scale.setScalar(0.011);
    root.add(eye);
  }

  const beakGeo = new T.ConeGeometry(0.014, 0.175, 8);
  beakGeo.rotateX(-Math.PI / 2);
  const beak = new T.Mesh(beakGeo, ochre);
  beak.position.set(0, 0.188, -0.805);
  root.add(beak);

  // Sculpted articulated wings: white inner covert airfoil + separated black primary flight feathers
  const upperSpan = 0.44;
  for (const side of [-1, 1]) {
    const shoulder = new T.Group();
    shoulder.position.set(side * 0.062, 0.102, -0.04);
    shoulder.scale.x = side;
    root.add(shoulder);

    wingStroke(shoulder, white, [
      [0, -0.14],
      [upperSpan * 0.48, -0.18],
      [upperSpan, -0.095],
      [upperSpan, 0.12],
      [upperSpan * 0.55, 0.21],
      [0, 0.15],
    ]);
    // Soft cambered covert feather volume along the leading edge
    const leadingEdge = new T.Mesh(smoothSphere, white);
    leadingEdge.position.set(upperSpan * 0.48, 0.012, -0.07);
    leadingEdge.scale.set(upperSpan * 0.48, 0.022, 0.095);
    shoulder.add(leadingEdge);

    const joint = new T.Group();
    joint.position.set(upperSpan, 0, 0);
    shoulder.add(joint);

    wingStroke(joint, white, [
      [0, -0.095],
      [0.24, -0.075],
      [0.22, 0.11],
      [0, 0.12],
    ]);
    wingStroke(joint, dark, [
      [0.14, -0.075],
      [0.36, -0.045],
      [0.54, 0.010],
      [0.50, 0.072],
      [0.41, 0.048],
      [0.45, 0.118],
      [0.35, 0.074],
      [0.38, 0.152],
      [0.27, 0.096],
      [0.28, 0.175],
      [0.16, 0.115],
    ]);
    wings.push([side, shoulder, joint]);
  }

  // Trailing slender ink-dark legs
  for (const lx of [-0.036, 0.036]) {
    const leg = new T.Mesh(new T.CylinderGeometry(0.008, 0.007, 0.44, 6), dark);
    leg.rotation.x = Math.PI / 2 - 0.06;
    leg.position.set(lx, 0.045, 0.48);
    root.add(leg);
  }
}

export function makeInkBird(parent,kind) {
  const root = new T.Group();
  parent.add(root);
  const duck = kind === 'duck';
  const black = kind === 'cormorant';
  const crane = kind === 'crane';
  const songbird = kind === 'songbird';
  const wings = [];
  if (crane) {
    const fallback=new T.Group();
    root.add(fallback);
    buildRedCrownedCrane(fallback, wings);
    const ready=loadModel('wildlife/crane_release').then(source=>{
      if (!source) return;
      const model=source.clone();
      const left=model.getObjectByName('wing_left'),right=model.getObjectByName('wing_right');
      if (!left || !right) return;
      root.remove(fallback);
      root.add(model);
      wings.length=0;
      wings.push([-1,left], [1,right]);
    });
    return {root,ready,pose};
  } else {
    const body = songbird ? ochre : duck ? grey : black ? dark : white;
    const breadth = duck ? .62 : black ? 1.31 : 1.06;
    const length = duck ? .53 : black ? .60 : .53;
    ink(root,body,0,.074,.01,length*.24,length*.19,length*.48);
    if (duck) {
      ink(root,pale,0,.107,.055,.105,.079,.168);
      ink(root,dark,0,.203,-.152,.062,.064,.07);
      ink(root,ochre,0,.187,-.229,.041,.019,.048);
    } else {
      const spread = .72;
      const neck = ink(root,body,0,.115,-length*.38,.051,.06,length*.30*spread);
      neck.rotation.x = -.30;
      ink(root,body,0,.13,-length*.6,.044,.048,.075);
      ink(root,black?grey:ochre,0,.125,-length*.71,.016,.016,length*.15);
      const tail = ink(root,black?dark:pale,0,.066,length*.37,length*.12,.032,length*.20);
      tail.rotation.x = .12;
      for (const side of [-1,1]) {
        const shoulder = new T.Group();
        shoulder.position.set(side*.043,.08,-.004);
        shoulder.scale.x = side;
        root.add(shoulder);
        const upper = breadth*.25;
        wingStroke(shoulder,body,[[0,-.10],[upper*.67,-.18],[upper,-.075],[upper,.09],[upper*.56,.20],[0,.12]]);
        const joint = new T.Group();
        joint.position.set(upper,0,0);
        shoulder.add(joint);
        wingStroke(joint,black ? dark : pale,[[0,-.075],[upper*.62,-.052],[upper*.96,.0],[upper*.91,.105],
          [upper*.80,.059],[upper*.73,.128],[upper*.64,.071],[upper*.55,.15],[upper*.43,.088],[upper*.36,.169],[0,.088]]);
        wings.push([side,shoulder,joint]);
      }
      if (!black) for (const x of [-.034,.034]) ink(root,dark,x,.037,length*.62,.009,.009,length*.37);
    }
    if (songbird) root.scale.setScalar(.28);
  }
  return {root,pose};
  function pose(time,phase = 0) {
      const beat = Math.sin(phase + time * (black ? 12.1 : crane ? 5.6 : 11.0));
      for (const [side,shoulder,joint] of wings) {
        shoulder.rotation.z = side*(beat*(crane ? .42 : .55)+.10);
        if (joint) joint.rotation.z = side*(beat*(crane ? .34 : .39)-.18);
      }
  }
}

function redBelliedSquirrel(parent) {
  const root = new T.Group();
  parent.add(root);
  ink(root,grey,0,.122,0,.064,.078,.123);
  ink(root,ochre,0,.09,-.018,.052,.057,.094);
  ink(root,grey,0,.168,-.105,.051,.054,.061);
  ink(root,dark,0,.155,-.159,.018,.016,.022);
  for (const x of [-.026,.026]) {
    ink(root,dark,x,.213,-.104,.016,.029,.015);
    ink(root,grey,x,.043,-.066,.021,.024,.055);
  }
  const tail = new T.Group();
  tail.position.set(0,.15,.094);
  root.add(tail);
  const brush = ink(tail,dark,0,.088,.070,.044,.075,.145);
  brush.rotation.x = -.73;
  ink(tail,grey,0,.137,.13,.035,.061,.075).rotation.x = -.52;
  return { root,tail };
}

export function wildlife(terrainHeight,surveyedWater) {
  const root = new T.Group();
  root.scale.setScalar(meters(1));
  const flyers = Array.from({length:3},()=>makeInkBird(root,'egret'));
  const winterFlock = Array.from({length:3},()=>makeInkBird(root,'cormorant'));
  const swimmers = Array.from({length:4},()=>makeInkBird(root,'duck'));
  const ripple = new T.MeshBasicMaterial({color:0xc6c7bc,transparent:true,opacity:.46,depthWrite:false,side:T.DoubleSide});
  for (const {root:bird} of swimmers) {
    for (const side of [-1,1]) wingStroke(bird,ripple,[[side*.06,.18],[side*.27,.66],[side*.43,1.06],[side*.22,.69]]).renderOrder = 1;
  }
  const squirrel = redBelliedSquirrel(root);
  let track = null;
  let anchors = [];
  let epoch = 0;
  let winter = false;
  let restart = true;
  const waterAt = (x,z) => {
    x=meters(x);
    z=meters(z);
    return (surveyedWater(x,z)??inLake(x,z)) && terrainHeight(x,z)<-meters(.35);
  };
  return {
    root,
    setChapter(chapter) {
      const [px,,pz] = chapter.position;
      const [vx,,vz] = chapter.view;
      const x = px/meters(1), z = pz/meters(1);
      const bearing = Math.atan2(px-vx,pz-vz);
      anchors = [];
      for (const radius of [14,22,38,58,86,124]) for (const offset of [.38,-.38,.72,-.72,1.25,-1.25,1.85,-1.85,2.5,-2.5,Math.PI]) {
        const a = bearing+offset;
        const xx = x+Math.sin(a)*radius, zz = z+Math.cos(a)*radius;
        if (waterAt(xx,zz) && anchors.every(point=>Math.hypot(point.x-xx,point.z-zz)>10)) anchors.push({x:xx,z:zz,angle:a});
        if (anchors.length >= 6) break;
      }
      anchors = anchors.slice(0,6);
      track = null;
      if (['plum','relic','rubble','today'].includes(chapter.id)) {
        for (const side of [1,-1]) {
          const across = bearing + side*Math.PI*.46;
          const start = [x+Math.sin(across)*4.2,z+Math.cos(across)*4.2];
          const end = [start[0]+Math.sin(bearing+.45)*6.6,start[1]+Math.cos(bearing+.45)*6.6];
          if ([start,end].every(([x,z])=>terrainHeight(x*meters(1),z*meters(1)) > meters(1.7))) {
            track = {start,end,heading:-bearing-.45-Math.PI};
            break;
          }
        }
      }
      winter = ['snow','winter'].includes(chapter.theme);
      restart = true;
      flyers.forEach(bird=>{ bird.root.visible = !winter; });
      winterFlock.forEach(bird=>{ bird.root.visible = winter; });
    },
    update(time,camera) {
      if (restart) { epoch = time; restart = false; }
      const t = time-epoch;
      for (const [i,bird] of (winter ? winterFlock : flyers).entries()) {
        const anchor = anchors[Math.min(i,anchors.length-1)];
        if (!anchor) { bird.root.visible = false; continue; }
        const pass = (t+i*.83+5) % 37;
        const slide = (pass-6)*3.3;
        const x = anchor.x+Math.cos(anchor.angle)*slide;
        const z = anchor.z-Math.sin(anchor.angle)*slide;
        bird.root.visible = pass < 16 && waterAt(x,z) && Math.hypot(camera.x-x*meters(1),camera.z-z*meters(1)) < meters(285);
        bird.root.position.set(x,2.4+Math.sin(pass*.55)*.80+i*.36,z);
        bird.root.rotation.y = -anchor.angle-Math.PI/2;
        bird.pose(t,i*.84);
      }
      for (const [i,bird] of swimmers.entries()) {
        const anchor = anchors[Math.min(anchors.length-1,Math.floor(i/2))];
        if (!anchor) { bird.root.visible = false; continue; }
        const turn = anchor.angle + t*.075 + i*.33;
        const x = anchor.x+Math.sin(turn)*(3.0+i*.6), z = anchor.z+Math.cos(turn)*(3.0+i*.6);
        bird.root.visible = waterAt(x,z);
        bird.root.position.set(x,.018+Math.sin(t*2.1+i)*.012,z);
        bird.root.rotation.y = -turn-Math.PI/2;
      }
      const crossing = (t+1) % 24;
      squirrel.root.visible = Boolean(track && crossing > 2 && crossing < 7);
      if (squirrel.root.visible) {
        const blend = T.MathUtils.smoothstep(crossing,2,7);
        const x = T.MathUtils.lerp(track.start[0],track.end[0],blend);
        const z = T.MathUtils.lerp(track.start[1],track.end[1],blend);
        const altitude = terrainHeight(x*meters(1),z*meters(1))/meters(1);
        squirrel.root.position.set(x,altitude+Math.max(0,Math.sin(crossing*14))*.11,z);
        squirrel.root.rotation.y = track.heading;
        squirrel.tail.rotation.x = .11 + Math.cos(crossing*14)*.23;
      }
    },
  };
}
