import * as T from 'three';
import { historicBankDistance } from './lake-layout.js';
import { meters, metersPerUnit } from './world.js';
import { suSurveyPoints } from './su-campaign-data.js';
import { vessel } from './boats.js';
import { box, mesh, removeTree } from './scenery.js';

const wood=0x744328,beam=0x4b3024,stone=0x969481,roof=0x344046,red=0xb73e26,
  gold=0xe8b660,cloth=0xe1c99a,leaf=0x618550;


// Bake the local props into one vertex-coloured draw per stop, including boat trim.
function bake(group,material) {
  const xyz=[],rgb=[],normals=[],indices=[];
  const v=new T.Vector3(),normal=new T.Matrix3();
  group.updateMatrixWorld(true);
  group.traverse(o=>{
    if (!o.isMesh) return;
    const g=o.geometry,a=g.attributes,start=xyz.length/3;
    normal.getNormalMatrix(o.matrixWorld);
    for (let i=0;i<a.position.count;i++) {
      v.fromBufferAttribute(a.position,i).applyMatrix4(o.matrixWorld).toArray(xyz,xyz.length);
      v.fromBufferAttribute(a.normal,i).applyNormalMatrix(normal).toArray(normals,normals.length);
      o.material.color.toArray(rgb,rgb.length);
    }
    for (let i=0;i<(g.index?.count??a.position.count);i++) indices.push(start+(g.index?g.index.getX(i):i));
  });
  const geometry=new T.BufferGeometry();
  for (const [name,data] of [['position',xyz],['color',rgb],['normal',normals]])
    geometry.setAttribute(name,new T.Float32BufferAttribute(data,3));
  geometry.setIndex(indices);
  removeTree(group);
  return new T.Mesh(geometry,material);
}

// Face the visitor inland, with water and the working shore behind the speaker.
export function shoreFrame(x,z) {
  let yaw=0,water=Infinity;
  for (let i=0;i<24;i++) {
    const a=i*Math.PI/12;
    for (let d=1;d<Math.min(water,42);d+=.5) {
      if (historicBankDistance(x-meters(d)*Math.sin(a),z-meters(d)*Math.cos(a))<0) {
        yaw=a;water=d;break;
      }
    }
  }
  return {yaw,water};
}

// Gushan's south bank faces +Z. Leave a strip of dry land behind the pavilion.
export const plumCourt = [-11.9, -18.4 - meters(10)];

