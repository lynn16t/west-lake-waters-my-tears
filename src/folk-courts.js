import * as T from 'three';
import { gardenWall, hallFront, pillarBase, pavilionBay, wallSkirt } from './architecture-details.js';
import { createGushanPalette, jiangnanRoof } from './gushan-arch.js';
import { batchMasonry, box, entranceSteps, foundationGrade, link, mesh, shorePavilion, stoneFooting } from './scenery.js';
import { shoreFrame } from './lake-stops.js';
import { meters } from './world.js';

// Each court uses the speaker's shore frame. Positive Z leads away from water.
export function buildFolkCourts(parent,base,elevation,cast) {
  const p=createGushanPalette(base);
  const home={...p,timber:p.chestnut,wall:p.plaster,roof:p.darkTile};
  const temple={...p,timber:p.vermilion,roof:p.darkTile};
  const roots=[];
  for (const {id,pos:[x,z]} of cast) {
    if (!id.startsWith('FOLK-')) continue;
    const {yaw}=shoreFrame(x,z);
    const c=Math.cos(yaw),s=Math.sin(yaw);
    function site(name,a,b,turn=0) {
      const root=new T.Group();
      root.userData.structure=name;
      root.userData.household=id;
      root.position.set(x+meters(a*c+b*s),0,z+meters(b*c-a*s));
      root.position.y=elevation(root.position.x,root.position.z);
      root.rotation.y=yaw+turn;
      root.scale.setScalar(meters(1));
      parent.add(root);
      roots.push(root);
      return root;
    }
    function foundation(root,w,d) {
      const {high}=foundationGrade(root,elevation,0,0,w+.6,d+.6);
      root.position.y+=meters(high+.06);
      stoneFooting(root,p.granite,elevation,{width:w+.48,depth:d+.48,top:.12});
      box(root,p.stoneLight,0,.17,0,w+.62,.10,d+.62).userData.footing=true;
      entranceSteps(root,p.bluestone,elevation,{edge:d/2+.31,width:Math.min(2.7,w*.32),top:.22});
    }
    function lamp(root,x,y,z) {
      link(root,p.chestnut,[x,y,z],[x,y+.28,z],.018,.018,6);
      mesh(root,new T.SphereGeometry(.18,12,8).scale(1,1.36,1),p.lantern,x,y-.18,z);
      for (const h of [.025,-.39]) box(root,p.gold,x,y+h,z,.19,.055,.19);
      link(root,p.vermilion,[x,y-.41,z],[x,y-.61,z],.022,.045,6);
    }
    function house(root,w,d,h,rise,{shop=false,rustic=false}={}) {
      foundation(root,w,d);
      const front=d*.30, rear=-d*.46, side=w*.46, porch=d*.47;
      const wall=rustic?p.chestnut:p.plaster;
      // Full rear and side elevations. Each wall has its own stone skirt,
      // exposed posts, projecting sills and timber lattice.
      function elevationWall(a,b,angle,length,windows) {
        const g=new T.Group();
        root.add(g);
        g.position.set(a,0,b);
        g.rotation.y=angle;
        box(g,wall,0,(h+.2)/2,0,length,h-.2,.22);
        wallSkirt(g,home,length,.22,.18,.39);
        box(g,p.chestnut,0,h-.13,0,length+.18,.25,.28);
        for(let i=0;i<=windows;i++) {
          const px=(i/windows-.5)*length;
          box(g,p.chestnut,px,h/2+.18,.09,.15,h-.36,.16);
          if(i===windows) continue;
          const center=px+length/(2*windows), span=Math.min(1.54,length/windows*.64);
          box(g,p.glass,center,1.71,.125,span,1.04,.045);
          for(const dy of [-.54,.36,.54])box(g,p.chestnut,center,1.71+dy,.17,span+.16,.085,.14);
          for(let k=-4;k<=4;k++)box(g,p.lattice,center+k*span/8,1.71,.18,k%4?.031:.062,1.06,.05);
        }
      }
      elevationWall(0,rear,Math.PI,2*side,3);
      for(const sign of [-1,1])elevationWall(sign*side,(rear+front)/2,sign*Math.PI/2,front-rear,2);
      hallFront(root,home,{width:w,depth:d,height:h,bays:3});
      // Recessed timber stops close the gaps between the four folding doors.
      const leaf=(w*.92/3-.25)/4;
      for(let i=-2;i<=2;i++)box(root,p.lattice,i*leaf,(h-.22)/2,front-.092,.084,h-.66,.086);
      box(root,p.chestnut,0,h-.13,front,w*.94,.28,.22);
      box(root,p.chestnut,0,h-.055,0,w,.11,d);
      for(let j=0;j<=3;j++){
        const px=(j/3-.5)*2*side;
        pillarBase(root,home,px,porch,.22,.115);
        link(root,p.chestnut,[px,.37,porch],[px,h,porch],.116,.10,10);
        box(root,p.chestnut,px,h-.18,(porch+front)/2,.16,.2,porch-front+.42);
        if(j<3)pavilionBay(root,home,[px,porch],[px+2*side/3,porch],h,.11,false);
        if(!rustic && (j===1||j===2))lamp(root,px,h-.47,porch+.18);
      }
      box(root,p.chestnut,0,h-.13,porch,w+.32,.22,.22);
      for(const sign of [-1,1]){
        for(let i=0;i<=28;i++) {
          const a=(i/28-.5)*w;
          box(root,p.chestnut,a,h-.05,sign*(d/2+.16),.084,.095,.78);
        }
      }
      jiangnanRoof(root,p.darkTile,p.ridge,{width:w,depth:d,y:h,rise,
        type:shop?'xieshan':'yingshan',overhang:.68,upturn:rustic?.06:.14,whiteTrim:rustic?null:p.whiteRidge});
      batchMasonry(root);
    }
    function wall(name,a,b,turn,length,height) {
      const root=site(name,a,b,turn);
      const {low,high}=foundationGrade(root,elevation,0,0,length,.36);
      root.position.y+=meters(high);
      stoneFooting(root,p.granite,elevation,{width:length,depth:.42,top:.10});
      gardenWall(root,home,{width:length,height:height-Math.min(.35,(high-low)/2)});
      batchMasonry(root);
    }
    function paving(name,a,from,to,width){
      const path=site(name,a,from);
      const count=Math.ceil((to-from)/.48);
      const run=(to-from)/count;
      for(let i=0;i<count;i++){
        const z=(i+.5)*run;
        const {high}=foundationGrade(path,elevation,0,z,width,run);
        const slab=stoneFooting(path,i%3===0?p.granite:p.bluestone,elevation,
          {z,width,depth:run-.006,top:high+.026});
        slab.userData.footing=slab.userData.plantWalkway=true;
      }
      batchMasonry(path);
    }
    if (id==='FOLK-WELL') {
      house(site('沈家 · 正屋',.1,-5.77),9.6,4.85,3.15,1.44);
      house(site('沈家 · 厢房',-6.94,.46,Math.PI/2),5.5,3.56,2.77,1.16,{rustic:true});
      wall('沈家 · 粉墙花窗',5.46,.68,Math.PI/2,7.95,1.88);
      wall('沈家 · 井院东墙',4.25,4.65,0,2.75,1.55);
      wall('沈家 · 井院西墙',-4.12,4.65,0,2.88,1.55);
      paving('沈家 · 入户石径',.1,-2.38,5.32,1.14);
    } else if (id==='FOLK-WINE') {
      house(site('顾家 · 临湖酒肆',.26,-6.8),10.6,5.44,3.64,1.82,{shop:true});
      const porch=site('顾家 · 酒肆前棚',.28,-1.83);
      const h=2.93;
      for(const a of [-2.94,2.94])for(const b of [-1.75,1.75]){
        link(porch,p.chestnut,[a,-.5,b],[a,h,b],.108,.093,10);
        pillarBase(porch,home,a,b,.09,.12);
      }
      for(const side of [-1,1]) {
        box(porch,p.chestnut,0,h-.13,side*1.75,6.12,.22,.18);
        pavilionBay(porch,home,[-2.94,side*1.75],[2.94,side*1.75],h,.11,false);
        lamp(porch,side*2.53,h-.46,1.85);
      }
      jiangnanRoof(porch,p.darkTile,p.ridge,{width:6,depth:3.6,y:h,rise:.98,overhang:.47,type:'xieshan'});
      batchMasonry(porch);
    } else if(id==='FOLK-MONK') {
      const hall=site('南屏 · 临湖佛堂',.4,-9.84);
      hall.position.y+=meters(foundationGrade(hall,elevation,0,0,11.7,6.6).high+.04);
      shorePavilion(hall,temple,{width:11.2,depth:5.9,eaves:4.1,rise:1.95,ridge:3.1,
        bays:3,hall:true,temple:true,elevation});
      entranceSteps(hall,p.granite,elevation,{edge:3.33,width:3.3,top:.22});
      batchMasonry(hall);
      const pavilionX=-8.35,pavilionZ=-.68,depth=3.4;
      const pavilion=site('南屏 · 放生亭',pavilionX,pavilionZ);
      pavilion.position.y+=meters(foundationGrade(pavilion,elevation,0,0,4.65,4).high);
      shorePavilion(pavilion,temple,{width:4.06,depth,eaves:2.91,rise:1.43,elevation});
      batchMasonry(pavilion);
      const frontEdge=pavilionZ+depth/2+.38;
      paving('南屏 · 亭前石阶',pavilionX,frontEdge,frontEdge+4.8,1.48);
      wall('南屏 · 沿阶院墙',5.8,-1.66,Math.PI/2,7.5,2.52);
    } else if(id==='FOLK-FARMER') {
      house(site('田家 · 农舍',8.56,-.38,-.44),6.46,4.28,2.78,1.23,{rustic:true});
      const barn=site('田家 · 谷仓',-7.06,-.36,.36);
      shorePavilion(barn,home,{width:4.08,depth:3.86,eaves:2.75,rise:1.18,ridge:1.1,elevation});
      for(const x of [-1,0,1]) for(const z of [-.83,.13]){
        mesh(barn,new T.CylinderGeometry(.41,.37,1.05,12),p.timber,x,.75,z);
        mesh(barn,new T.ConeGeometry(.52,.44,12),p.paper,x,1.49,z);
        for(const y of [.37,1.09])mesh(barn,new T.CylinderGeometry(.427,.427,.056,12),p.lattice,x,y,z);
      }
      batchMasonry(barn);
    } else if(id==='FOLK-BOAT'){
      house(site('陆家 · 渔舍',-6.91,-.4,.42),6.26,4.2,2.92,1.27);
      const shed=site('陆家 · 船埠水榭',5.72,-2.35,-.19);
      shed.position.y+=meters(.30);
      shorePavilion(shed,home,{width:4.8,depth:3.8,ridge:1.4,eaves:2.85,rise:1.14,passage:true,elevation});
      for(const side of [-1,1])lamp(shed,side*1.85,2.42,1.67);
      batchMasonry(shed);
    }
  }
  return roots;
}
