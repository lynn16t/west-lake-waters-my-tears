import { buildFolkCourts } from './folk-courts.js';
import { syncWillow } from './willow-memory.js';
import { createLakeStops, plumCourt } from './lake-stops.js';
import { suConstructionNpcs, suPosts, suWillowPlantingSpots } from './su-campaign-data.js';
import { initWalker } from './ground-walker.js';
import { createSceneLoader } from './scene-loader.js';
import * as T from 'three';
import { setWindowLight } from './model-assets.js';
import { prepareWoodland } from './ez-woodland.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { createLakeReflection } from './lake-reflection.js';
import { buildingCollision, keepSceneryPlants, trunkBounds, walkwayClearance } from './building-collision.js';
import { actorFooting, createEcho, encounter, preloadPortraits, setPortraitLight } from './figures.js';
import { SHELTER_SPOTS, along, distanceM, insideRoof, qualified, willowLocation } from './shelters.js';
import { chapters, geography } from './history.js';
import { visiblePeopleAtStage } from './su-campaign.js';
import { closedRing, historicBankDistance, historicBanks, historicShore, modernBankDistance, modernCoast } from './lake-layout.js';
import { modernWater } from './modern-survey.js';
import { modernCompounds, offsetPoint } from './modern-plans.js';
import { modernSites, moonTerrace, poolTowers, towerSite } from './modern-sites.js';
import { scenicGuestsBySite, scenicStories } from './scenic-stories.js';
import { createInkCalligraphy } from './ink-calligraphy.js';
import { createInkMistSystem } from './ink-mist.js';
import { createInkPostPipeline } from './ink-post.js';
import { randomizer, removeTree, scenery } from './scenery.js';
import { sceneTreeIndex } from './soundscape-trees.js';
import { loadTerrain } from './terrain.js';
import { setActiveCanopyShade, setCanopySun } from './canopy-shadow.js';
import { inkBounds, inkCanopyBounds, setInkFloraStyleMix, setInkWind } from './ink-flora.js';
import { lakesideLawn } from './lawn.js';
import { vegetation } from './vegetation.js';
import { wildlife, makeInkBird } from './wildlife.js';
import { approachPosition, arrivalRadius, canMoveTo, clampFlight, compassName, distanceTo, flightBounds, flightClearance, gazeScore, headingTo, inspectionPoint, isAtFlightBoundary, meters, metersPerUnit, regions, suConstruction, surfaceHeight, wrapHeading } from './world.js';

const lakeThemes = {
  spring: { fog: 0xd4e4df, near: 0x24593b, far: 0x527360, sky: 0xffefd0, bank: 0x7a9670, air: 0x72aed6 },
  mist: { fog: 0xcbdad8, near: 0x28543e, far: 0x627e70, sky: 0xffefd5, bank: 0x7b937c, air: 0x88b8cc },
  amber: { fog: 0xe6d4bc, near: 0x354f32, far: 0x73795c, sky: 0xffd59c, bank: 0x8c9374, air: 0x9bb5ca, glow: 0.42 },
  winter: { fog: 0xd3dde0, near: 0x324f41, far: 0x70867b, sky: 0xf1ece0, bank: 0x879588, air: 0x9ab7cc },
  snow: { fog: 0xcbd9e2, near: 0x324c46, far: 0x718681, sky: 0xe4edf2, bank: 0x8ea0a4, air: 0x9ab6cc },
  present: { fog: 0xd5e6e8, near: 0x24492d, far: 0x45654e, sky: 0xfff0d4, bank: 0x7b9473, air: 0x6aa8d6 },
};
const scenicLight = {
  'leifeng-view': { fog: 0xe3cab0, near: 0x344c2d, far: 0x817960, sky: 0xffc890, air: 0x92a8c8, glow: 0.64 },
  jingci: { fog: 0xd9cbb4, near: 0x2b4d31, far: 0x6a7759, sky: 0xffd39e, air: 0x8aa9c2, glow: 0.34 },
  peaks: { fog: 0xcad9da, near: 0x28523b, far: 0x577769, air: 0x8ab5ce, mist: true },
};
const vectors = {
  focus: new T.Vector3(),
  cameraStart: new T.Vector3(),
  cameraGoal: new T.Vector3(),
  cameraProbe: new T.Vector3(),
  eye: new T.Vector3(),
  forward: new T.Vector3(),
  right: new T.Vector3(),
  step: new T.Vector3(),
  line: new T.Vector3(),
  origin: new T.Vector3(),
  torso: new T.Vector3(),
  head: new T.Vector3(),
  feet: new T.Vector3(),
};
const allowedKeys = new Set(['KeyW','KeyA','KeyS','KeyD','KeyQ','KeyE','KeyC','Space','PageUp','PageDown','ArrowUp','ArrowLeft','ArrowDown','ArrowRight','ShiftLeft','ShiftRight']);
const centerRay = new T.Vector2(0, 0);
const smooth = (value, min, max) => T.MathUtils.smoothstep(value, min, max);
const holdSeconds = .67;
const lookLimit = Math.PI / 2 - .018;
// World-space architectural shadow domain covering the playable scenic basin (not player-centered).
const shadowRadius = meters(1520);
const shadowCenter = new T.Vector3(-5, 0, 6);
// +X is east and +Z south. Ten minutes of daylight, then a short
// twilight below the horizon before the next sunrise.
export function lakeSun(seconds,out=new T.Vector3()) {
  const t=(seconds+216)%660;
  const angle=Math.PI*(t<600?t/600:1+(t-600)/60);
  const altitude=Math.sin(angle);
  return out.set(Math.cos(angle),altitude*.87,.24+.31*altitude).normalize();
}
const shadowRight = new T.Vector3();
const shadowUp = new T.Vector3();
const up = new T.Vector3(0,1,0);
const clampRoutePoint = (x, z) => [
  T.MathUtils.clamp(x, flightBounds.west + .5, flightBounds.east - .5),
  T.MathUtils.clamp(z, flightBounds.north + .5, flightBounds.south - .5),
];

