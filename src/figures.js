import * as T from 'three';
import { vessel } from './boats.js';
import { supportStories } from './history.js';
import { ball, box, link, mesh, pigment } from './scenery.js';
import { meters, metersPerUnit } from './world.js';
import { makeInkBird } from './wildlife.js';

function footprint(parent) {
  const material = new T.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    vertexShader: 'varying vec2 vShade;void main(){vShade=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `
      varying vec2 vShade;
      void main(){
        vec2 p=vShade-.5;
        float penumbra=1.-smoothstep(.04,.50,length(p));
        vec2 feet=vec2(abs(p.x)-.083,p.y);
        float contact=1.-smoothstep(.02,.185,length(feet*vec2(1.15,1.55)));
        gl_FragColor=vec4(.105,.116,.088,penumbra*.26+contact*.39);
      }`,
  });
  const shadow = mesh(parent, new T.PlaneGeometry(1, 1), material);
  shadow.rotation.x = -Math.PI / 2;
  shadow.renderOrder = -1;
  return shadow;
}

const atlasFiles = ['ink-tang.png','ink-song.png','ink-late.png','ink-support.png','ink-scenic-visitors.png'];
const portraits = {
  wells: [0, 0, 3, 1.78],
  spring: [0, 1, 3, 2.36],
  relic: [0, 2, 3, 1.80],
  plum: [1, 0, 3, 1.76],
  causeway: [1, 1, 3, 1.84],
  survey: [1, 2, 3, 1.78],
  snow: [2, 0, 4, 1.82],
  rubble: [2, 1, 4, 1.74],
  today: [2, 2, 4, 1.78],
  attendant: [3, 0, 4, 1.34],
  'water-carrier': [3, 0, 4, 1.59],
  'lake-farmer': [2, 3, 4, 1.66],
  'song-worker': [3, 1, 4, 1.69],
  'snow-boatman': [3, 2, 4, 1.68],
  'ming-worker': [3, 3, 4, 1.70],
  qianlong: [4,0,2,1.76],
  'yang-wanli': [4,1,2,1.73],
};
const atlasCache = new Map();
const paperPlane = new T.PlaneGeometry(1, 1, 12, 18);
paperPlane.userData.shared = true;
const paperUv = new T.Vector2();
const up = new T.Vector3(0,1,0);
const portraitLight = { value: new T.Color(0xffffff) };
const portraitSky = new T.Color();

export function setPortraitLight(sun, sky, moonlight) {
  portraitLight.value.copy(sun).lerp(sky,.34).lerp(portraitSky.setHex(0xa9c4df),moonlight);
}

function loadAtlas(index) {
  if (atlasCache.has(index)) return atlasCache.get(index);
  const promise = new T.TextureLoader().loadAsync(`${import.meta.env?.BASE_URL ?? '/'}assets/${atlasFiles[index]}`).then(texture => {
    texture.colorSpace = T.SRGBColorSpace;
    texture.anisotropy = 4;
    const image = texture.image;
    const { width, height } = image;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.drawImage(image, 0, 0);
    const data = context.getImageData(0, 0, width, height).data;
    const alpha = new Uint8Array(width * height);
    for (let i = 0; i < alpha.length; i++) alpha[i] = data[i * 4 + 3];
    return { texture, alpha, width, height };
  });
  atlasCache.set(index, promise);
  return promise;
}

export function preloadPortraits() {
  return Promise.all(atlasFiles.map((_, index) => loadAtlas(index)));
}

function poseFrames(atlas, column, columns, id) {
  const { width, height, alpha } = atlas;
  const minX = Math.round(width * column / columns);
  const maxX = Math.round(width * (column + 1) / columns);
  const frames = [0, 1].map(row => {
    const minY = Math.round(height * row / 2);
    const maxY = Math.round(height * (row + 1) / 2);
    let firstX = maxX, lastX = minX, firstY = maxY, lastY = minY;
    let feetMin = maxX, feetMax = minX;
    for (let y = minY; y < maxY; y++) {
      for (let x = minX; x < maxX; x++) {
        if (alpha[y * width + x] < 130) continue;
        firstX = Math.min(firstX, x);
        lastX = Math.max(lastX, x);
        firstY = Math.min(firstY, y);
        lastY = y;
        if (y >= maxY - 30) {
          feetMin = Math.min(feetMin, x);
          feetMax = Math.max(feetMax, x);
        }
      }
    }
    const def = (firstX + lastX) / 2;
    const feet = feetMax > feetMin && id !== 'spring' ? (feetMin + feetMax) / 2 : def;
    if (firstY > lastY) throw new Error(`Empty portrait atlas cell for ${id}`);
    return { minY, maxY, firstX, lastX, firstY, lastY, feet };
  });
  const xReach = Math.max(...frames.map(frame => Math.max(frame.feet - frame.firstX, frame.lastX - frame.feet))) + 4;
  const frameHeight = Math.min(Math.floor(height / 2), Math.max(...frames.map(frame => frame.lastY - frame.firstY)) + 9);
  const frameWidth = Math.min(maxX - minX, Math.ceil(xReach * 2));
  return {
    aspect: frameWidth / frameHeight,
    uv: frames.map(frame => {
      const x = T.MathUtils.clamp(Math.round(frame.feet - frameWidth / 2), minX, maxX - frameWidth);
      const baseline = Math.min(frame.maxY, Math.max(frame.minY + frameHeight, frame.lastY + 5));
      return new T.Vector4(x / width, 1 - baseline / height, frameWidth / width, frameHeight / height);
    }),
  };
}

function portrait(parent, id, style = {}) {
  const [atlasIndex, column, columns, height] = portraits[id];
  let atlas = null;
  const uniforms = {
    ...T.UniformsUtils.clone(T.UniformsLib.fog),
    uAtlas: { value: null },
    uStill: { value: new T.Vector4() },
    uAction: { value: new T.Vector4() },
    uBlend: { value: 0 },
    uPresence: { value: 1 },
    uMirror: { value: 0 },
    uJoints: { value:new T.Vector3() },
    uBreeze: { value:0 },
    uWash: { value:new T.Color(style.wash??0xffffff) },
    uWashAmount: { value:style.wash ? .28 : 0 },
    uLight: portraitLight,
  };
  const paperMotion=`
    float hips=smoothstep(.25,.64,uv.y);
    float head=smoothstep(.68,.94,uv.y);
    float sleeves=smoothstep(.12,.43,abs(uv.x-.5))*(1.-smoothstep(.17,.41,abs(uv.y-.58)));
    paper.x+=uJoints.x*hips+uJoints.z*head;
    paper.y+=uJoints.y*sleeves-abs(uJoints.x)*head*.13;
    float hem=smoothstep(.025,.17,uv.y)*(1.-smoothstep(.18,.47,uv.y));
    float breath=sin(uBreeze*1.34)*smoothstep(.1,.8,uv.y);
    paper.y+=breath*.0035;
    paper.x+=(hem*.007+sleeves*.004)*sin(uBreeze*2.16+uv.y*4.+uv.x*2.)*sin(uBreeze*.74);
    paper.x+=(uv.x-.5)*breath*.008;
  `;
  const poseUniforms='uniform vec3 uJoints;\nuniform float uBreeze;\nvarying vec2 vPaper;\n';
  const atlasUniforms='uniform sampler2D uAtlas;\nuniform vec4 uStill,uAction;\nuniform float uBlend,uMirror;\nvarying vec2 vPaper;\n';
  const sampleInk=`
    vec2 uv=vec2(mix(vPaper.x,1.-vPaper.x,uMirror),vPaper.y);
    vec4 a=texture2D(uAtlas,uStill.xy+uv*uStill.zw);
    vec4 b=texture2D(uAtlas,uAction.xy+uv*uAction.zw);
    vec4 c=mix(vec4(a.rgb*a.a,a.a),vec4(b.rgb*b.a,b.a),uBlend);
  `;
  const material = new T.ShaderMaterial({
    transparent: true, depthWrite: true, side: T.DoubleSide, fog: true, uniforms,
    vertexShader: `
      #include <fog_pars_vertex>
      ${poseUniforms}
      void main(){
        vPaper=uv;
        vec3 paper = position;
        ${paperMotion}
        vec4 mvPosition=modelViewMatrix*vec4(paper,1.);
        gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      #include <fog_pars_fragment>
      ${atlasUniforms}
      uniform float uWashAmount, uPresence;
      uniform vec3 uWash,uLight;
      void main(){
        ${sampleInk}
        if(c.a<.16) discard;
        vec3 paint=c.rgb/c.a;
        float luminance=dot(paint,vec3(.2126,.7152,.0722));
        vec3 wash=uWash/max(dot(uWash,vec3(.2126,.7152,.0722)),.20);
        float robe=smoothstep(.10,.24,uv.y)*(1.-smoothstep(.61,.76,uv.y));
        float ink=smoothstep(.035,.22,luminance)*(1.-smoothstep(.66,.91,luminance));
        float skin=smoothstep(.025,.14,paint.r-paint.b)*smoothstep(.28,.60,luminance);
        paint*=mix(vec3(1.),clamp(wash,.65,1.33),robe*ink*(1.-skin)*uWashAmount*smoothstep(.28,.84,c.a));
        float skyFill=mix(.16,.39,smoothstep(.08,.88,uv.y));
        paint*=mix(vec3(1.),uLight,skyFill)*mix(.95,1.025,smoothstep(.02,.85,uv.y));
        gl_FragColor=vec4(paint,c.a * uPresence);
        #include <fog_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const object = mesh(parent, paperPlane, material);
  if (style.echo) material.depthWrite = false;
  if (style.terrace) {
    const depth=new T.MeshDepthMaterial();
    depth.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,uniforms);
      shader.vertexShader=poseUniforms+shader.vertexShader.replace('#include <begin_vertex>',`
        vPaper=uv;
        vec3 paper=position;
        ${paperMotion}
        vec3 transformed=paper;
      `);
      shader.fragmentShader=atlasUniforms+shader.fragmentShader.replace('#include <alphatest_fragment>',`
        ${sampleInk}
        if(c.a<.38) discard;
      `);
    };
    object.customDepthMaterial=depth;
    object.castShadow=true;
  }
  object.renderOrder = 1;
  object.scale.set(height * .73, height, 1);
  object.visible = false;
  loadAtlas(atlasIndex).then(data => {
    if (!object.parent?.parent) return;
    const { aspect, uv } = poseFrames(data, column, columns, id);
    uniforms.uAtlas.value = data.texture;
    uniforms.uStill.value.copy(uv[0]);
    uniforms.uAction.value.copy(uv[1]);
    object.scale.x = height * aspect;
    atlas = data;
  }).catch(error => console.warn('水墨人物图集无法加载', error));
  return {
    object, height,
    get footingWidth() { return Math.max(height*1.10, object.scale.x); },
    get ready() { return atlas !== null; },
    update(x, bottom, z, pose, tilt, mirror, eye, joints, breeze) {
      object.position.set(x,bottom+height/2,z);
      if (eye) object.rotation.set(0, Math.atan2(eye.x - x, eye.z - z), tilt, 'YXZ');
      uniforms.uBlend.value = T.MathUtils.smoothstep(pose,.37,.63);
      uniforms.uBreeze.value = breeze;
      uniforms.uMirror.value = mirror ? 1 : 0;
      if (joints) uniforms.uJoints.value.copy(joints);
      object.visible = atlas !== null;
    },
    contains(uv) {
      if (!atlas || !uv || !object.visible) return false;
      const rect = uniforms.uBlend.value > .5 ? uniforms.uAction.value : uniforms.uStill.value;
      paperUv.copy(uv);
      if (uniforms.uMirror.value) paperUv.x = 1 - paperUv.x;
      const ix = Math.floor((rect.x + paperUv.x * rect.z) * atlas.width);
      const iy = Math.floor((1 - rect.y - paperUv.y * rect.w) * atlas.height);
      return atlas.alpha[iy * atlas.width + ix] > 57;
    },
  };
}

