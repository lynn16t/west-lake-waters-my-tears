// Offline browser acceptance on the local development scene, without changing saved progress.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createServer } from 'vite';
import { setTimeout as delay } from 'node:timers/promises';
import { metersPerUnit } from '../src/world.js';
const out='scripts/blender/previews/';
fs.mkdirSync(out,{recursive:true});
fs.mkdirSync('.qa',{recursive:true});
const server=await createServer({server:{host:'127.0.0.1',port:5177,hmr:false},logLevel:'error'});
await server.listen();
const origin='http://127.0.0.1:'+server.httpServer.address().port;
const profile=fs.mkdtempSync(path.resolve('.qa/flora-chrome-'));
const chrome=spawn(process.env.CHROME_PATH??'C:/Program Files/Google/Chrome/Application/chrome.exe',[
 '--headless=new','--disable-background-networking','--no-first-run','--no-default-browser-check',
 '--disable-extensions','--remote-debugging-port=0','--user-data-dir='+profile,'--window-size=1440,900','about:blank'
],{windowsHide:true,stdio:['ignore','ignore','pipe']});
let diagnostics='';
chrome.stderr.on('data',data=>{diagnostics=(diagnostics+data).slice(-1800)});
chrome.on('error',error=>{diagnostics=error.message});
const failures=[],outside=new Set(),requests=new Set(),shots={};
let socket,craneRequests=0;
try {
  for(let i=0;i<100&&!fs.existsSync(profile+'/DevToolsActivePort')&&chrome.exitCode===null;i++) await delay(220);
  if(!fs.existsSync(profile+'/DevToolsActivePort')) throw Error('Chrome did not start. '+diagnostics);
  const port=fs.readFileSync(profile+'/DevToolsActivePort','utf8').split(/\s/)[0];
  const tabs=await fetch('http://127.0.0.1:'+port+'/json/list').then(r=>r.json());
  socket=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{socket.onopen=resolve;socket.onerror=reject;});
  let n=0;
  const queue=new Map();
  socket.onclose=()=>{
    for(const finish of queue.values()) finish(Promise.reject(Error('Chrome disconnected. '+diagnostics)));
    queue.clear();
  };
  console.log('browser connected',origin);
  socket.onmessage=({data})=>{
    const {id,result,error,method,params:p}=JSON.parse(data);
    if (id) {queue.get(id)?.(error?Promise.reject(Error(error.message)):result);queue.delete(id);return;}
    if (method==='Fetch.requestPaused') {
      const local=new URL(p.request.url).origin===origin;
      if (!local) outside.add(p.request.url);
      const params={requestId:p.requestId};
      if (!local) params.errorReason='BlockedByClient';
      socket.send(JSON.stringify({id:++n,method:local?'Fetch.continueRequest':'Fetch.failRequest',params}));
      return;
    }
    if (method==='Network.webSocketCreated' && new URL(p.url).host!==new URL(origin).host) outside.add(p.url);
    if (method==='Inspector.targetCrashed') { console.error('Renderer crashed',diagnostics); chrome.kill(); }
    if (method==='Network.requestWillBeSent') {
      const u=p.request.url;
      if (u.endsWith('/crane_release.glb')) craneRequests++;
      if (/^https?:/.test(u)) {
        if(new URL(u).origin!==origin) outside.add(u);
        else requests.add(new URL(u).pathname);
      }
    }
    let issue;
    if (method==='Runtime.exceptionThrown') issue=p.exceptionDetails.exception?.description??p.exceptionDetails.text;
    if (method==='Runtime.consoleAPICalled'&&['error','warning'].includes(p.type)) {
      const msg=p.args.map(a=>a.description??a.value).join(' ');
      if (p.type==='error'||/GL_INVALID|GLB|加载失败|保留程序化|WebGL:/.test(msg)) issue=msg;
    }
    if(method==='Log.entryAdded'&&(p.entry.level==='error'||/GL_INVALID|WebGL: .*error|CONTEXT_LOST/i.test(p.entry.text))) issue=p.entry.text+' '+p.entry.url;
    if(issue&&failures.length<20){ failures.push(issue); console.error(issue.slice(0,1400)); }
  };
  const send=(method,params={})=>new Promise((resolve,reject)=>{
    if(socket.readyState!==WebSocket.OPEN) return reject(Error('Chrome disconnected. '+diagnostics));
    const id=++n;
    const timer=setTimeout(()=>{queue.delete(id);reject(Error(method+' timed out. '+diagnostics));},90000);
    queue.set(id,value=>{clearTimeout(timer);resolve(value)});
    socket.send(JSON.stringify({id,method,params}));
  });
  const js=async expression=>{
    const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
    if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);
    return r.result.value;
  };
  for(const domain of ['Network','Log','Runtime','Page','Inspector'])await send(domain+'.enable');
  await send('Fetch.enable',{patterns:[{urlPattern:'http://*'},{urlPattern:'https://*'}]});
  await send('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
  await send('Page.navigate',{url:origin+'/?style=realistic&perf=1#today'});
  for(let i=0;i<115;i++) {await delay(600); if(await js('!!window.__westLakeScene?.world && !window.__westLakeScene.loading'))break;}
  console.log('startup',await js('window.__westLakeScene?.chapter?.id||document.body.innerText.slice(0,120)'));
  await js(`window.s=window.__westLakeScene;window.unit=${metersPerUnit};
    if (!${process.argv.includes('quest') || process.argv.includes('panorama')}) {const style=document.createElement('style'); style.textContent='body * {visibility:hidden!important} #scene canvas {visibility:visible!important;position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important}';document.head.append(style);}
    window.view=(v,mode)=>{s.stopTravel();s.setStyleMode(mode,true);const [x,y,z,tx,ty,tz]=v;
      s.camera.position.set(x,y/unit,z);s.pointCamera({x:tx,y:ty/unit,z:tz});s.updateView();s.reportNavigation()};
    window.stats=()=>{let seen={},reedBladeVertices=0;
      s.stage.traverseVisible(o=>{
        const name=o.userData.specimen;
        if (!name||o.count===0) return;
        seen[name]=(seen[name]||0)+(o.count??1);
        if(name.startsWith('reed_')) {
          const attr=o.children[0].geometry.attributes.plantDetail;
          for(let i=0;i<attr.count;i++) if(attr.getY(i)>.5) reedBladeVertices++;
        }
      });
      const gl=s.renderer.getContext(),ext=gl.getExtension('WEBGL_debug_renderer_info');
      return {perf:document.querySelector('[data-perf]')?.dataset.perf,seen,reedBladeVertices,gl:gl.getError(),lost:gl.isContextLost(),mode:s.getStyleMode(),gpu:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):'unknown',cam:s.camera.position.toArray(),pixelRatio:s.renderer.getPixelRatio(),reflection:s.water.uniforms.reflectionReady.value}};
    void 0`);
  async function shot(key,cam,mode='realistic') {
    await js('view('+JSON.stringify(cam)+','+JSON.stringify(mode)+')');
    await delay(key==='lake'?5400:2350);
    const report=await js(`new Promise(resolve=>{let i=0,begin=performance.now();function tick(){if(++i===18)resolve({...stats(),fps:Math.round(180000/(performance.now()-begin))/10});else requestAnimationFrame(tick)};requestAnimationFrame(tick)})`);
    shots[key]=report;
    console.log(key,report.mode,report.perf,'gl',report.gl,Object.keys(report.seen).length,'models');
    if (report.mode!==mode||report.lost) failures.push(key+' invalid style or lost context');
    if (['lake','shore','willow','bridge'].includes(key) && !report.reflection) failures.push(key+' reflection unavailable');
    const expected={willow:'ezShoreWillow','willow-ink':'ezShoreWillow',bamboo:'ezBamboo',
      grove:'ezCamphor',redwood:'ezMetasequoia',maple:'ezMaple',pine:'ezPine',reed:'reed'}[key];
    if (expected && !Object.keys(report.seen).some(n=>n.startsWith(expected+'_v'))) failures.push(key+' missing '+expected);
    if (key==='reed' && !report.reedBladeVertices) failures.push('Missing reed blades');
    const r=await send('Page.captureScreenshot',{format:'jpeg',quality:95});
    fs.writeFileSync(out+'scene-'+key+'.jpg',Buffer.from(r.data,'base64'));
  }
  const lake=[-5.6,118,-12.4,-12.6,5,-22.4];
  const willow=[-29.91,2.1,-20.18,-30.035,4.8,-20.66];
  async function bridgeView() {
    for(let i=0;i<60;i++) {
      const camera=await js(`(()=>{
        const b=s.stage.getObjectByName('bridge_duan');
        if (!b) return null;
        b.updateWorldMatrix(true,false);
        const m=b.matrixWorld.elements,scale=28/(unit*Math.hypot(m[8],m[10]));
        return [m[12]+scale*m[8],2.3,m[14]+scale*m[10],m[12],1.8,m[14]];
      })()`);
      if (camera) return camera;
      await delay(250);
    }
    throw Error('Bridge model did not load');
  }
  if (process.argv.includes('actors')) {
    shots.actors=await js(`(async()=>{
      const world=s.world, revision=s.loadRevision, checked=[];
      const tick=()=>new Promise(r=>requestAnimationFrame(r));
      const verify=(id,eye,yaw,pitch)=>{
        if(!s.modern || s.world!==world || s.loadRevision!==revision || s.campaignStage ||
          s.memory || s.route || s.arrival || s.buildCamera || !s.camera.position.equals(eye) ||
          s.yaw!==yaw || s.pitch!==pitch || !document.querySelector('#caption').hidden ||
          s.snow.mesh.visible || s.water.uniforms.uMoonlight.value) throw Error('Exit failed '+id);
      };
      for(const chapter of [...s.visibleChapters,...s.localCast]){
        const actor=s.residents.get(chapter.id);
        if (!chapter.site) s.locate(chapter);
        if(s.world!==world || !s.modern)throw Error('Navigation changed scene '+chapter.id);
        for(const subject of [actor,actor.support].filter(Boolean)){
          const id=subject.story?.role??chapter.id;
          const eye=s.camera.position.clone(),yaw=s.yaw,pitch=s.pitch;
          for(const finish of [false,true]){
            s.interact(false,{chapter,subject});
            if(s.memory?.resident!==actor || s.memory.side!==(subject!==actor))throw Error('Not playing '+id);
            s.updateMemory(s.memory.duration*.51);
            await tick();
            if(finish) s.updateMemory(s.memory.duration);
            else window.dispatchEvent(new KeyboardEvent('keydown',{code:'Escape'}));
            await tick();
            verify(id,eye,yaw,pitch);
          }
          checked.push(id);
        }
        if(actor.support){
          const eye=s.camera.position.clone(),yaw=s.yaw,pitch=s.pitch;
          s.playSupport();
          if(!s.memory?.side)throw Error('Support button failed '+chapter.id);
          s.updateMemory(s.memory.duration);
          verify(chapter.id,eye,yaw,pitch);
        }
      }
      return {checked,gl:s.renderer.getContext().getError(),revision};
    })()`);
    console.log('actor exits', JSON.stringify(shots.actors));
  }
  if (process.argv.includes('quest')) {
    await js(`window.clickUI=selector=>{
      const b=document.querySelector(selector);
      if(!b || b.disabled || !b.getClientRects().length || getComputedStyle(b).visibility==='hidden')
        throw Error('Unavailable '+selector+' '+document.querySelector('.task-rail').innerText);
      b.click();
    };window.reply=expected=>{
      const panel=document.querySelector('#lake-talk');
      if(!panel.open||!panel.innerText.includes(expected)) throw Error('Expected '+expected+' '+panel.innerText);
      const before=panel.querySelector('p').textContent;
      clickUI('[data-ask]');
      if(panel.querySelector('p').textContent===before)throw Error('No reply');
      clickUI('[data-finish]');
    };window.task=id=>clickUI('#campaign-task [data-campaign="'+id+'"]');
    window.mapAction=id=>clickUI('[data-gm="'+id+'"]');
    window.progressState=()=>JSON.parse(localStorage.getItem('west-lake-su-campaign-v1'));
    window.waitMs=ms=>new Promise(resolve=>setTimeout(resolve,ms));void 0`);
    const check=async(label,actions)=>{
      const result=await js(`(async()=>{${actions};await s.sceneReady;await waitMs(650);
        const state=progressState();
        return [s.chapter.id,s.campaignStage,s.state,state?.node,state?.visitedBridges?.length,state?.craneReleased,
          s.renderer.getContext().getError(),document.querySelector('#task-title').textContent];
      })()`);
      console.log(label,JSON.stringify(result));
      if(result[6])failures.push(label+' gl');
      return result;
    };
    await check('tour',`if(document.querySelector('#compare-bar').getClientRects().length)throw Error('Comparison controls on screen');
      if(document.querySelector('#campaign-task [data-campaign=tour]')){task('tour');mapAction('fly')}`);
    await check('north',`task('start')`);
    if (!await js("document.querySelector('#lake-talk').open")) throw Error('Missing briefing');
    const portrait=await send('Page.captureScreenshot',{format:'jpeg',quality:88});
    fs.writeFileSync('.qa/quest-dialog.jpg',Buffer.from(portrait.data,'base64'));
    const stopShot=async key=>{
      const detail=await js(`(()=>{const a=s.residents.get('causeway').feet;return {stage:s.campaignStage,su:a.toArray(),stops:s.stops?.root.children.filter(o=>o.visible).map(o=>[o.name,o.geometry.index.count/3]),gl:s.renderer.getContext().getError()}})()`);
      console.log(key,JSON.stringify(detail));
      if(detail.gl || !detail.stops?.length) failures.push(key+' missing stop');
      const frame=await send('Page.captureScreenshot',{format:'jpeg',quality:86});
      fs.writeFileSync('.qa/stop-'+key+'.jpg',Buffer.from(frame.data,'base64'));
    };
    await stopShot('overlook');
    await check('survey',`reply('苏轼');await waitMs(350);for(let i=0;i<2;i++){
      if(document.querySelector('#campaign-task button').dataset.campaign==='nearest')task('nearest');
      task('measure');
    }`);
    for(const [i,id] of ['WINE','WELL','FARMER','BOAT','MONK'].entries()){
      await check('visit-'+id,`
        if(${i}===0){
          task('follow');
          if(s.route?.personId!=='FOLK-WINE')throw Error('Incorrect route');
          for(let n=0;n<80 && s.route;n++)await waitMs(200);
          if(s.route)throw Error('Route stalled');
        }else{
          clickUI('#open-gamemap');clickUI('[data-result="FOLK-${id}"]');mapAction('fly');
        }
        const actor=s.residents.get('FOLK-${id}');
        if(actor.feet.distanceTo(s.camera.position)*unit>23)throw Error('Arrival missed '+actor.feet.toArray());
      `);
      await stopShot(id);
      await js(`(async()=>{task('visit');await waitMs(320);reply('${['顾掌柜','沈二娘','田阿公','陆七郎','明澈师父'][i]}');await waitMs(350)})()`);
    }
    console.log('greeting',await js("document.querySelector('#npc-call').hidden?'out of sight':document.querySelector('#npc-call').innerText"));
    if (process.argv.includes('actors')) {
      await check('crew and Song conversations',`
        const map=s.world, revision=s.loadRevision;
        for(const [id,name] of [...s.songCast.map(p=>[p.id,p.callName]),['causeway','苏轼'],['plum','林逋']]){
          if(!s.meetPerson(id))throw Error('Unreachable '+id);
          const eye=s.camera.position.clone(),yaw=s.yaw,pitch=s.pitch;
          await waitMs(550);
          s.handlers.onTalk();
          if(!document.querySelector('#lake-talk').open) throw Error('No dialogue '+id);
          reply(name);
          await waitMs(350);
          if(s.world!==map || s.loadRevision!==revision || s.campaignStage!=='W1' ||
            !s.camera.position.equals(eye) || s.yaw!==yaw || s.pitch!==pitch || s.route)
            throw Error('Conversation changed map or camera '+id);
        }
        s.playSupport();
        if(!s.memory?.side)throw Error('Missing Song worker');
        s.updateMemory(s.memory.duration);
        if(s.world!==map || s.construction!==0 || s.memory)throw Error('Worker changed campaign');
      `);
    }
    await check('gaps',`for(let i=0;i<6;i++){task('plan');mapAction('record');mapAction('close')}`);
    await check('build',`task('deliver');reply('苏轼')`);
    await stopShot('works');
    await check('bridges',`for(let i=0;i<160 && s.campaignStage!=='W3';i++)await waitMs(300);
      if(s.campaignStage!=='W3')throw Error('W3 did not unlock');`);
    console.log('Yadi',await js(`s.residents.get('causeway').feet.toArray()`));
    await check('walk',`reply('苏轼');await waitMs(400);s.toggleWalking();if(!s.walker.enabled)throw Error('Bridge landing failed');
      const start=s.camera.position.clone();s.moveKey('KeyW',true);await waitMs(550);s.moveKey('KeyW',false);
      if(!s.walker.grounded || start.distanceTo(s.camera.position)*unit<.2)throw Error('Bridge walk failed');
      s.toggleWalking();`);
    await check('stamps',`for(let i=0;i<12 && progressState().visitedBridges.length<6;i++){task('bridge');await waitMs(680)}
      if(progressState().visitedBridges.length!==6)throw Error('Missing bridge');`);
    await check('return interview',`clickUI('#open-gamemap');clickUI('[data-result="FOLK-BOAT"]');mapAction('record');
      if(!document.querySelector('#lake-talk').innerText.includes('两条船在桥下擦肩而过'))throw Error('Old interview');
      reply('陆七郎')`);
    await check('plant',`task('willow');await waitMs(680);if(!progressState().willowPlanted)task('willow');
      await waitMs(500);
      if(!s.world.willow || s.modern)throw Error('Missing Song sapling');
      window.trunk=s.world.willow.position.clone();
      window.plantEye=s.camera.position.clone();`);
    const willowShot=async name=>{
      const frame=await send('Page.captureScreenshot',{format:'jpeg',quality:94});
      fs.writeFileSync('.qa/willow-'+name+'.jpg',Buffer.from(frame.data,'base64'));
    };
    await willowShot('song');
    const dissolve=await js(`(async()=>{
      const overlay=document.querySelector('#awakening-overlay');
      const start=performance.now();
      while(overlay.open && overlay.dataset.phase!=='return' && performance.now()-start<45000)await waitMs(50);
      if(!s.camera.position.equals(plantEye))throw Error('Camera jumped across the dissolve');
      return performance.now()-start;
    })()`);
    console.log('Song frame to modern dissolve (ms)',dissolve);
    await js(`(async()=>{
      const overlay=document.querySelector('#awakening-overlay');
      for(let i=0;i<120 && overlay.dataset.phase!=='today';i++)await waitMs(100);
      if(!overlay.open || !overlay.innerText.includes('当年亲手种下的春色'))throw Error('Missing willow line');
      await waitMs(1800);
    })()`);
    await willowShot('today');
    await check('modern',`for(let i=0;i<180 && document.querySelector('#awakening-overlay').open;i++)await waitMs(250);
      if(!progressState().awakened || !s.modern || !s.world.willow ||
        s.world.willow.position.x!==trunk.x || s.world.willow.position.z!==trunk.z)throw Error('Willow did not return at the same site');`);
    await check('crane',`task('crane');mapAction('crane');
      if(s.crane.root.visible || progressState().craneReleased)throw Error('Premature crane');
      reply('林逋');if(!s.crane.root.visible)throw Error('No crane');await waitMs(1600)`);
    if(!await js('progressState().craneReleased && s.modern'))throw Error('Optional crane visit lost the modern campaign');
  }
  if (process.argv.includes('quest') || process.argv.includes('panorama')) {
    const key=process.argv.includes('quest')?'quest':'panorama';
    shots[key]=await js(`(async()=>{
      view(${JSON.stringify(lake)},'realistic');await new Promise(resolve=>setTimeout(resolve,10500));
      const next=()=>new Promise(resolve=>requestAnimationFrame(resolve)),samples=[];
      for(let i=0;i<3;i++){const t=await next();for(let j=0;j<39;j++)await next();samples.push(40000/((await next())-t))}
      const {gl,lost,pixelRatio}=stats();
      return {samples,gl,lost,pixelRatio,...s.inkPost.lastStats};
    })()`);
    console.log('panorama',JSON.stringify(shots[key]));
    if(shots[key].lost || craneRequests!==1) failures.push('context or crane');
    const shot=await send('Page.captureScreenshot',{format:'jpeg',quality:85});
    fs.writeFileSync('.qa/'+key+'-hud.jpg',Buffer.from(shot.data,'base64'));
  }
  if (process.argv.includes('engine')) {
    for (const stage of ['today','W1','W2','W3','W4']) {
      const result=await js(`(async()=>{
        const click=selector=>document.querySelector(selector).click();
        if ('${stage}'!=='today') {
          click('#open-gamemap');
          if (document.querySelector('.gm-legend').hidden) click('[data-gm="toggle-thematic"]');
          const select=document.querySelector('[data-stage]');
          select.value='${stage}';
          select.dispatchEvent(new Event('change'));
          const preview=document.querySelector('[data-gm="preview"]');
          if (preview.disabled || preview.hidden) throw Error('Stage preview unavailable: ${stage} '+s.state);
          preview.click();
        }
        await s.sceneReady;
        click('#open-gamemap');
        click('[data-result="plum"]');
        const button=document.querySelector('[data-gm="crane"]');
        if (button.hidden) throw Error('Crane action unavailable');
        button.click();
        document.querySelector('#lake-talk [data-ask]').click();
        document.querySelector('#lake-talk [data-finish]').click();
        const crane=s.crane.root.visible && !!s.crane.root.getObjectByName('wing_left');
        const decks=s.movingDecks.filter(m=>m.visible && m.parent.visible && m.geometry.drawRange.count).length;
        s.setLookMode('idle');
        s.container.focus();
        const press=code=>window.dispatchEvent(new KeyboardEvent('keydown',{code}));
        const release=code=>window.dispatchEvent(new KeyboardEvent('keyup',{code}));
        for(let i=0;i<40&&!s.walker.enabled;i++){
          const x=-11.02+(i%5-2)*.06,z=-19.22-Math.floor(i/5)*.15;
          s.camera.position.set(x,s.floor(x,z,true)+3/unit,z);
          press('KeyV');release('KeyV');
        }
        const start=s.camera.position.clone();
        press('KeyW');
        for(let i=0;i<10;i++)s.updateCamera(1/60);
        release('KeyW');
        const moved=start.distanceTo(s.camera.position)*unit;
        const walking=s.walker.enabled,grounded=s.walker.grounded;
        press('Space');s.updateCamera(1/60);release('Space');
        let supported=0;
        s.syncDecks();
        for(const m of s.movingDecks){
          if(!m.visible || !m.parent.visible || !m.geometry.drawRange.count) continue;
          const a=m.geometry.attributes.position;
          const i=m.userData.staticEmbankment===false?Math.floor(m.geometry.drawRange.count/72)*7+3:Math.floor(a.count/2);
          const point=s.camera.position.clone().fromBufferAttribute(a,i).applyMatrix4(m.matrixWorld);
          s.walker.position.copy(point);
          if(s.walker.snapToWalkableGround(.1) && Math.abs(s.walker.position.y-point.y)*unit<.1) supported++;
        }
        const gl=s.renderer.getContext();
        return {crane,decks,supported,chapter:s.chapter.id,audit:s.sceneAudit,walking,grounded,moved,flying:!s.walker.enabled,
          overlay:!!document.querySelector('.scene-loading-overlay:not([hidden])'),gl:gl.getError(),lost:gl.isContextLost()};
      })()`);
      console.log(stage,JSON.stringify(result));
      const modern=stage==='today'||stage==='W4';
      if (!result.crane || result.supported!==result.decks || (stage==='W2'&&!result.decks) || (stage==='W3'&&!result.decks) || (stage==='W1'&&result.decks) || result.chapter!==(modern?'today':'causeway') || result.audit?.sceneBucket!==(modern?'modern_full':'song_sushi')
        || !result.audit?.drawCalls || !result.walking || !result.grounded || result.moved<.1 || !result.flying ||
        result.overlay || result.gl || result.lost) failures.push(stage+' engine integration');
      shots[stage]=result;
    }
  }
  const views={lake,ink:lake,stairs:[-11.02,5.4,-19.22,-11.02,11.5,-21.75],hall:[-7.72,4.3,-19.41,-7.82,6,-19.98],
    shore:[-30.25,1.8,-18.0,-30.22,1.25,-18.46],wood:[-10.25,14.1,-21.45,-10.49,14.6,-21.64],pier:[-10.91,2.4,-18.26,-11.02,1.1,-18.61],
    willow,'willow-ink':willow,bridge:bridgeView,bamboo:[-10.84,3.96,-19.36,-10.67,4.98,-19.48],
    fern:[-10.828,3.49,-19.508,-10.748,2.85,-19.543],pine:[-11.10,7.5,-20.69,-11.446,11.0,-20.862],
    grove:[-11.103,3.9,-19.46,-11.36,5.65,-19.85],
    redwood:[-10.46,4.5,-18.43,-10.769,11.2,-18.953],maple:[-11.24,4.1,-19.39,-11.502,7,-19.561],
    reed:[-29.275,1.16,-20.62,-29.266,.88,-20.754],pavilion:[-11.02,7.4,-21.416,-11.02,8.2,-21.75]};
  for(const [k,v] of Object.entries(views)) if (process.argv.length===2||process.argv.includes(k)) {
    await shot(k,typeof v==='function'?await v():v,k==='ink'||k.endsWith('-ink')?'ink':'realistic');
  }
  if (!Object.keys(shots).length) throw Error('No matching camera');
  if (!shots.actors && !shots.quest && !shots.panorama && !process.argv.includes('engine')) fs.writeFileSync('.qa/flora-points.json',JSON.stringify(await js(`(()=>{const result=[];s.stage.updateMatrixWorld(true);
    const wild=new Set(),garden=new Set();s.vegetation.root.traverse(o=>wild.add(o));s.world.root.traverse(o=>garden.add(o));
    s.stage.traverse(o=>{
    if(o.name.startsWith('garden_')||o.name.startsWith('pavilion_')||o.name.startsWith('hall_'))result.push([o.name,...o.matrixWorld.elements.slice(12,15)]);
    if(!o.isInstancedMesh||!o.userData.plantKind)return;
    const m=o.matrixWorld.clone();
    for(let i=0;i<o.count;i++){
      o.getMatrixAt(i,m);m.premultiply(o.matrixWorld);
      const [x,y,z]=m.elements.slice(12,15);
      if((Math.abs(x+11)<6&&Math.abs(z+21)<5)||(Math.abs(x+30)<2&&Math.abs(z+18)<3))
        result.push([o.userData.specimenForm??o.userData.plantKind,x,y,z,m.elements[5],wild.has(o)?'wild':garden.has(o)?'garden':'other',o.id,Math.hypot(m.elements[0],m.elements[2]),(y-s.terrainHeight(x,z))*unit]);
    }
  });return result})()`)));
  if (process.argv.includes('engine') && craneRequests!==1) failures.push('crane requests '+craneRequests);
  const results={craneRequests,size:[1440,900],shots,failures,external:[...outside],models:[...requests].filter(p=>p.endsWith('.glb')),sprays:[...requests].filter(p=>p.includes('sprays/'))};
  console.log('errors',failures.length,'external',outside.size,'glb',results.models.length,'sprays',results.sprays.length);
  fs.writeFileSync(shots.actors?'.qa/actors-results.json':shots.panorama?'.qa/panorama-results.json':shots.quest?'.qa/quest-results.json':process.argv.includes('engine')?'.qa/engine-results.json':'.qa/flora-results.json',JSON.stringify(results,null,2));
  if(failures.length||outside.size||Object.values(shots).some(x=>x.gl))process.exitCode=1;
  socket.send(JSON.stringify({id:++n,method:'Browser.close'}));
} finally {
  socket?.close();await server.close();await delay(1100);if(chrome.exitCode===null) chrome.kill();
  if (path.dirname(profile)===path.resolve('.qa')&&path.basename(profile).startsWith('flora-chrome-')) {
    fs.rmSync(profile,{recursive:true,force:true,maxRetries:5,retryDelay:800});
  }
}