export function createLakeStops(scene) {
  const root=new T.Group(),stops=[],clearings=[],views=new Map();
  const material=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
  const residents=scene.residents;
  function add(id,x,z,phase=null) {
    const survey=id.startsWith('SURVEY-');
    const y=survey?0:scene.floor(x,z,true);
    const {yaw,water}=survey?{yaw:0,water:0}:shoreFrame(x,z);
    const origin=new T.Vector3(x,y,z),sin=Math.sin(yaw),cos=Math.cos(yaw);
    const local=(a,b)=>[x+meters(a*cos+b*sin),z+meters(b*cos-a*sin)];
    const ground=(a,b)=>(scene.floor(...local(a,b),true)-y)*metersPerUnit;
    const group=new T.Group(),colors=new Map();
    const mat=c=>{
      if(!colors.has(c)) colors.set(c,new T.MeshBasicMaterial({color:c}));
      return colors.get(c);
    };
    const block=(c,...args)=>box(group,mat(c),...args);
    const rod=(c,a,b,r,t=r)=>{
      const from=new T.Vector3(...a),delta=new T.Vector3(...b).sub(from);
      // Fine twigs, roof seams and grain stalks have no visible end caps.
      const geometry=new T.CylinderGeometry(t,r,delta.length(),r<.08?4:6,1,r<.08);
      const o=mesh(group,geometry,mat(c));
      o.position.copy(from).addScaledVector(delta,.5);
      o.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),delta.normalize());
    };
    const pot=(c,a,h,b,r,t,l,n=10)=>mesh(group,new T.CylinderGeometry(t,r,l,n),mat(c),a,h,b);
    function solid(a,b,w,d,h) {
      const [cx,cz]=local(a,b);
      const bounds=new T.Box3().setFromCenterAndSize(new T.Vector3(cx,scene.floor(cx,cz,true)+meters(h/2),cz),
        new T.Vector3(meters(w),meters(h),meters(d)));
      scene.structures.addBody(bounds,phase?scene.suAnchors[phase]:undefined);
    }
    function lantern(a,h,b) {
      rod(beam,[a,h,b],[a,h+.55,b],.012);
      pot(red,a,h,b,.2,.2,.4,8);
      for(const dy of [-.21,.21])pot(gold,a,h+dy,b,.15,.15,.055);
      rod(red,[a,h-.2,b],[a,h-.44,b],.018,.04);
    }
    function tiles(a,b,h,w,d) {
      // Four swept eaves. The outer rows rise towards the corner rafters.
      const pt=(i,t,u)=>{
        const k=1-u;
        const x=t*(w/2+.45)*k,z=(d/2+.45)*k;
        const y=h+1.28*u*u+.42*Math.pow(Math.abs(t),4)*k*k;
        return [a+[x,z*w/d,-x,-z*w/d][i],y,b+[z,-x*d/w,-z,x*d/w][i]];
      };
      for(let i=0;i<4;i++){
        const vertices=[],faces=[];
        for(let j=0;j<=12;j++)for(let k=0;k<=5;k++){
          const p=pt(i,j/6-1,k/5);
          vertices.push(...p);
          if(k<5 && j<12){
            const n=j*6+k;
            faces.push(n,n+6,n+1);
            if(k<4)faces.push(n+1,n+6,n+7);
          }
          if(!k && j<12) rod(beam,p,pt(i,(j+1)/6-1,0),.065);
          if(k<5 && j%3===0)rod(j===0?0x151e21:0x536164,p,pt(i,j/6-1,(k+1)/5),.036);
        }
        const g=new T.BufferGeometry();
        g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
        g.setIndex(faces);
        g.computeVertexNormals();
        mesh(group,g,mat(roof));
      }
      pot(roof,a,h+1.46,b,.14,.055,.46,8);
      pot(gold,a,h+1.69,b,.075,.04,.1,8);
    }
    // Profiles are revolved in the same local metre frame as the courtyard.
    function turned(c,a,h,b,profile,sides=12) {
      mesh(group,new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),sides),mat(c),a,h,b);
    }
    function basket(a,b,r) {
      const h=ground(a,b);
      turned(0xa97941,a,h,b,[[.03,0],[.73*r,0],[r,r],[.94*r,r],[.7*r,.12*r]],12);
      for(let i=0;i<12;i++) {
        const dx=Math.cos(i*Math.PI/6)*r,dz=Math.sin(i*Math.PI/6)*r;
        rod(0xe2b977,[a+dx*.74,h,b+dz*.74],[a+dx,h+r,b+dz],.012);
      }
      for(let j=1;j<=4;j++)pot(j===4?beam:0xcda464,a,h+r*j/4,b,r*(.75+j*.068),r*(.75+j*.068),.018,12);
      for(let i=0;i<9;i++){
        const t=i*Math.PI/9;
        rod(wood,[a+r*Math.cos(t),h+r*(1+Math.sin(t)),b],
          [a+r*Math.cos(t+Math.PI/9),h+r*(1+Math.sin(t+Math.PI/9)),b],.02);
      }
    }
    function bucket(a,b,h,r) {
      pot(0x9d683c,a,h+.27,b,r*.8,r,.54);
      for(const dy of [.12,.44,.54])pot(beam,a,h+dy,b,r*(.85+dy*.38),r*(.85+dy*.38),.033);
      pot(0x314948,a,h+.56,b,r*.84,r*.84,.02);
      for(const s of [-1,1])rod(wood,[a+s*r,h+.48,b],[a+s*r,h+.86,b],.022);
      rod(wood,[a-r,h+.86,b],[a+r,h+.86,b],.027);
    }
    function canopy(a,b,w,d,h,open=false,platform) {
      const base=platform ?? ground(a,b);
      for(const i of [-1,1])for(const j of [-1,1]){
        const px=a+i*(w/2-.3),pz=b+j*(d/2-.3);
        rod(wood,[px,ground(px,pz)-.18,pz],[px,base+h,pz],.105);
        solid(px,pz,.22,.22,h);
      }
      for(const j of [-1,1]) {
        block(beam,a,base+h-.07,b+j*(d/2-.3),w,.17,.18);
        if (open) block(cloth,a,base+h+.27,b+j*d*.25,w+.46,.13,d*.59).rotation.x=j*Math.atan(1.2/d);
        for(const side of [-1,1]) {
          const x0=a+side*(w/2-.3),z0=b+j*(d/2-.3);
          rod(wood,[x0,base+h-.6,z0],[x0-side*.61,base+h-.1,z0],.06);
          pot(stone,x0,(platform ?? ground(x0,z0))+.12,z0,.21,.175,.29,8);
        }
      }
      if(open) {
        block(beam,a,base+h+.58,b,w+.65,.15,.14);
        for(let i=-5;i<=5;i++)block(i%2?0x934431:0xc99261,a+i*.54,base+h-.22,b+d*.54,.52,.32,.04);
      } else {
        tiles(a,b,base+h,w,d);
        block(wood,a,base+.68,b-d*.4,w-.5,.13,.33);
        block(wood,a,base+.32,b-d*.4,w-.5,.13,.48);
      }
      lantern(a+w/2-.45,base+h-.64,b+d/2-.27);
    }
    function plum(a,b,scale) {
      const base=ground(a,b);
      const at=(u,v,w)=>[a+u*scale,base+v*scale,b+w*scale];
      const bend=Math.sin(a*2.3);
      const elbow=at(bend*.39,.86,0),fork=at(-bend*.19,1.53,.09);
      rod(beam,at(0,-.2,0),elbow,.17,.125);
      rod(beam,elbow,fork,.13,.09);
      for(let i=0;i<7;i++) {
        const u=Math.sin(i*2.4+a),v=Math.cos(i*2.4+a),h=1.61+i*.232;
        const joint=at(u*.82,h-.18,v*.82),tip=at(u*1.38,h+.24,v*1.3);
        rod(beam,i<2?elbow:fork,joint,.069,.038);
        rod(beam,joint,tip,.044,.012);
        for(let j=0;j<3;j++){
          const start=j===1?tip:joint;
          const end=at(u*(1+j*.37)+.25*Math.sin(j*8+i),h+.29+j*.18,v*1.34+j*.12);
          rod(beam,start,end,.02,.007);
          for(let k=0;k<5;k++){
            const t=.18+k*.205,twist=i*43+j*7+k*5;
            const pos=start.map((p,n)=>p+(end[n]-p)*t+.074*Math.sin(twist+n*29));
            mesh(group,new T.OctahedronGeometry((.054+.024*Math.sin(twist))*scale),
              mat([0xd17d83,0xffe4d7,0xe9a8aa,0xf2c4bb][(k+i)%4]),...pos);
          }
        }
      }
      solid(a,b,.3,.3,1.5);
    }
    if (survey) {
      for(const a of [-2,2]) {
        rod(wood,[a,-.45,0],[a,2.4,0],.062);
        for(let i=0;i<6;i++)pot(i%2?cloth:red,a,.18+i*.26,0,.071,.071,.25);
        block(red,a+.36,2.08,0,.74,.47,.025);
      }
      const boat=vessel(group,'inspection');
      boat.position.set(4,0,-2);boat.rotation.y=.65;
    } else if(id==='FOLK-MONK'||id==='plum'||id==='W1') {
      const grove=id==='plum';
      const temple=id==='FOLK-MONK';
      const axis=grove ? -2.9 : -2.35;
      let platform;
      if (grove) {
        const corners=[-2.25,2.25].flatMap(dx=>[-1.8,1.8].map(dz=>ground(axis+dx,-3.1+dz)));
        platform=Math.max(...corners)+.06;
        const low=Math.min(...corners)-.22;
        block(stone,axis,(platform+low)/2,-3.1,4.5,platform-low,3.6);
      }
      if (!temple) canopy(axis,-3.1,4.1,3.2,2.7,false,platform);
      for(let i=0;!temple && i<(grove ? 8 : 10);i++){
        const a=grove ? axis+.19*(1-i/7) : -1.45+.36*Math.sin(i*.65),b=3.5-i*.65;
        const top=grove ? Math.max(ground(a,b-.31),ground(a,b+.31))+.04 : ground(a,b)+.035;
        block(stone,a,top-.14,b,1.32,.28,grove ? .64 : .59);
      }
      if (id==='plum') {
        plum(5.2,-2.8,1.12);plum(4.6,1.65,.91);plum(-5.9,.45,1.06);
      } else if (id==='FOLK-MONK') {
        basket(-1.04,.54,.36);
        for(const b of [-2,1.2]){
          const h=ground(1.6,b);
          pot(stone,1.6,h+.46,b,.19,.13,.92);
          pot(stone,1.6,h+.08,b,.37,.32,.22,8);
          pot(stone,1.6,h+.8,b,.19,.37,.17,8);
          block(gold,1.6,h+1.1,b,.36,.41,.36);
          for(const side of [-.2,.2])for(const end of [-.2,.2])
            block(0x66675d,1.6+side,h+1.1,b+end,.066,.46,.066);
          turned(0x615e51,1.6,h+1.32,b,[[.49,0],[.5,.05],[.25,.12],[.09,.31],[.03,.34]],6);
          pot(stone,1.6,h+1.7,b,.11,.04,.14,8);
          solid(1.6,b,.35,.35,1.4);
        }
      } else {
        block(wood,2,.85,-1,2,.13,1);
        block(cloth,2,.93,-1,1.55,.02,.85);
        for(const a of [1.2,2.8])block(beam,a,.35,-1,.16,1,.75);
        solid(2,-1,2,1,1);
      }
    } else if (id==='FOLK-WINE') {

      const h=ground(1.9,.6);
      block(wood,1.9,h+.9,.6,1.85,.14,.9);
      for(const a of [1.22,2.58])block(beam,a,h+.4,.6,.18,1,.75);
      solid(1.9,.6,1.85,.9,1);
      function jar(a,b,y,s) {
        turned(0x603627,a,y,b,[[.13,0],[.18,.08],[.236,.29],[.22,.37],[.13,.45],[.14,.49],[.12,.52]]
          .map(([r,v])=>[r*s,v*s]),14);
        pot(0x351f18,a,y+.36*s,b,.23*s,.22*s,.035*s,14);
        pot(red,a,y+.516*s,b,.175*s,.124*s,.088*s,12);
        pot(cloth,a,y+.487*s,b,.17*s,.17*s,.018*s,12);
        block(0xe2bb7d,a,y+.255*s,b+.231*s,.107*s,.107*s,.018).rotation.z=Math.PI/4;
      }
      for(const a of [1.35,1.9,2.45]) jar(a,.6,h+.97,1);
      for(const a of [-2.06,-1.25])jar(a,.55,ground(a,.55),1.54);
      for(let i=0;i<6;i++)block(i%2?wood:0x94603c,1.9,h+.975,.225+i*.15,1.9,.027,.144);
      rod(beam,[-2,2.86,.08],[-2,2.32,.08],.022);
      solid(-1.65,.55,1.45,.68,.89);
      block(red,-2,1.84,.08,.59,1.05,.035);
      block(gold,-2,1.86,.11,.34,.34,.03).rotation.z=.78;
      // Brush strokes on the hanging wine banner.
      const stroke=(x,y,u,v)=>rod(0x3b241a,[-2+x,1.86+y,.135],[-2+u,1.86+v,.135],.011,.009);
      for(const y of [.086,.018])stroke(-.123,y,-.09,y-.017);
      stroke(-.126,-.098,-.085,-.046);
      for(const y of [.115,.054,-.047,-.11])stroke(-.051,y,.122,y);
      for(const x of [-.049,.118])stroke(x,.058,x,-.12);
      stroke(.004,.115,.004,.016);stroke(.004,.016,-.033,-.02);
      stroke(.061,.115,.061,-.003);stroke(.061,-.003,.11,-.003);
      for(const side of [-1,1]) {
        const x=.22+side*1.53,z=-2.68,y=ground(x,z);
        for(const dx of [-.76,.76])block(beam,x+dx,y+.69,z,.104,1.62,.5);
        for(const tier of [.16,.88]){
          block(wood,x,y+tier,z,1.68,.075,.58);
          for(const dx of [-.47,0,.47])jar(x+dx,z,y+tier+.04,.92);
        }
        solid(x,z,1.66,.52,1.5);
      }
      for(const x of [-1.16,1.16])block(beam,1.9+x*.58,h+.42,.6,.085,.88,.97);
      block(beam,1.9,h+.27,.6,1.48,.092,.13);
    } else if (id==='FOLK-WELL') {
      const h=ground(-1.6,0);
      for(let i=0;i<12;i++) {
        const t=i*Math.PI/6;
        block(stone,-1.6+Math.sin(t)*.75,h+.25,Math.cos(t)*.75,.38,.82,.23).rotation.y=t;
      }
      turned(0x777969,-1.6,h,0,[[.84,-.14],[.84,.65],[.624,.65],[.624,-.09]],12);
      solid(-1.6,0,1.68,1.68,.76);
      pot(0x24494b,-1.6,h+.37,0,.67,.67,.06,12);
      for(const a of [-2.4,-.8])rod(wood,[a,h,0],[a,h+2.25,0],.09);
      block(wood,-1.6,h+2.22,0,2.18,.15,.14);
      // Spindle, wound hemp line, crank handle, stepped stone coping.
      rod(beam,[-2.58,h+1.63,0],[-.55,h+1.63,0],.09);
      for(let i=-6;i<=6;i++)rod(i%2?0xc09660:cloth,[-1.6+i*.035,h+1.63,0],[-1.565+i*.035,h+1.63,0],.14);
      rod(cloth,[-1.6,h+.41,.13],[-1.6,h+1.63,.13],.015);
      rod(wood,[-.56,h+1.63,0],[-.56,h+1.35,.19],.044);
      rod(beam,[-.56,h+1.35,.19],[-.34,h+1.35,.19],.041);
      turned(0xb8b7a4,-1.6,h,0,[[.82,.58],[.91,.61],[.91,.7],[.61,.7],[.61,.55]],12);
      for(let i=-7;i<=7;i++)for(const side of [-1,1])
        rod(i%2?roof:0x425456,[-1.6+i*.15,h+2.58,0],[-1.6+i*.15,h+2.2,side*.7],.078);
      block(beam,-1.6,h+2.64,0,2.42,.11,.14);
      for(const a of [.86,1.96])bucket(a,0,ground(a,0),.25);
    } else if (id==='FOLK-FARMER') {
      // Extend both plots around the same open footpath, keeping the crop spacing.
      for(const side of [-1,1])for(let i=0;i<5;i++)for(let j=0;j<10;j++){
        const a=side*(1.2+i*.71),b=j*.68-3.53,h=ground(a,b);
        block(0x81643e,a,h-.08,b,.52,.22,.67);
        for(const k of [-1,1]){
          const stalk=h+.54+.096*Math.cos(j*21+i*2+a);
          rod(leaf,[a,h,b],[a+k*.13,stalk,b+.09],.033,.01);
          rod(0xd4b151,[a+k*.13,stalk,b+.09],[a+k*.24,stalk-.05,b+.14],.029,.014);
          for(const dir of [-1,1]) {
            const g=new T.BufferGeometry();
            const reach=.22+.07*Math.sin(i*32+j*4+k*13+dir);
            g.setAttribute('position',new T.Float32BufferAttribute([
              a,h,b, a+k*.066,h+.29,b+.045*dir, a+k*.129,h+.28,b+.06*dir,
              a+k*reach,stalk-.025,b+.15*dir, a+k*(reach+.09),stalk-.16,b+.23*dir],3));
            g.setIndex([0,1,2,1,3,2,2,3,4]);
            g.computeVertexNormals();
            mesh(group,g,mat(dir>0?0x688145:0x99a849));
          }
        }
      }
      // Split bamboo drying rack with tied sheaves and drooping grain.
      const row=-4.35;
      for(const x of [-3.85,-.84]){
        const base=ground(x,row);
        for(const side of [-1,1])rod(wood,[x,base-.1,row+side*.42],[x,base+1.95,row-side*.07],.045);
        solid(x,row,.15,.8,1.88);
      }
      const y0=ground(-3.85,row)+1.76,y1=ground(-.84,row)+1.76;
      rod(beam,[-4.06,y0,row],[-.63,y1,row],.064);
      for(let j=0;j<7;j++){
        const x=-3.57+j*.405,h=T.MathUtils.lerp(y0,y1,(x+3.85)/3.01);
        for(let k=-3;k<=3;k++){
          const tip=[x+k*.049,h-.69-.06*Math.sin(j+k),row+.13];
          rod(k%2?0xe7c67a:0xb68a3f,[x+.012*k,h+.22,row],tip,.021,.036);
          rod(0xc89336,tip,[tip[0]+.025,tip[1]-.19,tip[2]+.045],.037,.009);
        }
        pot(beam,x,h+.04,row+.024,.097,.096,.076,7);
      }
      basket(1.04,3.4,.34);
      for(let i=0;i<16;i++)pot(leaf,Math.sin(i*2)*3,-y*metersPerUnit+.04,-water-1-i%4,.23,.22,.045,7);
    } else if (id==='FOLK-BOAT'||id==='CREW-BOAT') {
      if (Number.isFinite(water)) {
        const craft=vessel(group,id==='FOLK-BOAT'?'snow':'cargo');
        craft.position.set(.7,-y*metersPerUnit,-water-2.1);craft.rotation.y=Math.PI/2;
        const h=.57-y*metersPerUnit;
        for(let i=0;i<Math.min(18,Math.ceil(water/.33)+3);i++)
          block(i%2?wood:beam,0,h,-water-.65+i*.33,2.6,.14,.31);
        for(const a of [-1.16,1.16])rod(beam,[a,h-1.2,-water],[a,h+1.06,-water],.115);
      }
      if(id==='FOLK-BOAT') {
        basket(-2.36,.2,.42);
        for(let i=0;i<6;i++){
          const x=1.44+i*.38;
          pot(i%2?0xbe8756:cloth,x,2.025,.056,.064,.055,.14,6);
          rod(cloth,[x,2,.04],[Math.min(3.4,x+.75),.55,.16],.009);
          rod(beam,[x,.57,.16],[Math.min(3.4,x+.75),2,.04],.009);
        }
        for(const x of [-1.12,1.12]){
          const h=ground(x,-1);
          rod(beam,[x,h-.26,-1],[x,h+.64,-1],.09);
          for(let i=0;i<3;i++)pot(cloth,x,h+.3+i*.052,-1,.116,.116,.038,8);
          solid(x,-1,.18,.18,.64);
        }
      }
      for(const a of id==='FOLK-BOAT'?[-1.56]:[-1.56,-2.3])bucket(a,0,ground(a,0),.34);
      for(const a of [1.42,3.4])rod(beam,[a,ground(a,0)-.23,0],[a,2.14,0],.055);
      for(let k=0;k<11;k++) {
        const u=k*.18;
        rod(wood,[1.42+u,2,0],[1.62+u,.54,.17],.012);
        rod(wood,[1.42,2-u*.77,0],[3.4,1.9-u*.77,.14],.012);
      }
    } else {
      const h=ground(1.8,-1);
      for(const a of [.98,2.62])rod(wood,[a,h-.45,-1],[a,h+3.45,-1],.13);
      block(beam,1.8,h+3.27,-1,2.55,.22,.26);
      rod(cloth,[1.8,h+1.65,-1],[1.8,h+3.38,-1],.028);
      pot(beam,1.8,h+1.23,-1,.25,.25,1.05);
      for(let i=0;i<4;i++)rod(wood,[-3.4,ground(-3,0)+i*.23,-.3],[-1.5,ground(-2,0)+i*.23,.63],.13);
      bucket(-1.25,.3,ground(-1.25,.3),.33);
      solid(1.8,-1,1.9,.35,3.4);solid(-2.5,-.3,1,3.4,1);
    }
    const item=bake(group,material);
    item.name='湖畔 · '+id;
    item.userData.gazePass=true;
    item.userData.collision=false;
    item.scale.setScalar(meters(1));item.rotation.y=yaw;item.position.copy(origin);
    item.visible=false;root.add(item);
    stops.push({item,phase});
    if (!survey) clearings.push(new T.Box3().setFromCenterAndSize(origin,new T.Vector3(meters(11),meters(12),meters(11))));
    const actor=phase ?? residents.get(id);
    if (actor) {
      const angle=id==='FOLK-MONK' ? yaw+.37 : yaw;
      if (id==='FOLK-MONK') {
        // Keep tall foreground plants out of the approach to the conversation camera.
        for (const distance of [6,9,12]) {
          const eye=origin.clone().addScaledVector(new T.Vector3(Math.sin(angle),0,Math.cos(angle)),meters(distance));
          eye.y=scene.floor(eye.x,eye.z,true)+meters(2);
          clearings.push(new T.Box3().setFromCenterAndSize(eye,new T.Vector3(meters(5),meters(3.4),meters(5))));
        }
      }
      views.set(actor,{position:[x,y,z],view:[x+Math.sin(angle),y,z+Math.cos(angle)],
        stands:id==='FOLK-MONK' ? [12,16,9] : undefined});
    }
  }
  for(const {id} of [...scene.songCast,{id:'plum'}]){
    const {x,z}=residents.get(id).feet;
    add(id,x,z);
  }
  for(const phase of ['W1','W2']) {
    const {x,z}=scene.suAnchors[phase];
    add(phase,x,z,phase);
  }
  for(const spot of suSurveyPoints)add(spot.id,...spot.pos);
  return {
    root,viewFor:subject=>views.get(subject===residents.get('causeway') ? scene.campaignStage : subject),
    overlaps:box=>clearings.some(b=>b.intersectsBox(box)),
    update(eye,phase) {
      for(const {item,phase:when} of stops)
        item.visible=(!when || when===phase) && item.position.distanceToSquared(eye)<meters(145)**2;
    },
  };
}
