import * as T from 'three';
import { buildingCollision, keepSceneryPlants } from './building-collision.js';
import { actorFooting, createEcho, encounter, preloadPortraits, setPortraitLight } from './figures.js';
import { SHELTER_SPOTS, along, distanceM, insideRoof, qualified, willowLocation } from './shelters.js';
import { chapters, geography } from './history.js';
import { visiblePeopleAtStage } from './su-campaign.js';
import { closedRing, historicBankDistance, historicBanks, historicShore, modernBankDistance, modernCoast } from './lake-layout.js';
import { modernWater } from './modern-survey.js';
import { modernCompounds, offsetPoint } from './modern-plans.js';
import { modernSites, moonTerrace, poolTowers } from './modern-sites.js';
import { scenicGuestsBySite, scenicStories } from './scenic-stories.js';
import { createInkCalligraphy } from './ink-calligraphy.js';
import { createInkMistSystem } from './ink-mist.js';
import { createInkPostPipeline } from './ink-post.js';
import { randomizer, removeTree, scenery } from './scenery.js';
import { sceneTreeIndex } from './soundscape-trees.js';
import { loadTerrain } from './terrain.js';
import { setInkFloraStyleMix, setInkWind } from './ink-flora.js';
import { lakesideLawn } from './lawn.js';
import { vegetation } from './vegetation.js';
import { wildlife } from './wildlife.js';
import { approachPosition, arrivalRadius, canMoveTo, clampFlight, compassName, distanceTo, flightBounds, flightClearance, gazeScore, headingTo, inspectionPoint, isAtFlightBoundary, leaveRadius, meters, metersPerUnit, nearbyStory, regions, suConstruction, surfaceHeight, wrapHeading } from './world.js';

