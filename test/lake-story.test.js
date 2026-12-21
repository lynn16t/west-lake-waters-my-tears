import assert from 'node:assert/strict';
import test from 'node:test';
import { guidePoint, eastPo, recluse } from '../src/lake-story.js';
import { suConstructionNpcs, suFolkInterviews } from '../src/su-campaign-data.js';

test('视野内锚点跟随投影，视野外及正后方给出有限且方向正确的边缘指示',()=>{
  assert.deepEqual(guidePoint({x:.12,y:.2,z:-1}),{edge:false,x:.12,y:.2});
  for (const [x,y,z] of [[5,1,-1],[-4,-2,-1],[0,8,-1],[0,0,1],[-1,0,1]]) {
    const p=guidePoint({x,y,z});
    assert.ok(p.edge && Number.isFinite(p.angle));
    assert.ok(Math.abs(p.x)<=.571 && Math.abs(p.y)<=.631);
    if (x) assert.equal(Math.sign(x),Math.sign(p.x));
  }
});

test('五户与三名工人各有称呼、追问和竣工回访，东坡三阶段及林逋对话完整',()=>{
  assert.equal(suFolkInterviews.length,5);
  assert.equal(new Set(suConstructionNpcs.map(n=>n.callName)).size,8);
  for (const n of suConstructionNpcs) {
    assert.ok(n.portrait && n.quote && n.reply && n.question && n.after);
    assert.notEqual(n.quote,n.after);
    assert.ok(n.afterQuestion && n.afterReply);
    assert.notEqual(n.afterReply,n.quote);
  }
  for (const entry of [eastPo.W1,eastPo.W2,eastPo.W3,recluse]) {
    assert.equal(entry.length,6);
    assert.ok(entry.every(Boolean));
  }
});

test('交谈时保留玩家刚问的话，换人后清空，回答后才触发剧情',async()=>{
  const {createConversation}=await import('../src/lake-story.js');
  const fields=new Map();
  const panel={addEventListener(){},showModal(){},close(){},querySelector(key){
    if(!fields.has(key)) fields.set(key,{focus(){}});
    return fields.get(key);
  }};
  const speak=createConversation(panel,()=>{},()=>{});
  let done=0;
  for(const entry of [eastPo.W1,eastPo.W2,eastPo.W3,recluse]){
    speak(entry,()=>done++);
    assert.equal(fields.get('[data-question]').hidden,true);
    assert.equal(fields.get('p').textContent,entry[2]);
    assert.equal(fields.get('[data-finish]').hidden,true);
    fields.get('[data-ask]').onclick();
    assert.ok(fields.get('[data-question]').textContent.includes(entry[3]));
    assert.equal(fields.get('p').textContent,entry[4]);
    assert.equal(fields.get('[data-finish]').hidden,false);
    fields.get('[data-finish]').onclick();
  }
  assert.equal(done,4);
});

test('环湖分区落在正确岸线，施工前后苏轼地图位置与阶段一致',async()=>{
  const {suPosts,suSurveyPoints,buildQueryableFeatures}=await import('../src/su-campaign-data.js');
  const {historicBankDistance}=await import('../src/lake-layout.js');
  const {chapters}=await import('../src/history.js');
  const {meters}=await import('../src/world.js');
  const dist=([x,z],[a,b])=>Math.hypot(x-a,z-b);
  for(const n of suConstructionNpcs) assert.ok(historicBankDistance(...n.pos)>0,n.id);
  for(const [i,n] of suFolkInterviews.entries())for(const other of suFolkInterviews.slice(i+1))
    assert.ok(dist(n.pos,other.pos)>meters(500));
  for(const spot of suSurveyPoints)assert.ok(historicBankDistance(...spot.pos)<0);
  assert.ok(dist(...suSurveyPoints.map(s=>s.pos))>meters(1500));
  for(const [worldStage,post] of Object.entries(suPosts)) {
    const data=buildQueryableFeatures({worldStage,chapters});
    assert.deepEqual(data.find(p=>p.id==='causeway').pos,post.pos);
  }
  assert.ok(dist(suPosts.W1.pos,suPosts.W2.pos)>meters(500));
  assert.ok(dist(suPosts.W2.pos,suPosts.W3.pos)>meters(500));
});

test('水墨小景各合为单个网格，远离后全部停止绘制',async()=>{
  const {createLakeStops,plumCourt}=await import('../src/lake-stops.js');
  const {historicBankDistance}=await import('../src/lake-layout.js');
  const {meters}=await import('../src/world.js');
  const {suPosts}=await import('../src/su-campaign-data.js');
  const {Vector3}=await import('three');
  const {removeTree}=await import('../src/scenery.js');
  const residents=new Map([...suConstructionNpcs,{id:'plum',pos:plumCourt}]
    .map(n=>[n.id,{feet:new Vector3(n.pos[0],.01,n.pos[1])}]));
  const suAnchors=Object.fromEntries(Object.entries(suPosts).map(([k,v])=>[k,{x:v.pos[0],z:v.pos[1]}]));
  const stops=createLakeStops({residents,songCast:suConstructionNpcs,suAnchors,floor:()=>.01,structures:{addBody(){}}});
  const court=stops.root.getObjectByName('湖畔 · plum');
  court.updateMatrixWorld(true);
  const vertices=court.geometry.attributes.position;
  const point=new Vector3();
  for(let i=0;i<vertices.count;i++){
    point.fromBufferAttribute(vertices,i).applyMatrix4(court.matrixWorld);
    assert.ok(historicBankDistance(point.x,point.z)>meters(7),'孤山亭院应与水面之间留出岸地');
  }
  for(const m of stops.root.children){
    assert.ok(m.isMesh && m.geometry.index.count/3<8000 && !m.children.length);
    assert.ok(m.geometry.attributes.position.array.every(Number.isFinite));
  }
  stops.update(residents.get('FOLK-WELL').feet,'W1');
  assert.equal(stops.root.children.filter(m=>m.visible).length,1);
  stops.update(new Vector3(0,20,0),'W1');
  assert.ok(stops.root.children.every(m=>!m.visible));
  removeTree(stops.root);
});
