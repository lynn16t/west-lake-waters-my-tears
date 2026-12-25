import { Vector3 } from 'three';
import { meters, metersPerUnit } from './world.js';
import { suConstructionNpcs } from './su-campaign-data.js';

// Original dialogue. The Gushan encounter is an earlier memory, outside the work crew's timeline.
export const songOpening = {
  place: '北宋 · 元祐四年 · 西湖北岸',
  title: '随苏轼勘湖',
  line: '元祐四年，你随苏轼来到杭州，与他一同勘察西湖。此时湖面葑草漫生、淤泥日厚，岸边尽是浅滩与水草，你正站在他身旁察看湖势。',
  nextLabel: '继续',
};

export const eastPo = {
  W1: [
    '北宋 · 西湖北岸', '苏轼',
    '你看，岸边的水草越长越密，草根底下全是淤泥。再这么下去，湖水就流不进城里的六口井了。',
    '大人，咱们先从哪儿查起？',
    '先量量岸边和湖心的水有多深，再问问湖边那五户人家，哪儿最缺水，哪儿最难行船。等你回来，咱们再商量先挖哪一段。',
    '接过测竿和湖图',
  ],
  W2: [
    '北宋 · 西湖北岸', '苏轼',
    '你带回来的这张图，我看过了。咱们把堵住水道的泥挖出来，就近筑一条长堤。往后从南岸到北岸，就不用绕湖走了。',
    '那船家怎么从堤的一边到另一边？',
    '你在图上标的这六处，咱们都留出水道，上面各架一座桥。人从桥上走，船从桥下过。',
    '交图开工',
  ],
  W3: [
    '北宋 · 压堤桥', '苏轼',
    '听见桥下的桨声了吗？方才有两条船迎面划来，顺顺当当就过去了。这下我放心了。',
    '大人，桥头这捆柳苗是做什么用的？',
    '这条堤长，挑担的人走到半路，连个歇脚的阴凉地都没有。咱们先在压堤桥边种一棵，等柳树长大了，正好遮太阳。',
    '去巡桥',
  ],
};
export const recluse = [
  '北宋 · 孤山 · 约 1020 年', '林逋',
  '你来得巧，我刚划船回来。平日我在湖上，家里来了客人，全靠这只鹤给我报信。',
  '隔着这么远，您怎么知道有客人来了？',
  '我和童子约好了，有客人来，他就打开笼门。我在湖上看见白鹤飞起来，就知道该划船回家了。来，你也试试。',
  '打开笼门',
];

export function createConversation(panel,release,resume) {
  const tag=panel.querySelector('small'),title=panel.querySelector('strong'),line=panel.querySelector('p');
  const ask=panel.querySelector('[data-ask]'),finish=panel.querySelector('[data-finish]');
  const asked=panel.querySelector('[data-question]');
  panel.addEventListener('close',resume);
  return ([place,speaker,opening,question,response,action],done,options={})=>{
    const showDialogue=()=>{
      tag.textContent=place;
      title.textContent=speaker;
      line.textContent=opening;
      asked.hidden=true;
      ask.textContent=question;
      ask.hidden=false;
      finish.textContent=action;
      finish.hidden=true;
      ask.onclick=()=>{
        asked.textContent='你问：“'+question+'”';
        asked.hidden=false;
        line.textContent=response;
        ask.hidden=true;
        finish.hidden=false;
        finish.focus();
      };
      finish.onclick=()=>{
        panel.close();
        done?.();
      };
      ask.focus();
    };
    release();
    const {prelude}=options;
    if (prelude) {
      tag.textContent=prelude.place;
      title.textContent=prelude.title;
      line.textContent=prelude.line;
      asked.hidden=true;
      ask.textContent=prelude.nextLabel ?? '继续';
      ask.hidden=false;
      finish.hidden=true;
      ask.onclick=showDialogue;
      panel.showModal();
      ask.focus();
    } else {
      panel.showModal();
      showDialogue();
    }
  };
}

export function guidePoint(v) {
  if (v.z>=1 || v.z< -1 || Math.abs(v.x)>.90 || v.y>.68 || v.y<-.71) return null;
  return {x:v.x,y:v.y};
}

export function createGuide(beacon,bubble,talk) {
  const point=new Vector3(),eye=new Vector3();
  const persons=[...suConstructionNpcs,{id:'causeway',callName:'苏轼'},{id:'plum',callName:'林逋'}];
  const caption=beacon.lastElementChild,personName=bubble.lastElementChild;
  let nearby=null,lastCheck=-1;
  function place(el,x,y) {
    const left=(50+50*x).toFixed(2)+'%',top=(50-50*y).toFixed(2)+'%';
    if (el.style.left!==left) el.style.left=left;
    if (el.style.top!==top) el.style.top=top;
  }
  function greet() { if (nearby && !bubble.hidden) talk(nearby); }
  bubble.onclick=greet;
  return {greet,draw(scene,target,paused,markers=[]) {
    if (paused || scene.loading || scene.state==='playing' || (!target && !scene.campaignStage)) {
      if (!beacon.hidden) beacon.hidden=true;
      if (!bubble.hidden) bubble.hidden=true;
      nearby=null;
      return;
    }
    const camera=scene.camera;
    if (scene.clock-lastCheck>.16) {
      lastCheck=scene.clock;
      nearby=null;
      let best=meters(20);
      if (scene.campaignStage) for (const person of persons) {
        const npc=scene.residents.get(person.id);
        if (!npc?.root.visible || !npc.hittable()) continue;
        const d=npc.gaze.distanceTo(camera.position);
        if (d<best && scene.markProjection(npc) && scene.hasLine(camera.position,npc.gaze)) {
          nearby=person;
          best=d;
        }
      }
    }
    const at=nearby && scene.markProjection(scene.residents.get(nearby.id));
    if (bubble.hidden===!!at) bubble.hidden=!at;
    if (at) {
      place(bubble,2*at.x-1,1-2*at.y);
      const name=nearby.callName;
      if (personName.textContent!==name) {
        personName.textContent=name;
        bubble.setAttribute('aria-label',name);
      }
    }
    const hide=!target || (!!at && nearby.id===target.id);
    if (hide) {beacon.hidden=true;return;}
    const [x,z]=target.pos;
    const npc=target.id && scene.residents.get(target.id);
    if (npc?.root.visible) point.copy(npc.mark);
    else point.set(x,scene.floor(x,z)+meters(2),z);
    const d=Math.round(Math.hypot(camera.position.x-point.x,camera.position.z-point.z)*metersPerUnit);
    eye.copy(point).applyMatrix4(camera.matrixWorldInverse);
    const p=eye.z < -camera.near && guidePoint(eye.applyMatrix4(camera.projectionMatrix));
    beacon.hidden=!p || d>75*metersPerUnit || d<2 ||
      markers.some(m=>Math.abs(m.x*2-1-p.x)<.09 && Math.abs(1-m.y*2-p.y)<.09);
    if (beacon.hidden) return;
    place(beacon,p.x,p.y);
    if (beacon.getAttribute('aria-label')!==target.name) beacon.setAttribute('aria-label',target.name);
    const text=target.name+' · '+(d<=target.range?target.prompt:d>=1000?(d/1000).toFixed(1)+' 公里':d+' 米');
    if (caption.textContent!==text) caption.textContent=text;
  }};
}