const lakeThemes = {
  spring: { fog: 0xc9d9ce, near: 0x629e94, far: 0xb4cdca, sky: 0xffebca, bank: 0xa0b18a, air:0xa8c9d4 },
  mist: { fog: 0xc3d3d0, near: 0x6b9b92, far: 0xa9c9c4, sky: 0xffebd1, bank: 0x97ad95, air:0xb3ccd1 },
  amber: { fog: 0xe2d7bf, near: 0x759f97, far: 0xc0d1c5, sky: 0xffdfab, bank: 0xaaaf8d, air:0xc1d3d1 },
  winter: { fog: 0xd1dad6, near: 0x91afa8, far: 0xbdcdcd, sky: 0xeceadf, bank: 0xa7b2a5, air:0xbacbd5 },
  snow: { fog: 0xc5d3d9, near: 0x738f9b, far: 0xaac1ca, sky: 0xdde7eb, bank: 0xa7b8b8, air:0xb6cad8 },
  present: { fog: 0xc7dad7, near: 0x62a2a1, far: 0xa9cbd1, sky: 0xffeac9, bank: 0xa8b592, air:0xa2c6d6 },
};
const scenicLight = {
  'leifeng-view':{fog:0xdfc9ab,near:0x789f9b,far:0xcab7a8,sky:0xffcb98,air:0xb0bacf,glow:.58},
  jingci:{fog:0xd4c9b3,near:0x789c9a,far:0xbdcbc2,sky:0xffd5a2,air:0xb0c2cc,glow:.29},
  peaks:{fog:0xc5d6d4,near:0x78a6a0,far:0xb7d0d4,air:0xb4cbd5,mist:true},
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
const shadowRadius = meters(48);
const overviewSun = new T.Vector3(-14,27,7).normalize();
const sunOffset = new T.Vector3(-.70,.62,.714).normalize();
const shadowRight = new T.Vector3();
const shadowUp = new T.Vector3();
const up = new T.Vector3(0,1,0);
const clampRoutePoint = (x, z) => [
  T.MathUtils.clamp(x, flightBounds.west + .5, flightBounds.east - .5),
  T.MathUtils.clamp(z, flightBounds.north + .5, flightBounds.south - .5),
];

function atmosphere() {
  const uniforms = { horizon:{value:new T.Color()}, upper:{value:new T.Color()}, drift:{value:0}, glow:{value:0},
    moonlight:{value:0}, moonDir:{value:new T.Vector3()}, uInkMix:{value:0} };
  const material = new T.ShaderMaterial({
    uniforms,side:T.BackSide,depthWrite:false,depthTest:false,
    vertexShader:`varying vec3 vDir;
      void main(){vDir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`
      uniform vec3 horizon,upper;
      uniform float drift,glow,moonlight,uInkMix;
      uniform vec3 moonDir;
      varying vec3 vDir;
      float pigment(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float cloud(vec2 p){
        vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(pigment(i),pigment(i+vec2(1,0)),f.x),mix(pigment(i+vec2(0,1)),pigment(i+1.),f.x),f.y);
      }
      void main(){
        vec3 d=normalize(vDir);
        float altitude=max(0.,d.y);
        vec3 paper=mix(horizon,upper,smoothstep(-.04,.53,d.y));
        vec2 p=d.xz/(.19+altitude)*2.15 + vec2(drift*.006,-drift*.002);
        float vapour=.71*cloud(p)+.29*cloud(p*2.45+7.);
        float wisps=smoothstep(.42,.78,vapour)*smoothstep(.015,.15,altitude)*(1.-smoothstep(.44,.82,altitude));
        float light=pow(max(0.,dot(d,normalize(vec3(-.51,.18,.63)))),10.);
        paper=mix(paper,vec3(.92,.90,.84),wisps*.47 + light*.12);
        if (uInkMix > .001) {
          vec3 xuanSky = mix(vec3(.935,.905,.840), vec3(.975,.955,.908), smoothstep(-.03,.58,d.y));
          float inkWisps = smoothstep(.34,.82,vapour)*smoothstep(.01,.18,altitude)*(1.-smoothstep(.38,.78,altitude));
          xuanSky = mix(xuanSky, vec3(.82,.78,.71), inkWisps*.24);
          xuanSky += vec3(.06,.05,.03)*light;
          paper = mix(paper, xuanSky, uInkMix);
        }
        float sunset=pow(max(0.,dot(d,normalize(vec3(-.91,.095,.25)))),11.);
        paper=mix(paper,vec3(1.,.65,.42),sunset*glow*(1.-smoothstep(.07,.55,altitude))*(1.-uInkMix*.45));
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
      uInkMix: {value:0},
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
      uniform float uTime,uMoonlight,uInkMix;
      uniform float uRain;
      uniform vec3 uEye;
      uniform vec3 uNear;
      uniform vec3 uFar;
      uniform vec3 uAir,uSky,uSun;
      uniform vec3 uMoonDir;
      uniform sampler2D uShore;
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
        // Preserve exact 6.5m shallow sandy shelf (shoal) and 2.8m shoreline calm edge (wash) under 26m field reach
        float shoal=(1.-smoothstep(.01,.25,bank))*shoreDetail;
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
        float shoreWobble = n2.x * 1.15 + n1.x * .85;
        float shorePhase = bank * 34.0 + shoreWobble + uTime * 1.38;
        float shoreVis = (1. - smoothstep(.14, .52, fwidth(shorePhase))) * (1. - smoothstep(1.2, 4.2, pxM));
        float shoreSlopeAmp = cos(shorePhase) * shoreWaveBand * shoreVis * .078;
        float shoreCrest = pow(max(0., sin(shorePhase)), 4.5) * shoreWaveBand * shoreVis;

        // Combine open-lake random-current slopes + all-shores inward-lapping wave slopes
        vec2 openSlope = g1 * (.058 * w1) + g2 * (.048 * w2) + g3 * (.034 * w3);
        vec2 slope = openSlope * (1. - wash * .72) + shoreInward * shoreSlopeAmp;
        slope *= 1. - uInkMix * .20;
        vec3 normal = normalize(vec3(-slope.x, 1., -slope.y));
        float facing = clamp(dot(view, normal), 0., 1.);
        float fresnel = .024 + .976 * pow(1. - facing, 5.);
        float reflectedHeight = clamp(reflect(-view, normal).y, 0., 1.);
        vec3 sky = mix(uAir, uSky, smoothstep(.045, .68, reflectedHeight));
        sky = mix(sky, uFar * .88, (1. - smoothstep(.01, .19, reflectedHeight)) * .65);
        float aerial = smoothstep(${meters(45)}, ${meters(2100)}, range);
        vec3 color = mix(uNear, uFar, aerial * .69);
        float swellHeight = (n1.x * .62 * w1 + n2.x * .38 * w2) * 1.35 + sin(shorePhase) * shoreWaveBand * shoreVis * .32;
        if (uInkMix > .001) {
          vec3 inkTrough = vec3(.49, .465, .422);
          vec3 inkCrest  = vec3(.65, .622, .568);
          vec3 inkNear   = mix(inkTrough, inkCrest, clamp(.52 + swellHeight * .40, 0., 1.));
          vec3 inkFar    = vec3(.895, .865, .805);
          vec3 inkLake   = mix(inkNear, inkFar, clamp(aerial * .76 + fresnel * .40, 0., 1.));
          color = mix(color, inkLake, uInkMix * .88);
        }
        float waterDetail = 1. - smoothstep(${meters(110)}, ${meters(520)}, range);
        color *= 1. + swellHeight * .062 * (.28 + .72 * waterDetail);
        if (uRain > 0. && w3 > 0.) {
          vec2 cell = p * 1.8;
          vec2 scatter = hash2(floor(cell));
          float age = fract(uTime * 1.4 + scatter.x);
          float radius = length(fract(cell) - .5 - .21 * scatter);
          float ring = 1. - smoothstep(.01, .05 + pxM, abs(radius - .31 * age));
          color += uRain * w3 * (ring * (1. - age) * .12 - .018);
        }
        // Organic non-periodic wavelet glints + gentle shore-lapping foam crests around every island & land bank
        float openCrest = smoothstep(.28, .82, n1.x * .55 + n2.x * .55 + .22) * w2 * (1. - wash * .85);
        float tipFoam = clamp(openCrest * .45 + shoreCrest * .85, 0., 1.) * (1. - smoothstep(${meters(140)}, ${meters(560)}, range));
        vec3 crestTint = mix(vec3(.96, .96, .93), vec3(.98, .96, .91), uInkMix);
        color = mix(color, crestTint, clamp(tipFoam * mix(.30, .24, uInkMix), 0., .30) * (1. - uMoonlight * .7));
        if (shoal > 0.) {
          vec3 sand = mix(uNear * vec3(1.30, 1.10, .88), vec3(.48, .43, .25), .34);
          sand = mix(sand, vec3(.56, .52, .44), uInkMix * .75);
          color = mix(color, sand, shoal * .62);
          // Fine white shoreline lap hugging the exact water's edge of every island, causeway, & bank
          float lap = sin(bank * 78. + n2.x * .95 + uTime * 1.45);
          float foam = smoothstep(.62, .98, lap) * (1. - smoothstep(.8, 2.8, pxM));
          color += uAir * foam * shoal * (1. - wash * .65) * .055;
        }
        color = mix(color, sky, min(.82, fresnel * .74 + aerial * .22));
        vec3 halfSun=normalize(uSun+view);
        float sun=pow(max(0.,dot(normal,halfSun)),92.)*.18
          +pow(max(0.,dot(normal,halfSun)),22.)*.035;
        color+=vec3(.96,.88,.69)*sun*(1.-uMoonlight);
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
        float opacity=.99-shoal*(.22+.34*facing);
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
        gl_FragColor=vec4(mix(vec3(.95,.94,.91),vec3(.70,.79,.84),rain),mix(flake,streak*.54,rain));
      }`,
  });
  const mesh = new T.Points(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  return {
    mesh,
    rain: material.uniforms.rain,
    update(time, position, ground=0, roof=null) {
      for (let i = 0; i < count; i++) {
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
    this.renderer = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setClearColor(0xffffee, 0);
    this.maximumPixelRatio = Math.min(devicePixelRatio, 1.25);
    this.renderer.setPixelRatio(this.maximumPixelRatio);
    this.frameBudget = { time: 0, frames: 0, lowStreak: 0, highStreak: 0 };
    this.atBoundary = false;
    this.renderer.outputColorSpace = T.SRGBColorSpace;
    this.renderer.toneMapping = T.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = .96;
    this.renderer.shadowMap.enabled = true;
    // Smart shadow-map cadence: refresh on movement or every 3rd frame (cuts shadow CPU/GPU load by ~67%!)
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    this.shadowFrame = 0;
    this.lastShadowAnchor = new T.Vector3(Infinity, Infinity, Infinity);
    // Three r187 folds PCFSoftShadowMap into the filtered PCF implementation.
    this.renderer.shadowMap.type = T.PCFShadowMap;
    this.renderer.setAnimationLoop(timestamp => this.frame(timestamp));
    this.stage = new T.Scene();
    this.camera = new T.PerspectiveCamera(44, 1, meters(.073), 320);
    this.camera.rotation.order = 'YXZ';
    this.stage.fog = new T.Fog(0xb1b7a5, 16, 62);
    this.ambient = new T.HemisphereLight(0xf2f7eb, 0xa8b592, 2.04);
    this.light = new T.DirectionalLight(0xffeac9, 1.88);
    this.light.position.copy(overviewSun).multiplyScalar(meters(105));
    this.light.castShadow = true;
    const {shadow} = this.light;
    shadow.mapSize.set(1024,1024);
    shadow.bias = -.00015;
    shadow.normalBias = meters(.028);
    shadow.radius = 2;
    Object.assign(shadow.camera,{left:-shadowRadius,right:shadowRadius,bottom:-shadowRadius,top:shadowRadius,
      near:meters(2),far:meters(205)});
    shadow.camera.updateProjectionMatrix();
    this.shadowAnchor = new T.Vector3();
    this.sunDirection = new T.Vector3();
    this.water = water();
    this.sky = atmosphere();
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
    this.velocity = new T.Vector3();
    this.mouseDelta = new T.Vector2();
    this.blocked = new Set();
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
    this.narrow = width / height < 1.14;
    this.camera.fov = this.narrow ? 62 : 55;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  }

  async start(chapter) {
    this.terrain = await loadTerrain(this.stage);
    this.terrainHeight = this.terrain.historic.heightAt;
    this.inkMist = createInkMistSystem(this.terrain.modern.heightAt);
    this.inkCalligraphy = createInkCalligraphy(this.terrain.modern.heightAt);
    this.lawn=lakesideLawn();
    this.stage.add(this.lawn.mesh);
    this.vegetationModes = new Map();
    this.wildlife = wildlife((x,z)=>this.terrainHeight(x,z),(x,z)=>this.chapter?.id==='today' ? modernBankDistance(x,z)<0 : null);
    this.stage.add(this.wildlife.root);
    this.localCastBySite = new Map(Array.from(scenicGuestsBySite,([id,entries])=>{
      const site=modernSites.find(site=>site.id===id);
      const [x,z]=site.position;
      const [vx,vz]=site.view, length=Math.hypot(vx,vz);
      const dx=vx/length,dz=vz/length;
      const setback=meters(id==='leifeng-view'?180:7);
      const anchor=entries[0].position??[x+dx*setback,0,z+dz*setback];
      return [id,entries.map((entry,index)=>{
        const side=meters([0,-4.2,4.2,-8.4][index]??(index-2)*4.2);
        const depth=meters(index%2 ? -1.2 : 0);
        const position=entry.position??[anchor[0]+dz*side+dx*depth,0,anchor[2]-dx*side+dz*depth];
        return {...entry,place:site.name,position,view:entry.view??[position[0]+dx,0,position[2]+dz]};
      })];
    }));
    this.localCast = Array.from(this.localCastBySite.values()).flat();
    this.residents = new Map([...chapters,...this.localCast].map(story=>{
      const surface = story.id==='today'||story.site ? this.terrain.modern : this.terrain.historic;
      const resident = encounter(story,surface.heightAt);
      this.stage.add(resident.root);
      resident.update(0,0,this.handlers.reduced,this.camera);
      return [story.id,resident];
    }));
    this.enter(chapter, true);
  }

  loadWorld(chapter) {
    const modern = chapter.id==='today';
    const people = visiblePeopleAtStage(chapters, chapter.id === 'causeway' ? 'W1' : 'W4');
    const rebuild = this.chapter?.id !== chapter.id;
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
      removeTree(this.world?.root);
      this.world = scenery(chapter, this.terrainHeight);
      this.stage.add(this.world.root);
      this.world.root.updateMatrixWorld(true);
      this.structures=buildingCollision(this.world.root);
    }
    this.chapter = chapter;
    for (const story of this.localCast) this.residents.get(story.id).root.visible=modern;
    this.applyLakeLight();
    this.snow.mesh.visible = chapter.id === 'snow' && !this.handlers.reduced;
    this.vegetation.setSeason(chapter.theme);
    this.wildlife.setChapter(chapter);
    this.construction = 0;
    this.world.update(0);
    if (rebuild) {
      const cast=this.placeResidents();
      const feet=cast.map(bounds=>bounds.clone()
        .expandByVector(new T.Vector3(meters(.95),0,meters(.95))));
      for (const bounds of feet) bounds.min.y-=meters(.34);
      const band=new T.Box3(), roadClearBox=new T.Box3();
      const roadMargin=new T.Vector3(meters(1.15),0,meters(1.15));
      const overlaps=bounds=>feet.some(person=>person.intersectsBox(bounds)) || this.structures.intersectsPlant(bounds);
      const clearance=(bounds,trunk=bounds,crown,matrix)=>{
        const roadBox=crown ? roadClearBox.copy(trunk).expandByVector(roadMargin) : trunk;
        return !this.structures.intersectsWalkway(roadBox) &&
          (!overlaps(bounds) || Boolean(crown && crown.every(part=>
            !overlaps(band.copy(part).applyMatrix4(matrix).expandByScalar(meters(.055))))));
      };
      for (const bounds of cast) this.structures.addBody(bounds);
      keepSceneryPlants(this.world.root,clearance,this.structures.addBody);
      this.vegetation.setClearance(clearance,this.structures.addBody);
      this.lawn.setGround(this.terrainHeight,modern ? modernBankDistance : historicBankDistance,
        bounds=>clearance(bounds) && !this.vegetation.hasGroundObstacle(bounds),chapter.theme);
      if (this.handlers.audio) {
        const [x,z]=modernCompounds.jingci.point(0,0);
        this.handlers.audio.setEnvironment(sceneTreeIndex(this.vegetation.root,this.world.root),
          modern ? modernBankDistance : historicBankDistance,{x,y:this.terrainHeight(x,z)+meters(3),z});
      }
    }
    this.refreshBlockers();
    this.guideSights=this.sightGuides();
    this.guidePeople=this.peopleGuides();
    this.visibleGuide=[];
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
    const scenic=this.modern ? scenicLight[this.focusedSite?.id] : null;
    const theme=this.modern ? {...lakeThemes.present,...scenic} : lakeThemes[chapter.theme];
    const ink = this.inkWeight ?? 0;
    this.stage.fog.color.setHex(theme.fog);
    this.stage.fog.near = chapter.id === 'snow' ? meters(62) : meters(190);
    this.stage.fog.far = chapter.id === 'snow' ? 38 : theme.mist ? 105 : 132;
    this.light.color.setHex(theme.sky);
    this.light.intensity = chapter.id === 'snow' ? 1.05 : 1.86;
    this.ambient.intensity = chapter.id === 'snow' ? 1.82 : 2.04;
    this.ambient.groundColor.setHex(theme.bank);
    this.water.uniforms.uNear.value.setHex(theme.near);
    this.water.uniforms.uFar.value.setHex(theme.far);
    this.sky.uniforms.horizon.value.setHex(theme.fog).lerp(new T.Color(0xf8efda),.51);
    this.sky.uniforms.upper.value.setHex(theme.air);
    this.sky.uniforms.glow.value=theme.glow??0;
    if (ink > 0.001) {
      this.stage.fog.color.lerp(this.inkFogColor, ink * .92);
      // Keep linear background fog kink-free from 0m in ink mode so aerial ink diffusion is completely smooth
      this.stage.fog.near = T.MathUtils.lerp(this.stage.fog.near, 0, ink);
      this.stage.fog.far = T.MathUtils.lerp(this.stage.fog.far, chapter.id === 'snow' ? 120 : 285, ink);
      this.light.color.lerp(this.inkSunColor, ink * .72);
      this.ambient.groundColor.lerp(this.inkGroundColor, ink * .85);
      this.sky.uniforms.horizon.value.lerp(this.inkFogColor, ink * .82);
      this.sky.uniforms.upper.value.lerp(this.inkSunColor, ink * .88);
    }
    this.sky.uniforms.uInkMix.value = ink;
    this.water.uniforms.uInkMix.value = ink;
    setInkFloraStyleMix(ink);
    this.water.uniforms.uAir.value.copy(this.sky.uniforms.horizon.value);
    this.water.uniforms.uSky.value.copy(this.sky.uniforms.upper.value);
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
    const lineUp = this.modern ? [...chapters, ...this.localCast] : this.visibleChapters;
    for (const entry of lineUp) {
      const resident=this.residents.get(entry.id);
      let [x,,z]=entry.position;
      let y=surface(x,z);
      const side=resident.support?.feet.clone().sub(resident.feet);
      const suitable=(px,py,pz)=>{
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
      resident.setAnchor(x,Math.max(y,meters(.18)),z,surface);
      for (const person of [resident,resident.support]) {
        if (!person) continue;
        const {x,y,z}=person.feet;
        occupied.push(footprint(x,y,z,person.height));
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

  clearMemory() {
    if (!this.memory) return;
    if (this.memory.effects) {
      removeTree(this.memory.effects.root);
      this.snow.mesh.visible=this.chapter.id==='snow' && !this.handlers.reduced;
      this.snow.rain.value=0;
      this.sky.uniforms.moonlight.value=0;
      this.water.uniforms.uMoonlight.value=0;
      this.applyLakeLight();
    }
    this.memory=null;
    this.inkCalligraphy?.setActivePoem(null);
    this.handlers.onMemory(null);
  }

  playScenic(guest) {
    if (!this.modern || this.memory) return;
    if (guest.historicalChapter) {
      const siteReturn={id:guest.site,guest:guest.id,position:this.camera.position.clone(),yaw:this.yaw,pitch:this.pitch};
      this.enter(chapters.find(chapter=>chapter.id===guest.historicalChapter),true);
      this.siteReturn=siteReturn;
      this.play();
      return;
    }
    this.route=null;
    this.buildCamera=null;
    if (this.state==='playing') this.setState(this.episode ? 'ready' : 'roam');
    this.focusedSite=this.world.sites.get(guest.site);
    this.applyLakeLight();
    const resident=this.residents.get(guest.id);
    this.siteViewOrigin=this.camera.position.clone();
    this.memory={guest,resident,elapsed:0,effects:this.createScenicEffects(guest)};
    const poemText = guest.source?.quote || scenicStories[guest.site]?.quote || guest.beats.at(-1)?.[1] || '';
    if (poemText) {
      const anchor = resident.mark;
      this.inkCalligraphy?.setActivePoem({
        text: poemText,
        signature: guest.person,
        seal: (guest.person || '西湖').slice(0, 2),
        position: [anchor.x + meters(2.6), anchor.y + meters(4.6), anchor.z],
        heightM: 7.4,
      });
    }
    this.handlers.onMemory(guest,guest.beats[0][1],0);
    this.reportNavigation();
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
    this.siteReturn = null;
    this.heldSubject = null;
    this.aimHit = null;
    this.velocity.setScalar(0);
    this.campaignStage = stage === 'W4' ? null : stage;

    if (stage === 'W4') {
      if (this.episode) this.leave();
      else this.loadWorld(this.present);
    } else {
      if (keepCamera && !playAnimation) {
        this.clearMemory();
        this.focusedSite = null;
        this.supportElapsed = null;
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
        this.refreshBlockers();
      }
    }
    if (position) {
      this.camera.position.copy(position);
      this.yaw = yaw;
      this.pitch = pitch;
    }
    if (targetPos) this.arriveAtPoint(...targetPos);
    else {
      this.clearCameraPosition();
      this.updateView();
      this.reportNavigation();
    }
  }

  enter(chapter, frameActor = false, campaignStage = null) {
    this.campaignStage = campaignStage;
    this.siteReturn=null;
    this.clearMemory();
    this.route = null;
    this.buildCamera = null;
    this.focusedSite = null;
    this.supportElapsed = null;
    this.velocity.setScalar(0);
    this.actor?.setPropsVisible(false);
    this.loadWorld(chapter);
    this.episode = chapter;
    this.actor = this.residents.get(chapter.id);
    this.actor.setPropsVisible(true);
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

  frameSubject(subject, offset) {
    const aim = subject.gaze;
    const view = inspectionPoint(this.episode, aim,
      (x,z) => this.floor(x,z),
      ([x,y,z], target) => (canMoveTo(x,z,this.world.state) || y - this.floor(x,z) > meters(22)) &&
        this.clearView([x,y,z],target));
    this.camera.position.set(...view);
    this.clearCameraPosition();
    this.pointCamera(aim,offset);
    this.updateView();
  }

  locate(chapter) {
    if (!this.world) return;
    this.handlers?.onNewDestination?.();
    if (this.lookMode === 'cursor') this.setLookMode('idle');
    this.enter(chapter, true);
  }

  overview() {
    if (!this.world) return;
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
    if (!this.episode) return;
    this.campaignStage = null;
    const siteReturn=this.siteReturn;
    this.siteReturn=null;
    this.clearMemory();
    this.focusedSite = null;
    this.buildCamera = null;
    this.supportElapsed = null;
    const { x, z } = this.camera.position;
    for (const chapter of chapters) {
      if (distanceTo(x, z, chapter) <= leaveRadius) this.blocked.add(chapter.id);
    }
    this.actor?.setPropsVisible(false);
    this.actor = null;
    this.episode = null;
    this.inkCalligraphy?.setActivePoem(null);
    this.loadWorld(this.present);
    if (siteReturn) {
      this.focusedSite=this.world.sites.get(siteReturn.id);
      this.camera.position.copy(siteReturn.position);
      this.siteViewOrigin=siteReturn.position;
      this.yaw=siteReturn.yaw;
      this.pitch=siteReturn.pitch;
      this.heldSubject=this.residents.get(siteReturn.guest);
      this.applyLakeLight();
    }
    this.clearCameraPosition();
    this.updateView();
    this.handlers.onEpisode(null);
    this.setState('roam');
    this.reportNavigation();
  }

  goTo(chapter) {
    if (!this.world) return;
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
    if (!this.world) return;
    this.handlers?.onNewDestination?.();
    if (!this.modern) this.leave();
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

  flyToPoint(x, z, label = '地图选点', routeOnly = false, options = {}) {
    if (!this.world) return;
    this.handlers?.onNewDestination?.();
    if (!this.modern && !options.preserveEpoch) this.leave();
    this.clearMemory();
    this.focusedSite = null;
    this.buildCamera = null;
    this.velocity.setScalar(0);
    this.applyLakeLight();
    const [rx, rz] = clampRoutePoint(x, z);
    if (routeOnly) {
      this.route = { site: { name: label, position: [x, z] }, point: [rx, rz], lookTarget: [x, z], progressAt: this.clock, progressPos: [this.camera.position.x, this.camera.position.z] };
      this.resumeRoute();
      if (this.lookMode === 'cursor') this.setLookMode('idle');
      this.reportNavigation();
      return;
    }
    this.arriveAtPoint(rx, rz, [x, z]);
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

  arriveAtPoint(x, z, lookTarget = [x, z]) {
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
    this.clearCameraPosition();
    this.pointCamera(vectors.origin.set(lookTarget[0], this.floor(lookTarget[0], lookTarget[1]) + meters(2.5), lookTarget[1]));
    this.updateView();
    if (this.lookMode === 'cursor') this.setLookMode('idle');
    this.reportNavigation();
  }

  stopTravel() {
    this.route = null;
    this.cursorMotion = false;
    this.reportNavigation();
  }

  resumeRoute() {
    this.cursorMotion=Boolean(this.route);
  }

  moveKey(code, active) {
    if (active) {
      if (this.lookMode === 'cursor') return;
      this.buildCamera = null;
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
      if (allowedKeys.has(event.code)) {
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
    if (this.campaignStage && this.campaignStage !== 'W2') return;
    if (!this.actor || this.supportElapsed !== null || !['ready','complete'].includes(this.state)) return;
    const replay = this.state === 'complete';
    this.gazeElapsed = 0;
    this.elapsed = 0;
    this.construction = 0;
    this.world.update(0);
    this.refreshBlockers();
    if (this.episode.id === 'causeway' && !this.handlers.reduced) {
      if (replay) this.frameActor();
      this.buildCamera = { start:null, end:new T.Vector3(44,meters(755),14) };
    }
    this.setState('playing');
    this.handlers.onTarget(null, 0);
    this.handlers.onSupportTarget(null,0);
  }

  playSupport(frameSubject = false) {
    const support = this.actor?.support;
    if (!support?.hittable() || this.supportElapsed !== null || !['ready','complete'].includes(this.state)) return;
    this.supportElapsed = 0;
    this.gazeElapsed = 0;
    if (frameSubject) this.frameSubject(support,.04);
    this.handlers.onTarget(null,0);
    this.handlers.onSupportTarget(null,0);
    this.handlers.onSupport(0,support.story.beats[0][1]);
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
    return this.lookMode !== 'cursor' && this.state !== 'playing' && !this.memory && this.supportElapsed == null && this.handlers.controlsEnabled();
  }

  interactLocal(id) {
    if (!this.modern || this.state==='playing' || this.memory || !this.handlers.controlsEnabled()) return;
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
    this.heldSubject = hit.subject;
    if (hit.chapter.site) return this.playScenic(hit.chapter);
    if (hit.chapter !== this.episode) this.enter(hit.chapter);
    if (hit.subject.story) this.playSupport();
    else this.play();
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

  updateCamera(dt) {
    if (this.lookMode === 'cursor' && !this.cursorMotion) return;
    const position = this.camera.position;
    const start=vectors.cameraStart.copy(position);
    if (this.handlers.controlsEnabled()) {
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
        const t = smooth(this.elapsed,4,9.8);
        position.lerpVectors(shot.start.position,shot.end,t);
        const [x,z] = [-19.2,7.5];
        const yaw = headingTo(shot.end.x,shot.end.z,x,z);
        const pitch = Math.atan2(-shot.end.y,Math.hypot(shot.end.x-x,shot.end.z-z));
        this.yaw = shot.start.yaw + wrapHeading(yaw-shot.start.yaw)*t;
        this.pitch = T.MathUtils.lerp(shot.start.pitch,pitch,t);
        if (t === 1) this.buildCamera = null;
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
          if (route.site?.id && this.world?.sites.has(route.site.id)) arrived = this.viewLandmark(route.site.id);
          else if (route.chapter) {
            this.locate(route.chapter);
            arrived = true;
          } else {
            this.arriveAtPoint(route.point[0], route.point[1], route.lookTarget ?? route.site?.position);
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
        const speed = fast ? 145 : 9 + 25 * smooth(height, meters(8), meters(110));
        step.normalize().multiplyScalar(meters(speed));
        step.y *= fast ? .55 : 1.25;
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

  updateRegion() {
    if (this.lookMode === 'cursor' || !this.handlers.controlsEnabled()) return;
    const { x, z } = this.camera.position;
    for (const chapter of chapters) {
      if (this.blocked.has(chapter.id) && distanceTo(x, z, chapter) > leaveRadius) this.blocked.delete(chapter.id);
    }
    if (this.guideMode!=='people' || this.episode || this.route || this.camera.position.y - this.floor(x,z) > meters(22)) return;
    const found = nearbyStory(x, z, this.blocked);
    if (found) this.enter(found);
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
      returnSite:this.siteReturn?.id,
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
    if (!this.actor) return;
    const active = this.state === 'playing';
    if (active) this.elapsed += dt;
    const moment = Math.min(this.elapsed, this.actor.duration);
    const support = this.actor.support;
    if (this.supportElapsed !== null) {
      this.supportElapsed += dt;
      if (this.supportElapsed >= support.story.duration) {
        this.supportElapsed = null;
        this.sightAt = this.clock;
        this.handlers.onSupport(null);
      } else {
        const cue = support.story.beats.findLast(([at])=>at<=this.supportElapsed);
        this.handlers.onSupport(this.supportElapsed/support.story.duration,cue[1]);
      }
    }
    this.actor.update(active?moment:0,this.clock,this.handlers.reduced,this.camera,this.supportElapsed);
    if (active) {
      const su = this.episode.id === 'causeway' ? suConstruction(moment) : null;
      this.construction = su?.earth ?? smooth(moment / this.actor.duration, .29, .94);
      this.world.update(this.construction,su?.bridges);
      if (su && dt>0 && !this.structures.isClear(this.camera.position)) {
        this.clearCameraPosition();
        this.updateView();
      }
      if (moment >= this.actor.duration) {
        this.refreshBlockers();
        this.setState('complete');
      }
      else {
        const phase = su ? moment < 5 ? '苏轼和舟工在北岸察看将要筑起的堤线。'
          : moment < 11 ? '葑泥逐段堆筑，湖面上渐渐显出堤身。'
          : moment < 19.2 ? '堤身向对岸延伸，留出的水道上陆续架起石桥。' : '六桥接通南北两岸，舟船仍可从桥孔往来。' : '';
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
    const {x,y,z} = this.camera.position;
    const height = y-this.floor(x,z);
    const detail = 1-smooth(height,meters(24),meters(90));
    const strength = .82*(1-smooth(height,meters(66),meters(95)));
    const {light} = this;
    const direction=this.sunDirection.copy(overviewSun).lerp(sunOffset,detail).normalize();
    if (!this.memory?.effects && this.chapter.id!=='snow') {
      light.intensity=1.86+detail*.47;
      this.ambient.intensity=2.04-detail*.45;
    }
    light.castShadow = strength>.001;
    light.shadow.intensity = strength;
    const target = this.shadowAnchor;
    if (light.castShadow) {
      target.set(x-Math.sin(this.yaw)*meters(18),0,z-Math.cos(this.yaw)*meters(18));
      target.y=this.floor(target.x,target.z)+meters(2);
      shadowRight.crossVectors(up,direction).normalize();
      shadowUp.crossVectors(direction,shadowRight);
      const texel=2*shadowRadius/light.shadow.mapSize.x;
      for (const axis of [shadowRight,shadowUp]) {
        const coordinate=target.dot(axis);
        target.addScaledVector(axis,Math.round(coordinate/texel)*texel-coordinate);
      }
    }
    light.target.position.copy(target);
    light.position.copy(target).addScaledVector(direction,meters(105));
    this.water.uniforms.uSun.value.copy(direction);
    if (light.castShadow) {
      const movedShadow = target.distanceToSquared(this.lastShadowAnchor) > meters(0.35) ** 2;
      if (movedShadow || (this.shadowFrame++ % 3 === 0)) {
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
    const conflict = Boolean(this.memory || this.state === 'playing' || this.supportElapsed != null);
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
    this.weatherAudio = result && { wet, wind: result.wind, roof: covered, steps: frame?.steps };
  }

  frame(timestamp) {
    if (!this.chapter) return;
    if (typeof document !== 'undefined' && document.hidden) {
      this.lastTime = timestamp;
      return;
    }
    const interval = this.lastTime ? Math.max(0, (timestamp - this.lastTime) / 1000) : 0;
    const dt = Math.min(interval, .1);
    this.lastTime = timestamp;
    this.clock += dt;
    this.updateCamera(dt);
    this.updateRegion();
    for (const resident of this.residents.values()) {
      if (resident.root.visible && resident !== this.actor && resident!==this.memory?.resident) {
        resident.update(0,this.clock,this.handlers.reduced,this.camera);
      }
    }
    this.updateEncounter(this.lookMode==='cursor' && this.buildCamera && !this.cursorMotion ? 0 : dt);
    if (this.memory) {
      const {guest,resident,effects}=this.memory;
      const elapsed=(this.memory.elapsed+=dt);
      resident.update(Math.min(elapsed,resident.duration),this.clock,this.handlers.reduced,this.camera);
      if (effects) this.updateScenicEffects(guest,effects,elapsed);
      if (elapsed>=resident.duration) this.clearMemory();
      else this.handlers.onMemory(guest,guest.beats.findLast(([time])=>time<=elapsed)[1],elapsed/resident.duration);
    }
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
    this.camera.updateMatrixWorld();
    this.handlers.audio?.update(this.camera, this.weatherAudio);
    this.vegetation.update(this.camera.position,this.camera);
    this.lawn.update(this.camera.position, this.velocity.length() * metersPerUnit);
    this.world.updateVegetation(this.camera.position, this.camera);
    this.world.animate(this.handlers.reduced ? 0 : this.clock,this.camera.position,this.handlers.reduced);
    this.wildlife.update(this.clock,this.camera.position);
    this.updateLocalShadow();
    if (Math.abs(this.inkTarget - this.inkWeight) > 0.001) {
      const step = this.handlers.reduced ? 1 : Math.min(1, dt * 1.45);
      this.inkWeight = Math.abs(this.inkTarget - this.inkWeight) <= step
        ? this.inkTarget : this.inkWeight + Math.sign(this.inkTarget - this.inkWeight) * step;
      this.applyLakeLight();
    }
    const effectTime = this.handlers.reduced ? 0 : this.clock;
    const activePoemProgress = this.memory
      ? this.memory.elapsed / Math.max(0.1, this.memory.resident.duration)
      : this.state === 'playing' && this.actor
        ? this.elapsed / Math.max(0.1, this.actor.duration)
        : 1;
    this.inkMist?.update(effectTime, this.camera.position, this.inkWeight);
    this.inkCalligraphy?.update(effectTime, this.camera, this.inkWeight, activePoemProgress);
    const mistDensity = this.chapter.id === 'snow' ? 1.18 : this.focusedSite?.id === 'peaks' ? 1.24 : 1.0;
    this.inkPost.render(this.stage, this.camera, {
      inkMix: this.inkWeight,
      time: effectTime,
      mistSystem: this.inkMist,
      calligraphySystem: this.inkCalligraphy,
      mistDensity: mistDensity * (this.weatherMist ?? 1),
    });
    this.projectNavigationMarkers();
    const budget = this.frameBudget;
    if (interval > 0 && !document.hidden) {
      budget.time += Math.min(interval,.11);
      budget.frames++;
    }
    if (budget.time < 1.5) return;
    const ratio = this.renderer.getPixelRatio();
    const average = budget.time / budget.frames;
    if (average > .0185) {
      budget.lowStreak++;
      budget.highStreak = 0;
    } else if (average < .0135) {
      budget.highStreak++;
      budget.lowStreak = 0;
    } else {
      budget.lowStreak = budget.highStreak = 0;
    }
    const desired = budget.lowStreak >= 1 ? Math.max(.68, Math.round((ratio - .16) * 100) / 100)
      : budget.highStreak >= 3 ? Math.min(this.maximumPixelRatio, Math.round((ratio + .12) * 100) / 100) : ratio;
    if (desired !== ratio) {
      this.renderer.setPixelRatio(desired);
      budget.lowStreak = budget.highStreak = 0;
    }
    budget.time = budget.frames = 0;
  }
}