// Kept outside the resident cast, hit testing, name tags and collision registry.
export function willowVisitor(parent) {
  const root=new T.Group();
  root.scale.setScalar(meters(1));
  parent.add(root);
  const visitor=portrait(root,'today',{echo:true});
  const eye=new T.Vector3(), joints=new T.Vector3();
  return {
    walk(x,y,z,t,camera) {
      root.position.set(x,y,z);
      const step=Math.sin(t*26);
      eye.subVectors(camera.position,root.position);
      visitor.object.material.uniforms.uPresence.value=T.MathUtils.smoothstep(Math.min(t,1-t),0,.15);
      visitor.update(0,.025*Math.abs(step),0,0,0,false,eye,joints.set(.018*step,0,0),t*4.6);
    },
    dispose() {
      root.removeFromParent();
      visitor.object.material.dispose();
    },
  };
}

export function createEcho(parent, friend) {
  const root = new T.Group();
  root.visible = false;
  root.scale.setScalar(meters(1));
  parent.add(root);
  const ink = portrait(root, friend ? 'causeway' : 'wells', {
    echo: true, wash: friend ? 0x609d99 : 0xadc3d5,
  });
  const joints = new T.Vector3();
  return {
    root,
    get ready() { return ink.ready; },
    show(frame, ground, reduced) {
      const { position, elapsed, phase, opacity } = frame;
      const walking = phase === 'walk' || phase === 'entering';
      const step = walking && !reduced ? Math.sin(elapsed * 5) : 0;
      const look = friend
        ? T.MathUtils.smoothstep(elapsed, 11, 14) - T.MathUtils.smoothstep(elapsed, 16, 19)
        : T.MathUtils.smoothstep(elapsed, 34, 37);
      const sleeve = friend ? look : T.MathUtils.smoothstep(elapsed, 9, 13) * (1 - look);
      root.position.set(position[0], ground, position[1]);
      root.rotation.y = (friend ? .245 : -.28) + look * .9;
      root.visible = opacity > 0;
      joints.set(.018 * step, .08 * sleeve, .035 * look);
      ink.object.material.uniforms.uPresence.value = opacity;
      ink.update(0, Math.abs(step) * .024, 0, sleeve, 0, false, null, joints, reduced ? 0 : elapsed);
    },
  };
}