function createSkyEnvironment(renderer) {
  if (typeof document === 'undefined' || typeof T.PMREMGenerator !== 'function') return null;
  try {
    const pmrem = new T.PMREMGenerator(renderer);
    const envScene = new T.Scene();
    const dome = new T.Mesh(
      new T.SphereGeometry(20, 24, 16),
      new T.ShaderMaterial({
        side: T.BackSide,
        depthWrite: false,
        vertexShader: `varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `
          varying vec3 vDir;
          void main() {
            vec3 d = normalize(vDir);
            float h = d.y;
            vec3 zenith = vec3(0.42, 0.67, 0.90);
            vec3 horizon = vec3(0.95, 0.91, 0.84);
            vec3 ground = vec3(0.32, 0.42, 0.36);
            vec3 col = h >= 0.0
              ? mix(horizon, zenith, smoothstep(0.0, 0.68, h))
              : mix(horizon * 0.78, ground, smoothstep(0.0, 0.45, -h));
            float sunHalo = pow(max(0.0, dot(d, normalize(vec3(-0.46, 0.56, 0.32)))), 12.0);
            col += vec3(0.32, 0.25, 0.14) * sunHalo;
            gl_FragColor = vec4(col, 1.0);
          }`,
      })
    );
    envScene.add(dome);
    const target = pmrem.fromScene(envScene, 0.04);
    dome.geometry.dispose();
    dome.material.dispose();
    pmrem.dispose();
    return target;
  } catch {
    return null;
  }
}

function westLakeSky(renderer,stage,sky) {
  let fallback=createSkyEnvironment(renderer);
  stage.environment=fallback?.texture ?? null;
  const skies=new Map();
  let selected;
  async function load(name) {
    const texture=await new HDRLoader().loadAsync(`${import.meta.env?.BASE_URL ?? '/'}assets/hdri/${name}.hdr`);
    texture.name=name;
    texture.wrapS=T.RepeatWrapping;
    const pmrem=new T.PMREMGenerator(renderer);
    try {
      const target=pmrem.fromEquirectangular(texture);
      target.texture.name=`西湖 · ${name}`;
      return {target,texture};
    } catch (error) {
      texture.dispose();
      throw error;
    } finally {
      pmrem.dispose();
    }
  }
  return async name=>{
    if (selected===name || typeof document==='undefined' || typeof fetch!=='function') return;
    selected=name;
    setWindowLight(name);
    if (!skies.has(name)) skies.set(name,load(name));
    try {
      const {target,texture}=await skies.get(name);
      if (name!==selected) return;
      stage.environment=target.texture;
      sky.uniforms.tSky.value=texture;
      sky.uniforms.skyStrength.value=.72;
      fallback?.dispose();
      fallback=null;
    } catch (error) {
      skies.delete(name);
      console.warn(`沿用当前天光，${name} 载入失败`,error);
    }
  };
}

function atmosphere() {
  const uniforms = { horizon:{value:new T.Color()}, upper:{value:new T.Color()}, drift:{value:0}, glow:{value:0},
    tSky:{value:null},skyStrength:{value:0},
    moonlight:{value:0}, sunDir:{value:lakeSun(0)},moonDir:{value:new T.Vector3()}, uInkMix:{value:0} };
  const material = new T.ShaderMaterial({
    uniforms,side:T.BackSide,depthWrite:false,depthTest:false,
    vertexShader:`varying vec3 vDir;
      void main(){vDir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`
      uniform vec3 horizon,upper;
      uniform sampler2D tSky;
      uniform float skyStrength;
      uniform float drift,glow,moonlight,uInkMix;
      uniform vec3 moonDir,sunDir;
      varying vec3 vDir;
      float pigment(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float cloud(vec2 p){
        vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(pigment(i),pigment(i+vec2(1,0)),f.x),mix(pigment(i+vec2(0,1)),pigment(i+1.),f.x),f.y);
      }
      float fbmCloud(vec2 p){
        return 0.56*cloud(p) + 0.28*cloud(p*2.15 + vec2(7.3,3.1)) + 0.16*cloud(p*4.4 + vec2(-5.2,11.7));
      }
      void main(){
        vec3 d=normalize(vDir);
        float altitude=max(0.,d.y);
        vec3 paper=mix(horizon,upper,smoothstep(-.04,.55,d.y));
        vec2 skyUV=vec2(atan(d.z,d.x)*.15915494+.5,asin(clamp(d.y,-1.,1.))*.31830989+.5);
        vec3 radiance=texture2D(tSky,skyUV).rgb;
        float luminanceSky=dot(radiance,vec3(.2126,.7152,.0722));
        paper=mix(paper,radiance/(1.+.48*luminanceSky),skyStrength*smoothstep(-.01,.18,altitude));
        vec2 p=d.xz/(.18+altitude)*2.10 + vec2(drift*.006,-drift*.002);
        float vapour=fbmCloud(p);
        float wisps=smoothstep(.40,.76,vapour)*smoothstep(.015,.15,altitude)*(1.-smoothstep(.46,.84,altitude));
        float cloudRim=smoothstep(.44,.64,vapour)*(1.-smoothstep(.64,.82,vapour))*smoothstep(.02,.18,altitude);
        float sunCos=clamp(dot(d,sunDir),0.,1.);
        float light=pow(sunCos,9.)*smoothstep(-.15,.08,sunDir.y);
        vec3 cloudBase=mix(vec3(.88,.90,.92),vec3(.98,.95,.89),light*.75 + .25);
        paper=mix(paper,cloudBase,wisps*.54) + vec3(.11,.09,.06)*cloudRim*light + vec3(.08,.07,.04)*light;
        if (uInkMix > .001) {
          vec3 xuanSky = mix(vec3(.955,.930,.875), vec3(.985,.970,.935), smoothstep(-.03,.58,d.y));
          float inkWisps = smoothstep(.38,.82,vapour)*smoothstep(.015,.18,altitude)*(1.-smoothstep(.40,.78,altitude));
          xuanSky = mix(xuanSky, vec3(.86,.83,.77), inkWisps*.22);
          xuanSky += vec3(.05,.045,.025)*light;
          paper = mix(paper, xuanSky, uInkMix);
        }
        float sunset=light;
        float lowSun=1.-smoothstep(.0,.36,sunDir.y);
        paper=mix(paper,vec3(1.,.59,.29),.43*light*lowSun);
        paper+=vec3(1.,.87,.57)*(smoothstep(.99985,.99996,sunCos)+.21*pow(sunCos,260.))*smoothstep(0.,.028,altitude);
        paper*=mix(.66,1.,smoothstep(-.8,.15,sunDir.y));
        paper=mix(paper,vec3(1.,.63,.38),sunset*glow*(1.-smoothstep(.06,.56,altitude))*(1.-uInkMix*.42));
        float lunar=length(d-moonDir);
        vec3 night=mix(vec3(.14,.25,.35),vec3(.07,.12,.23),smoothstep(.0,.55,altitude));
        night+=vec3(.45,.46,.35)*(1.-smoothstep(.026,.16,lunar))*.56;
        night=mix(night,vec3(.96,.91,.75),1.-smoothstep(.018,.022,lunar));
        paper=mix(paper,night,moonlight);
        gl_FragColor=vec4(paper,1.);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new T.Mesh(new T.SphereGeometry(208,32,16),material);
  mesh.renderOrder = -100;
  mesh.frustumCulled = false;
  return {mesh,uniforms};
}

function shoreDistanceField(rings) {
  const resolution = 2048;
  const reach = meters(26);
  const low = new T.Vector2(Infinity,Infinity), high = low.clone().negate();
  for (const ring of rings) for (const [x,z] of ring) {
    low.set(Math.min(low.x,x),Math.min(low.y,z));
    high.set(Math.max(high.x,x),Math.max(high.y,z));
  }
  low.addScalar(-reach);
  high.addScalar(reach);
  const size = high.sub(low);
  const dx = size.x/resolution, dz = size.y/resolution;
  const pixels = new Uint8Array(resolution*resolution).fill(255);
  for (const ring of rings) for (let i=0;i<ring.length;i++) {
    const [ax,az] = ring[i], [bx,bz] = ring[(i+1)%ring.length];
    const ex=bx-ax, ez=bz-az, lengthSq=ex*ex+ez*ez;
    if (lengthSq===0) continue;
    const x0=Math.max(0,Math.floor((Math.min(ax,bx)-reach-low.x)/dx));
    const x1=Math.min(resolution-1,Math.ceil((Math.max(ax,bx)+reach-low.x)/dx));
    const z0=Math.max(0,Math.floor((Math.min(az,bz)-reach-low.y)/dz));
    const z1=Math.min(resolution-1,Math.ceil((Math.max(az,bz)+reach-low.y)/dz));
    for (let row=z0;row<=z1;row++) for (let col=x0;col<=x1;col++) {
      const x=low.x+(col+.5)*dx-ax, z=low.y+(row+.5)*dz-az;
      const along=T.MathUtils.clamp((x*ex+z*ez)/lengthSq,0,1);
      const index=row*resolution+col;
      pixels[index]=Math.min(pixels[index],Math.round(255*Math.hypot(x-ex*along,z-ez*along)/reach));
    }
  }
  const texture = new T.DataTexture(pixels,resolution,resolution,T.RedFormat);
  texture.minFilter=texture.magFilter=T.LinearFilter;
  texture.needsUpdate=true;
  return {texture,bounds:new T.Vector4(low.x,low.y,size.x,size.y)};
}

function water() {
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uRain: { value: 0 },
      uNear: { value: new T.Color() },
      uFar: { value: new T.Color() },
      uEye: { value: new T.Vector3() },
      uAir: { value: new T.Color() },
      uSky: { value: new T.Color() },
      uSun: { value: new T.Vector3() },
      uMoonlight: {value:0},
      uMoonDir: {value:new T.Vector3()},
      uShore: {value:null},
      uShoreBounds: {value:null},
      tReflection: {value:null},
      reflectionProjection: {value:new T.Matrix4()},
      reflectionReady: {value:0},
      uSurveyView: {value:0},
      uInkMix: {value:0},
      uGlow: {value:0},
    },
    vertexShader: `
      varying vec3 vLake;
      void main() {
        vec4 p = modelMatrix * vec4(position, 1.0);
        vLake = p.xyz;
        gl_Position = projectionMatrix * viewMatrix * p;
      }
    `,
    fragmentShader: `
      uniform float uTime,uMoonlight,uInkMix,uGlow;
      uniform float uRain;
      uniform vec3 uEye;
      uniform vec3 uNear;
      uniform vec3 uFar;
      uniform vec3 uAir,uSky,uSun;
      uniform vec3 uMoonDir;
      uniform sampler2D uShore;
      uniform sampler2D tReflection;
      uniform mat4 reflectionProjection;
      uniform float reflectionReady, uSurveyView;
      uniform vec4 uShoreBounds;
      varying vec3 vLake;
      vec2 hash2(vec2 p) {
        p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
        return -1.0 + 2.0 * fract(sin(p) * 43758.5453123);
      }
      // C2 aperiodic 2D gradient noise returning vec3(height, dh/dx, dh/dy) — zero periodic stripes, zero moire
      vec3 gradNoise(vec2 x) {
        vec2 i = floor(x);
        vec2 f = fract(x);
        vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
        vec2 du = 30.0 * f * f * (f * (f - 2.0) + 1.0);
        vec2 ga = hash2(i);
        vec2 gb = hash2(i + vec2(1.0, 0.0));
        vec2 gc = hash2(i + vec2(0.0, 1.0));
        vec2 gd = hash2(i + vec2(1.0, 1.0));
        float va = dot(ga, f);
        float vb = dot(gb, f - vec2(1.0, 0.0));
        float vc = dot(gc, f - vec2(0.0, 1.0));
        float vd = dot(gd, f - vec2(1.0, 1.0));
        float k = va - vb - vc + vd;
        float v = va + u.x * (vb - va) + u.y * (vc - va) + u.x * u.y * k;
        vec2 d = ga + u.x * (gb - ga) + u.y * (gc - ga) + u.x * u.y * (ga - gb - gc + gd)
               + du * (u.yx * k + vec2(vb - va, vc - va));
        return vec3(v, d);
      }
      // Dual-phase flow-advected aperiodic water octave along local random-direction current vector
      vec3 flowOctave(vec2 pos, vec2 flowDir, float freq, float rate, float flowSpan) {
        float ph0 = fract(uTime * rate);
        float ph1 = fract(uTime * rate + 0.5);
        float blend = abs(2.0 * ph0 - 1.0);
        vec3 a = gradNoise(pos * freq - flowDir * (ph0 * flowSpan));
        vec3 b = gradNoise(pos * freq - flowDir * (ph1 * flowSpan) + vec2(17.3, 31.7));
        return mix(a, b, blend);
      }
      void main() {
        vec3 toEye=uEye-vLake;
        float range=length(toEye);
        vec3 view=toEye/max(range,.0001);
        vec2 p=vLake.xz*${metersPerUnit};
        // Exact physical meters per screen pixel (analytical Nyquist anti-aliasing at ALL altitudes, 2m to 850m!)
        float pxM = max(length(dFdx(p)), length(dFdy(p)));

        // Sample 26m shore distance field & exact local inward-to-shore normal for ALL islands, causeways, & banks
        float bank=1.;
        vec2 shoreInward=vec2(0.);
        float shoreDetail=1.-smoothstep(${meters(220)},${meters(560)},range);
        if (shoreDetail>0.) {
          vec2 bankUV=(vLake.xz-uShoreBounds.xy)/uShoreBounds.zw;
          bank=textureLod(uShore,bankUV,0.).r;
          if (bank<.995) {
            float eps=1.5/2048.;
            float bR=textureLod(uShore,bankUV+vec2(eps,0.),0.).r;
            float bL=textureLod(uShore,bankUV-vec2(eps,0.),0.).r;
            float bD=textureLod(uShore,bankUV+vec2(0.,eps),0.).r;
            float bU=textureLod(uShore,bankUV-vec2(0.,eps),0.).r;
            vec2 g=vec2(bR-bL,bD-bU);
            float gLen=length(g);
            if (gLen>1e-4) shoreInward=-g/gLen;
          }
        }
        // Vary the shallow shelf along the bank, independently of moving ripples.
        float shelf=bank<.6 ? gradNoise(p*.115).x : 0.;
        float shoal=(1.-smoothstep(.012,.23+.12*shelf,bank))*shoreDetail;
        float wash=(1.-smoothstep(.015,.11,bank))*shoreDetail;
        // 26m shoreline lapping belt surrounding ALL four sides of every island (三潭/湖心亭/阮公墩), causeway, & shore
        float shoreWaveBand=(1.-smoothstep(.10,.96,bank))*smoothstep(.02,.13,bank)*shoreDetail;

        // Open-lake divergence-free random-direction currents (curl of 140m C2 potential -> 360° meandering flow!)
        vec3 currentPot = gradNoise(p * .0072 + vec2(uTime * .011, -uTime * .008));
        vec2 randFlow = vec2(currentPot.z, -currentPot.y);
        vec3 eddyPot = gradNoise(p * .0185 + vec2(-uTime * .016, uTime * .013) + vec2(41.2, -19.8));
        vec2 localFlow = randFlow + vec2(eddyPot.z, -eddyPot.y) * .55;

        // 3 aperiodic, golden-angle rotated water octaves strictly band-limited by pxM (mathematically ZERO moire!)
        float w1 = (1. - smoothstep(4.5, 13.5, pxM)) * (1. - smoothstep(${meters(420)}, ${meters(1650)}, range));
        float w2 = (1. - smoothstep(1.5, 4.8, pxM))  * (1. - smoothstep(${meters(150)}, ${meters(540)}, range));
        float w3 = (1. - smoothstep(.52, 1.75, pxM)) * (1. - smoothstep(${meters(48)}, ${meters(190)}, range));

        mat2 rot2 = mat2(.80, -.60, .60, .80);
        mat2 rot3 = mat2(.52, .85, -.85, .52);
        vec3 n1 = w1 > .001 ? flowOctave(p, localFlow, .045, .13, 1.45) : vec3(0.);
        vec3 n2 = w2 > .001 ? flowOctave(rot2 * p, rot2 * localFlow, .118, .21, 1.65) : vec3(0.);
        vec3 n3 = w3 > .001 ? flowOctave(rot3 * p, rot3 * localFlow, .31, .31, 1.85) : vec3(0.);
        vec2 g1 = n1.yz;
        vec2 g2 = n2.yz * rot2;
        vec2 g3 = n3.yz * rot3;

        // Shoreline inward-lapping waves along every island & land bank (+uTime pushes wave crests onto bank=0!)
        float shoreWobble = n2.x * 1.15 + n1.x * .85 + shelf * 2.4;
        float shorePhase = bank * 26.0 + shoreWobble + uTime * 1.38;
        shoreWaveBand *= (1. - smoothstep(.12,.62,bank)) * (.55+.35*n1.x);
        float shoreVis = (1. - smoothstep(.14, .52, fwidth(shorePhase))) * (1. - smoothstep(1.2, 4.2, pxM));
        float shoreSlopeAmp = cos(shorePhase) * shoreWaveBand * shoreVis * .044;
        float shoreCrest = pow(max(0., sin(shorePhase)), 4.5) * shoreWaveBand * shoreVis;

        // Combine open-lake random-current slopes + all-shores inward-lapping wave slopes
        vec2 openSlope = g1 * (.058 * w1) + g2 * (.048 * w2) + g3 * (.034 * w3);
        vec2 slope = openSlope * (1. - wash * .72) + shoreInward * shoreSlopeAmp;
        // Small wind ripples break up mirror images near eye level.
        float capillary=(1.-smoothstep(.08,.35,pxM))*w3;
        if (capillary>.001) {
          vec2 wave=gradNoise(p*vec2(1.8,2.7)+vec2(.42,-.67)*uTime).yz;
          slope+=wave*.018*capillary*(1.-wash*.64);
        }
        float ripple=0.;
        if (uRain>0. && w3>0.) {
          // Stagger both the clock and centre of each impact. Leave a quiet
          // phase between rings and suppress subpixel circles in aerial views.
          vec2 cell=mat2(.8,.6,-.6,.8)*p*.58;
          vec2 id=floor(cell),seed=hash2(id);
          float tick=uTime*(.54+.14*seed.y)+seed.x;
          vec2 scatter=hash2(id+floor(tick)*vec2(17.31,7.13));
          float age=fract(tick)*1.85;
          vec2 radius=(fract(cell)-.5-.33*scatter)/.58;
          float ring=length(radius)-(.035+.205*age);
          float fade=smoothstep(0.,.24,age)*(1.-smoothstep(.27,1.,age));
          ripple=(1.-smoothstep(.009,.032+min(pxM,.06),abs(ring)))*fade*uRain*w3*
            (1.-smoothstep(.055,.23,pxM));
          slope+=radius/max(length(radius),.001)*ripple*clamp(ring*42.,-1.,1.)*.055;
        }
        slope *= 1. - uInkMix * .20;
        vec3 normal = normalize(vec3(-slope.x, 1., -slope.y));
        float facing = clamp(dot(view, normal), 0., 1.);
        float fresnel = .024 + .976 * pow(1. - facing, 5.);
        float reflectedHeight = clamp(reflect(-view, normal).y, 0., 1.);
        vec3 sky = mix(uAir, uSky, smoothstep(.045, .68, reflectedHeight));
        vec3 hillMirror = mix(uFar * vec3(.62, .72, .74), uAir * .82, smoothstep(.0, .14, reflectedHeight));
        sky = mix(sky, hillMirror, (1. - smoothstep(.01, .21, reflectedHeight)) * .74);
        float aerial = smoothstep(${meters(45)}, ${meters(2100)}, range) * (1. - .82*uSurveyView);
        vec3 color = mix(uNear, uFar, aerial * .69);
        float swellHeight = (n1.x * .62 * w1 + n2.x * .38 * w2) * 1.35 + sin(shorePhase) * shoreWaveBand * shoreVis * .32;
        if (uInkMix > .001) {
          vec3 inkTrough = vec3(.24, .37, .36);
          vec3 inkCrest  = vec3(.56, .67, .64);
          vec3 inkNear   = mix(inkTrough, inkCrest, clamp(.52 + swellHeight * .42, 0., 1.));
          vec3 inkFar    = vec3(.84, .87, .83);
          vec3 inkLake   = mix(inkNear, inkFar, clamp(aerial * .74 + fresnel * .36, 0., 1.));
          color = mix(color, inkLake, uInkMix * .80);
        }
        float waterDetail = 1. - smoothstep(${meters(110)}, ${meters(520)}, range);
        color *= 1. + swellHeight * .062 * (.28 + .72 * waterDetail);
        color+=ripple*.034-uRain*w3*.018;
        // Muted green body colour with broad, stationary variations in silt.
        float daylight=(1.-uInkMix)*(1.-uMoonlight);
        color*=1.+.16*currentPot.x*daylight;
        float glimmer=smoothstep(.15,.66,n1.x*.55+n2.x*.55)*w2;
        color+=vec3(.65,.84,.68)*(.007*glimmer+.014*shoreCrest)*(1.-uMoonlight);
        if (shoal > 0.) {
          vec3 bed=mix(vec3(.066,.119,.050),vec3(.155,.162,.073),.5+shelf);
          bed=mix(bed,vec3(.48,.52,.43),uInkMix);
          color=mix(color,bed,shoal*(.35+.20*facing));
          color*=1.-wash*.24;
        }
        vec4 projected=reflectionProjection*vec4(vLake.x,0.,vLake.z,1.);
        vec2 reflectedUV=projected.xy/max(.0001,projected.w)*.5+.5;
        vec2 margin=min(reflectedUV,1.-reflectedUV);
        float valid=reflectionReady*step(.0001,projected.w)*smoothstep(.001,.024,min(margin.x,margin.y));
        valid*=1.-smoothstep(${meters(220)},${meters(450)},uEye.y);
        vec3 deflection=reflect(-view,normal)-reflect(-view,vec3(0.,1.,0.));
        vec2 distortion=(mat3(reflectionProjection)*deflection).xy;
        reflectedUV=clamp(reflectedUV+clamp(distortion,vec2(-.42),vec2(.42))*.038*valid,.002,.998);
        vec3 mirror=min(texture2D(tReflection,reflectedUV).rgb,vec3(3.));
        vec3 inkMirror=mix(mirror*vec3(.8,.97,.94),vec3(.37,.54,.50),.24);
        sky=mix(sky,mix(mirror,inkMirror,uInkMix),valid);
        // Bright sky dominates at grazing angles. Keep dark tree reflections
        // legible without letting the sky bleach the lake in overhead views.
        float brightSky=smoothstep(.14,.68,dot(sky,vec3(.2126,.7152,.0722)));
        float mirrorWeight=mix(.82,.41,brightSky);
        float greenReflection=(.022+.014*aerial+fresnel*mirrorWeight)*(1.-shoal*.25);
        float reflectance=mix(clamp(fresnel*.79+.08+aerial*.085,.03,.91)*(1.-shoal*.46),
                              greenReflection,daylight);
        sky*=mix(vec3(1.),vec3(.79,.94,.78),daylight);

        color=mix(color,sky,reflectance);
        // Anchor the broad glint to the lake, independent of the flight camera.
        vec3 toLake=normalize(vec3(-vLake.x,${meters(740)},-vLake.z));
        vec3 halfSun=normalize(uSun+toLake);
        float sun=pow(max(0.,dot(normal,halfSun)),190.)*.15*smoothstep(.0,.18,uSun.y);
        vec3 glintTint=mix(vec3(1.0,.94,.78),vec3(1.0,.76,.46),clamp(uGlow,0.,1.));
        color+=glintTint*sun*(1.-uMoonlight)*(1.-uInkMix*.38);
        if (uMoonlight>0.) {
          vec2 toward=-toEye.xz;
          float alignment=dot(toward,normalize(uMoonDir.xz))/max(length(toward),.0001);
          float reflectionLine=pow(max(0.,alignment),38.);
          float glints=(n1.x*.65*w1+n2.x*.35*w2)*1.4;
          vec3 moonNormal=normalize(vec3(-.011*glints,1.,-.027*glints));
          float moon=pow(max(0.,dot(moonNormal,normalize(view+uMoonDir))),63.);
          float reflected=.12+moon*.23+(.5+.5*glints)*(.065+.095*waterDetail);
          vec3 night=color*vec3(.23,.34,.51)+vec3(.75,.68,.47)*reflectionLine*reflected;
          color=mix(color,night,uMoonlight);
        }
        float opacity=.998-shoal*(.06+.14*facing);
        gl_FragColor=vec4(color,opacity);
        #include <colorspace_fragment>
      }
    `,
  });
  const shape = rings => {
    const draw = (path,ring) => {
      ring.forEach(([x,z],i)=>i ? path.lineTo(x,-z) : path.moveTo(x,-z));
      path.closePath();
      return path;
    };
    const outer = draw(new T.Shape(),rings[0]);
    outer.holes = rings.slice(1).map(ring=>draw(new T.Path(),ring));
    return outer;
  };
  const historic = new T.ShapeGeometry(shape([historicShore]));
  const modern = new T.ShapeGeometry(modernWater.map(shape));
  const shores = [shoreDistanceField(historicBanks),shoreDistanceField(modernWater.flat())];
  const mesh = new T.Mesh(historic, material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = meters(.04);
  mesh.renderOrder = -2;
  const setModern=active=>{
    mesh.geometry=active ? modern : historic;
    const {texture,bounds}=shores[Number(active)];
    material.uniforms.uShore.value=texture;
    material.uniforms.uShoreBounds.value=bounds;
  };
  setModern(false);
  return { mesh, uniforms: material.uniforms, setModern };
}

function snowfield() {
  const random = randomizer(263);
  const count = 290;
  const positions = new Float32Array(count * 3);
  const seeds = [];
  for (let i = 0; i < count; i++) seeds.push([random(), random(), random(), random()]);
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.BufferAttribute(positions, 3));
  const material = new T.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms:{rain:{value:0}},
    vertexShader: 'uniform float rain;void main(){vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=mix(clamp(.44/-p.z,1.,4.),clamp(1.25/-p.z,3.,10.),rain);}',
    fragmentShader: `uniform float rain;
      void main(){
        vec2 q=gl_PointCoord-.5;
        float flake=(1.-smoothstep(.05,.48,length(q)))*.78;
        float streak=(1.-smoothstep(.025,.11,abs(q.x+q.y*.31)))*(1.-smoothstep(.25,.5,abs(q.y)));
        gl_FragColor=vec4(mix(vec3(.95,.94,.91),vec3(.70,.79,.84),rain),mix(flake,streak*.38,rain));
      }`,
  });
  const mesh = new T.Points(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  return {
    mesh,
    rain: material.uniforms.rain,
    update(time, position, ground=0, roof=null) {
      const visible=material.uniforms.rain.value ? 155 : count;
      geometry.setDrawRange(0,visible);
      for (let i = 0; i < visible; i++) {
        const [x, y, z, speed] = seeds[i];
        positions[i * 3] = position.x + meters((x - .5) * 38 + Math.sin(z * 7 + time * .41) * 1.38);
        positions[i * 3 + 1] = ground+meters((((y - time * (.065 + .042 * speed)) % 1 + 1) % 1) * 7.4);
        positions[i * 3 + 2] = position.z + meters((z - .5) * 38 + Math.sin(time * .8 + x * 5) * .5);
        if (roof) {
          if (i < 24) {
            const edge = offsetPoint(roof.pos, roof.angle ?? 0, (x - .5) * (roof.halfLengthM ? 10 : 5),
              (i % 2 ? 1 : -1) * (roof.halfLengthM ? 1.75 : 2.85));
            positions[i * 3] = edge[0];
            positions[i * 3 + 1] = ground + meters(((y - time * .27) % 1 + 1) % 1 * 2.75);
            positions[i * 3 + 2] = edge[1];
          } else if (insideRoof(roof, [positions[i * 3], positions[i * 3 + 2]])) {
            positions[i * 3 + 1] = ground + meters(6);
          }
        }
      }
      geometry.attributes.position.needsUpdate = true;
    },
  };
}

export class LakeScene {
  constructor(container, handlers) {
    this.container = container;
    this.handlers = handlers;
    this.renderer = new T.WebGLRenderer({ antialias: false, alpha: false, powerPreference: 'high-performance' });
    this.renderer.setClearColor(0xffffee, 0);
    this.frameBudget = { time: 0, frames: 0 };
    this.atBoundary = false;
    this.renderer.outputColorSpace = T.SRGBColorSpace;
    this.renderer.toneMapping = T.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = .96;
    this.renderer.shadowMap.enabled = true;
    // Refresh nearby shadows on movement and at a lower cadence for wind.
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    this.lastShadowUpdate = -Infinity;
    this.lastShadowAnchor = new T.Vector3(Infinity, Infinity, Infinity);
    this.lastShadowSunDir = new T.Vector3(Infinity, Infinity, Infinity);
    this.shadowDirty = true;
    // Three r187 folds PCFSoftShadowMap into the filtered PCF implementation.
    this.renderer.shadowMap.type = T.PCFShadowMap;
    this.renderer.setAnimationLoop(timestamp => this.frame(timestamp));
    this.stage = new T.Scene();
    this.camera = new T.PerspectiveCamera(44, 1, meters(.073), 320);
    this.camera.rotation.order = 'YXZ';
    this.stage.fog = new T.Fog(0xb1b7a5, 16, 62);
    this.constructionFog = new T.Fog(0xb1b7a5, meters(2450), meters(5000));
    this.stage.environmentIntensity = 0.56;
    this.ambient = new T.HemisphereLight(0xc4dff7, 0x7b9473, 0.96);
    this.light = new T.DirectionalLight(0xfff0d4, 2.55);
    lakeSun(0,this.light.position).multiplyScalar(meters(1600));
    this.light.castShadow = true;
    const {shadow} = this.light;
    const shadowSize = Math.min(4096, this.renderer.capabilities?.maxTextureSize || 2048);
    shadow.mapSize.set(shadowSize,shadowSize);
    shadow.bias = -.00045;
    shadow.normalBias = meters(.18);
    shadow.radius = 2.0;
    Object.assign(shadow.camera,{left:-shadowRadius,right:shadowRadius,bottom:-shadowRadius,top:shadowRadius,
      near:meters(20),far:meters(4500)});
    shadow.camera.updateProjectionMatrix();
    this.shadowAnchor = shadowCenter.clone();
    this.sunDirection = new T.Vector3();
    this.water = water();
    this.sky = atmosphere();
    this.selectSky=westLakeSky(this.renderer,this.stage,this.sky);
    this.reflection=typeof document==='undefined' ? null : createLakeReflection(this.renderer);
    this.snow = snowfield();
    this.shower = snowfield();
    this.shower.rain.value = 1;
    this.shower.mesh.visible = false;
    this.stage.add(this.shower.mesh);
    this.roofRay = new T.Raycaster();
    this.echoes = {
      'EVT-BAI': createEcho(this.stage, false),
      'EVT-FRIEND': createEcho(this.stage, true),
    };
    this.stage.add(this.sky.mesh,this.water.mesh,this.snow.mesh,this.ambient,this.light,this.light.target);
    this.snow.mesh.visible = false;
    this.styleMode = handlers.styleMode === 'realistic' ? 'realistic' : 'ink';
    this.inkTarget = this.styleMode === 'ink' ? 1 : 0;
    this.inkWeight = this.inkTarget;
    this.inkPost = createInkPostPipeline(this.renderer);
    this.inkFogColor = new T.Color(0xf1ebe0);
    this.inkSunColor = new T.Color(0xf7efe0);
    this.inkGroundColor = new T.Color(0x9b907e);
    this.ray = new T.Raycaster();
    this.obstacles = new T.Raycaster();
    this.keys = new Set();
    this.walker = initWalker({camera:this.camera, keys:this.keys, unitsPerMeter:meters(1), eyeHeight:1.68, speed:5.4, sprintSpeed:14, gravity:19, enabled:false});
    this.loader = createSceneLoader({
      renderer:this.renderer, scene:this.stage, camera:this.camera, container,
      suppressOverlay:handlers.suppressLoadingOverlay,
      onStage:handlers.onLoadStage,
      renderFrame:()=>{
        this.drawScene(performance.now());
        return this.inkPost.lastStats;
      },
      onAudit:report=>{ this.sceneAudit=report; },
    });
    this.velocity = new T.Vector3();
    this.mouseDelta = new T.Vector2();
    this.present = chapters.at(-1);
    this.guideMode=handlers.guideMode;
    this.yaw = 0;
    this.pitch = 0;
    this.lookMode = 'idle';
    this.sightAt = -Infinity;
    this.aimAt = -Infinity;
    this.construction = 0;
    this.navigationClock = 0;
    this.visibleGuide = [];
    this.container.append(this.renderer.domElement);
    this.elapsed = 0;
    this.gazeElapsed = 0;
    this.lastTime = 0;
    this.clock = 0;
    this.bindInput();
    preloadPortraits().catch(error => console.warn('水墨图集预载失败', error));
    this.resize = new ResizeObserver(() => this.fit());
    this.resize.observe(this.container);
    this.fit();
  }

  fit() {
    const { clientWidth: width, clientHeight: height } = this.container;
    if (!width || !height) return;
    // Bound full-screen HDR targets on high-DPI and ultrawide displays.
    const cap=Math.min(devicePixelRatio,1.25,Math.sqrt(2304000/(width*height)));
    if (this.viewportWidth===width && this.viewportHeight===height && this.renderer.getPixelRatio()===cap) return;
    this.viewportWidth=width;
    this.viewportHeight=height;
    this.narrow = width / height < 1.14;
    this.camera.fov = this.narrow ? 62 : 55;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    // Changing the canvas backing store clears the presented frame. Resize only
    // on layout changes, and draw before the browser presents the new surface.
    this.renderer.setDrawingBufferSize(width,height,cap);
    if (this.world && !this.loading) this.drawScene(performance.now());
  }

  start(chapter) {
    return this.prepareScene(this.present, async ()=>{
      await this.initializeWorld(chapter);
      return this.world;
    });
  }

  prepareScene(chapter, loadAssets, setupMs=0) {
    const bucket=chapter.id==='today' ? 'modern_full' : 'song_sushi';
    const previous=this.sceneReady;
    const revision=this.loadRevision=(this.loadRevision??0)+1;
    this.loading=true;
    this.clearInput();
    this.sceneReady=(async()=>{
      try {
        if (previous) await previous;
        if (revision!==this.loadRevision) return;
        await this.loader.load(bucket,{
          loadAssets, setupMs,
          rebuildCollider:()=>{
            if (revision!==this.loadRevision) return;
            const walkable=[(this.modern ? this.terrain.modern : this.terrain.historic).ground];
            this.movingDecks=[];
            this.deckState=null;
            this.world.root.traverse(node=>{
              if (!node.isMesh) return;
              const d=node.userData;
              if (d.staticEmbankment===false || node.parent?.userData.plantFinalY) {
                if (d.plantWalkway==='deck') this.movingDecks.push(node);
              } else if (node.visible && node.parent.visible && (d.plantWalkway || d.footing || d.staticEmbankment)) walkable.push(node);
            });
            this.walker.rebuildCollider({walkable});
          },
        });
      } finally {
        if (revision===this.loadRevision) {
          this.lastTime=0;
          this.loading=false;
          this.frameBudget={time:0,frames:0};
        }
      }
    })();
    return this.sceneReady;
  }

  async initializeWorld(chapter) {
    [this.terrain] = await Promise.all([loadTerrain(this.stage), prepareWoodland(inkBounds,inkCanopyBounds)]);
    this.terrainHeight = this.terrain.historic.heightAt;
    this.inkMist = createInkMistSystem(this.terrain.modern.heightAt);
    this.inkCalligraphy = createInkCalligraphy(this.terrain.modern.heightAt);
    this.lawn=lakesideLawn();
    this.stage.add(this.lawn.mesh);
    this.vegetationModes = new Map();
    this.wildlife = wildlife((x,z)=>this.terrainHeight(x,z),(x,z)=>this.chapter?.id==='today' ? modernBankDistance(x,z)<0 : null);
    this.stage.add(this.wildlife.root);
    this.crane=makeInkBird(this.stage,'crane');
    this.crane.root.visible=false;
    this.crane.root.scale.setScalar(meters(1));
    await this.crane.ready;
    this.localCastBySite = new Map(Array.from(scenicGuestsBySite,([id,entries])=>{
      const site=modernSites.find(site=>site.id===id);
      const [x,z]=site.position;
      const [vx,vz]=site.view, length=Math.hypot(vx,vz);
      const dx=vx/length,dz=vz/length;
      const setback=meters(7);
      const anchor=entries[0].position??[x+dx*setback,0,z+dz*setback];
      return [id,entries.map((entry,index)=>{
        if (id==='leifeng-view') {
          const px=x+meters([-7.5,7.5,13.5][index]??-14),pz=z+meters(29.8);
          return {...entry,place:site.name,position:[px,0,pz],view:[px,0,pz+1]};
        }
        const side=meters([0,-4.2,4.2,-8.4][index]??(index-2)*4.2);
        const depth=meters(index%2 ? -1.2 : 0);
        const position=entry.position??[anchor[0]+dz*side+dx*depth,0,anchor[2]-dx*side+dz*depth];
        return {...entry,place:site.name,position,view:entry.view??[position[0]+dx,0,position[2]+dz]};
      })];
    }));
    this.localCast = Array.from(this.localCastBySite.values()).flat();
    this.songCast=suConstructionNpcs.map((n,i)=>({...n,position:[n.pos[0],0,n.pos[1]],
      view:[n.pos[0]+.3,0,n.pos[1]+1],flip:i%2===1,wash:[0x7b9f91,0x9e704f,0x5d7890][i%3]}));
    this.residents = new Map([...chapters,...this.localCast,...this.songCast].map(story=>{
      const surface = story.id==='today'||story.site ? this.terrain.modern : this.terrain.historic;
      const resident = encounter(story,surface.heightAt);
      this.stage.add(resident.root);
      resident.update(0,0,this.handlers.reduced,this.camera);
      return [story.id,resident];
    }));
    this.enter(chapter, true);
  }

  loadWorld(chapter) {
    this.endWalking();
    this.arrival=null;
    this.crane.root.visible=false;
    const switching=!!this.world && this.chapter?.id!==chapter.id;
    const started=performance.now();
    const modern = chapter.id==='today';
    const people = visiblePeopleAtStage(chapters, chapter.id === 'causeway' ? 'W1' : 'W4');
    const rebuild = this.chapter?.id !== chapter.id;
    // Keep the already cleared modern garden during the Song campaign. Rebuilding
    // all lake-wide placements synchronously would stall the planting dissolve.
    const returning=modern && rebuild && this.savedPresent;
    if (this.modern && chapter.id==='causeway' && this.campaignStage) {
      this.savedPresent={world:this.world,structures:this.structures};
      this.world.root.removeFromParent();
    }
    this.visibleChapters = people;
    for (const story of chapters) {
      this.residents.get(story.id).root.visible = people.includes(story);
    }
    if (this.modern!==modern) {
      this.modern=modern;
      this.terrain.setModern(modern);
      this.water.setModern(modern);
      this.terrainHeight=(modern ? this.terrain.modern : this.terrain.historic).heightAt;
      if (this.vegetation) this.vegetation.root.visible=false;
      if (!this.vegetationModes.has(modern)) {
        const plants=vegetation(this.terrainHeight,modern ? {
          shore:closedRing(modernCoast),
          waterAt:(x,z)=>modernBankDistance(x,z)<0,
          bankDistance:modernBankDistance,
        } : { bankDistance:historicBankDistance });
        this.stage.add(plants.root);
        this.vegetationModes.set(modern,plants);
      }
      this.vegetation=this.vegetationModes.get(modern);
      this.vegetation.root.visible=true;
    }
    if (rebuild) {
      if (this.world!==this.savedPresent?.world) removeTree(this.world?.root);
      this.world = returning ? returning.world : scenery(chapter, this.terrainHeight);
      if (chapter.id==='causeway') {
        this.world.courts=buildFolkCourts(this.world.root,this.world.palette,this.terrainHeight,this.songCast);
      }
      this.stage.add(this.world.root);
      this.world.root.updateMatrixWorld(true);
      this.structures=returning ? returning.structures : buildingCollision(this.world.root);
      if (returning) this.savedPresent=null;
    }
    this.chapter = chapter;
    for (const story of this.songCast) this.residents.get(story.id).root.visible=false;
    for (const story of this.localCast) this.residents.get(story.id).root.visible=modern;
    this.applyLakeLight();
    this.snow.mesh.visible = chapter.id === 'snow' && !this.handlers.reduced;
    this.vegetation.setSeason(chapter.theme);
    this.wildlife.setChapter(chapter);
    this.construction = 0;
    this.world.update(0);
    if (returning) {
      this.stops=null;
      this.suAnchors=null;
      this.placeResidents();
      const shade=(this.modern?this.terrain.modern:this.terrain.historic).shadeField;
      setActiveCanopyShade(shade);
      this.shadowDirty=true;
      this.lawn.setGround(this.terrainHeight,modernBankDistance,this.world.lawnClear,chapter.theme,shade);
      if (this.handlers.audio) this.handlers.audio.setEnvironment(...this.world.soundEnvironment);
    } else if (rebuild) {
      this.stops=null;
      this.suAnchors=null;
      const cast=this.placeResidents();
      if (this.suAnchors) {
        this.stops=createLakeStops(this);
        this.world.root.add(this.stops.root);
      }
      const feet=cast.map(bounds=>bounds.clone()
        .expandByVector(new T.Vector3(meters(.95),0,meters(.95))));
      for (const bounds of feet) bounds.min.y-=meters(.34);
      const band=new T.Box3(), clearRoad=walkwayClearance(this.structures);
      const overlaps=bounds=>this.stops?.overlaps(bounds) || feet.some(person=>person.intersectsBox(bounds)) || this.structures.intersectsPlant(bounds);
      const clearance=(bounds,trunk=bounds,crown,matrix)=>{
        if (modern && crown && suWillowPlantingSpots.some(({pos})=>
          Math.abs(matrix.elements[12]-pos[0])<meters(4) &&
          Math.hypot(matrix.elements[12]-pos[0],matrix.elements[14]-pos[1])<meters(4))) return false;
        if (!clearRoad(bounds,trunk,crown,matrix)) return false;
        if (!crown) return !overlaps(bounds);
        return crown.every(part=>!overlaps(band.copy(part).applyMatrix4(matrix).expandByScalar(meters(.055))));
      };
      for (const bounds of cast) this.structures.addBody(bounds,bounds.phase);
      const shade=(modern?this.terrain.modern:this.terrain.historic).shadeField;
      shade.reset();
      setActiveCanopyShade(shade);
      this.shadowDirty=true;
      const register=(box,source)=>{
        this.structures.addBody(box,source);
        shade.add(box);
      };
      keepSceneryPlants(this.world.root,clearance,register);
      this.vegetation.setClearance(clearance,register,this.world.root);
      this.world.lawnClear=bounds=>clearance(bounds) && !this.vegetation.hasGroundObstacle(bounds);
      this.lawn.setGround(this.terrainHeight,modern ? modernBankDistance : historicBankDistance,this.world.lawnClear,chapter.theme,(this.modern?this.terrain.modern:this.terrain.historic).shadeField);
      if (this.handlers.audio) {
        const [x,z]=modernCompounds.jingci.point(0,0);
        this.world.soundEnvironment=[sceneTreeIndex(this.vegetation.root,this.world.root),
          modern ? modernBankDistance : historicBankDistance,{x,y:this.terrainHeight(x,z)+meters(3),z}];
        this.handlers.audio.setEnvironment(...this.world.soundEnvironment);
      }
    }
    if (modern && rebuild) {
      const previous=this.world.willow;
      const willow=syncWillow(this);
      if (willow && willow!==previous) {
        const {position:p,scale}=willow;
        this.structures.addBody(trunkBounds(p.x,p.y,p.z,scale.y),willow);
      }
    }
    this.moveSuperintendent(this.campaignStage??'W2');
    this.refreshBlockers();
    this.guideSights=this.sightGuides();
    this.guidePeople=this.peopleGuides();
    this.visibleGuide=[];
    if (switching) {
      // Campaign callbacks need the world synchronously. Include that work in the audit.
      const setupMs=performance.now()-started;
      this.prepareScene(chapter,()=>this.world,setupMs).catch(this.handlers.onLoadError ?? console.error);
    }
  }

  setStyleMode(mode, instant = false) {
    const next = mode === 'realistic' ? 'realistic' : 'ink';
    this.styleMode = next;
    this.inkTarget = next === 'ink' ? 1 : 0;
    if (instant || this.handlers.reduced) {
      this.inkWeight = this.inkTarget;
      if (this.chapter) this.applyLakeLight();
    }
    this.handlers.onStyleMode?.(next);
  }

  getStyleMode() {
    return this.styleMode;
  }

  applyLakeLight() {
    const chapter=this.chapter;
    const scenic=this.modern ? scenicLight[this.memory?.guest.site ?? this.focusedSite?.id] : null;
    const theme=this.modern ? {...lakeThemes.present,...scenic} : lakeThemes[chapter.theme];
    const ink = this.inkWeight ?? 0;
    const isSnow = chapter.id === 'snow';
    this.skyTheme=theme.mist || chapter.theme==='mist' || isSnow ? 'mist' : theme.glow ? 'gold' : 'day';
    this.selectSky(this.weatherMist>1 ? 'mist' : this.skyTheme);
    this.stage.fog.color.setHex(theme.fog);
    this.stage.fog.near = isSnow ? meters(68) : meters(210);
    this.stage.fog.far = isSnow ? 42 : theme.mist ? 112 : 148;
    this.light.color.setHex(theme.sky);
    this.light.intensity = T.MathUtils.lerp(isSnow ? 1.55 : 2.55, isSnow ? 1.35 : 2.18, ink);
    this.ambient.intensity = T.MathUtils.lerp(isSnow ? 1.15 : 0.96, isSnow ? 1.25 : 1.18, ink);
    const coolSkyHex = isSnow ? 0xd4e2ef : (theme.glow ? 0xffd6b0 : 0xc4dff7);
    this.ambient.color.setHex(coolSkyHex).lerp(this.inkSunColor, ink * 0.55);
    this.ambient.groundColor.setHex(theme.bank).multiplyScalar(0.84);
    this.stage.environmentIntensity = T.MathUtils.lerp(isSnow ? 0.45 : 0.58, 0.36, ink);
    this.water.uniforms.uNear.value.setHex(theme.near);
    this.water.uniforms.uFar.value.setHex(theme.far);
    this.sky.uniforms.horizon.value.setHex(theme.fog).lerp(new T.Color(0xf8efda),.42);
    this.sky.uniforms.upper.value.setHex(theme.air);
    this.sky.uniforms.glow.value=theme.glow??0;
    this.water.uniforms.uGlow.value=this.sky.uniforms.glow.value;
    if (ink > 0.001) {
      this.stage.fog.color.lerp(this.inkFogColor, ink * .90);
      // Keep linear background fog kink-free from 0m in ink mode so aerial ink diffusion is completely smooth
      this.stage.fog.near = T.MathUtils.lerp(this.stage.fog.near, 0, ink);
      this.stage.fog.far = T.MathUtils.lerp(this.stage.fog.far, isSnow ? 124 : 295, ink);
      this.light.color.lerp(this.inkSunColor, ink * .64);
      this.ambient.groundColor.lerp(this.inkGroundColor, ink * .72);
      this.sky.uniforms.horizon.value.lerp(this.inkFogColor, ink * .82);
      this.sky.uniforms.upper.value.lerp(this.inkSunColor, ink * .88);
    }
    this.sky.uniforms.uInkMix.value = ink;
    this.water.uniforms.uInkMix.value = ink;
    setInkFloraStyleMix(ink);
    this.water.uniforms.uAir.value.copy(this.sky.uniforms.horizon.value);
    this.water.uniforms.uSky.value.copy(this.sky.uniforms.upper.value);
  }

  moveSuperintendent(stage) {
    if (!this.suAnchors) return;
    for (const [key,a] of Object.entries(this.suAnchors)) a.visible=key===stage;
    const {x,z}=this.suAnchors[stage];
    const su=this.residents.get('causeway');
    const surface=(px,pz)=>this.floor(px,pz,true);
    su.setAnchor(x,Math.max(meters(.18),surface(x,z)),z,surface);
    su.setPropsVisible(stage==='W2' && this.episode?.id==='causeway');
    this.guidePeople=this.peopleGuides();
  }

  placeResidents() {
    const occupied=[];
    const surfaces=new Map();
    const surface=(x,z)=>{
      const key=`${x},${z}`;
      if (!surfaces.has(key)) surfaces.set(key,this.floor(x,z,true));
      return surfaces.get(key);
    };
    const moon=this.world.sites.get('moon');
    const onTerrace=(x,z)=>{
      if (!moon) return false;
      const [cx,cz]=moon.position;
      const {left,right,back,front}=moonTerrace;
      return x>cx+meters(left) && x<cx+meters(right) && z>cz+meters(back) && z<cz+meters(front);
    };
    const footprint=(x,y,z,height)=>{
      const pad=meters(.56);
      return new T.Box3(new T.Vector3(x-pad,y+meters(.08),z-pad),new T.Vector3(x+pad,y+meters(height+.12),z+pad));
    };
    const lineUp = this.modern ? [...chapters, ...this.localCast] :
      this.chapter.id==='causeway' ? [...this.visibleChapters,...this.songCast] : this.visibleChapters;
    if (!this.modern && this.chapter.id==='causeway') {
      this.suAnchors={};
      const official=chapters.find(c=>c.id==='causeway');
      lineUp.splice(lineUp.indexOf(official),1,...['W1','W2'].map(post=>({...official,post})));
    }
    for (const entry of lineUp) {
      const resident=this.residents.get(entry.id);
      let [x,,z]=entry.position;
      if (this.modern && (entry.id==='relic'||entry.id==='rubble')) {
        x=towerSite[0]+meters(entry.id==='relic'?-14:-20);
        z=towerSite[1]+meters(29.5);
      }
      const atPlumCourt=entry.id==='plum' && this.suAnchors;
      if (atPlumCourt) [x,z]=plumCourt;
      if (entry.post) [x,z]=suPosts[entry.post].pos;
      let y=surface(x,z);
      const side=resident.support?.feet.clone().sub(resident.feet);
      const towerGuest=this.modern && (entry.site==='leifeng-view' || entry.id==='relic' || entry.id==='rubble');
      const suitable=(px,py,pz)=>{
        if (towerGuest && (Math.abs(px-towerSite[0])>meters(31) || pz<towerSite[1]+meters(27) ||
          pz>towerSite[1]+meters(32) || Math.abs(px-towerSite[0])<meters(5))) return false;
        if (atPlumCourt && historicBankDistance(px,pz)<meters(13)) return false;
        const positions=[[px,py,pz,resident]];
        if (side) positions.push([px+side.x,surface(px+side.x,pz+side.z),pz+side.z,resident.support]);
        return positions.every(([gx,gy,gz,person])=>{
          if (gy<meters(.14) || (this.modern && !onTerrace(gx,gz) && modernBankDistance(gx,gz)<meters(.70)
            && this.structures.footingHeight(gx,gz)<meters(.14))) return false;
          const contact=actorFooting(gx,gz,surface,person.footingWidth);
          if (contact-gy>meters(.28)) return false;
          const bounds=footprint(gx,contact,gz,person.height);
          return !occupied.some(person=>person.intersectsBox(bounds)) && !this.structures.intersectsPlant(bounds);
        });
      };
      if (!suitable(x,y,z)) {
        search: for (const distance of [2.8,5.5,8,13,19,25,48,85,150]) {
          for (let i=0;i<16;i++) {
            const angle=i*Math.PI/8, d=meters(distance);
            const px=x+Math.cos(angle)*d,pz=z+Math.sin(angle)*d,py=surface(px,pz);
            if (!suitable(px,py,pz)) continue;
            [x,y,z]=[px,py,pz];
            break search;
          }
        }
      }
      if (entry.post) this.suAnchors[entry.post]={x,z,visible:false};
      resident.setAnchor(x,Math.max(y,meters(.18)),z,surface);
      for (const person of [resident,resident.support]) {
        if (!person) continue;
        const {x,y,z}=person.feet;
        const bounds=footprint(x,y,z,person.height);
        if (entry.post) bounds.phase=this.suAnchors[entry.post];
        occupied.push(bounds);
      }
    }
    if (this.suAnchors) {
      const [x,z]=suPosts.W3.pos;
      const anchor=this.suAnchors.W3={x,z,visible:false};
      const su=this.residents.get('causeway');
      for (const who of [su,su.support]) {
        const bounds=footprint(x+who.feet.x-su.feet.x,0,z+who.feet.z-su.feet.z,who.height+4);
        bounds.phase=anchor;
        occupied.push(bounds);
      }
    }
    return occupied;
  }

  setGuideMode(mode) {
    if (mode===this.guideMode) return;
    this.guideMode=mode;
    this.visibleGuide=[];
    if (this.world) this.reportNavigation();
  }

  clearMemory(completed=false) {
    const memory=this.memory;
    if (!memory) return;
    this.memory=null;
    const {resident,guest,effects}=memory;
    resident.update(0,this.clock,this.handlers.reduced,this.camera);
    if (guest.id==='plum') resident.setPropsVisible(false);
    if (effects) {
      removeTree(effects.root);
      this.snow.mesh.visible=false;
      this.snow.rain.value=0;
      this.sky.uniforms.moonlight.value=0;
      this.water.uniforms.uMoonlight.value=0;
    }
    if (guest.site) this.applyLakeLight();
    this.inkCalligraphy?.setActivePoem(null);
    this.aimHit=null;
    this.aimAt=-Infinity;
    this.gazeElapsed=0;
    this.handlers.onMemory(null,null,0,completed?guest:null);
  }

  // Ordinary stories animate the already placed resident. Only a campaign
  // stage may replace the terrain, move the construction camera or edit a dyke.
  playScenic(guest,subject=null) {
    if (this.loading || this.memory || this.state==='playing') return;
    const campaignSide=this.campaignStage && this.actor?.support && subject===this.actor.support && guest===this.episode;
    if (!this.modern && !campaignSide) return;
    const resident=this.residents.get(guest.id);
    if (!resident?.root.visible) return;
    const side=!!subject && subject===resident.support;
    const story=side ? subject.story : guest;
    const beats=story.beats ?? [[0,guest.caption]];
    const duration=story.duration ?? resident.duration;
    this.arrival=null;
    this.route=null;
    this.cursorMotion=false;
    this.buildCamera=null;
    this.velocity.setScalar(0);
    this.heldSubject=subject ?? resident;
    this.gazeElapsed=0;
    if (guest.id==='plum') resident.setPropsVisible(true);
    const effects=guest.site ? this.createScenicEffects(guest) : null;
    const speaker=side ? {...guest,person:story.role,support:true} : guest;
    this.memory={guest:speaker,resident,side,beats,duration,elapsed:0,effects};
    if (guest.site) this.applyLakeLight();
    const poem=side ? null : guest.quote || guest.source?.quote || scenicStories[guest.site]?.quote || guest.beats?.at(-1)?.[1];
    if (poem) {
      const anchor=resident.mark;
      this.inkCalligraphy?.setActivePoem({text:poem,signature:guest.person,seal:guest.person.slice(0,2),
        position:[anchor.x+meters(2.6),anchor.y+meters(4.6),anchor.z],heightM:7.4});
    }
    this.handlers.onMemory(speaker,beats[0][1],0);
    this.reportNavigation();
  }

  updateMemory(dt) {
    if (!this.memory) return;
    const {guest,resident,side,beats,duration,effects}=this.memory;
    const elapsed=this.memory.elapsed+=dt;
    if (elapsed>=duration) return this.clearMemory(true);
    resident.update(side?0:elapsed,this.clock,this.handlers.reduced,this.camera,side?elapsed:null);
    if (effects) this.updateScenicEffects(guest,effects,elapsed);
    this.handlers.onMemory(guest,beats.findLast(([time])=>time<=elapsed)[1],elapsed/duration);
  }

  createScenicEffects(guest) {
    if (!guest.action) return null;
    const root=new T.Group();
    this.stage.add(root);
    if (guest.action==='moon' || guest.action==='lantern') {
      const yaw=this.yaw+ .12;
      this.sky.uniforms.moonDir.value.set(-Math.sin(yaw),.24,-Math.cos(yaw)).normalize();
      this.water.uniforms.uMoonDir.value.copy(this.sky.uniforms.moonDir.value);
    }
    if (guest.action==='lantern') {
      for (const [x,z] of poolTowers) {
        const tower=new T.Group();
        root.add(tower);
        tower.position.set(x,0,z);
        const flame=new T.MeshBasicMaterial({color:0xffd990});
        for (let i=0;i<5;i++) {
          const theta=i*Math.PI*2/5;
          const hole=new T.Mesh(new T.SphereGeometry(meters(.075),9,6),flame);
          hole.position.set(meters(.459*Math.cos(theta)),meters(.826),meters(.459*Math.sin(theta)));
          tower.add(hole);
        }
        const wash=new T.Mesh(new T.CircleGeometry(meters(1.4),16),
          new T.MeshBasicMaterial({color:0xf4c780,transparent:true,opacity:.23,depthWrite:false}));
        wash.rotation.x=-Math.PI/2;
        wash.position.y=meters(.065);
        wash.renderOrder=1;
        tower.add(wash);
        tower.visible=false;
      }
    }
    return {root};
  }

  updateScenicEffects(guest,effects,elapsed) {
    const unveiling=smooth(elapsed,2.2,5.6)*(1-smooth(elapsed,guest.duration-1.1,guest.duration));
    switch (guest.action) {
      case 'moon':
      case 'lantern':
        this.sky.uniforms.moonlight.value=unveiling*.87;
        this.water.uniforms.uMoonlight.value=unveiling*.87;
        this.light.intensity=1.86-unveiling*1.31;
        this.ambient.intensity=2.04-unveiling*.98;
        effects.root.children.forEach((tower,index)=>{ tower.visible=elapsed>3.15+index*.6; });
        break;
      case 'snow':
        this.snow.mesh.visible=!this.handlers.reduced && elapsed>1.8;
        break;
      case 'rain':
        this.snow.rain.value=1;
        this.snow.mesh.visible=!this.handlers.reduced && elapsed>1.15;
        this.light.intensity=1.86-unveiling*.94;
        break;
      case 'overcast':
        this.stage.fog.far=132-75*unveiling;
        this.light.intensity=1.86-unveiling*.63;
        break;
      case 'peaks':
        this.stage.fog.near=meters(190+120*unveiling);
        this.stage.fog.far=105-42*unveiling;
        break;
      case 'sunset':
        this.sky.uniforms.glow.value=.58+unveiling*.42;
        this.light.color.setHex(0xffcb98).lerp(new T.Color(0xed8e50),unveiling);
        break;
    }
  }

  applyCampaignStage(stage, options = {}) {
    const { keepCamera = false, progress = null, playAnimation = false, targetPos = null } = options;
    const causeway = chapters.find(chapter => chapter.id === 'causeway');
    const position = keepCamera && this.camera.position.clone();
    const { yaw, pitch } = this;
    this.route = null;
    this.cursorMotion = false;
    this.buildCamera = null;
    this.heldSubject = null;
    this.aimHit = null;
    this.velocity.setScalar(0);
    this.campaignStage = stage === 'W4' ? null : stage;

    if (stage === 'W4') {
      this.leave();
    } else {
      if (keepCamera && !playAnimation) {
        this.clearMemory();
        this.focusedSite = null;
        this.actor?.setPropsVisible(false);
        this.actor = null;
        this.inkCalligraphy?.setActivePoem(null);
        this.loadWorld(causeway);
        this.episode = causeway;
        this.handlers.onEpisode(causeway);
        this.setState('ready');
      } else {
        this.enter(causeway, !targetPos, stage);
      }
      if (stage === 'W2' && playAnimation) {
        if (this.lookMode === 'cursor') this.setLookMode('idle');
        this.play();
      } else {
        this.construction = stage === 'W1' ? 0 : stage === 'W3' ? 1 : progress ?? .48;
        const bridges = stage === 'W2' ? Math.max(0, this.construction - .2) : this.construction;
        this.world.update(this.construction, bridges);
        this.moveSuperintendent(stage);
        this.refreshBlockers();
      }
    }
    if (this.handlers?.willowSite) syncWillow(this);
    if (position) {
      this.camera.position.copy(position);
      this.yaw = yaw;
      this.pitch = pitch;
    }
    if (targetPos) this.arriveAtPoint(...targetPos,targetPos,stage==='W3'?'压堤桥':'目的地');
    else {
      this.clearCameraPosition();
      this.updateView();
      this.reportNavigation();
    }
  }

  enter(chapter, frameActor = false, campaignStage = null) {
    this.campaignStage = campaignStage;
    this.clearMemory();
    this.route = null;
    this.buildCamera = null;
    this.focusedSite = null;
    this.velocity.setScalar(0);
    this.actor?.setPropsVisible(false);
    const worldChapter=campaignStage ? chapters.find(c=>c.id==='causeway') : this.present;
    if (campaignStage || this.chapter!==worldChapter) this.loadWorld(worldChapter);
    this.episode = chapter;
    this.actor = this.residents.get(chapter.id);
    this.actor.setPropsVisible(campaignStage==='W2');
    this.actor.root.updateMatrixWorld(true);
    this.gazeElapsed = 0;
    this.sightAt = -Infinity;
    this.aimAt = -Infinity;
    this.elapsed = 0;
    this.actor.update(0,this.clock,this.handlers.reduced,this.camera);
    const chapterPoem = chapter.quote || (chapter.id !== 'today' ? chapter.voice : '');
    if (chapterPoem) {
      const anchor = this.actor.mark;
      this.inkCalligraphy?.setActivePoem({
        text: chapterPoem,
        signature: chapter.person,
        seal: (chapter.person || '西湖').slice(0, 2),
        position: [anchor.x + meters(3.4), anchor.y + meters(6.4), anchor.z],
        heightM: 8.8,
      });
    } else {
      this.inkCalligraphy?.setActivePoem(null);
    }
    if (this.modern) this.applyLakeLight();
    if (frameActor) this.frameActor();
    else this.clearCameraPosition();
    this.updateView();
    this.handlers.onEpisode(chapter);
    this.setState('ready');
    this.reportNavigation();
  }

  pointCamera(target, compositionOffset = 0) {
    const { x, y, z } = this.camera.position;
    this.yaw = headingTo(x,z,target.x,target.z) + compositionOffset;
    this.pitch = T.MathUtils.clamp(Math.atan2(target.y - y, Math.hypot(target.x-x,target.z-z)), -lookLimit, lookLimit);
    this.gazeElapsed = 0;
    this.sightAt = -Infinity;
    this.aimAt = -Infinity;
  }

  frameActor() {
    const offset = this.lookMode !== 'idle' ? 0 : this.episode.id === 'causeway' ? .07 : this.narrow ? .14 : .21;
    this.frameSubject(this.actor,offset);
    this.actor.update(0,this.clock,this.handlers.reduced,this.camera);
  }

  meetPerson(id) {
    const person=this.songCast.find(n=>n.id===id) ?? chapters.find(c=>c.id===id);
    const subject=this.residents.get(id);
    if (!person || !subject || this.loading || !subject.root.visible && !this.campaignStage) return false;
    this.clearMemory();
    this.endWalking();
    this.stopTravel();
    this.clearInput();
    this.buildCamera=null;
    this.frameSubject(subject,0,person);
    subject.root.visible=true;
    subject.update(0,this.clock,this.handlers.reduced,this.camera);
    this.reportNavigation();
    return true;
  }

  frameSubject(subject, offset, person=this.episode) {
    const aim = subject.gaze;
    const view = inspectionPoint(this.stops?.viewFor(subject)??person, aim,
      (x,z) => this.floor(x,z),
      ([x,y,z], target) => (canMoveTo(x,z,this.world.state) || y - this.floor(x,z) > meters(22)) &&
        this.clearView([x,y,z],target));
    this.camera.position.set(...view);
    this.clearCameraPosition();
    this.pointCamera(aim,offset);
    this.updateView();
  }

  locate(chapter) {
    if (!this.world || this.loading) return;
    if (this.campaignStage) return this.meetPerson(chapter.id);
    this.arrival=null;
    this.handlers?.onNewDestination?.();
    if (this.lookMode === 'cursor') this.setLookMode('idle');
    this.enter(chapter, true);
  }

  overview() {
    if (!this.world) return;
    this.clearMemory();
    this.focusedSite = null;
    this.applyLakeLight();
    this.stopTravel();
    this.buildCamera = null;
    this.velocity.setScalar(0);
    this.camera.position.set(-.3, meters(310), 31.8);
    this.pointCamera(vectors.origin.set(-6,0,-16));
    this.updateView();
    this.reportNavigation();
  }

  viewLandmark(id) {
    const site = this.world?.sites.get(id);
    if (!site) return false;
    this.arrival=null;
    this.handlers?.onNewDestination?.();
    if (this.lookMode === 'cursor') this.setLookMode('idle');
    this.clearMemory();
    const [x,z] = site.position;
    const [dx,dz] = site.view;
    this.stopTravel();
    this.focusedSite = site;
    this.buildCamera = null;
    this.velocity.setScalar(0);
    const distance = meters(site.distance??26);
    const px=x+distance*dx, pz=z+distance*dz;
    this.camera.position.set(px,Math.max(site.base+meters(site.height??5.1),this.floor(px,pz)+meters(3.4)),pz);
    this.clearCameraPosition();
    this.applyLakeLight();
    const [tx,tz]=site.look??site.position;
    const base=site.look ? 0 : site.base;
    const aim=new T.Vector3(tx,base+meters(site.targetHeight??2.35),tz);
    const visitors=this.modern ? this.localCastBySite.get(id) : null;
    if (site.visit) {
      const {eye:[ex,ez],look:[lx,lz],height,lookHeight}=site.visit;
      this.camera.position.set(ex,this.floor(ex,ez)+meters(height),ez);
      aim.set(lx,this.terrainHeight(lx,lz)+meters(lookHeight),lz);
      this.clearCameraPosition();
    } else if (site.composition) {
      const {eye,target,width}=site.composition;
      const dx=eye[0]-target[0], dz=eye[2]-target[2];
      const span=2*Math.tan(this.camera.fov*Math.PI/360)*this.camera.aspect;
      const scale=Math.max(1,width/(Math.hypot(dx,dz)*span));
      aim.set(x+meters(target[0]+(scale-1)*2.6),meters(target[1]),z+meters(target[2]));
      this.camera.position.set(x+meters(target[0]+dx*scale),meters(eye[1]),z+meters(target[2]+dz*scale));
      this.clearCameraPosition();
    } else if (visitors?.length>1) {
      this.frameScenicGroup(site,visitors,aim);
    } else if (visitors?.length===1) {
      const [guest] = visitors;
      const resident=this.residents.get(guest.id);
      const clear=(view,aim)=>this.clearView(view,aim);
      const [x,y,z]=inspectionPoint(guest,resident.gaze,(x,z)=>this.floor(x,z),clear);
      this.camera.position.set(x,y,z);
      this.clearCameraPosition();
      aim.copy(resident.gaze);
    }
    this.pointCamera(aim);
    this.siteViewOrigin=this.camera.position.clone();
    this.settleArrival(site.name);
    this.updateView();
    this.reportNavigation();
    return true;
  }

  frameScenicGroup(site, visitors, aim) {
    const group=visitors.map(visitor=>this.residents.get(visitor.id));
    const center=group.reduce((point,guest)=>point.add(guest.gaze),new T.Vector3()).divideScalar(group.length);
    const direction=Math.atan2(...site.view);
    const spread=Math.max(...group.map(guest=>Math.hypot(guest.gaze.x-center.x,guest.gaze.z-center.z)));
    const sideLimit=Math.tan(this.camera.fov*Math.PI/360)*this.camera.aspect*.81;
    const start=Math.max(meters(12),spread/sideLimit);
    const eye=new T.Vector3();
    let best=0;
    for (const distance of [start,start+meters(4),start+meters(9)]) {
      for (const turn of [0,.36,-.36,.78,-.78,1.26,-1.26,1.60,-1.60]) {
        const dx=Math.sin(direction+turn), dz=Math.cos(direction+turn);
        const x=center.x+dx*distance, z=center.z+dz*distance;
        const floor=this.floor(x,z);
        const y=Math.max(center.y+meters(.55),floor+meters(1.7));
        if (y>center.y+meters(2.25) || !this.structures.isClear(eye.set(x,y,z))) continue;
        const visible=group.filter(({gaze,mark})=>{
          const sx=gaze.x-center.x, sz=gaze.z-center.z;
          return Math.abs(sx*dz-sz*dx)<(distance-sx*dx-sz*dz)*sideLimit &&
            this.hasLine(eye,gaze) && this.hasLine(eye,mark);
        }).length;
        if (visible<=best) continue;
        best=visible;
        this.camera.position.copy(eye);
        aim.copy(center);
        if (visible===group.length) return;
      }
    }
  }

  leave() {
    this.clearMemory();
    this.campaignStage=null;
    this.focusedSite=null;
    this.buildCamera=null;
    this.actor?.setPropsVisible(false);
    this.actor=null;
    this.episode=null;
    this.inkCalligraphy?.setActivePoem(null);
    if (!this.modern) {
      this.loadWorld(this.present);
      this.clearCameraPosition();
      this.updateView();
    } else this.applyLakeLight();
    this.handlers.onEpisode(null);
    this.setState('roam');
    this.reportNavigation();
  }

  goTo(chapter) {
    if (!this.world || this.loading) return;
    if (this.campaignStage) return this.meetPerson(chapter.id);
    this.arrival=null;
    this.handlers?.onNewDestination?.();
    this.clearMemory();
    this.focusedSite = null;
    this.applyLakeLight();
    if (this.episode === chapter) {
      this.locate(chapter);
      return;
    }
    const { x, z } = this.camera.position;
    if (distanceTo(x, z, chapter) <= arrivalRadius) {
      this.enter(chapter, true);
      return;
    }
    this.leave();
    this.route = { chapter, point: approachPosition(chapter) };
    this.reportNavigation();
  }

  goToSite(id,direct=false) {
    if (!this.world || !this.modern) return;
    this.arrival=null;
    this.handlers?.onNewDestination?.();
    const site=this.world.sites.get(id);
    if (!site) return;
    this.clearMemory();
    if (direct) return this.viewLandmark(id);
    const [x,z]=site.position;
    const guest=this.localCastBySite.get(id)?.[0];
    const distance=meters(guest?12:site.distance??26);
    const anchor=guest && this.residents.get(guest.id).feet;
    this.focusedSite=null;
    this.buildCamera=null;
    this.velocity.setScalar(0);
    this.applyLakeLight();
    this.route={site,point:[(anchor?.x??x)+distance*site.view[0],(anchor?.z??z)+distance*site.view[1]]};
    this.reportNavigation();
  }

  releaseCrane() {
    if (this.loading || !this.crane) return;
    this.stopTravel();
    const origin=this.camera.position.clone();
    const forward=this.camera.getWorldDirection(new T.Vector3());
    const side=new T.Vector3().crossVectors(forward,up).normalize();
    this.crane.flight={origin,forward,side,start:this.clock};
    this.crane.root.visible=true;
    this.updateCrane();
    return true;
  }

  updateCrane() {
    if (!this.crane?.root.visible) return;
    const {origin,forward,side,start}=this.crane.flight;
    const t=this.clock-start;
    if (t>=9) { this.crane.root.visible=false; return; }
    const bird=this.crane.root;
    bird.position.copy(origin).addScaledVector(forward,meters(7+t*3))
      .addScaledVector(side,meters(-2+t*1.5));
    bird.position.y+=meters(t*1.52-.6+.09*Math.sin(t*5.6));
    bird.rotation.y=Math.atan2(-3*forward.x-1.5*side.x,-3*forward.z-1.5*side.z);
    this.crane.pose(t);
  }

  flyToPoint(x, z, label = '地图选点', routeOnly = false, options = {}) {
    if (!this.world) return;
    this.endWalking();
    this.arrival=null;
    this.handlers?.onNewDestination?.();
    if (!this.modern && !options.preserveEpoch) return;
    this.clearMemory();
    this.focusedSite = null;
    this.buildCamera = null;
    this.velocity.setScalar(0);
    this.applyLakeLight();
    const [rx, rz] = clampRoutePoint(x, z);
    const personId=this.campaignStage && this.residents?.has(options.personId) ? options.personId : null;
    if (personId && !routeOnly) return this.meetPerson(personId);
    if (routeOnly) {
      this.route = { personId,site: { name: label, position: [x, z] }, point: [rx, rz], lookTarget: [x, z], progressAt: this.clock, progressPos: [this.camera.position.x, this.camera.position.z] };
      this.resumeRoute();
      if (this.lookMode === 'cursor') this.setLookMode('idle');
      this.reportNavigation();
      return;
    }
    this.arriveAtPoint(rx, rz, [x, z],label);
  }

  frameBridgeComparison([x, z]) {
    this.stopTravel();
    this.clearInput();
    this.buildCamera = null;
    this.focusedSite = null;
    // Same camera in all three epochs, with enough width for both bridge positions.
    const distance = meters(this.narrow ? 285 : 115);
    this.camera.position.set(x + distance * .86, meters(46), z + distance * .51);
    this.clearCameraPosition();
    this.pointCamera(vectors.origin.set(x, meters(2), z));
    this.updateView();
    this.reportNavigation();
  }

  settleArrival(label) {
    this.endWalking();
    this.handlers.onArrival?.(label);
    if (this.handlers.reduced || this.keys.size) return;
    // Ease the final descent locally, without flying through intervening buildings.
    const end=this.camera.position.clone();
    const start=end.clone();
    start.y+=meters(2.4);
    if (this.structures.move(end,start,vectors.cameraProbe)) return;
    this.arrival={end,start,elapsed:0};
    this.camera.position.copy(start);
  }

  arriveAtPoint(x, z, lookTarget = [x, z],label='目的地') {
    this.stopTravel();
    this.velocity.setScalar(0);
    this.buildCamera = null;
    this.focusedSite = null;
    const ground = this.floor(x, z);
    // Offset slightly toward the lake center (-6, -2) so hillside & bridge spots frame nicely.
    const toLakeX = -6 - x, toLakeZ = -2 - z;
    const len = Math.hypot(toLakeX, toLakeZ) || 1;
    const offset = meters(34);
    const camX = x + (toLakeX / len) * offset;
    const camZ = z + (toLakeZ / len) * offset;
    const camY = Math.max(ground + meters(16), this.floor(camX, camZ) + meters(10));
    const clamped = clampFlight(camX, camY, camZ, (px, pz) => this.floor(px, pz));
    this.camera.position.set(...clamped);
    // Aiming from the lake side puts the viewer over water. Land over the actual deck instead.
    const deck=this.structures.footingHeight?.(x,z);
    if (deck>0 && this.campaignStage==='W3') {
      this.camera.position.set(x,deck+meters(3.4),z);
      lookTarget=[x,z-meters(12)];
    }
    this.clearCameraPosition();
    this.pointCamera(vectors.origin.set(lookTarget[0], this.floor(lookTarget[0], lookTarget[1]) + meters(2.5), lookTarget[1]));
    this.settleArrival(label);
    this.updateView();
    if (this.lookMode === 'cursor') this.setLookMode('idle');
    this.reportNavigation();
  }

  stopTravel() {
    this.arrival=null;
    this.route = null;
    this.cursorMotion = false;
    this.reportNavigation();
  }

  resumeRoute() {
    this.cursorMotion=Boolean(this.route);
  }

  moveKey(code, active) {
    if (active && this.loading) return;
    if (active) {
      if (this.lookMode === 'cursor') return;
      this.buildCamera = null;
      if (code==='Space' && !this.keys.has(code)) this.walker?.requestJump();
      this.keys.add(code);
      if (this.route && !this.route.passive) this.stopTravel();
    } else this.keys.delete(code);
  }

  clearInput() {
    this.keys.clear();
    this.lastPointer = null;
    this.mouseDelta.setScalar(0);
    this.velocity.setScalar(0);
    this.gazeElapsed = 0;
    this.aimHit = null;
    this.aimAt = -Infinity;
  }

  setLookMode(mode) {
    this.lookMode = mode;
    this.clearInput();
    this.handlers.onLookMode(mode);
  }

  beginLook() {
    if (this.rightRelease || !this.world || !this.handlers.controlsEnabled()) return;
    this.container.focus({ preventScroll: true });
    if (this.lockPending || this.lookMode === 'locked' || this.lookMode === 'mouse') return;
    if (!this.container.requestPointerLock) {
      this.setLookMode('mouse');
      return;
    }
    this.lockPending = true;
    const failure = () => {
      if (!this.lockPending) return;
      this.lockPending = false;
      this.setLookMode('mouse');
    };
    try {
      this.container.requestPointerLock()?.catch(failure);
    } catch {
      failure();
    }
  }

  pauseLook() {
    this.lockPending = false;
    this.cursorMotion = false;
    this.setLookMode('cursor');
    this.handlers.onAim(null,0);
    this.handlers.onTarget(null,0);
    this.handlers.onSupportTarget(null,0);
  }

  unlockPointer() {
    if (document.pointerLockElement === this.container) document.exitPointerLock();
  }

  endLook() {
    this.pauseLook();
    if (!this.rightRelease) this.unlockPointer();
  }

  finishRightRelease() {
    if (this.rightRelease!=='down') return;
    this.rightRelease='released';
    this.suppressContextUntil=performance.now()+350;
    // The browser restores the pre-lock pointer position after unlock. Release
    // only after the physical right-button up has finished dispatching.
    setTimeout(()=>{
      this.rightRelease=null;
      this.unlockPointer();
    },0);
  }

  rotateLook(x, y) {
    this.yaw = wrapHeading(this.yaw - x);
    this.pitch = T.MathUtils.clamp(this.pitch - y, -lookLimit, lookLimit);
  }

  bindInput() {
    const target = this.container;
    const theater=target.closest('.theater');
    theater.addEventListener('contextmenu',event=>{
      if (event.button===2 && (this.rightRelease || performance.now()<this.suppressContextUntil)) event.preventDefault();
    });
    theater.addEventListener('mousedown',event=>{
      if (event.button!==2) return;
      if (this.lookMode==='locked' || this.lookMode==='mouse' || this.lockPending) {
        this.rightRelease='down';
        this.pauseLook();
      } else if (!this.rightRelease) this.suppressContextUntil=0;
    });
    window.addEventListener('mouseup',event=>{
      if (event.button===2) this.finishRightRelease();
    },true);
    window.addEventListener('mousemove',event=>{
      if ((event.buttons&2)===0) this.finishRightRelease();
    },true);
    target.addEventListener('click', event => {
      if (this.lookMode === 'locked' || this.lookMode === 'mouse') {
        this.interact();
      } else if (event.pointerType !== 'touch') {
        this.beginLook();
      }
    });
    document.addEventListener('pointerlockchange', () => {
      if (document.pointerLockElement === target) {
        if (this.rightRelease==='down') return;
        if (!this.lockPending) {
          document.exitPointerLock();
          return;
        }
        this.lockPending = false;
        this.setLookMode('locked');
      } else if (this.lookMode === 'locked') {
        this.endLook();
      }
    });
    document.addEventListener('pointerlockerror', () => {
      if (!this.lockPending) return;
      this.lockPending = false;
      this.setLookMode('mouse');
    });
    document.addEventListener('mousemove', event => {
      if (this.lookMode !== 'locked' || (event.buttons&2) || !this.handlers.controlsEnabled()) return;
      this.mouseDelta.x += event.movementX;
      this.mouseDelta.y += event.movementY;
    });
    target.addEventListener('pointermove', event => {
      if (this.lookMode !== 'mouse' || event.pointerType !== 'mouse' || (event.buttons&2)) return;
      const previous = this.lastPointer;
      if (previous) {
        this.mouseDelta.x += event.clientX - previous.x;
        this.mouseDelta.y += event.clientY - previous.y;
        previous.set(event.clientX, event.clientY);
      } else {
        this.lastPointer = new T.Vector2(event.clientX, event.clientY);
      }
    });
    target.addEventListener('pointerleave', () => { this.lastPointer = null; });
    window.addEventListener('keydown', event => {
      if (event.code==='Escape' && this.memory && this.handlers.controlsEnabled()) {
        event.preventDefault();
        this.clearMemory();
        return;
      }
      if (event.code === 'Escape' && !event.repeat && this.lookMode !== 'idle') {
        if (this.handlers.beforeEscape()) {
          event.preventDefault();
          if (this.lookMode === 'cursor') this.beginLook();
          else this.endLook();
        }
        return;
      }
      const active = document.activeElement;
      if (this.lookMode === 'cursor' || !this.world || !this.handlers.controlsEnabled() ||
        (this.lookMode === 'idle' && active !== target && active !== document.body) ||
        event.altKey || event.metaKey || event.ctrlKey) return;
      if (this.loading) return;
      if (event.code==='KeyT' && !event.repeat) {
        this.handlers.onTalk?.();
      } else if (event.code==='KeyX' && !event.repeat) {
        this.handlers.onTask?.();
      } else if (event.code==='KeyV' && !event.repeat) {
        this.toggleWalking();
      } else if (allowedKeys.has(event.code)) {
        this.moveKey(event.code, true);
      } else if (!event.repeat && event.code === 'KeyF') {
        this.handlers.onLocate();
      } else if (!event.repeat && event.code === 'KeyR') {
        this.overview();
      } else if (!event.repeat && event.code === 'KeyG') {
        this.interact(true);
      } else if (!event.repeat && event.code === 'KeyI') {
        this.setStyleMode(this.styleMode === 'ink' ? 'realistic' : 'ink');
      } else {
        return;
      }
      event.preventDefault();
    });
    window.addEventListener('keyup', event => this.moveKey(event.code, false));
    target.addEventListener('blur', () => this.clearInput());
    window.addEventListener('blur', () => {
      if (this.lookMode === 'mouse') this.endLook();
      else this.clearInput();
    });
  }

  setState(state) {
    this.state = state;
    this.handlers.onPerformance(state);
  }

  play() {
    if (this.modern) {
      if (this.actor && this.episode) this.playScenic(this.episode,this.actor);
      return;
    }
    if (this.campaignStage !== 'W2' || this.episode?.id!=='causeway') return;
    if (!this.actor || this.memory || !['ready','complete'].includes(this.state)) return;
    const replay = this.state === 'complete';
    this.gazeElapsed = 0;
    this.elapsed = 0;
    this.construction = 0;
    this.world.update(0);
    this.refreshBlockers();
    if (this.episode.id === 'causeway' && !this.handlers.reduced) {
      if (replay) this.frameActor();
      this.buildCamera = { start:null, end:new T.Vector3() };
    }
    this.setState('playing');
    this.handlers.onTarget(null, 0);
    this.handlers.onSupportTarget(null,0);
  }

  playSupport() {
    const support = this.actor?.support;
    if (!support?.hittable() || this.memory || !['ready','complete'].includes(this.state)) return;
    this.playScenic(this.episode,support);
  }

  refreshBlockers() {
    this.blockers = [];
    this.world.root.traverseVisible(object => {
      if (object.isMesh && !object.material.transparent && !object.userData.gazePass) this.blockers.push(object);
    });
  }

  hasLine(from, to) {
    const direction = vectors.line.subVectors(to, from);
    const distance = direction.length();
    const samples = Math.max(4, Math.min(128, Math.ceil(distance / meters(.75))));
    for (let i = 1; i < samples; i++) {
      const at = i / samples;
      if (this.terrainHeight(from.x + direction.x * at, from.z + direction.z * at) >
          from.y + direction.y * at - meters(.06)) return false;
    }
    this.obstacles.set(from, direction.normalize());
    this.obstacles.far = Math.max(0, distance - meters(.10));
    return !this.obstacles.intersectObjects(this.blockers,false).length;
  }

  canInteract() {
    return this.lookMode !== 'cursor' && this.state !== 'playing' && !this.memory && this.handlers.controlsEnabled();
  }

  interactLocal(id) {
    if (!this.modern || this.loading || this.state==='playing' || this.memory || !this.handlers.controlsEnabled()) return;
    const guest=this.localCast.find(guest=>guest.id===id);
    const resident=this.residents.get(id);
    const eye=this.camera.position;
    if (!guest || eye.distanceTo(resident.gaze)>this.scenicReach(guest) || !this.hasLine(eye,resident.mark)) return;
    this.heldSubject=resident;
    this.playScenic(guest);
    this.cursorMotion=Boolean(this.buildCamera);
  }

  scenicReach(guest) {
    const posed=this.focusedSite?.composition && this.focusedSite.id===guest.site &&
      this.siteViewOrigin?.distanceToSquared(this.camera.position)<meters(4)**2;
    return meters(posed ? 56 : 27);
  }

  scanAim(nearby = false, localOnly = false) {
    if (this.campaignStage) return null;
    const camera = this.camera;
    const candidates = [];
    this.ray.setFromCamera(centerRay,camera);
    const stories = this.modern ? [...chapters, ...this.localCast] : this.visibleChapters;
    for (const chapter of stories) {
      if (localOnly && !chapter.site) continue;
      const resident = this.residents.get(chapter.id);
      if (!resident.root.visible) continue;
      for (const subject of [resident,resident.support]) {
        if (!subject?.hittable()) continue;
        const range = camera.position.distanceTo(subject.gaze) * metersPerUnit;
        if (range > 40 || range < .4 || vectors.eye.copy(subject.gaze).applyMatrix4(camera.matrixWorldInverse).z >= 0) continue;
        const torso = vectors.torso.copy(subject.gaze).project(camera);
        if (Math.abs(torso.x) > 1.04 || Math.abs(torso.y) > 1.04) continue;
        const head = vectors.head.copy(subject.mark).project(camera);
        const feet = vectors.feet.copy(subject.feet).project(camera);
        let score = gazeScore(torso,head,feet,camera.aspect,range,subject===this.aimHit?.subject);
        if (!Number.isFinite(score) && nearby && range <= 14) score = 1.35 + Math.hypot(torso.x,torso.y)*.7 + range*.016;
        if (!Number.isFinite(score)) continue;
        const silhouette = this.ray.intersectObjects(subject.hit,false).some(hit=>subject.containsInk(hit.object,hit.uv));
        if (chapter.site && !nearby && !silhouette && Math.abs(torso.x)*camera.aspect>.064) continue;
        candidates.push({chapter,subject,score:score-(silhouette ? .28 : 0)});
      }
    }
    return candidates.sort((a,b)=>a.score-b.score).find(({subject})=>
      this.hasLine(camera.position,subject.gaze) || this.hasLine(camera.position,subject.mark)) ?? null;
  }

  interact(nearby = false, hit = null) {
    if (this.campaignStage) return;
    if (!this.canInteract()) return;
    hit ??= this.scanAim(nearby);
    if (!hit) return;
    this.playScenic(hit.chapter,hit.subject);
  }

  floor(x, z, contact = false) {
    if (contact) {
      const rendered=this.structures.footingHeight(x,z);
      if (Number.isFinite(rendered)) return Math.max(rendered,this.terrainHeight(x,z));
    }
    return surfaceHeight(x,z,this.world.state,this.construction,this.terrainHeight);
  }

  clearView([x,y,z],aim) {
    const eye=vectors.cameraProbe.set(x,y,z);
    return this.structures.isClear(eye) && this.hasLine(eye,aim);
  }

  clearCameraPosition() {
    const position=this.camera.position;
    const clamp=(x,y,z)=>clampFlight(x,y,z,(px,pz)=>this.floor(px,pz));
    position.set(...clamp(position.x,position.y,position.z));
    if (this.structures.isClear(position)) return;
    const {x,y,z}=position;
    const probe=vectors.cameraProbe;
    for (const distance of [3,7,12,20,34,56]) {
      for (const lift of [0,2,5]) {
        for (let i=0;i<12;i++) {
          const angle=i*Math.PI/6, range=meters(distance);
          probe.set(...clamp(x+Math.cos(angle)*range,y+meters(lift),z+Math.sin(angle)*range));
          if (!this.structures.isClear(probe)) continue;
          position.copy(probe);
          return;
        }
      }
    }
    position.y=meters(780);
  }

  endWalking() {
    if (!this.walker?.enabled) return;
    this.walker.setEnabled(false);
    this.handlers.onLookMode(this.lookMode);
  }

  syncDecks() {
    if (!this.movingDecks?.length) return;
    const state=this.movingDecks.map(m=>m.visible && m.parent.visible ?
      [m.geometry.drawRange.count,m.position.y,m.parent.position.y].join(':') : '-').join('|');
    if (this.deckState===state) return;
    this.walker.updateDecks(this.movingDecks);
    this.deckState=state;
    if (this.walker.enabled) this.walker.snapToWalkableGround(.4);
  }

  toggleWalking() {
    if (this.walker.enabled) return this.endWalking();
    if (this.loading || !this.world || this.buildCamera) return;
    const {x,z}=this.camera.position;
    const floor=this.floor(x,z,true);
    this.syncDecks();
    const feet=this.walker.position.set(x,floor,z);
    if (floor<=0 || !this.walker.snapToWalkableGround(.6) || feet.y<=0 ||
      !this.structures.isClear(vectors.cameraProbe.copy(feet).addScaledVector(up,flightClearance))) {
      this.handlers.onWalkBlocked?.();
      return;
    }
    this.stopTravel();
    this.velocity.setScalar(0);
    this.walker.setEnabled(true);
    this.walker.update(0);
    this.handlers.onLookMode(this.lookMode);
  }

  updateCamera(dt) {
    // A scripted camera cut or route hands control back to flight.
    if (this.walker?.enabled && (this.route || this.buildCamera ||
      vectors.cameraProbe.copy(this.walker.position).addScaledVector(up,flightClearance)
        .distanceToSquared(this.camera.position)>meters(.01)**2)) this.endWalking();
    if (this.lookMode === 'cursor' && !this.cursorMotion) return;
    const position = this.camera.position;
    const start=vectors.cameraStart.copy(position);
    if (this.handlers.controlsEnabled()) {
      if (this.arrival) {
        const a=this.arrival;
        if (this.keys.size || this.mouseDelta.lengthSq() || this.route || this.buildCamera || this.walker?.enabled)
          this.arrival=null;
        else {
          a.elapsed+=dt;
          position.lerpVectors(a.start,a.end,smooth(a.elapsed,0,.56));
          if (a.elapsed>=.56) this.arrival=null;
          this.updateView();
          return;
        }
      }
      if (this.mouseDelta.lengthSq()) {
        this.buildCamera = null;
        this.lastManualLook=this.clock;
        const sensitivity = this.lookMode === 'locked' ? .00215 : .004;
        this.rotateLook(this.mouseDelta.x * sensitivity, this.mouseDelta.y * sensitivity);
        this.mouseDelta.setScalar(0);
      }
      if (this.buildCamera && this.elapsed >= 4) {
        const shot = this.buildCamera;
        shot.start ??= { position:position.clone(), yaw:this.yaw, pitch:this.pitch };
        // Follow the advancing fill, pulling back to include the south landing.
        const t = smooth(this.elapsed,4,8.8);
        const fill=suConstruction(this.elapsed).earth;
        const x=T.MathUtils.lerp(-26.99,-16.4,fill);
        const z=T.MathUtils.lerp(-25.73,7.4,fill);
        const scale=.29+.71*fill;
        shot.end.set(x+37.4*scale,meters(825)*scale,z-11.9*scale);
        position.lerpVectors(shot.start.position,shot.end,t);
        const yaw = headingTo(shot.end.x,shot.end.z,x,z);
        const pitch = Math.atan2(-shot.end.y,Math.hypot(shot.end.x-x,shot.end.z-z));
        this.yaw = shot.start.yaw + wrapHeading(yaw-shot.start.yaw)*t;
        this.pitch = T.MathUtils.lerp(shot.start.pitch,pitch,t);
        if (fill === 1) this.buildCamera = null;
      }
      if (this.walker?.enabled) {
        this.syncDecks();
        const key=code=>Number(this.keys.has(code));
        this.rotateLook((key('KeyE')-key('KeyQ'))*dt*1.65,(key('PageDown')-key('PageUp'))*dt*1.28);
        this.updateView();
        this.walker.update(dt);
        const goal=vectors.cameraGoal.copy(position);
        const blocked=this.structures.move(start,goal,position);
        // Keep the tangential displacement computed by structures.move along a wall.
        const invalid=this.walker.position.y<=0 || isAtFlightBoundary(position.x,position.z,0);
        if (blocked || invalid) {
          this.walker.position.copy(position).y-=flightClearance;
          if (invalid || !this.walker.snapToWalkableGround(.4) || this.walker.position.y<=0 ||
            !this.structures.isClear(position)) {
            position.copy(start);
            this.walker.position.copy(start).y-=flightClearance;
            this.walker.snapToWalkableGround(.4);
          }
        }
        this.updateView();
        return;
      }
      if (this.route && !this.route.passive) {
        const route = this.route;
        const [x,z] = route.point;
        const step = vectors.step.set(x - position.x, 0, z - position.z);
        const length = step.length();
        route.progressAt ??= this.clock;
        route.progressPos ??= [position.x, position.z];
        const movement = Math.hypot(position.x - route.progressPos[0], position.z - route.progressPos[1]);
        if (movement >= meters(.25)) {
          route.progressAt = this.clock;
          route.progressPos = [position.x, position.z];
        }
        if (length < meters(10) || (this.clock - route.progressAt >= 1.8 && movement < meters(.25))) {
          let arrived = false;
          if (route.personId) {
            arrived=this.meetPerson(route.personId);
            if (arrived && route.site?.name) this.handlers.onArrival?.(route.site.name);
          }
          else if (route.site?.id && this.world?.sites.has(route.site.id)) arrived = this.viewLandmark(route.site.id);
          else if (route.chapter) {
            this.locate(route.chapter);
            arrived = true;
          } else {
            this.arriveAtPoint(route.point[0], route.point[1], route.lookTarget ?? route.site?.position,route.site?.name);
            arrived = true;
          }
          if (!arrived) this.stopTravel();
          else this.route = null;
          return;
        } else {
          const wantedYaw = headingTo(position.x,position.z,x,z);
          if (this.clock-(this.lastManualLook??-Infinity)>1.1) {
            this.yaw += wrapHeading(wantedYaw - this.yaw) * Math.min(1, dt * 4);
            this.pitch = T.MathUtils.lerp(this.pitch, -.14, Math.min(1, dt * 2.7));
          }
          const distance = Math.min(length, dt * meters(18 + 245 * smooth(length, meters(24), meters(240))));
          position.addScaledVector(step.divideScalar(length), distance);
          const altitude = this.floor(position.x,position.z) + meters(13 + 74 * smooth(length, meters(30), meters(400)));
          position.y = T.MathUtils.lerp(position.y, altitude, Math.min(1, dt * 1.8));
        }
      } else if (this.keys.size || this.velocity.lengthSq()) {
        const has = (...keys) => keys.some(key => this.keys.has(key));
        this.rotateLook(
          (Number(has('KeyE')) - Number(has('KeyQ'))) * dt * 1.65,
          (Number(has('PageDown')) - Number(has('PageUp'))) * dt * 1.28);
        const forward = vectors.forward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
        const right = vectors.right.set(-forward.z, 0, forward.x);
        const step = vectors.step.copy(forward).multiplyScalar(Number(has('KeyW','ArrowUp')) - Number(has('KeyS','ArrowDown')));
        step.addScaledVector(right, Number(has('KeyD','ArrowRight')) - Number(has('KeyA','ArrowLeft')));
        step.y = Number(has('Space')) - Number(has('KeyC'));
        const height = position.y - this.floor(position.x,position.z);
        const fast = has('ShiftLeft','ShiftRight');
        const speed = fast ? 210 : 22 + 44 * smooth(height, meters(6), meters(95));
        step.normalize().multiplyScalar(meters(speed));
        step.y *= fast ? .55 : .9;
        this.velocity.lerp(step, 1 - Math.exp(-dt / (step.lengthSq() ? .035 : .021)));
        if (!step.lengthSq() && this.velocity.lengthSq() < 1e-7) this.velocity.setScalar(0);
        position.addScaledVector(this.velocity, dt);
        if (step.y === 0 && (step.x || step.z)) {
          const ahead = this.floor(position.x + this.velocity.x * .43, position.z + this.velocity.z * .43) + flightClearance;
          if (ahead > position.y) position.y = Math.min(ahead, position.y + (ahead - position.y) * (1 - Math.exp(-dt * 4)));
        }
      }
    }
    const goal=vectors.cameraGoal.set(...clampFlight(position.x, position.y, position.z, (x,z) => this.floor(x,z)));
    // Smooth Air-Wall slide: zero out blocked axis velocity when reaching the West Lake scenic perimeter
    if (Math.abs(goal.x - position.x) > 1e-6) this.velocity.x = 0;
    if (Math.abs(goal.z - position.z) > 1e-6) this.velocity.z = 0;
    this.atBoundary = isAtFlightBoundary(goal.x, goal.z);
    if (!goal.equals(start) && this.structures.move(start,goal,position) && this.route) {
      goal.copy(position);
      goal.y+=dt*meters(29);
      start.copy(position);
      this.structures.move(start,goal,position);
    }
    if (this.focusedSite && this.siteViewOrigin?.distanceToSquared(position)>meters(130)**2) {
      this.focusedSite=null;
      this.applyLakeLight();
    }
    this.updateView();
  }

  updateView() {
    const position=this.camera.position;
    const height = position.y-this.floor(position.x,position.z);
    const near = this.structures.isNear(position,meters(26)) ? meters(.12) :
      meters(.075+17.9*smooth(height,meters(17),meters(180)));
    if (Math.abs(near-this.camera.near)>meters(.01)) {
      this.camera.near = near;
      this.camera.updateProjectionMatrix();
    }
    this.camera.rotation.set(this.pitch,this.yaw,0);
    this.camera.updateMatrixWorld();
  }

  sightGuides() {
    return modernSites.map(entry=>{
      const site=this.world.sites.get(entry.id);
      if (!site) return null;
      const [x,z]=site.position;
      return {id:site.id,x,y:site.base+meters(3),z,site};
    }).filter(Boolean);
  }

  peopleGuides() {
    return (this.visibleChapters ?? chapters).map(chapter=>{
      const {x,y,z}=this.residents.get(chapter.id).mark;
      return {id:chapter.id,x,y,z,chapter};
    });
  }

  projectLocalActors() {
    if (!this.modern || this.memory) return [];
    const camera=this.camera;
    const marks=[];
    for (const guest of this.localCast) {
      const resident=this.residents.get(guest.id);
      if (!resident.root.visible) continue;
      const distance=resident.gaze.distanceTo(camera.position);
      if (!resident.hittable() || distance<meters(2.4) || distance>this.scenicReach(guest)) continue;
      const point=this.markProjection(resident);
      if (!point) continue;
      if (this.clock-(resident.nameCheckedAt??-Infinity)>.18) {
        resident.nameCheckedAt=this.clock;
        resident.nameInView=this.hasLine(camera.position,resident.mark);
      }
      if (resident.nameInView) marks.push({id:guest.id,...point});
    }
    return marks;
  }

  projectNavigationMarkers() {
    const camera=this.camera;
    const targets=this.guideMode==='sights' ? this.guideSights : this.guidePeople;
    const previous=this.visibleGuide;
    const candidates=[];
    for (const target of targets) {
      const retained=previous.includes(target.id);
      const distance=Math.hypot(target.x-camera.position.x,target.z-camera.position.z);
      if (distance>75 || distance<meters(2) || target.id===this.focusedSite?.id ||
        (target.chapter===this.episode && distance<meters(36))) continue;
      const eye=vectors.eye.set(target.x,target.y,target.z).applyMatrix4(camera.matrixWorldInverse);
      if (eye.z>=-camera.near) continue;
      const ndc=vectors.focus.set(target.x,target.y,target.z).project(camera);
      const edge=retained ? .98 : .90;
      if (Math.abs(ndc.x)>edge || ndc.y>(retained ? .74 : .68) || ndc.y<(retained ? -.79 : -.71)) continue;
      candidates.push({id:target.id,x:ndc.x*.5+.5,y:.5-ndc.y*.5,distance});
    }
    candidates.sort((a,b)=>{
      const rank=id=>previous.includes(id)?previous.indexOf(id):5;
      return rank(a.id)-rank(b.id) || a.distance-b.distance;
    });
    const markers=[];
    for (const candidate of candidates) {
      if (markers.some(mark=>Math.abs(mark.x-candidate.x)<.12 && Math.abs(mark.y-candidate.y)<.08)) continue;
      markers.push(candidate);
      if (markers.length===5) break;
    }
    const actors=this.projectLocalActors();
    const labelClearance=this.narrow && this.focusedSite?.composition ? .24 : .13;
    const visible=actors.length ? markers.filter(marker=>!actors.some(actor=>
      Math.abs(actor.x-marker.x)<labelClearance && Math.abs(actor.y-marker.y)<.095)) : markers;
    this.visibleGuide=markers.map(mark=>mark.id);
    this.handlers.onMarkers(visible,actors);
  }

  reportNavigation() {
    const { x, z } = this.camera.position;
    const ordered = regions.map(region => {
      const chapter = region.chapters.includes(this.route?.chapter) ? this.route.chapter
        : region.chapters.reduce((closest,entry)=>distanceTo(x,z,entry)<distanceTo(x,z,closest)?entry:closest);
      return { region, chapter, distance: distanceTo(x, z, chapter) };
    }).sort((a, b) => a.distance - b.distance);
    const nearest = ordered[0];
    const route=this.route;
    const destination=route?.chapter??(route?.site && {position:[route.site.position[0],0,route.site.position[1]],place:route.site.name,person:'景点路线'});
    const sightNearby=this.guideSights.filter(target=>Math.hypot(target.x-x,target.z-z)<meters(92))
      .sort((a,b)=>Math.hypot(a.x-x,a.z-z)-Math.hypot(b.x-x,b.z-z))[0]?.site;
    this.handlers.onNavigation({
      x, z, yaw: this.yaw, pitch: this.pitch, destination, people: this.guidePeople,
      site:this.focusedSite,
      scenicContext:this.modern ? this.focusedSite??sightNearby : null,
      construction:this.construction,
      region: nearest.distance < 18 ? nearest.region.title : '外西湖',
      nearby: this.visibleChapters.filter(chapter=>distanceTo(x,z,chapter)<=arrivalRadius+meters(5)),
      heading: compassName(this.yaw),
      height: Math.round(this.camera.position.y * metersPerUnit),
      clearance: Math.round((this.camera.position.y - this.floor(x,z)) * metersPerUnit),
      atBoundary: this.atBoundary,
    });
  }

  updateEncounter(dt) {
    if (!this.actor || this.memory?.resident===this.actor) return;
    const active=this.campaignStage==='W2' && this.state==='playing';
    if (active) this.elapsed+=dt;
    const moment=Math.min(this.elapsed,this.actor.duration);
    this.actor.update(active?moment:0,this.clock,this.handlers.reduced,this.camera);
    if (active) {
      const su=suConstruction(moment);
      this.construction=su.earth;
      this.world.update(this.construction,su.bridges);
      if (dt>0 && !this.structures.isClear(this.camera.position)) {
        this.clearCameraPosition();
        this.updateView();
      }
      if (moment >= this.actor.duration) {
        this.refreshBlockers();
        this.setState('complete');
      }
      else {
        const phase = moment < 5 ? '苏轼 · 监工　先通泥船的浅口！别叫人挑着百斤泥，再绕半个湖。'
          : moment < 11 ? '石头哥 · 挑泥　接筐喽！这一担压堤心，下一担填低洼。'
          : moment < 19.2 ? '鲁木匠 · 打桩　听这声！桩脚坐稳了，抬梁，桥孔给船家留足！' : '苏轼 · 松了口气　慢些收工，先请满载的菱船过一趟！';
        this.handlers.onPerformance(this.state,moment/this.actor.duration,phase);
      }
    }
  }

  updateInteraction(dt) {
    if (!this.canInteract()) {
      this.handlers.onAim(null,0);
      return;
    }
    if (this.lookMode !== 'idle') {
      if (this.clock - this.aimAt >= .055) {
        const hit = this.scanAim(false,this.guideMode==='sights');
        if (hit?.subject !== this.aimHit?.subject) this.gazeElapsed = 0;
        if (hit?.subject !== this.heldSubject) this.heldSubject = null;
        this.aimHit = hit;
        this.aimAt = this.clock;
      }
      const hit = this.aimHit;
      if (hit && this.handlers.gazeEnabled() && hit.subject !== this.heldSubject) {
        this.gazeElapsed += dt;
        if (this.gazeElapsed >= holdSeconds) return this.interact(false,hit);
      }
      const label=hit?.chapter.site && hit.chapter.era ? `${hit.chapter.era} · ${hit.chapter.person}` : hit?.chapter.person;
      this.handlers.onAim(hit ? hit.subject.story?.role ?? label : null,this.gazeElapsed/holdSeconds);
    }

    if (!this.actor) return;
    const mainMark = !this.campaignStage && this.guideMode === 'people' && this.actor.hittable()
      ? this.markProjection(this.actor) : null;
    const side = this.actor.support;
    const sideMark = this.guideMode==='people' && side?.hittable() && side.gaze.distanceTo(this.camera.position)<meters(34) ? this.markProjection(side) : null;
    if (this.clock - this.sightAt >= .10) {
      this.actorInView = mainMark && this.hasLine(this.camera.position,this.actor.gaze);
      this.supportInView = sideMark && this.hasLine(this.camera.position,side.gaze);
      this.sightAt = this.clock;
    }
    this.handlers.onTarget(this.actorInView?mainMark:null,this.aimHit?.subject===this.actor?this.gazeElapsed/holdSeconds:0);
    this.handlers.onSupportTarget(this.supportInView?sideMark:null,side && this.aimHit?.subject===side?this.gazeElapsed/holdSeconds:0);
  }

  markProjection(subject) {
    const focus = vectors.focus.copy(subject.mark).project(this.camera);
    const eye = vectors.eye.copy(subject.mark).applyMatrix4(this.camera.matrixWorldInverse);
    if (eye.z >= 0 || Math.abs(focus.x) >= .94 || focus.y >= .73 || focus.y <= -.62) return null;
    return { x:focus.x*.5+.5,y:.5-focus.y*.5 };
  }

  updateLocalShadow() {
    const {light} = this;
    const sun=lakeSun(this.handlers.reduced?0:this.clock,this.sunDirection);
    this.sky.uniforms.sunDir.value.copy(sun);
    this.water.uniforms.uSun.value.copy(sun);
    const day=smooth(sun.y,-.04,.26);
    // Keep the sun-driven shadow vector above the horizon, even at twilight.
    const direction=vectors.focus.copy(sun);
    direction.y=Math.max(.32,sun.y);
    direction.normalize();
    // Drive world-space forest & understory canopy shadows solely from ground features + sun vector.
    setCanopySun(direction,day);
    if (!this.memory?.effects && this.chapter.id!=='snow') {
      light.intensity=2.28*day;
      this.ambient.intensity=1.28+.35*day;
    }
    light.castShadow = day>.01;
    light.shadow.intensity = .72*day;
    // Anchor the architectural shadow frustum to the fixed playable West Lake basin
    // rather than chasing the player camera or fading with camera altitude.
    const target = this.shadowAnchor.copy(shadowCenter);
    if (light.castShadow) {
      shadowRight.crossVectors(up,direction).normalize();
      shadowUp.crossVectors(direction,shadowRight);
      const texel=2*shadowRadius/Math.max(1,light.shadow.mapSize.x);
      for (const axis of [shadowRight,shadowUp]) {
        const coordinate=target.dot(axis);
        target.addScaledVector(axis,Math.round(coordinate/texel)*texel-coordinate);
      }
    }
    light.target.position.copy(target);
    light.position.copy(target).addScaledVector(direction,meters(1600));

    if (light.castShadow) {
      const sunMoved = !this.lastShadowSunDir || direction.dot(this.lastShadowSunDir) < 0.999968;
      const animatingWorld = this.campaignStage === 'W2' && this.playing;
      if (this.shadowDirty || sunMoved || (animatingWorld && this.clock - this.lastShadowUpdate > .25)) {
        this.shadowDirty = false;
        this.lastShadowUpdate = this.clock;
        if (this.lastShadowSunDir) this.lastShadowSunDir.copy(direction);
        this.lastShadowAnchor.copy(target);
        this.renderer.shadowMap.needsUpdate = true;
      }
    }
  }

  placeDemoCamera(mode) {
    const friend = mode === 'friend';
    const spot = SHELTER_SPOTS.find(item => item.id === (mode === 'song' ? 'BLD-SU-001' : 'BLD-GS-001'));
    const center = friend ? willowLocation() : spot.pos;
    const [x, z] = friend ? offsetPoint(center, .245, 0, -14)
      : offsetPoint(center, spot.angle ?? 0, -.45, mode === 'song' ? 9 : 1.5);
    const [tx, tz] = friend ? center : offsetPoint(center, spot.angle ?? 0, .98, -.44);
    const eye = mode === 'song' ? this.floor(...center, true) : this.floor(x, z, true);
    this.camera.position.set(x, eye + flightClearance, z);
    this.clearCameraPosition();
    this.pointCamera(new T.Vector3(tx, this.floor(tx, tz, true) + meters(1.16), tz));
    if (this.narrow && !friend && mode !== 'song') this.yaw -= .095;
    this.updateView();
    this.reportNavigation();
  }

  echoPathClear({ start, end }) {
    const steps = Math.ceil(distanceM(start, end) / .55);
    const eye = new T.Vector3();
    for (let i = 0; i <= steps; i++) {
      const [x, z] = along(start, end, i / steps);
      const floor = this.floor(x, z, true);
      if (floor <= 0 || !this.structures.isClear(eye.set(x, floor + flightClearance, z))) return false;
    }
    return true;
  }

  seesEcho({ id, position }) {
    if (!this.echoes[id].ready) return false;
    const [x, z] = position;
    const head = new T.Vector3(x, this.floor(x, z, true) + meters(1.25), z);
    const clip = head.clone().project(this.camera);
    return Math.abs(clip.x) < 1 && Math.abs(clip.y) < 1 && Math.abs(clip.z) < 1
      && this.hasLine(this.camera.position, head);
  }

  updateExploration(dt) {
    if (!this.handlers.explore) return;
    const { x, y, z } = this.camera.position;
    const pos = [x, z];
    const worldStage = this.campaignStage ?? (this.modern ? 'W4' : null);
    const ground = this.floor(x, z, true);
    const clearanceM = (y - ground) * metersPerUnit;
    const nearby = SHELTER_SPOTS.find(spot => qualified(spot, worldStage)
      && distanceM(pos, spot.pos) < 18);
    let covered = false;
    if (nearby && insideRoof(nearby, pos) && clearanceM <= 2.25) {
      const ray = this.roofRay;
      if (!ray.ray.origin.equals(this.camera.position) || this.roofWorld !== this.world) {
        this.roofWorld = this.world;
        ray.set(this.camera.position, new T.Vector3(0, 1, 0));
        ray.far = meters(5.5);
        this.hasRoof = ray.intersectObjects(this.blockers, false).length > 0;
      }
      covered = this.hasRoof;
    }
    const conflict = Boolean(this.memory || this.state === 'playing');
    const result = this.handlers.explore({
      dt, pos, worldStage, covered, clearanceM, conflict,
      moving: this.velocity.length() > meters(.24) || Boolean(this.route && !this.route.passive),
      pathClear: path => this.echoPathClear(path),
      canSee: frame => this.seesEcho(frame),
    });
    this.shelterMark = null;
    if (result?.recommendation) {
      const { entryPos, name } = result.recommendation;
      const [ex, ez] = entryPos;
      const mark = new T.Vector3(ex, this.floor(ex, ez, true) + meters(1.65), ez);
      const point = this.markProjection({ mark });
      if (point && distanceM(pos, entryPos) >= 3) this.shelterMark = { ...point, name };
    }
    for (const echo of Object.values(this.echoes)) echo.root.visible = false;
    const frame = result?.frame;
    const passing = frame?.id === 'EVT-FRIEND' && frame.distance <= 55 && !conflict;
    if (passing || this.passingFriend) {
      for (const guest of this.localCastBySite.get('su-stele') ?? []) {
        this.residents.get(guest.id).root.visible = this.modern && !passing;
      }
    }
    this.passingFriend = passing;
    if (frame && worldStage === 'W4' && !conflict) {
      this.echoes[frame.id].show(frame, this.floor(...frame.position, true), this.handlers.reduced);
    }
    const wet = result?.wet && !this.memory?.effects;
    this.shower.mesh.visible = Boolean(wet);
    this.water.uniforms.uRain.value = wet ? 1 : result?.wind ? .4 : 0;
    if (wet) {
      const time = this.handlers.reduced ? 0 : result.now * 3.5;
      this.shower.update(time, this.camera.position, Math.max(ground, y - meters(4)), nearby);
    }
    this.weatherMist = wet ? 1.32 : result?.period === 'dawn_mist' ? 1.52 : 1;
    this.selectSky(this.weatherMist>1 ? 'mist' : this.skyTheme);
    this.weatherAudio = result && { wet, wind: result.wind, roof: covered, steps: frame?.steps };
  }

  drawScene(timestamp,dt=0) {
    this.camera.updateMatrixWorld();
    this.handlers.audio?.update(this.camera, this.weatherAudio);
    this.vegetation.update(this.camera.position,this.camera,this.renderer.domElement.height);
    this.lawn.update(this.camera, this.velocity.length() * metersPerUnit, this.renderer.domElement.height);
    if (this.world.courts) for (const building of this.world.courts) {
      const range=building.visible ? 340 : 310;
      building.visible=building.position.distanceToSquared(this.camera.position)<meters(range)**2;
    }
    this.world.updateVegetation(this.camera.position, this.camera);
    this.world.animate(this.handlers.reduced ? 0 : this.clock,this.camera.position,this.handlers.reduced);
    this.wildlife.update(this.clock,this.camera.position);
    this.updateCrane();
    this.updateLocalShadow();
    if (Math.abs(this.inkTarget - this.inkWeight) > 0.001) {
      const step = this.handlers.reduced ? 1 : Math.min(1, dt * 1.45);
      this.inkWeight = Math.abs(this.inkTarget - this.inkWeight) <= step
        ? this.inkTarget : this.inkWeight + Math.sign(this.inkTarget - this.inkWeight) * step;
      this.applyLakeLight();
    }
    const effectTime = this.handlers.reduced ? 0 : this.clock;
    const activePoemProgress = this.memory
      ? this.memory.elapsed / Math.max(0.1, this.memory.duration)
      : this.state === 'playing' && this.actor
        ? this.elapsed / Math.max(0.1, this.actor.duration)
        : 1;
    this.inkMist?.update(effectTime, this.camera.position, this.inkWeight);
    this.inkCalligraphy?.update(effectTime, this.camera, this.inkWeight, activePoemProgress);
    const mistDensity = this.chapter.id === 'snow' ? 1.18 : this.focusedSite?.id === 'peaks' ? 1.24 : 1.0;
    // Keep the whole causeway inside clear air during the aerial reveal.
    // The regular weather and fog are restored even when the player skips the shot.
    const survey=this.campaignStage==='W2';
    const fog=this.stage.fog;
    const aerial=survey ? 1 : smooth(this.camera.position.y,meters(70),meters(480));
    if (aerial>0) {
      this.constructionFog.color.copy(fog.color);
      this.constructionFog.near=T.MathUtils.lerp(fog.near,meters(2450),aerial);
      this.constructionFog.far=T.MathUtils.lerp(fog.far,meters(5000),aerial);
      this.stage.fog=this.constructionFog;
    }
    this.water.uniforms.uSurveyView.value=aerial;
    try {
      this.reflection?.render(this,timestamp);
      this.inkPost.render(this.stage, this.camera, {
        inkMix: this.inkWeight,
        time: effectTime,
        mistSystem: this.inkMist,
        calligraphySystem: this.inkCalligraphy,
        mistDensity: survey ? 0 : (1-.92*aerial)*mistDensity * (this.weatherMist ?? 1),
        enhanceRealistic: true,
      });
    } finally {
      this.stage.fog=fog;
    }
  }

  frame(timestamp) {
    if (!this.chapter || this.loading) return;
    if (typeof document !== 'undefined' && document.hidden) {
      this.lastTime = timestamp;
      return;
    }
    const interval = this.lastTime ? Math.max(0, (timestamp - this.lastTime) / 1000) : 0;
    const dt = Math.min(interval, .1);
    this.lastTime = timestamp;
    this.clock += dt;
    this.updateCamera(dt);
    this.stops?.update(this.camera.position,this.campaignStage);
    if (this.campaignStage) for (const person of this.songCast) {
      const resident=this.residents.get(person.id);
      resident.root.visible=resident.feet.distanceToSquared(this.camera.position)<meters(64)**2;
    }
    for (const resident of this.residents.values()) {
      if (resident.root.visible && resident !== this.actor && resident!==this.memory?.resident) {
        resident.update(0,this.clock,this.handlers.reduced,this.camera);
      }
    }
    this.updateEncounter(this.lookMode==='cursor' && this.buildCamera && !this.cursorMotion ? 0 : dt);
    this.updateMemory(dt);
    this.updateExploration(dt);
    this.updateInteraction(dt);
    this.navigationClock += dt;
    if (this.navigationClock >= (this.route || this.keys.size || this.lookMode!=='idle' ? .083 : .22)) {
      this.reportNavigation();
      this.navigationClock = 0;
    }
    this.water.uniforms.uTime.value = this.handlers.reduced ? 0 : this.clock;
    this.water.uniforms.uEye.value.copy(this.camera.position);
    setPortraitLight(this.light.color,this.sky.uniforms.upper.value,this.sky.uniforms.moonlight.value);
    this.sky.mesh.position.copy(this.camera.position);
    this.sky.uniforms.drift.value = this.handlers.reduced?0:this.clock;
    if (this.snow.mesh.visible) this.snow.update(this.clock*(this.snow.rain.value ? 3.5 : 1),this.camera.position,
      this.memory?.resident.feet.y??0);
    const breeze=this.memory?.guest.action==='lotus' ? 1.7*smooth(this.memory.elapsed,2,4.8) : 0;
    setInkWind(this.handlers.reduced ? 0 : this.clock+breeze,this.camera.position);
    this.drawScene(timestamp,dt);
    this.projectNavigationMarkers();
    const budget = this.frameBudget;
    if (interval > 0 && !document.hidden) {
      budget.time += Math.min(interval,.11);
      budget.frames++;
    }
    if (budget.time < 1.5) return;
    this.reflection?.adapt(budget.time/budget.frames);
    budget.time=budget.frames=0;
  }
}