const gestureTracks = {
  causeway:[[0,0,0,0,0],[.10,.32,-.075,.04,-.027],[.22,1,-.03,.105,-.08],[.36,.92,.08,.012,-.13],
    [.54,.27,.052,-.07,.018],[.72,1,-.08,.055,-.06],[.86,.84,-.04,.015,-.015],[1,.12,0,-.017,0]],
  plum:[[0,0,0,0,0],[.22,.68,.07,.09,-.028],[.50,1,-.012,.034,.06],[.73,.47,-.079,-.022,.12],[1,.12,0,0,0]],
  qianlong:[[0,0,0,0,0],[.23,.06,.018,.01,-.046],[.48,.40,-.07,.059,-.025],[.70,1,-.044,.087,.025],[.9,1,.009,.029,.014],[1,0,0,0,0]],
  'yang-wanli':[[0,0,0,0,0],[.22,.16,-.015,.028,-.021],[.47,1,-.044,.091,-.121],[.64,.94,-.052,.077,-.104],[.85,.32,.014,.021,-.026],[1,0,0,0,0]],
  lotus:[[0,0,0,0,0],[.28,.70,.045,-.09,-.14],[.53,1,-.055,.1,.07],[.83,.65,.01,.08,.05],[1,0,0,0,0]],
  moon:[[0,0,0,0,0],[.25,.24,-.045,.035,.04],[.54,.96,-.038,.105,.12],[.85,.88,0,.077,.07],[1,0,0,0,0]],
  snow:[[0,0,0,0,0],[.32,.9,-.025,.09,-.06],[.58,.35,.05,.05,-.08],[.74,.83,-.02,.09,.09],[1,0,0,0,0]],
  willow:[[0,0,0,0,0],[.24,.16,.052,.025,.09],[.58,.96,.012,.110,.075],[.86,.76,-.023,.055,.025],[1,0,0,0,0]],
  lantern:[[0,0,0,0,0],[.24,.35,.031,.039,-.065],[.58,.93,-.015,.11,.05],[.87,.86,-.025,.07,.03],[1,0,0,0,0]],
  peaks:[[0,0,0,0,0],[.25,.87,.026,.06,-.07],[.50,1,-.031,.05,-.03],[.67,.93,-.047,.12,.065],[1,0,0,0,0]],
  sunset:[[0,0,0,0,0],[.24,.66,.052,.08,.06],[.48,.98,.024,.11,.041],[.78,.85,-.04,.09,.07],[1,0,0,0,0]],
  petals:[[0,0,0,0,0],[.29,.74,.07,-.11,-.12],[.52,1,-.038,.08,.08],[.83,.76,-.02,.09,.025],[1,0,0,0,0]],
  rain:[[0,0,0,0,0],[.24,.73,-.049,.12,.055],[.51,.99,-.02,.15,.04],[.78,.74,.02,.10,-.045],[1,0,0,0,0]],
  overcast:[[0,0,0,0,0],[.26,.53,.043,.09,-.11],[.49,.94,-.01,.07,-.06],[.76,.85,.04,.04,.04],[1,0,0,0,0]],
  tea:[[0,0,0,0,0],[.25,.52,-.048,.07,-.05],[.56,1,.018,.105,-.025],[.82,.93,.006,.081,-.046],[1,0,0,0,0]],
  listen:[[0,0,0,0,0],[.24,.25,.068,.053,.12],[.46,.87,.024,.115,.075],[.79,.60,.028,.10,.085],[1,0,0,0,0]],
  inlet:[[0,0,0,0,0],[.26,.67,-.063,-.095,-.12],[.54,.92,-.04,.073,-.02],[.76,.68,.05,.056,.025],[1,0,0,0,0]],
  visit:[[0,0,0,0,0],[.21,.30,.023,.046,.02],[.47,1,.036,.10,-.11],[.71,.83,.013,.072,-.12],[1,0,0,0,0]],
  default:[[0,0,0,0,0],[.17,.28,.055,.045,-.05],[.40,1,-.05,.075,.02],[.63,.91,.024,.022,.05],[.82,.76,-.018,-.024,.018],[1,.24,0,-.012,0]],
};

function gesture(progress, track, joints) {
  const next = track.findIndex(frame => frame[0] >= progress);
  const a = track[Math.max(0,next-1)], b = track[Math.max(1,next)];
  const blend = T.MathUtils.smoothstep(progress,a[0],b[0]);
  joints.set(T.MathUtils.lerp(a[2],b[2],blend),T.MathUtils.lerp(a[3],b[3],blend),T.MathUtils.lerp(a[4],b[4],blend));
  return T.MathUtils.lerp(a[1],b[1],blend);
}

function craneCage(root,x,y,z) {
  const cage = new T.Group();
  cage.position.set(x,y,z);
  cage.scale.set(1.26,1.48,1.17);
  root.add(cage);
  const reed = pigment(0x72624f);
  const wood = pigment(0x514337);
  box(cage,wood,0,.055,0,.49,.085,.46);
  box(cage,reed,0,.56,0,.49,.043,.45);
  for (const z of [-.207,.207]) for (const x of [-.221,.221]) link(cage,wood,[x,.09,z],[x,.574,z],.02,.018,5);
  for (const x of [-.211,-.107,0,.107,.211]) link(cage,reed,[x,.091,-.207],[x,.54,-.207],.012,.012,4);
  const door = new T.Group();
  door.position.set(-.215,.094,.216);
  cage.add(door);
  for (let i=0;i<5;i++) link(door,reed,[i*.103,0,0],[i*.103,.443,0],.011,.011,5);
  box(door,wood,.206,.398,0,.442,.035,.022);
  return door;
}

export function actorFooting(x,z,surface,width=1.85) {
  // Sample the whole width for every possible billboard heading.
  const radius=meters(width/2+.026), steps=Math.max(3,Math.ceil(width/.27));
  let highest=surface(x,z);
  for (let ring=1;ring<=steps;ring++) {
    const samples=ring*8, reach=radius*ring/steps;
    for (let i=0;i<samples;i++) {
      const angle=i/samples*Math.PI*2;
      highest=Math.max(highest,surface(x+Math.cos(angle)*reach,z+Math.sin(angle)*reach));
    }
  }
  return highest;
}

export function encounter(chapter, groundAt) {
  const root = new T.Group();
  const [x,,z] = chapter.position;
  const ground = groundAt(x,z);
  root.position.set(x,ground,z);
  root.scale.setScalar(meters(1));
  const props = new T.Group();
  props.visible = false;
  root.add(props);
  const actor = portrait(root,chapter.portrait??chapter.id,chapter);
  const shadow = footprint(root);
  const story = supportStories[chapter.id];
  const companion = story ? portrait(root,story.actor) : null;
  const sideShadow = companion ? footprint(root) : null;
  const side = new T.Vector3(-2.15,0,chapter.id==='plum'?2.35:2.65);
  let base = (actorFooting(x,z,groundAt,actor.footingWidth)-ground)*metersPerUnit;
  if (companion) side.y = (actorFooting(x+meters(side.x),z+meters(side.z),groundAt,companion.footingWidth)-ground)*metersPerUnit;
  const bird = chapter.id === 'plum' ? makeInkBird(props,'crane') : null;
  const door = bird ? craneCage(props,side.x+.76,side.y,side.z+.13) : null;
  const snow = chapter.id === 'snow';
  const su = chapter.id === 'causeway';
  const rider = chapter.id === 'spring';
  const duration = chapter.duration ?? (su ? 22 : chapter.boat ? 9.2 : 7.6);
  const boats = [];
  if (chapter.boat) {
    const [bx,bz,yaw] = chapter.boat;
    const craft = vessel(props,snow?'snow':'cargo');
    craft.position.set((bx-x)*metersPerUnit,-ground*metersPerUnit,(bz-z)*metersPerUnit);
    craft.rotation.y = yaw;
    boats.push(craft);
    if (su) {
      const survey = vessel(props,'inspection');
      survey.position.copy(craft.position).add(new T.Vector3(8,0,-4));
      survey.rotation.y = -.28;
      boats.push(survey);
    }
    if (snow) {
      const ember = pigment(0x6a5941,{emissive:0x756249,emissiveIntensity:.72});
      mesh(craft,new T.CylinderGeometry(.17,.14,.20,12),pigment(0x40382c),.23,.31,-1.25);
      ball(craft,ember,.23,.43,-1.25,.108,.048,.1);
    }
  }

  const feet = new T.Vector3(x,ground+meters(base),z);
  const mark = feet.clone().add(new T.Vector3(0,meters(actor.height+.13),0));
  const gaze = feet.clone().add(new T.Vector3(0,meters(actor.height*.62),0));
  const support = companion ? {
    story,
    height:companion.height,
    get footingWidth() { return companion.footingWidth; },
    feet:new T.Vector3(x+meters(side.x),ground+meters(side.y),z+meters(side.z)),
    mark:new T.Vector3(x+meters(side.x),ground+meters(side.y+companion.height+.13),z+meters(side.z)),
    gaze:new T.Vector3(x+meters(side.x),ground+meters(side.y+companion.height*.62),z+meters(side.z)),
    hit:[companion.object],
    hittable:()=>companion.ready,
    containsInk:(_,uv)=>companion.contains(uv),
  } : null;
  shadow.position.y = base+.007;
  shadow.scale.set(rider?1.58:1.03,rider?.93:.78,1);
  if (sideShadow) {
    sideShadow.position.set(side.x,side.y+.007,side.z);
    sideShadow.scale.set(.98,.75,1);
  }
  const eye = new T.Vector3();
  const joints = new T.Vector3();
  const sideJoints = new T.Vector3();
  const localBird = chapter.action==='willow' ? makeInkBird(root,'songbird') : null;
  const prop = new T.Group();
  if (['lotus','lantern','peaks','petals','tea'].includes(chapter.action)) {
    root.add(prop);
    if (chapter.action==='lotus') {
      const stem=pigment(0x4c6642);
      link(prop,stem,[0,-.23,0],[.04,.05,0],.012,.008,6);
      ball(prop,pigment(0x557c49),.04,.075,0,.19,.041,.15);
    } else if (chapter.action==='lantern') {
      const bamboo=pigment(0x9d653a);
      mesh(prop,new T.CylinderGeometry(.094,.094,.24,10),pigment(0xf7be64,{emissive:0xf49739,emissiveIntensity:1.2}),0,-.16,0);
      for (const y of [-.284,-.038]) mesh(prop,new T.CylinderGeometry(.104,.104,.024,10),bamboo,0,y,0);
      link(prop,bamboo,[0,-.04,0],[0,.03,0],.014,.014,6);
    } else if (chapter.action==='petals') {
      for (const [x,y,z] of [[.01,0,0],[-.055,.04,.008],[.045,.054,-.005],[-.02,.076,-.02]]) {
        const petal=ball(prop,pigment(0xd3959a),x,y,z,.027,.012,.017);
        petal.rotation.z=x*17;
      }
    } else if (chapter.action==='tea') {
      const glaze=pigment(chapter.id==='xiaozong-willow'?0x91b09a:0x686e58);
      mesh(prop,new T.CylinderGeometry(.078,.055,.059,16),glaze,0,-.035,0);
      mesh(prop,new T.CylinderGeometry(.09,.068,.014,16),glaze,0,-.070,0);
    } else {
      box(prop,pigment(0xe1d1aa),0,-.10,0,.34,.20,.012);
      for (const x of [-.174,.174]) mesh(prop,new T.CylinderGeometry(.017,.017,.235,8),pigment(0x5e4a39),x,-.10,0);
    }
    prop.visible=false;
  }
  function update(seconds,time,reduced,camera,sideSeconds=null) {
    const progress = T.MathUtils.clamp(seconds/duration,0,1);
    const breeze = reduced ? 0 : time;
    const idle = Math.sin(breeze*1.34)*.006;
    eye.subVectors(camera.position,root.position).multiplyScalar(metersPerUnit);
    let pose = gesture(progress,gestureTracks[chapter.action??chapter.id]??gestureTracks.default,joints);
    if (rider) {
      const active = T.MathUtils.smoothstep(progress,.08,.36);
      pose = active*(.54+.46*Math.sin(seconds*4.7));
    }
    joints.y += idle;
    const mirror = Boolean(chapter.flip) || rider && eye.z*4.1+eye.x*5.55<0;
    actor.update(0,base,0,pose,idle*.55,mirror,eye,joints,breeze);
    shadow.rotation.z=actor.object.rotation.y;
    shadow.visible = actor.ready;
    if (prop.parent) {
      prop.visible = seconds>1.7 && progress<.96 && actor.ready;
      prop.rotation.y=Math.atan2(eye.x,eye.z);
      prop.position.set(chapter.action==='tea'?.06:.32,base+.80+pose*.40,0);
      prop.position.applyAxisAngle(up,prop.rotation.y);
    }
    if (localBird) {
      const t=T.MathUtils.clamp((seconds-3.45)/3.8,0,1);
      localBird.root.visible = t>0 && t<1;
      localBird.root.position.set(-4+10*t,base+2.9+Math.sin(t*Math.PI)*2.4,3.8-t*5.8);
      localBird.root.rotation.y=-1.04;
      localBird.pose(reduced?0:seconds);
    }

    if (companion) {
      const beat = sideSeconds ?? seconds;
      const reach = T.MathUtils.smoothstep(beat,1.15,2.18)*(1-.85*T.MathUtils.smoothstep(beat,4.6,7.3));
      sideJoints.set(-.055*reach,.092*reach+idle,-.055*reach);
      companion.update(side.x,side.y,side.z,reach,idle*.44,false,eye,sideJoints,breeze*1.09);
      sideShadow.rotation.z=companion.object.rotation.y;
      sideShadow.visible = companion.ready;
      if (bird && props.visible) {
        door.rotation.y = -T.MathUtils.smoothstep(beat,1.35,2.15)*1.37;
        const flight = Math.max(0,(beat-2.1)/5.7);
        bird.root.visible = beat>2.1 && flight<1.2;
        bird.root.position.set(side.x+.81+flight*13,side.y+.50+flight*4.7,side.z+.20+flight*13.2);
        bird.root.rotation.y = -2.37;
        bird.pose(beat);
      }
    }
    if (props.visible) for (const [i,boat] of boats.entries()) {
      boat.position.y = -root.position.y*metersPerUnit + idle;
      boat.rotation.z = idle*(i===0?1.4:.77);
    }
  }
  return {
    root,duration,update,mark,gaze,feet,support,height:actor.height,
    get footingWidth() { return actor.footingWidth; },
    setAnchor(px,py,pz,surface=groundAt) {
      root.position.set(px,py,pz);
      base=Math.max(0,actorFooting(px,pz,surface,actor.footingWidth)-py)*metersPerUnit;
      feet.set(px,py+meters(base),pz);
      mark.copy(feet).y+=meters(actor.height+.13);
      gaze.copy(feet).y+=meters(actor.height*.62);
      shadow.position.y=base+.007;
      if (support) {
        const sx=px+meters(side.x), sz=pz+meters(side.z);
        side.y=(actorFooting(sx,sz,surface,companion.footingWidth)-py)*metersPerUnit;
        support.feet.set(sx,py+meters(side.y),sz);
        support.mark.copy(support.feet).y+=meters(companion.height+.13);
        support.gaze.copy(support.feet).y+=meters(companion.height*.62);
        sideShadow.position.y=side.y+.007;
        if (door) door.parent.position.y=side.y;
      }
      root.updateMatrixWorld(true);
    },
    setPropsVisible:visible=>{ props.visible = visible; },
    hit:[actor.object],
    hittable:()=>actor.ready,
    containsInk:(_,uv)=>actor.contains(uv),
  };
}

