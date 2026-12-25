import { createGuide, createConversation, eastPo, recluse, songOpening } from './lake-story.js';
import { createInkCover } from './ink-cover.js';
import { plantedSite, willowMontage } from './willow-memory.js';
import './style.css';
import './hud.css';
import { createJournal } from './journal.js';
import { createEncounterScheduler, createShelterTracking, DEMO_SEEDS } from './encounter-scheduler.js';
import { willowLocation } from './shelters.js';
import { createSoundscape } from './audio.js';
import { createGameMap, drawMapMarker, getMapRoadNetwork, MAP_BOUNDS } from './game-map.js';
import { chapters, fabricNotes, geography, landmarksAt, portraitNotes, spatialSources, supportStories } from './history.js';
import { historicShore } from './lake-layout.js';
import { modernPaths, modernWater } from './modern-survey.js';
import { baochuSite,towerSite, modernSites, visibleSitesAt } from './modern-sites.js';
import { scenicGuests, scenicGuestsBySite, scenicStories } from './scenic-stories.js';
import { LakeScene } from './scene.js';
import { distanceTo, headingTo, meters, metersPerUnit, pathPrefix, wrapHeading } from './world.js';
import {
  awakenToModern, checkBridgeGap, collectFolkInterview, completeConstructionAndWillow,
  createInitialCampaignState, deliverEngineeringPlan, finishConstruction, loadCampaignState,
  measureDepthSpot, recordCampaignFeature, saveCampaignState, visitBridge,
} from './su-campaign.js';
import {
  historicYadi as bridgePos, suFengField, suSixBridges, suSurveyPoints, suFolkInterviews,
} from './su-campaign-data.js';

const icons = {
  tools: '<path d="M3 6h4m4 0h10M3 12h10m4 0h4M3 18h5m4 0h9"/><circle cx="9" cy="6" r="2"/><circle cx="15" cy="12" r="2"/><circle cx="10" cy="18" r="2"/>',
  album: '<path d="M5 3h15v18H5zM9 3v18M3 7h4M3 12h4M3 17h4M12 7h5m-5 3h5"/>',
  sound: '<path d="M4 9v6h4l5 4V5L8 9H4Zm12 0a4 4 0 0 1 0 6m2-8a7 7 0 0 1 0 10"/>',
  silent: '<path d="M4 9v6h4l5 4V5L8 9H4Zm12 1 4 4m0-4-4 4"/>',
  book: '<path d="M12 7c-3-2-6-2-9-1v12c3-1 6-1 9 1 3-2 6-2 9-1V6c-3-1-6-1-9 1Zm0 0v12"/>',
  guide: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.6 2.6 0 1 1 3.4 2.5c-.6.3-.9.8-.9 1.5m0 3h.01"/>',
  pin: '<path d="M19 10c0 5-7 10-7 10S5 15 5 10a7 7 0 1 1 14 0Z"/><circle cx="12" cy="10" r="2"/>',
  eye: '<path d="M2 12s3.5-5.5 10-5.5S22 12 22 12s-3.5 5.5-10 5.5S2 12 2 12Z"/><circle cx="12" cy="12" r="2.5"/>',
  reset: '<path d="M4 11a8 8 0 1 1 2 7M4 5v6h6"/>',
  full: '<path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  prev: '<path d="m14.5 5-7 7 7 7"/>',
  next: '<path d="m9.5 5 7 7-7 7"/>',
  play: '<path d="m9 5 11 7-11 7Z"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5"/>',
  compass: '<path d="m12 3 6 15-6-3-6 3 6-15Z"/>',
  up: '<path d="m6 15 6-6 6 6"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  locate: '<circle cx="12" cy="12" r="6"/><path d="M12 2v5m0 10v5M2 12h5m10 0h5"/>',
};
const icon = name => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${icons[name]}</svg>`;
const app = document.querySelector('#app');
const defaultChapter = 'today';
const chapterIndex = id => chapters.findIndex(chapter => chapter.id === id);
const hashId = () => location.hash.slice(1);
let selected = Math.max(0, chapterIndex(chapterIndex(hashId()) >= 0 ? hashId() : defaultChapter));
const startIndex = selected;
let campaignState = loadCampaignState();
let toured=false;
let noticeTimer;
let switchingStage = false;
let scene;
let gameMap;
let episode = null;
let navigation;
let backdrop;
let silenceGazeUntil = 0;
let guideMode=chapters[startIndex].id==='today'?'sights':'people';
let scenicPlayback=null;
const natural = createEncounterScheduler();
let scheduler = natural;
let tracking = createShelterTracking();
let exploration = null;
let demo = null;
window.addEventListener('pagehide', natural.save);
const searchParams = new URLSearchParams(location.search);
const requestedStyle = searchParams.get('style');
let styleMode = requestedStyle === 'realistic' ? 'realistic' : 'ink';
const layoutMode = searchParams.get('layout') === 'page' ? 'page' : 'stage';
document.documentElement.dataset.layout = layoutMode;
const skipCover = searchParams.has('nocover') || searchParams.has('cam') || searchParams.has('perf');
const visited = new Set();

app.innerHTML = `
  <header class="masthead">
    <div class="masthead-inner">
      <a class="identity" href="./" aria-label="西湖留影，回到今景">
        <span class="seal" aria-hidden="true">西湖<br>留影</span>
        <span><strong>西湖留影</strong><small>WEST LAKE THROUGH TIME</small></span>
      </a>
      <nav aria-label="导览工具">
        <button class="plain-button" id="page-sources" type="button">${icon('book')}<span>湖山史料</span></button>
        <button class="plain-button" id="page-guide" type="button">${icon('guide')}<span>游览指引</span></button>
      </nav>
    </div>
  </header>
  <main class="page">
    <div class="page-heading">
      <h1>一卷湖山，千年相逢</h1>
      <p>循十景看今天的湖山，沿人物足迹听旧事。</p>
    </div>
    <section class="theater" data-look="idle" data-minimap="true" aria-label="西湖第一人称三维场景">
      <div class="scene" id="scene" tabindex="0" aria-label="西湖游览场景"></div>
      <button id="quest-beacon" class="world-mark" type="button" hidden><span class="world-seal" aria-hidden="true"></span><span></span></button>
      <button id="npc-call" class="world-mark" type="button" hidden><span class="world-seal" aria-hidden="true"></span><span></span></button>
      <dialog id="lake-talk" aria-labelledby="talk-person">
        <small></small><div data-question hidden></div><strong id="talk-person"></strong><p aria-live="polite"></p>
        <button type="button" data-ask></button><button type="button" data-finish></button>
        <button type="button" data-later>稍后再谈</button>
      </dialog>
      <div id="travel-notice" role="status" hidden></div>
      <div class="lens" aria-hidden="true"></div>
      <dialog id="folk-dialog" aria-labelledby="folk-title">
        <header>
          <h2 id="folk-title">问水于民 · 湖畔访谈录</h2>
          <button type="button" data-folk-close>合卷</button>
        </header>
        <div id="folk-missing"></div>
        <div id="folk-pages"></div>
        <button type="button" id="folk-report">回报苏轼 · 呈交勘察图</button>
      </dialog>
      <dialog id="song-intro-cg" aria-label="进入北宋序幕">
        <div class="song-intro-inner">
          <p class="song-intro-quote">杭州之有西湖，如人之有眉目，盖不可废也。</p>
          <p class="song-intro-source">——苏轼《杭州乞度牒开西湖状》</p>
        </div>
        <button type="button" data-cg-skip>跳过</button>
      </dialog>
      <dialog id="awakening-overlay" aria-label="梦醒今景">
        <canvas aria-hidden="true"></canvas>
        <small></small>
        <p>当年亲手种下的春色，<wbr>今日仍在湖边。</p>
        <button type="button">跳过</button>
      </dialog>
      <aside class="task-rail" aria-label="任务与临时事件" hidden>
        <section class="task-line">
          <div class="task-heading"><span id="task-kind">主线任务</span><i></i><small id="task-distance"></small></div>
          <div id="campaign-task">
            <strong id="task-title"></strong>
            <p id="task-goal"></p>
            <button type="button" hidden></button>
            <button type="button" hidden></button>
            <small id="task-message" role="status"></small>
          </div>
          <button type="button" id="play" hidden><span></span></button>
          <div class="route-status" id="route-status" hidden><span class="route-arrow">${icon('compass')}</span><span><strong></strong><small></small></span><button type="button" id="cancel-route" aria-label="停止导航">${icon('close')}</button></div>
        </section>
        <section class="event-line">
          <div class="task-heading"><span>临时事件</span><i></i></div>
          <button id="rain-task" type="button" hidden aria-pressed="false">
            <strong>寻一处屋檐避雨</strong>
            <span></span>
          </button>
          <div id="history-cue" hidden>✦ 历史线索 · 孤山寺遇雨</div>
          <button type="button" id="local-story" hidden></button>
          <aside class="scenic-memory" id="scenic-memory" aria-label="景点故事" hidden><strong></strong><span></span><button type="button" hidden></button></aside>
          <div class="nearby" id="nearby" hidden></div>
          <button type="button" id="support-play" class="view-button" hidden>${icon('book')}<span></span></button>
        </section>
      </aside>
      <div id="weather-caption" role="status" hidden></div>
      <div id="shelter-mark" hidden></div>
      <button id="end-demo" type="button" hidden>结束演示 · 返回游览</button>
      <div class="journal-launch hud-strip">
        <span id="visit-stamp" role="status" hidden></span>
        <button id="sources" type="button" aria-haspopup="dialog">${icon('book')}历史考据</button>
        <button id="collection" type="button" aria-haspopup="dialog">${icon('album')}收集目录</button>
      </div>
      <div class="world-markers" aria-label="视野内的导览标记">${[...modernSites,...chapters].map(entry=>`<button class="world-mark" type="button" data-destination="${entry.id}" data-kind="${entry.name?'sight':'person'}" aria-label="前往${entry.name??entry.person}" hidden><span class="world-seal" aria-hidden="true"></span><span>${entry.name??entry.person}</span></button>`).join('')}</div>
      <div class="actor-labels" aria-label="附近人物">${scenicGuests.map(guest=>`<button class="actor-label world-mark" type="button" data-actor="${guest.id}" aria-label="观看${guest.person} · ${guest.title}" hidden><span class="world-seal" aria-hidden="true"></span><span>${guest.era?`<small>${guest.era}</small>`:''}${guest.person}</span></button>`).join('')}</div>
      <div class="reticle" aria-hidden="true"></div>
      <div class="aim-hint" id="aim-hint" hidden><strong></strong></div>
      <button class="target" id="target" type="button" hidden><span class="target-icon">${icon('eye')}</span><span class="target-name"></span></button>
      <button class="target target-support" id="support-target" type="button" hidden><span class="target-icon">${icon('book')}</span><span class="target-name"></span></button>
      <div class="developer">
        <button class="hud-strip" type="button" id="dev-toggle" aria-expanded="false" aria-controls="dev-panel">${icon('tools')}开发者菜单</button>
        <div id="dev-panel" hidden>
          <div class="dev-heading"><span id="witness-mode"></span><button type="button" id="guide">${icon('guide')}操作指引</button></div>
          <div id="position-tag">${icon('pin')}<span></span></div>
          <div class="flight-hud">
            <button id="flight" type="button" class="view-button">${icon('compass')}<span>接管鼠标</span></button>
          </div>
          <div class="dev-pads">
            <div class="motion-pad" aria-label="移动控制">
              <button type="button" class="square" data-move="ArrowUp" aria-label="向前">${icon('up')}</button>
              <button type="button" class="square" data-move="ArrowLeft" aria-label="向左">${icon('prev')}</button>
              <button type="button" class="square" data-move="ArrowDown" aria-label="向后">${icon('down')}</button>
              <button type="button" class="square" data-move="ArrowRight" aria-label="向右">${icon('next')}</button>
            </div>
            <div class="look-pad" aria-label="升降和转向">
              <button type="button" class="square" id="walk-toggle" aria-pressed="false">步行</button>
              <button type="button" class="square" data-move="Space" aria-label="上升">升</button>
              <button type="button" class="square" data-move="KeyC" aria-label="下降">降</button>
              <button type="button" class="square" data-move="KeyQ" aria-label="向左转头">左转</button>
              <button type="button" class="square" data-move="KeyE" aria-label="向右转头">右转</button>
              <button type="button" class="square" data-move="ShiftLeft">疾跑</button>
              <button type="button" class="square" data-move="PageUp" aria-label="抬头">抬头</button>
              <button type="button" class="square" data-move="PageDown" aria-label="低头">低头</button>
            </div>
          </div>
          <div class="screen-controls">
            <button type="button" id="locate" class="view-button" title="定位人物">${icon('locate')}<span>定位人物</span></button>
            <button type="button" id="overview" class="view-button" title="高空总览">${icon('layers')}<span>高空总览</span></button>
            <button type="button" id="present" class="view-button" title="原地回到今景" aria-label="原地回到今景" hidden>${icon('reset')}回到今景</button>
            <button type="button" id="fullscreen" class="view-button" title="全屏" aria-label="全屏" aria-pressed="false">${icon('full')}<span>全屏</span></button>
          </div>
          <div class="style-modes" role="group" aria-label="画面画风">
            <button type="button" data-style="ink" aria-pressed="true" title="水墨烟岚画风">水墨烟岚</button>
            <button type="button" data-style="realistic" aria-pressed="false" title="实景 3D 画风">实景 3D</button>
          </div>
          <div class="sound-controls" role="group" aria-label="声景音量">
            <button id="sound-toggle" type="button" aria-label="声景" aria-pressed="true">${icon('sound')}<span>声景</span></button>
            <input id="sound-volume" type="range" min="0" max="100" aria-label="声景音量">
          </div>
          <section class="campaign-controls" aria-label="课程演示直达档">
            <strong>课程演示直达档</strong>
            <small id="campaign-status"></small>
            <div>
              <button type="button" data-campaign="new">新开主线</button>
              <button type="button" data-campaign="continue">继续主线</button>
              <button type="button" data-campaign="reset">重置进度</button>
              <button type="button" data-campaign="preset-W1">北岸受命 W1</button>
              <button type="button" data-campaign="preset-preplan">交图前 W1</button>
              <button type="button" data-campaign="preset-W3">堤成验收 W3</button>
              <button type="button" data-campaign="preset-W4">梦醒今景 W4</button>
            </div>
          </section>
          <section class="campaign-controls" aria-label="天气与支线测试">
            <strong>天气与支线测试</strong>
            <small>演示模式 · 不计入自然遇见次数，也不受已触发锁定限制</small>
            <div>
              <button type="button" data-demo="song">北宋途中下雨</button>
              <button type="button" data-demo="rain">孤山遇雨 · 仅雨种子</button>
              <button type="button" data-demo="bai">孤山遇雨 · 白居易种子</button>
              <button type="button" data-demo="friend">W4 晨雾折返 · 故人</button>
              <button type="button" id="clear-encounters">重置自然偶遇记录</button>
            </div>
            <label><input id="event-subtitles" type="checkbox" checked> 环境声字幕</label>
          </section>
          <label class="dev-check"><input type="checkbox" id="all-pages">全解锁图鉴</label>
        </div>
      </div>
      <div id="encounter" class="encounter"><p id="caption" role="status" hidden></p></div>
      <aside class="map-panel" id="map-panel" aria-label="湖山小地图">
        <div class="map-heading"><button id="map" class="map-button" type="button" aria-expanded="true" aria-controls="map-body">${icon('layers')}<span>小地图</span></button><button id="open-gamemap" class="map-expand-btn" type="button" title="西湖全图">全图</button></div>
        <div id="map-body">
        <div class="map-board">
          <canvas id="lake-map" width="392" height="340" aria-label="含游览者朝向与人物位置的小地图">西湖地标示意图</canvas>
        </div>
        <p class="map-key"><span><b></b>人物</span><span><b></b>景点</span><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OSM</a></p>
        </div>
      </aside>
      <dialog id="notes" aria-labelledby="dialog-title">
        <div class="dialog-bar"><h2 id="dialog-title"></h2><button class="square" id="close" type="button" aria-label="关闭">${icon('close')}</button></div>
        <div class="dialog-body" id="dialog-body"></div>
      </dialog>
      <div class="ink-transition" aria-hidden="true"></div>
      <p id="fallback" class="fallback" hidden>当前设备无法绘制 3D，仍可翻阅右下角的书册。</p>
    </section>
    <section class="timeline" aria-label="西湖历史时间轴">
      <div class="timeline-heading">
        <h2><span aria-hidden="true"></span>湖上千年</h2>
        <p>可沿湖前往，也可用「定位人物」直接取景</p>
        <div class="chapter-control">
          <button id="prev" class="square" type="button" aria-label="上一章" title="上一章">${icon('prev')}</button>
          <span id="chapter-count"></span>
          <button id="next" class="square" type="button" aria-label="下一章" title="下一章">${icon('next')}</button>
        </div>
      </div>
      <div class="timeline-scroll"><ol class="timeline-track">${chapters.map((chapter, index) => `
        <li><button class="timeline-item" type="button" data-index="${index}" aria-label="${chapter.era} ${chapter.date} ${chapter.title} ${chapter.person}">
          <span class="date">${chapter.date}</span><i></i><span class="event">${chapter.title}</span><span class="era">${chapter.era}</span>
        </button></li>`).join('')}</ol></div>
    </section>
    <footer class="site-footer"><span>杭州西湖 · 历史场景原型</span><button class="plain-button" id="terms" type="button">查看场景考据</button></footer>
  </main>

`;

const choose = selector => document.querySelector(selector);
const audio = createSoundscape({ defaultMuted: true });
const soundToggle = choose('#sound-toggle');
const soundVolume = choose('#sound-volume');
Object.defineProperty(window, '__westLakeAudioDebug', { value: audio.debug });

function renderSoundControls() {
  const { muted, volume } = audio.preferences();
  soundToggle.setAttribute('aria-pressed', String(!muted));
  soundToggle.innerHTML = `${icon(muted ? 'silent' : 'sound')}<span>声景</span>`;
  soundToggle.title = !audio.supported ? '当前浏览器无法播放声景' : muted ? '开启声景' : '静音';
  soundVolume.value = String(Math.round(volume * 100));
  soundVolume.setAttribute('aria-valuetext', `${soundVolume.value}%`);
}
renderSoundControls();
soundToggle.disabled = soundVolume.disabled = !audio.supported;
soundToggle.addEventListener('click', () => {
  audio.setPreferences({ muted: !audio.preferences().muted });
  renderSoundControls();
});
soundVolume.addEventListener('input', () => {
  const volume = Number(soundVolume.value) / 100;
  audio.setPreferences({ volume, ...(volume > 0 && { muted: false }) });
  renderSoundControls();
});
for (const gesture of ['pointerdown', 'pointerup', 'click', 'keydown']) {
  document.addEventListener(gesture, event => {
    if (event.isTrusted && navigator.userActivation?.isActive !== false) audio.unlock();
  }, { capture: true, passive: true });
}
const theater = choose('.theater');
const target = choose('#target');
const sideTarget = choose('#support-target');
const sidePlay = choose('#support-play');
const caption = choose('#caption');
const play = choose('#play');
const chapterButtons = Array.from(document.querySelectorAll('.timeline-item'));
const dialog = choose('#notes');
const folkDialog = choose('#folk-dialog');
const songIntroCg = choose('#song-intro-cg');
const awakening = choose('#awakening-overlay');
const taskButtons = choose('#campaign-task').querySelectorAll('button');
const talkPanel=choose('#lake-talk');
const campaignModalOpen = () => folkDialog.open || awakening.open || talkPanel.open || songIntroCg.open;
const speak=createConversation(talkPanel,releaseForPanel,resumeFlight);
talkPanel.querySelector('[data-later]').onclick=()=>talkPanel.close();
const guide=createGuide(choose('#quest-beacon'),choose('#npc-call'),talkTo);
let objective=null;
choose('#quest-beacon').onclick=()=>scene?.handlers.onTask();
const actorName = target.querySelector('.target-name');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const worldMarkers = new Map(Array.from(document.querySelectorAll('.world-mark[data-destination]'),button=>[button.dataset.destination,button]));
let visibleMarkers=[];
const actorLabels=new Map(Array.from(document.querySelectorAll('.actor-label'),label=>[label.dataset.actor,label]));
let visibleActors=[];
const nearby = choose('#nearby');
const routeStatus = choose('#route-status');
const present = chapters.at(-1);
const mainStory = chapters.find(chapter => chapter.id === 'causeway');
const journal = createJournal({
  getNotes: () => scheduler.notes,
  dialog, icon, chapters, fabricNotes, spatialSources, supportStories, portraitNotes,
  modernSites, scenicStories, scenicGuestsBySite,
  go(id, isSite) {
    if (!scene) return;
    if (isSite) {
      selectGuide('sights');
      scene.goToSite(id);
      scene.resumeRoute();
      scene.container.focus({preventScroll:true});
    } else travel(chapterIndex(id));
  },
});
const mapScale=3.62;
const mapOriginX=215;
const mapOriginY=178;
const mapX = x => mapOriginX + x * mapScale;
const mapY = z => mapOriginY + z * mapScale;
let mapPins=[];
let minimapBase=null;
let minimapBaseKey='';
const minimapPeaks = [
  ['宝石山', 3.5, -45.0],
  ['葛岭', -7.2, -44.2],
  ['夕照山', 6.8, 31.6],
  ['南屏山', 5.2, 41.2],
  ['吴山', 37.5, 22.8],
];

function renderChapter() {
  const chapter = episode || (!scene && !choose('#fallback').hidden ? chapters[selected] : null);
  const current = scene?.chapter ?? present;
  theater.dataset.chapter = current.id;
  theater.dataset.weather = current.theme;
  theater.dataset.mode = episode ? 'episode' : 'roam';
  renderMovement(current);
  choose('#present').hidden = !episode || episode === present;
  choose('#chapter-count').textContent = `${String(selected + 1).padStart(2, '0')} / ${String(chapters.length).padStart(2, '0')}`;
  choose('#prev').disabled = selected === 0;
  choose('#next').disabled = selected === chapters.length - 1;
  actorName.textContent = chapter?.person ?? '';
  target.setAttribute('aria-label', chapter ? `观看${chapter.person}展演` : '');
  const side = chapter && supportStories[chapter.id];
  sidePlay.querySelector('span').textContent = side ? `支线 · ${side.title}` : '';
  sideTarget.querySelector('.target-name').textContent = side?.role ?? '';
  sideTarget.setAttribute('aria-label',side ? `观看${side.role}支线` : '');
  chapterButtons.forEach((button, index) => {
    if (index === selected) button.setAttribute('aria-current', 'step');
    else button.removeAttribute('aria-current');
    button.dataset.seen = String(visited.has(chapters[index].id));
  });
  if (!choose('#map-body').hidden) drawMap();
}

function travel(index) {
  if (index < 0 || index >= chapters.length) return;
  if (scene?.campaignStage) return;
  selected = index;
  selectGuide(chapters[index].id==='today'?'sights':'people');
  renderChapter();
  revealSelectedChapter();
  if (scene) {
    scene.container.focus({ preventScroll: true });
    scene.goTo(chapters[index]);
    scene.resumeRoute();
  }
}

function changeEpisode(chapter) {
  episode = chapter;
  if (!switchingStage) {
    gameMap.setWorldStage(scene?.campaignStage ?? 'W4');
  }
  if (chapter) {
    selected = chapterIndex(chapter.id);
    if (!demo) journal.visit(chapter.id);
  }
  const hash = chapter ? `#${chapter.id}` : location.pathname + location.search;
  if (!demo) history.replaceState(null, '', hash);
  silenceGazeUntil = performance.now() + 750;
  backdrop?.cancel();
  if (!reduced && switchingStage) backdrop = choose('.ink-transition').animate([{ opacity: .8 }, { opacity: 0 }], { duration: 770, easing: 'ease-out' });
  target.hidden = true;
  sideTarget.hidden = true;
  renderChapter();
  revealSelectedChapter();
}

function revealSelectedChapter() {
  const scroller = choose('.timeline-scroll');
  if (scroller.scrollWidth <= scroller.clientWidth) return;
  const box = scroller.getBoundingClientRect();
  const current = chapterButtons[selected].getBoundingClientRect();
  scroller.scrollLeft += (current.left + current.right - box.left - box.right) / 2;
}

function performanceState(state, progress = 0, phase = '') {
  const active = state === 'playing' || state === 'support';
  if (state==='playing' && scene?.campaignStage==='W2') phase='筑堤 '+Math.round(progress*100)+'% · '+(phase||'合拢后前往压堤桥');
  theater.dataset.playback = state;
  choose('#encounter').style.setProperty('--progress', progress);
  sidePlay.hidden = active || !episode || !supportStories[episode.id];
  updateTask();
  caption.hidden = !active;
  const line = active ? phase || episode?.caption || '' : '';
  if (caption.textContent !== line) caption.textContent = line;
  if (active || state === 'roam') target.hidden = true;
  if (active || state === 'roam') sideTarget.hidden = true;
}

function nearestSurvey() {
  const distance = spot => Math.hypot(navigation.x - spot.pos[0], navigation.z - spot.pos[1]);
  return suSurveyPoints.filter(spot => !campaignState.measurements[spot.id])
    .sort((first, second) => distance(first) - distance(second))[0];
}

function notifyTravel(text,duration=3600) {
  const el=choose('#travel-notice');
  el.textContent=text;
  el.hidden=false;
  clearTimeout(noticeTimer);
  noticeTimer=setTimeout(()=>{el.hidden=true;},duration);
}

function meetLin(frame=true) {
  if (frame && !scene.meetPerson('plum')) return;
  speak(recluse,()=>{
    if (!scene.releaseCrane()) return;
    if (!demo && campaignState.constructionDone && (scene.campaignStage==='W3' || campaignState.awakened)) {
      commitCampaign({...campaignState,craneReleased:true});
      notifyTravel('白鹤飞过湖面。远处又传来了压堤桥下的桨声。',6500);
    } else notifyTravel('孤山 · 林逋放鹤');
  });
}

function talkTo(person) {
  if (!person || talkPanel.open || scene.loading) return;
  if (person.id==='plum') return meetLin(false);
  scene.stopTravel();
  if (person.id==='causeway') {
    const [place,name,line,q,reply]=eastPo[scene.campaignStage]??eastPo.W1;
    return speak([place,name,line,q,reply,'告辞']);
  }
  const after=scene.campaignStage==='W3';
  const record=!after && campaignState.node==='M2' && person.id.startsWith('FOLK-') &&
    !campaignState.interviews[person.id] && !demo;
  speak([person.place+' · '+person.role,person.callName,after?person.after:person.quote,
    after?person.afterQuestion:person.question,after?person.afterReply:person.reply,
    record?'记入勘察簿':'道别'],()=>{
    if (record) {
      const result=onRecordCampaignFeature(person);
      if (!result.ok) notifyTravel(result.message);
      else if (campaignState.node==='M3') notifyTravel('五户人家都问过了。筑堤前，还得确认六处水道都能让船通过。',6000);
    }
  });
}

// Follow the shore from the southeast sounding, circling back via the southern temples.
const interviewOrder=['FOLK-WINE','FOLK-WELL','FOLK-FARMER','FOLK-BOAT','FOLK-MONK']
  .map(id=>suFolkInterviews.find(f=>f.id===id));
function nextVisit() {
  return interviewOrder.find(f=>!campaignState.interviews[f.id]);
}

function visitFolk(id) {
  const person=suFolkInterviews.find(f=>f.id===id);
  if (person && scene.meetPerson(id)) talkTo(person);
}

function flyToFolk(id) {
  const person=suFolkInterviews.find(f=>f.id===id);
  if (!person || !scene?.world) return;
  const target=scene.residents.get(id)?.feet;
  const [x,z]=target ? [target.x,target.z] : person.pos;
  if (scene.lookMode === 'cursor') scene.setLookMode('idle');
  scene.flyToPoint(x,z,person.callName,true,{preserveEpoch:true,personId:person.id});
  scene.container.focus({preventScroll:true});
}

function bridgeTarget() {
  const camera=scene.camera.position;
  const remaining=suSixBridges.filter(b=>!campaignState.visitedBridges.includes(b.id));
  const distance=b=>Math.hypot(camera.x-b.historicPos[0],camera.z-b.historicPos[1])*metersPerUnit;
  const bridge=remaining.sort((a,b)=>distance(a)-distance(b))[0];
  return bridge && {...bridge,distance:distance(bridge)};
}

function updateTask() {
  const route = navigation?.destination;
  const active = ['playing', 'support'].includes(theater.dataset.playback);
  const local = episode && episode !== present && !scene?.campaignStage;
  const free = !episode || episode === present;
  const set = (selector, value) => {
    const element = choose(selector);
    if (element.textContent !== value) element.textContent = value;
  };
  const { node, measurements, interviews, checkedGapIds, awakened, constructionDone } = campaignState;
  const tasks = {
    P0: ['北岸受命', '拜见苏轼，领图勘察西湖。', ['start', '飞赴北岸受命 · 领勘察图']],
    M1: ['湖何以病', '测深 ' + Object.keys(measurements).length + '/2',
      ['nearest', '前往最近测点'], ['measure', '现场下杆测深']],
    M2: ['问水于民', '已访 ' + Object.keys(interviews).length + '/5 · 打开访谈簿，走访湖畔五户人家。',
      ['folk', '打开访谈簿']],
    M3: ['西湖不可废', '留口 0/6 · 向苏轼呈图，逐一核验桥孔。'],
    M4: ['开湖有方', '留口 ' + checkedGapIds.length + '/6 · 留出水道供舟船往来。'],
    M5: ['一堤初筑', constructionDone ? '六桥已通，可巡桥验收。' : '待六桥合拢后巡桥。',
      ['replay', '重看筑堤与六桥合拢'], ['willow', '过压堤桥并植柳告别']],
    M6: ['千年一瞬', awakened ? '堤上新柳，已成绿荫。' : '柳已栽下，回到今景看同一片湖水。'],
  };
  const stage=scene?.campaignStage;
  const inSong=stage==='W3' && !demo;
  const survey=node==='M1' && navigation && nearestSurvey();
  const nearSurvey=survey && Math.hypot(navigation.x-survey.pos[0],navigation.z-survey.pos[1])*metersPerUnit<=60;
  if (node==='P0') tasks.P0=toured
    ? ['苏堤春晓','今景巡览完成。去北岸望湖台，向苏轼领图。',['start','进入北宋 · 受命']]
    : ['今景巡览','先去苏堤春晓，看看今日的长堤。',['tour','打开苏堤春晓地图'],['start','直接进入北宋']];
  if (node==='M1' && survey) tasks.M1=['环湖测深',survey.name+' · 已测 '+Object.keys(measurements).length+'/2',
    nearSurvey?['measure','下杆测深']:['nearest','飞往测点'],['survey-map','在地图查看']];
  if (node==='M2') {
    const visitedCount=Object.keys(interviews).length;
    const flyingFolk=scene?.route?.personId && suFolkInterviews.find(f=>f.id===scene.route.personId);
    const goalText=flyingFolk
      ? `正飞往${flyingFolk.place} · ${flyingFolk.callName}（已访 ${visitedCount}/5）`
      : `已访 ${visitedCount}/5 · 走访湖畔五户人家，印证西湖五不可废。`;
    tasks.M2=['问水于民',goalText,['folk','打开访谈簿']];
  }
  if (inSong && constructionDone && !campaignState.willowPlanted) {
    const b=bridgeTarget();
    const count=campaignState.visitedBridges.length;
    const yadi=campaignState.visitedBridges.includes('bridge-压堤桥');
    tasks.M5=['六桥巡验','已访 '+count+'/6 · '+(yadi?'桥畔还待栽柳。':'先去压堤桥。')];
    if (b) tasks.M5.push(['bridge',b.distance<=45?'打卡 · '+b.name:'飞往'+b.name+' · '+Math.round(b.distance)+' 米']);
    if (yadi) {
      const near=Math.hypot(navigation.x-bridgePos[0],navigation.z-bridgePos[1])<=meters(45);
      tasks.M5.splice(2,0,['willow',near?'栽下柳苗 · 重返今景':'返回压堤桥']);
    }
    else if (b?.name!=='压堤桥') tasks.M5.push(['yadi','飞往压堤桥']);
  }
  if (inSong && node==='M6' && !awakened)
    tasks.M6=['千年一瞬','柳苗已栽下。回到今天的压堤桥畔。',['awaken','重返今景']];
  if (awakened) tasks.M6=['重返今景','已完成治湖 · 六桥打卡 '+campaignState.visitedBridges.length+'/6'+(campaignState.craneReleased?' · 已放鹤':'')+'。',
    ...(campaignState.craneReleased?[]:[['crane','支线 · 孤山放鹤']])];
  const [title, goal, ...actions] = tasks[node];
  objective=null;
  const mark=(name,pos,range,prompt,id)=>{ objective={name,pos,range,prompt,id}; };
  if (!local && !active && !demo && scene?.world) {
    if (node==='P0') {
      if (toured) mark('苏轼 · 北岸',[mainStory.position[0],mainStory.position[2]],45,'入宋','causeway');
      else mark('苏堤春晓',modernSites.find(s=>s.id==='su-stele').position,75,'查看舆图');
    } else if (stage==='W1' && survey) mark(survey.name,survey.pos,60,'下杆');
    else if (stage==='W1' && node==='M2') {
      const f=nextVisit();
      if (f) mark(f.callName,f.pos,20,'问候',f.id);
    } else if (stage==='W1' && ['M3','M4'].includes(node)) {
      const b=suSixBridges.find(b=>!checkedGapIds.includes(b.id));
      if (b) mark(b.name+'留口',b.historicPos,50,'核验');
      else mark('苏轼 · 交图',[mainStory.position[0],mainStory.position[2]],30,'交图','causeway');
    } else if (inSong && node==='M5') {
      const b=bridgeTarget();
      if (campaignState.visitedBridges.includes('bridge-压堤桥')) mark('压堤桥',bridgePos,45,'植柳');
      else if (b) mark(b.name,b.historicPos,45,'打卡');
    } else if (inSong && node==='M6') mark('重返今景',bridgePos,50,'返今');
  }
  if (node === 'M3' || node === 'M4') {
    const gap=suSixBridges.find(b=>!checkedGapIds.includes(b.id));
    actions.push(gap?['plan','地图核验 · '+gap.name]:['deliver','交付工程图 · 开工筑堤']);
  }
  if (route && scene?.route?.point) {
    mark(route.place,scene.route.point,-1,'',scene.route.personId);
  }
  const resume = free && node !== 'P0' && !awakened;
  if (resume) actions.splice(0, actions.length, ['continue', '继续主线']);
  let distance = '';
  const spot = survey;
  if (spot) {
    const length = Math.hypot(navigation.x - spot.pos[0], navigation.z - spot.pos[1]);
    distance = nearSurvey?'可测深':Math.round(length * metersPerUnit) + ' 米';
  }
  set('#task-kind', local ? '当前故事' : '苏堤主线 · ' + ({W1:'筑堤前',W2:'筑堤中',W3:'堤成后',W4:'今景'}[stage]??'今景'));
  set('#task-title', title);
  set('#task-goal', goal);
  set('#task-distance', local ? '' : distance);
  taskButtons.forEach((button, index) => {
    const action = actions[index];
    button.hidden = !action;
    if (!action) return;
    if (button.dataset.campaign !== action[0]) button.dataset.campaign = action[0];
    const label=action[1];
    if (button.textContent !== label) button.textContent = label;
    button.disabled = Boolean(demo) || (action[0] === 'willow' && !constructionDone);
  });
  choose('#campaign-task').hidden = Boolean(local);
  play.hidden = !local;
  if (local) set('#play span', episode.title + ' · ' + (visited.has(episode.id) ? '重看展演' : '观看故事'));
  const todayStory = choose('#local-story');
  todayStory.hidden = episode !== present || Boolean(navigation?.scenicContext || route);
  if (!todayStory.hidden) set('#local-story', visited.has(present.id) ? '重看今人同游' : '今人同游 · 观看展演');
  choose('.task-rail').hidden = !scene || active;
}

function renderNavigation(info) {
  navigation = info;
  if (info.site?.id==='su-stele' && scene?.modern) toured=true;
  theater.toggleAttribute('data-site',Boolean(info.site));
  theater.toggleAttribute('data-site-event',scenicGuestsBySite.has(info.site?.id));
  const returnButton=choose('#present');
  const returnLabel=scene?.modern ? '结束人物导览' : '原地回到今景';
  if (returnButton.title!==returnLabel) {
    returnButton.title=returnLabel;
    returnButton.lastChild.textContent=returnLabel;
    returnButton.setAttribute('aria-label',returnLabel);
  }
  const position = choose('#position-tag span');
  const altitude = info.atBoundary
    ? `已至游览边界 · 远山云深不可入`
    : `${info.site?.name ?? episode?.place ?? info.region} · 湖面上 ${info.height} 米`;
  if (position.textContent !== altitude) position.textContent = altitude;
  if (!sidePlay.hidden) sidePlay.disabled = !scene?.actor?.support?.hittable();
  if (!scenicPlayback) updateTask();
  const place = info.site ?? info.scenicContext;
  if (!demo && !switchingStage && place && (info.site || info.clearance < 30)) {
    journal.visit(place.id, place.name);
  }
  const focus = info.destination;
  routeStatus.hidden = !focus;
  if (focus) {
    const to = headingTo(info.x, info.z, focus.position[0], focus.position[2]);
    const offset = wrapHeading(to - info.yaw);
    routeStatus.querySelector('.route-arrow').style.transform = `rotate(${-offset}rad)`;
    routeStatus.querySelector('strong').textContent = focus.place;
    const length = distanceTo(info.x, info.z, focus) * metersPerUnit;
    const distance = length >= 1000 ? `${(length / 1000).toFixed(1)} 公里` : `${Math.round(length)} 米`;
    routeStatus.querySelector('small').textContent = `${focus.person} · ${distance}`;
  }
  const options = info.nearby.length > 1 ? info.nearby : [];
  const nearbyKey = options.map(chapter => chapter.id + (episode === chapter ? '*' : '')).join(',');
  if (nearby.dataset.key !== nearbyKey) {
    nearby.dataset.key = nearbyKey;
    nearby.innerHTML = options.map(chapter => `<button type="button" data-near="${chapter.id}" ${episode === chapter ? 'aria-current="true"' : ''}>${chapter.date} · ${chapter.person}</button>`).join('');
    nearby.hidden = !options.length;
  }
  showScenicContext(info.scenicContext);
  if (!choose('#map-body').hidden) drawMap();
  gameMap?.refresh();
}

function positionLabels(elements,previous,markers) {
  const active=markers.map(marker=>marker.id);
  for (const id of previous) if (!active.includes(id)) elements.get(id).hidden=true;
  for (const {id,x,y} of markers) {
    const button=elements.get(id);
    const left=`${(x*100).toFixed(4)}%`;
    const top=`${(y*100).toFixed(4)}%`;
    if (button.style.left!==left) button.style.left=left;
    if (button.style.top!==top) button.style.top=top;
    if (button.hidden) button.hidden=false;
  }
  return active;
}

function renderMarkers(markers,actors) {
  guide.draw(scene,objective,campaignModalOpen() || gameMap.isOpen() || dialog.open || !!scenicPlayback || !!demo,markers);
  const mark = scene.shelterMark;
  const entrance = choose('#shelter-mark');
  entrance.hidden = !mark;
  if (mark) {
    entrance.style.left = mark.x * 100 + '%';
    entrance.style.top = mark.y * 100 + '%';
    const label = '◇ ' + mark.name + '入口';
    if (entrance.textContent !== label) entrance.textContent = label;
  }
  visibleMarkers=positionLabels(worldMarkers,visibleMarkers,markers);
  visibleActors=positionLabels(actorLabels,visibleActors,actors);

}

function showScenicContext(site) {
  const panel=choose('#scenic-memory');
  if (site?.id === 'su-stele' && scene?.passingFriend) {
    panel.hidden = true;
    return;
  }
  const story=site && scenicStories[site.id];
  panel.hidden=!story || guideMode!=='sights' || Boolean(scenicPlayback);
  if (panel.hidden || panel.dataset.site===site.id) return;
  panel.dataset.site=site.id;
  panel.querySelector('strong').textContent=site.name;
  const visitors=scenicGuestsBySite.get(site.id)??[];
  const names=visitors.filter(guest=>guest.era).map(guest=>guest.person);
  panel.querySelector('span').textContent=names.length>1 ? `${names.join('、')} · 分别注视开演`
    : visitors.length ? `${visitors[0].title} · 注视现场人物开演` : story.title;
  const action=panel.querySelector('button');
  action.textContent='查看考据';
  action.hidden=false;
}

function selectGuide(mode) {
  guideMode=mode;
  theater.dataset.guideMode=mode;
  scene?.setGuideMode(mode);
}

function renderStyleMode(mode) {
  styleMode = mode === 'realistic' ? 'realistic' : 'ink';
  theater.dataset.style = styleMode;
  document.querySelectorAll('.style-modes button').forEach(button => {
    button.setAttribute('aria-pressed', String(button.dataset.style === styleMode));
  });
}

function renderMemory(guest,line,fraction,completed) {
  if (completed && !demo) {
    if (!completed.support && !completed.site) visited.add(completed.id);
    journal.visit(completed.site ?? completed.id);
  }
  scenicPlayback=guest;
  if (guest) {
    choose('.task-rail').hidden=true;
    theater.dataset.playback='support';
    play.hidden=true;
    sidePlay.hidden=true;
    target.hidden=true;
    sideTarget.hidden=true;
    choose('#encounter').style.setProperty('--progress',fraction);
    caption.hidden=false;
    const subtitle=guest.era ? `${guest.era} · ${guest.person}　${line}` : line;
    if (caption.textContent!==subtitle) caption.textContent=subtitle;
    showScenicContext(null);
  } else {
    silenceGazeUntil=performance.now()+850;
    performanceState(scene.state);
    showScenicContext(navigation?.scenicContext);
  }
}

function renderMovement(chapter) {
  const walking=!!scene?.walker?.enabled;
  choose('#witness-mode').textContent = `${walking?'地面步行':'自由飞行'} · ${chapter?.date === '今' ? '今景' : chapter?.date ?? '今景'}`;
  const jump=choose('[data-move="Space"]');
  jump.textContent=walking?'跳跃':'升';
  jump.setAttribute('aria-label',walking?'跳跃':'上升');
  choose('[data-move="ShiftLeft"]').textContent=walking?'疾跑':'加速';
  choose('#walk-toggle').setAttribute('aria-pressed',String(walking));
}

function renderLook(mode) {
  renderMovement(scene?.chapter ?? present);
  theater.dataset.look = mode;
  for (const label of actorLabels.values()) label.tabIndex=mode==='cursor'||mode==='idle' ? 0 : -1;
  if (mode === 'idle' || mode==='cursor') renderAim(null,0);
  choose('#flight span').textContent = mode === 'idle' ? '接管鼠标' : mode==='cursor' ? '返回飞行' : '释放鼠标';
  if (theater.dataset.playback === 'ready') performanceState('ready');
}

function renderAim(name,progress) {
  const hint = choose('#aim-hint');
  hint.hidden = !name;
  if (theater.dataset.aim !== String(Boolean(name))) theater.dataset.aim = String(Boolean(name));
  if (!name) return;
  if (hint.firstElementChild.textContent !== name) hint.firstElementChild.textContent = name;
  theater.style.setProperty('--aim-progress',Math.min(1,progress).toFixed(2));
}

function locateSelected() {
  if (!scene) return;
  scene.container.focus({ preventScroll: true });
  scene.locate(chapters[selected]);
}

function positionMarker(marker, position, focus) {
  const visible = position && !dialog.open;
  marker.hidden = !visible;
  if (!visible) return;
  marker.style.left = `${position.x * 100}%`;
  marker.style.top = `${position.y * 100}%`;
  marker.style.setProperty('--gaze', focus);
  marker.classList.toggle('gazing',focus > 0);
}

function releaseForPanel() {
  scene?.endLook();
  // The modal blocks camera input. Keep any active route resumable on close.
  if (navigation?.destination) scene?.resumeRoute();
}

function openNotes(mode) {
  target.hidden = true;
  sideTarget.hidden = true;
  releaseForPanel();
  if (mode === 'guide') {
    dialog.classList.remove('journal');
    choose('#dialog-title').textContent = '游览指引';
    const body = choose('#dialog-body');
    body.innerHTML = `
      <p>岸边人物是常驻的故事讲述者。人物与配角在原地讲述往事。按 Esc 可提前结束展演。进入苏堤主线时，地景才会切换。</p>
      <dl class="guide-list">
        <div><dt>控制视角</dt><dd>点击画面后移动鼠标转头。右键停在当前镜头并释放鼠标，按 Esc 返回飞行。WASD 移动，V 切换步行和飞行。步行时按住 Shift 疾跑，空格跳跃。飞行时按住 Shift 加速，空格上升，C 下降。也可用 Q、E 转向。触屏可用屏幕按键。</dd></div>
        <div><dt>主线与交谈</dt><dd>按 X 执行当前首项任务，按 T 与身边的人交谈。按 Esc 跳过开场。</dd></div>
        <div><dt>全图</dt><dd>按 M 开关全图，滚轮缩放，拖动平移。点击地点可飞抵或沿湖导航，右键标记目的地，再次右键取消。</dd></div>
        <div><dt>全图与小地图</dt><dd>按 M 或点左上「全图」查看西湖舆图与属性查询，点击地点可飞抵或沿湖前往；点击左上小地图可快速定位或打开全图。十景的常驻角色在各自的地点，近距离注视即可开演。</dd></div>
        <div><dt>取景</dt><dd>按 F 或点「定位人物」，从视线通畅的位置观察所选人物。按 R 或点「高空总览」，从高处查看当前年代的湖面和山势。</dd></div>
        <div><dt>画风切换</dt><dd>按 I 切换水墨与实景画风。</dd></div>
        <div><dt>展演与支线</dt><dd>准星认出人物时会显示名字。可继续注视、点击左键，或按 G 与视野内的近处人物互动。也可点击人物印记或场景右侧的支线按钮。主线筑堤时会拉高镜头，移动鼠标或按飞行键即可接管。</dd></div>
      </dl>`;

    dialog.showModal();
  } else {
    journal.open(mode, navigation?.scenicContext?.id ?? (episode && episode !== present ? episode.id : mainStory.id));
  }
}

function buildMinimapBase(width, height, state, campaignStage, relief, roadNetwork) {
  const base = minimapBase ?? document.createElement('canvas');
  base.width = width;
  base.height = height;
  const ctx = base.getContext('2d');
  const x = mapX;
  const y = mapY;
  const trace = (line, close = false) => {
    if (!line || line.length < 2) return;
    line.forEach(([px, pz], index) => index ? ctx.lineTo(x(px), y(pz)) : ctx.moveTo(x(px), y(pz)));
    if (close) ctx.closePath();
  };
  const strokeCased = (lines, outerW, innerW, outerColor, innerColor) => {
    if (!lines?.length) return;
    ctx.beginPath();
    for (const pts of lines) trace(pts, false);
    ctx.strokeStyle = outerColor;
    ctx.lineWidth = outerW;
    ctx.stroke();
    ctx.strokeStyle = innerColor;
    ctx.lineWidth = innerW;
    ctx.stroke();
  };

  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = '#f2ebdc';
  ctx.fillRect(0, 0, width, height);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // 1. Big-map ink-wash DEM hillshade relief
  if (relief?.offscreen) {
    const lx = x(MAP_BOUNDS.minX), ty = y(MAP_BOUNDS.minZ);
    const rx = x(MAP_BOUNDS.maxX), by = y(MAP_BOUNDS.maxZ);
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(relief.offscreen, lx, ty, rx - lx, by - ty);
    ctx.restore();
  }

  // 2. Crisp Marching Squares topographic contours
  if (relief?.contours) {
    ctx.save();
    for (const { major, segs } of relief.contours) {
      if (!segs.length) continue;
      ctx.beginPath();
      for (let k = 0; k < segs.length; k += 4) {
        const sx0 = x(segs[k]), sy0 = y(segs[k + 1]);
        const sx1 = x(segs[k + 2]), sy1 = y(segs[k + 3]);
        if ((sx0 < -8 && sx1 < -8) || (sx0 > width + 8 && sx1 > width + 8)
          || (sy0 < -8 && sy1 < -8) || (sy0 > height + 8 && sy1 > height + 8)) continue;
        ctx.moveTo(sx0, sy0);
        ctx.lineTo(sx1, sy1);
      }
      ctx.strokeStyle = major ? 'rgba(66, 78, 66, 0.34)' : 'rgba(88, 96, 82, 0.14)';
      ctx.lineWidth = major ? 0.95 : 0.55;
      ctx.stroke();
    }
    ctx.restore();
  }

  // 3. Lake water bodies (matching game-map.js palette)
  ctx.save();
  for (const rings of state.modern ? modernWater : [[historicShore]]) {
    ctx.beginPath();
    for (const ring of rings) trace(ring, true);
    ctx.fillStyle = '#a8c7be';
    ctx.fill('evenodd');
    ctx.strokeStyle = '#5d867c';
    ctx.lineWidth = 1.25;
    ctx.stroke();
  }
  ctx.restore();

  // 4. Historical islands & Song reed field when in historical epoch
  const drawIsland = ([px, pz, rx, rz]) => {
    ctx.beginPath();
    ctx.ellipse(x(px), y(pz), rx * mapScale, rz * mapScale, .14, 0, Math.PI * 2);
    ctx.fillStyle = '#ece5d3';
    ctx.fill();
    ctx.strokeStyle = '#6f8b80';
    ctx.lineWidth = 1.05;
    ctx.stroke();
  };
  if (!state.modern) {
    drawIsland(geography.gushan);
    if (state.center) drawIsland(geography.center);
    if (state.xiaoying) drawIsland(geography.xiaoying);
    if (state.yuan) drawIsland(geography.yuan);
    if (campaignStage === 'W1' || campaignStage === 'W2') {
      ctx.save();
      ctx.beginPath();
      trace(suFengField.polygon, true);
      ctx.fillStyle = '#74794d38';
      ctx.fill();
      ctx.strokeStyle = '#73764e';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([4, 3]);
      ctx.stroke();
      ctx.restore();
    }
  }

  // 5. Modeled 3D roads only (same cased style as full map, no unmodeled OSM trails)
  if (state.modern) {
    const network = getMapRoadNetwork({ network: roadNetwork || undefined });
    if (network.waterWalks?.length) {
      ctx.save();
      ctx.beginPath();
      for (const walk of network.waterWalks) trace(walk.points, Boolean(walk.closed));
      ctx.strokeStyle = 'rgba(98, 76, 52, 0.72)';
      ctx.lineWidth = 1.25;
      ctx.stroke();
      ctx.restore();
    }
    strokeCased(network.parks, 2.2, 1.05, '#9f947c', '#efe9d8');
    strokeCased(network.arterials, 4.2, 2.4, '#7f7562', '#f4eee0');
    strokeCased(network.causeways, 3.8, 2.1, '#637a6d', '#ebe4cf');
  } else {
    const causeways = [];
    if (state.bai) causeways.push(geography.bai);
    if (state.su && state.su !== 'building') causeways.push(geography.su);
    if (state.yang && state.yang !== 'trace') {
      causeways.push(state.yang === 'restored' ? geography.yangModern : geography.yang);
    }
    strokeCased(causeways, 4.0, 2.2, '#637a6d', '#ebe4cf');
    if (campaignStage === 'W1') {
      ctx.save();
      ctx.beginPath();
      trace(geography.su, false);
      ctx.strokeStyle = '#a34c38';
      ctx.lineWidth = 1.8;
      ctx.setLineDash([5, 4]);
      ctx.stroke();
      ctx.restore();
    }
  }

  // 6. Subtle pagoda & peak labels matching full map typography
  ctx.save();
  ctx.font = '600 11px "Noto Serif SC", "Songti SC", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillStyle = 'rgba(62, 77, 69, 0.85)';
  for (const [name, px, pz] of minimapPeaks) {
    ctx.fillText(name, x(px), y(pz) - 4);
  }
  ctx.restore();

  minimapBase = base;
  return base;
}

function drawMap() {
  const canvas = choose('#lake-map');
  const context = canvas.getContext('2d');
  const epoch = scene?.chapter?.id ?? present.id;
  const campaignStage = scene?.campaignStage ?? (epoch === 'today' ? 'W4' : '');
  const state = landmarksAt(epoch);
  const sites = epoch==='today' ? modernSites : visibleSitesAt(epoch);
  const [width, height] = [canvas.width, canvas.height];
  const x = mapX;
  const y = mapY;
  const trace = (line,close=false) => {
    line.forEach(([px, pz], index) => index ? context.lineTo(x(px), y(pz)) : context.moveTo(x(px), y(pz)));
    if (close) context.closePath();
  };
  const path = (line,close=false) => { context.beginPath(); trace(line,close); };

  const relief = gameMap?.getRelief?.() ?? null;
  const roadNetwork = scene?.world?.roadNetwork ?? null;
  const baseKey = `${epoch}|${campaignStage}|${Boolean(relief)}|${Boolean(roadNetwork)}`;
  if (!minimapBase || minimapBaseKey !== baseKey) {
    buildMinimapBase(width, height, state, campaignStage, relief, roadNetwork);
    minimapBaseKey = baseKey;
  }

  context.clearRect(0, 0, width, height);
  context.drawImage(minimapBase, 0, 0);
  context.lineJoin = 'round';
  context.lineCap = 'round';

  // Progressive Su Causeway during W2 construction animation
  if (!state.modern && state.su === 'building') {
    const progress = navigation?.construction ?? 0;
    if (progress > 0) {
      path(pathPrefix(geography.su, progress));
      context.strokeStyle = '#a34c38';
      context.lineWidth = 3.8;
      context.stroke();
      context.strokeStyle = '#f2decb';
      context.lineWidth = 1.5;
      context.stroke();
    }
  }

  // Active navigation route dashed line
  if (navigation?.destination) {
    const { x: px, z: pz } = navigation;
    const [dx, , dz] = navigation.destination.position;
    context.save();
    context.setLineDash([5, 4]);
    path([[px, pz], [dx, dz]]);
    context.strokeStyle = '#974234';
    context.lineWidth = 2;
    context.stroke();
    context.restore();
  }

  // Scenic sights (pine-teal markers with warm cream halo)
  for (const site of sites) {
    context.beginPath();
    context.arc(x(site.position[0]), y(site.position[1]), 3.3, 0, Math.PI * 2);
    context.fillStyle = '#2e6a5d';
    context.fill();
    context.strokeStyle = '#fff5e0';
    context.lineWidth = 1.25;
    context.stroke();
  }

  // Historical characters (vermilion markers matching big map)
  const people = navigation?.people ?? chapters.map(entry => ({ id: entry.id, x: entry.position[0], z: entry.position[2] }));
  mapPins = [
    ...sites.map(site => ({ id: site.id, x: x(site.position[0]), y: y(site.position[1]), mode: 'sights' })),
    ...people.filter(person => person.id !== 'today').map(person => ({ id: person.id, x: x(person.x), y: y(person.z), mode: 'people' })),
  ];
  for (const person of people) {
    if (person.id === 'today') continue;
    const active = person.id === chapters[selected].id;
    context.beginPath();
    context.arc(x(person.x), y(person.z), active ? 4.4 : 3.4, 0, Math.PI * 2);
    context.fillStyle = '#a84434';
    context.fill();
    context.strokeStyle = '#fff4df';
    context.lineWidth = 1.3;
    context.stroke();
  }

  // Current main objective star
  if (objective?.pos) {
    drawMapMarker(context, 'mainGoal', x(objective.pos[0]), y(objective.pos[1]), { radius: 6.4 });
  }

  // Rain shelter diamond
  const shelter = exploration?.recommendation;
  if (shelter) {
    context.save();
    context.translate(x(shelter.entryPos[0]), y(shelter.entryPos[1]));
    context.rotate(Math.PI / 4);
    context.strokeStyle = '#006974';
    context.lineWidth = 2;
    context.strokeRect(-4, -4, 8, 8);
    context.restore();
  }

  // Player position & live viewing cone (exact match to full map)
  if (navigation) {
    const { x: px, z: pz, yaw } = navigation;
    const sx = x(px), sy = y(pz);
    const dirX = -Math.sin(yaw);
    const dirY = -Math.cos(yaw);
    const angle = Math.atan2(dirY, dirX);
    context.save();
    context.translate(sx, sy);
    const coneR = 26;
    const grad = context.createRadialGradient(0, 0, 2, 0, 0, coneR);
    grad.addColorStop(0, 'rgba(151, 66, 52, 0.44)');
    grad.addColorStop(1, 'rgba(151, 66, 52, 0.0)');
    context.fillStyle = grad;
    context.beginPath();
    context.moveTo(0, 0);
    context.arc(0, 0, coneR, angle - 0.48, angle + 0.48);
    context.closePath();
    context.fill();

    context.fillStyle = '#faf4e6';
    context.beginPath();
    context.arc(0, 0, 5.6, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#9b3d2f';
    context.beginPath();
    context.arc(0, 0, 3.8, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }
}

selectGuide(guideMode);
renderStyleMode(styleMode);
renderChapter();
revealSelectedChapter();
addEventListener('resize', revealSelectedChapter);
function showFallback(error) {
  console.warn('西湖三维场景无法初始化', error);
  scene = null;
  choose('#fallback').hidden = false;
  for (const id of ['#locate','#overview','#flight']) choose(id).hidden = true;
  renderChapter();
  performanceState('roam');
}
gameMap = createGameMap({
  theater,
  getScene: () => scene,
  getNavigation: () => navigation && ({
    ...navigation, shelter: exploration?.recommendation, trackingShelter: tracking.id,
  }),
  getCampaignState: () => campaignState,
  onRecordCampaignFeature,
  onMeetLin:meetLin,
  onVisitFolk:visitFolk,
  onSelectSite(id, direct) {
    if (!scene || scene.campaignStage) return;
    if (scene.lookMode === 'cursor') scene.setLookMode('idle');
    selectGuide('sights');
    scene.goToSite(id, direct);
    if (!direct) scene.resumeRoute();
    scene.container.focus({ preventScroll: true });
  },
  onSelectChapter(id, direct) {
    if (!scene || scene.campaignStage) return;
    if (scene.lookMode === 'cursor') scene.setLookMode('idle');
    const idx = chapterIndex(id);
    if (idx < 0) return;
    selected = idx;
    selectGuide('people');
    renderChapter();
    revealSelectedChapter();
    if (direct) scene.locate(chapters[idx]);
    else {
      scene.goTo(chapters[idx]);
      scene.resumeRoute();
    }
    scene.container.focus({ preventScroll: true });
  },
  onFlyPoint(x, z, label, routeOnly,personId) {
    if (scene?.lookMode === 'cursor') scene.setLookMode('idle');
    scene?.flyToPoint(x, z, label, routeOnly, { personId,preserveEpoch: Boolean(scene?.campaignStage) });
    scene?.container.focus({ preventScroll: true });
  },
  onOpenChange(open) {
    if (open) releaseForPanel();
    else {
      if (scene?.lookMode === 'cursor') scene.setLookMode('idle');
      silenceGazeUntil = performance.now() + 500;
    }
  },
});

const cover = skipCover ? null : createInkCover({
  container: document.body,
  reduced,
  onEnter() {
    scene?.container.focus({ preventScroll: true });
  },
});
if (import.meta.env.DEV && cover) {
  Object.defineProperty(window, '__westLakeCover', { value: cover, configurable: true });
}
const coverActive = () => Boolean(cover?.isActive());

try {
  scene = new LakeScene(choose('#scene'), {
    willowSite:()=>plantedSite(campaignState),
    audio,
    explore,
    suppressLoadingOverlay: coverActive,
    onLoadStage(label, state) {
      cover?.setStatus(label, { ready: Boolean(state?.ready) });
    },
    onTarget: (position,focus)=>positionMarker(target,position,focus),
    onAim: renderAim,
    onSupportTarget: (position,focus)=>positionMarker(sideTarget,position,focus),
    onNavigation: renderNavigation,
    onNewDestination() {
      if (tracking.id) tracking = createShelterTracking();
    },
    onMarkers: renderMarkers,
    onEpisode: changeEpisode,
    onLocate: locateSelected,
    onLookMode: renderLook,
    onLoadError: showFallback,
    onWalkBlocked:()=>notifyTravel('此处无法落脚'),
    onArrival:label=>notifyTravel(
      suFolkInterviews.some(f=>f.callName===label) ? `抵达${label} · 点击人物或按 T 交谈` : '抵达'+label
    ),
    onTalk:guide.greet,
    onTask:()=>{
      if (!choose('.task-rail').hidden && !choose('#campaign-task').hidden && !taskButtons[0].hidden) taskButtons[0].click();
    },
    onMemory: renderMemory,
    styleMode,
    onStyleMode(mode) {
      renderStyleMode(mode);
      try { localStorage.setItem('west-lake-style', mode); } catch {}
    },
    beforeEscape() {
      if (campaignModalOpen()) return false;
      if (gameMap.isOpen()) {
        gameMap.close();
        return false;
      }
      if (dialog.open) return false;
      return true;
    },
    guideMode,
    onPerformance(state, fraction, phase) {
      performanceState(state, fraction, phase);
      if (!demo && state === 'complete' && episode) {
        visited.add(episode.id);
        if (episode === mainStory && scene.campaignStage === 'W2' && campaignState.node === 'M5') {
          if (campaignState.worldStage === 'W2') commitCampaign(finishConstruction(campaignState));
          showCampaignStage('W3', { targetPos: bridgePos });
          speak(eastPo.W3);
        }
        updateTask();
        renderChapter();
      }
    },
    gazeEnabled: () => !coverActive() && !campaignModalOpen() && !dialog.open
      && !gameMap.isOpen() && performance.now() >= silenceGazeUntil,
    controlsEnabled: () => !coverActive() && !campaignModalOpen() && !dialog.open && !gameMap.isOpen(),
    reduced,
  });
  const onSceneStarted = () => {
    cover?.setStatus('湖山已备', { ready: true });
  };
  const onSceneError = error => {
    cover?.setStatus('载入受阻', { error: true });
    showFallback(error);
  };
  if (import.meta.env.DEV) {
    Object.defineProperty(window, '__westLakeScene', { value: scene });
    const applyDevCam = () => {
      const raw = new URLSearchParams(location.search).get('cam');
      if (!raw || !scene.world) return;
      const values = raw.split(',').map(Number);
      if (values.length < 6 || values.some(Number.isNaN)) return;
      const [x, yM, z, tx, tyM, tz] = values;
      scene.stopTravel();
      scene.camera.position.set(x, meters(yM), z);
      scene.pointCamera({ x: tx, y: meters(tyM), z: tz });
      scene.updateView();
      scene.reportNavigation();
      const mapBody = choose('#map-body');
      if (mapBody && !mapBody.hidden) choose('#map')?.click();
    };
    let frames = 0, last = performance.now();
    const tickPerf = now => {
      frames++;
      if (now - last >= 500) {
        const fps = Math.round(frames * 1000 / (now - last));
        const info = scene.inkPost?.lastStats?.calls ? scene.inkPost.lastStats : scene.renderer.info.render;
        theater.dataset.perf = `${fps} FPS · ${info.calls} calls · ${Math.round(info.triangles / 1000)}k tris`;
        const tag = choose('#witness-mode');
        if (tag && new URLSearchParams(location.search).has('perf')) tag.textContent = theater.dataset.perf;
        frames = 0; last = now;
      }
      requestAnimationFrame(tickPerf);
    };
    requestAnimationFrame(tickPerf);
    scene.start(chapters[startIndex]).then(applyDevCam).then(onSceneStarted).catch(onSceneError);
  } else {
    scene.start(chapters[startIndex]).then(onSceneStarted).catch(onSceneError);
  }
} catch (error) {
  cover?.setStatus('载入受阻', { error: true });
  showFallback(error);
}

chapterButtons.forEach(button => button.addEventListener('click', () => travel(Number(button.dataset.index))));
for (const [id,label] of actorLabels) label.addEventListener('click',()=>scene?.interactLocal(id));
worldMarkers.forEach(button => button.addEventListener('click', () => {
  const {destination,kind}=button.dataset;
  if (kind==='sight') {
    scene?.goToSite(destination);
    scene?.resumeRoute();
  } else travel(chapterIndex(destination));
}));
document.querySelectorAll('.style-modes button').forEach(button=>button.addEventListener('click',()=>{
  const next = button.dataset.style;
  renderStyleMode(next);
  try { localStorage.setItem('west-lake-style', next); } catch {}
  scene?.setStyleMode(next);
}));
choose('#cancel-route').addEventListener('click',()=>scene?.stopTravel());
choose('#scenic-memory button').addEventListener('click',()=>openNotes('chapter'));
choose('#local-story').addEventListener('click',()=>scene?.play());
nearby.addEventListener('click', event => {
  if (event.target.matches('[data-near]')) travel(chapterIndex(event.target.dataset.near));
});
choose('#prev').addEventListener('click', () => travel(selected - 1));
choose('#next').addEventListener('click', () => travel(selected + 1));
addEventListener('hashchange', () => travel(chapterIndex(hashId())));
choose('.identity').addEventListener('click', event => {
  if (!scene) return;
  event.preventDefault();
  scene.stopTravel();
  scene.leave();
  scene.container.focus({ preventScroll: true });
});
choose('#sources').addEventListener('click', () => openNotes('chapter'));
choose('#page-sources').addEventListener('click', () => openNotes('chapter'));
choose('#page-guide').addEventListener('click', () => openNotes('guide'));
choose('#collection').addEventListener('click', () => openNotes('collection'));
choose('#terms').addEventListener('click', () => openNotes('all'));
choose('#guide').addEventListener('click', () => openNotes('guide'));
choose('#close').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
dialog.addEventListener('close', () => { silenceGazeUntil = performance.now() + 600; });
dialog.addEventListener('close', () => {
  if (scene?.lookMode === 'cursor') scene.setLookMode('idle');
});
target.addEventListener('click', () => scene?.play());
sideTarget.addEventListener('click',()=>scene?.playSupport());
sidePlay.addEventListener('click',()=>{
  scene?.container.focus({preventScroll:true});
  scene?.playSupport();
});
play.addEventListener('click', () => {
  if (episode && episode !== present) scene?.play();
  else if (navigation?.destination) scene?.stopTravel();
  else travel(chapterIndex(mainStory.id));
});
choose('#locate').addEventListener('click', locateSelected);
choose('#overview').addEventListener('click', () => {
  if (scene) {
    scene.overview();
    scene.container.focus({ preventScroll: true });
  }
});
choose('#flight').addEventListener('click', () => {
  if (scene?.lookMode === 'idle' || scene?.lookMode==='cursor') scene.beginLook();
  else scene?.endLook();
});
choose('#present').addEventListener('click', () => {
  scene?.leave();
  scene?.container.focus({ preventScroll: true });
});
choose('#walk-toggle').addEventListener('click',()=>{
  if (!scene || scene.loading || !scene.handlers.controlsEnabled()) return;
  if (scene.lookMode==='cursor') scene.setLookMode('idle');
  scene.toggleWalking();
  scene.container.focus({preventScroll:true});
});
document.querySelectorAll('[data-move]').forEach(button => {
  button.addEventListener('pointerdown', event => {
    if (event.button !== 0 || !scene) return;
    event.preventDefault();
    if (scene.lookMode === 'cursor') scene.setLookMode('idle');
    button.setPointerCapture(event.pointerId);
    scene.moveKey(button.dataset.move, true);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    button.addEventListener(type, () => scene?.moveKey(button.dataset.move, false));
  }
});

function renderCampaignStatus() {
  const { node, worldStage, measurements, interviews, checkedGapIds } = campaignState;
  choose('#campaign-status').textContent = [
    node, worldStage, '测深 ' + Object.keys(measurements).length + '/2',
    '民情 ' + Object.keys(interviews).length + '/5', '留口 ' + checkedGapIds.length + '/6',
  ].join(' · ');
}

function commitCampaign(next) {
  if (!saveCampaignState(next)) throw new Error('无法保存主线进度，请检查浏览器存储权限。');
  campaignState = next;
  renderCampaignStatus();
  updateTask();
}

function onRecordCampaignFeature(feature) {
  try {
    if (demo) return { ok: false, message: '结束支线演示后可继续主线调查。' };
    const result = recordCampaignFeature(campaignState, feature);
    if (!result.ok) return result;
    if (scene?.campaignStage !== 'W1' || campaignState.worldStage !== 'W1') {
      return { ok: false, message: '调查已暂停。' };
    }
    if (campaignState.node === 'P0') return { ok: false, message: '请先在北岸领取勘察图。' };
    commitCampaign(result.state);
    if (!gameMap.isOpen()) notifyTravel(result.message);
    return { ok: true, message: result.message };
  } catch (error) {
    return { ok: false, message: error.message };
  }
}

function showCampaignStage(stage, options = {}) {
  switchingStage = true;
  try {
    scene.applyCampaignStage(stage, options);
    gameMap.setWorldStage(stage);
    gameMap.setThematicMode(stage !== 'W4');
    updateTask();
  } finally {
    switchingStage = false;
  }
}

function cameraSpot() {
  const { x, y, z } = scene.camera.position;
  return { x, y, z, yaw: scene.yaw, pitch: scene.pitch };
}

function resumeCampaign() {
  const { worldStage, willowSpot } = campaignState;
  showCampaignStage(worldStage, {
    playAnimation: worldStage === 'W2',
    targetPos: worldStage === 'W3' && !willowSpot ? bridgePos : null,
  });
  if (willowSpot) {
    const { x, y, z, yaw, pitch } = willowSpot;
    scene.camera.position.set(x, y ?? scene.floor(x, z) + meters(3), z);
    scene.yaw = yaw;
    scene.pitch = pitch ?? 0;
    scene.clearCameraPosition();
    scene.updateView();
    scene.reportNavigation();
  }
}

function demoState(action) {
  let state = createInitialCampaignState();
  if (!['preset-preplan', 'preset-W3', 'preset-W4'].includes(action)) return state;
  for (const spot of suSurveyPoints) state = measureDepthSpot(state, spot.id).state;
  for (const folk of suFolkInterviews) state = collectFolkInterview(state, folk.id).state;
  for (const bridge of suSixBridges) state = checkBridgeGap(state, bridge.id).state;
  if (action === 'preset-preplan') return state;
  return finishConstruction(deliverEngineeringPlan(state));
}

function openPlan() {
  gameMap.setWorldStage(campaignState.worldStage);
  gameMap.setThematicMode(true);
  const gap=suSixBridges.find(b=>!campaignState.checkedGapIds.includes(b.id));
  if (gap) gameMap.guideTo('gap-'+gap.id);
  else gameMap.open();
}

function renderFolkBook() {
  const missing = suFolkInterviews.filter(folk => !campaignState.interviews[folk.id]);
  choose('#folk-missing').innerHTML = missing.length
    ? '尚未走访 · ' + missing.map(folk =>
      `<button type="button" data-visit="${folk.id}">${folk.role}</button>`).join('')
    : '五项民情已齐，可以回报苏轼。';
  choose('#folk-report').disabled = Boolean(missing.length);
  choose('#folk-pages').innerHTML = suFolkInterviews.map(folk => {
    const recorded = campaignState.interviews[folk.id];
    return `<article class="${recorded ? 'is-recorded' : ''}">
      <div class="folk-card-body">
        <h3>${folk.callName} · ${folk.role}</h3>
        <blockquote>「${folk.quote}」</blockquote>
        <p>${folk.oralSummary}</p>
      </div>
      <div class="folk-card-actions">
        <button type="button" data-visit="${folk.id}">${recorded?'已记录 · 再访':'前往湖畔问询'}</button>
      </div>
      ${recorded && folk.memorialQuote ? `<aside class="folk-memorial">
        <span class="folk-memorial-tag">${folk.memorialLabel}</span>
        <p class="folk-memorial-quote">${folk.memorialQuote}</p>
        <cite class="folk-memorial-source">${folk.memorialSource}</cite>
      </aside>` : ''}
    </article>`;
  }).join('');
}

folkDialog.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  const { visit } = button.dataset;
  if (visit) {
    const folk = suFolkInterviews.find(item => item.id === visit);
    folkDialog.close();
    flyToFolk(folk.id);
  } else {
    folkDialog.close();
    if (button.id === 'folk-report') {
      showCampaignStage('W1');
      openPlan();
    }
  }
});

function resumeFlight() {
  if (scene?.lookMode === 'cursor') scene.setLookMode('idle');
  scene?.container.focus({ preventScroll: true });
}

folkDialog.addEventListener('close', () => {
  if (!gameMap.isOpen()) resumeFlight();
});

awakening.addEventListener('close',resumeFlight);

function playSongIntroCg(readyPromise) {
  if (songIntroCg.open) return Promise.resolve();
  releaseForPanel();
  songIntroCg.dataset.phase = 'enter';
  songIntroCg.showModal();
  return new Promise(resolve => {
    let settled = false;
    const timers = [];
    const skipBtn = songIntroCg.querySelector('[data-cg-skip]');
    const cleanup = () => {
      for (const id of timers) clearTimeout(id);
      skipBtn.removeEventListener('click', onSkip);
      songIntroCg.removeEventListener('cancel', onCancel);
      songIntroCg.removeEventListener('click', onBackdrop);
    };
    const finish = () => {
      if (settled) return;
      settled = true;
      cleanup();
      if (songIntroCg.open) songIntroCg.close();
      delete songIntroCg.dataset.phase;
      resumeFlight();
      resolve();
    };
    const onSkip = event => {
      event.stopPropagation();
      finish();
    };
    const onCancel = event => {
      event.preventDefault();
      finish();
    };
    const onBackdrop = event => {
      if (event.target === songIntroCg) finish();
    };
    skipBtn.addEventListener('click', onSkip);
    songIntroCg.addEventListener('cancel', onCancel);
    songIntroCg.addEventListener('click', onBackdrop);
    if (reduced) {
      songIntroCg.dataset.phase = 'show';
      Promise.resolve(readyPromise).finally(() => {
        timers.push(setTimeout(finish, 1800));
      });
      return;
    }
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (!settled) songIntroCg.dataset.phase = 'show';
      });
    });
    const minRead = new Promise(done => timers.push(setTimeout(done, 4400)));
    Promise.all([minRead, Promise.resolve(readyPromise).catch(() => {})]).then(() => {
      if (settled) return;
      songIntroCg.dataset.phase = 'leave';
      timers.push(setTimeout(finish, 950));
    });
  });
}

async function awaken() {
  if (awakening.open) return;
  releaseForPanel();
  await willowMontage(scene,plantedSite(campaignState),awakening,()=>{
    commitCampaign(awakenToModern({...campaignState,willowSpot:cameraSpot()}));
    showCampaignStage('W4',{keepCamera:true});
  });
  // Resume at the wide view of the crown, after the camera has pulled back.
  commitCampaign({...campaignState,willowSpot:cameraSpot()});
}

renderCampaignStatus();
theater.addEventListener('click', async event => {
  const button = event.target.closest('[data-campaign]');
  if (!button || !scene?.world || scene.loading) return;
  scene.container.focus({preventScroll:true});
  const action = button.dataset.campaign;
  if (demo) endDemo();
  const message = choose('#task-message');
  message.textContent = '';
  try {
    if (button.closest('#dev-panel') || action === 'continue') {
      showDeveloper(false);
      if (action === 'continue') {
        campaignState = loadCampaignState();
        renderCampaignStatus();
      } else {
        commitCampaign(demoState(action));
      }
      resumeCampaign();
      if (action === 'preset-W4') {
        commitCampaign(completeConstructionAndWillow(campaignState, cameraSpot()));
        await awaken();
      }
    } else if (action==='tour') gameMap.guideTo('su-stele');
    else if (action==='survey-map') gameMap.guideTo(nearestSurvey().id);
    else if (action==='crane') gameMap.guideTo('plum');
    else if (action==='follow') {
      const folk=nextVisit(),{x,z}=scene.residents.get(folk.id).feet;
      scene.flyToPoint(x,z,folk.callName,true,{preserveEpoch:true,personId:folk.id});
    } else if (action==='visit') {
      const folk=nextVisit();
      visitFolk(folk.id);
    } else if (action==='bridge' || action==='yadi') {
      const b=action==='yadi'?suSixBridges.find(b=>b.name==='压堤桥'):bridgeTarget();
      if (!b) return;
      if (b.distance<=45) {
        commitCampaign(visitBridge(campaignState,b.id,b.distance));
        const voice=suFolkInterviews[b.order-1]??scene.songCast.find(n=>n.id==='CREW-STAKE');
        notifyTravel(b.name+' · '+campaignState.visitedBridges.length+'/6　'+voice.callName+'捎话：“'+voice.after+'”',7200);
      } else scene.flyToPoint(...b.historicPos,b.name,false,{preserveEpoch:true});
    } else if (action === 'start') {
      commitCampaign({ ...campaignState, node: 'M1' });
      showCampaignStage('W1');
      await playSongIntroCg(scene.sceneReady);
      if (scene?.campaignStage==='W1' && !campaignModalOpen() && !gameMap.isOpen()) speak(eastPo.W1, undefined, { prelude: songOpening });
    } else if (action === 'nearest' || action === 'measure') {
      const spot = nearestSurvey();
      if (!spot) return;
      if (action === 'nearest') {
        scene.flyToPoint(...spot.pos, spot.name, false, { preserveEpoch: true });
      } else {
        const distance = Math.hypot(navigation.x - spot.pos[0], navigation.z - spot.pos[1]) * metersPerUnit;
        if (distance > 60) throw new Error('靠近测点 60 米内再下杆。');
        message.textContent = onRecordCampaignFeature(spot).message;
      }
    } else if (action === 'folk') {
      releaseForPanel();
      renderFolkBook();
      folkDialog.showModal();
    } else if (action === 'plan') {
      openPlan();
    } else if (action === 'deliver') {
      scene.meetPerson('causeway');
      speak(eastPo.W2,()=>{
        commitCampaign(deliverEngineeringPlan(campaignState));
        showCampaignStage('W2', { playAnimation: true });
      });
    } else if (action === 'replay') {
      showCampaignStage('W2', { playAnimation: true });
    } else if (action === 'willow') {
      if (scene.campaignStage !== 'W3') throw new Error('请等待六桥合拢后再植柳。');
      if (Math.hypot(scene.camera.position.x - bridgePos[0], scene.camera.position.z - bridgePos[1]) > meters(45)) {
        scene.flyToPoint(...bridgePos,'压堤桥',false,{preserveEpoch:true});
        return;
      }
      commitCampaign(completeConstructionAndWillow(campaignState, cameraSpot()));
      await awaken();
    } else if (action === 'awaken') {
      await awaken();
    }
  } catch (error) {
    message.textContent = error.message;
  }
});
const devPanel = choose('#dev-panel');
const rainTask = choose('#rain-task');
const soundCaption = choose('#weather-caption');
const subtitleOption = choose('#event-subtitles');
const historyCue = choose('#history-cue');
const demoExit = choose('#end-demo');

function finishTracking() {
  const route = tracking.finish(scene.route, old => old.stage === scene.campaignStage
    && (!old.chapter || scene.visibleChapters.includes(old.chapter))
    && (!old.site?.id || scene.world.sites.has(old.site.id)));
  if (route && !scene.route) {
    scene.route = { ...route, passive: true, progressAt: scene.clock, progressPos: null };
    scene.reportNavigation();
  }
}

rainTask.addEventListener('click', () => {
  const spot = exploration?.recommendation;
  if (!spot) return;
  if (tracking.id) finishTracking();
  else {
    const previous = scene.route && { ...scene.route, stage: scene.campaignStage };
    tracking.start(spot, previous);
    if (previous) scene.stopTravel();
  }
  scene.container.focus({ preventScroll: true });
});

function showExploration(result) {
  const spot = result?.recommendation;
  const entering = result?.roof && !result.completed;
  if (tracking.id && ((!entering && spot?.id !== tracking.id) || scene.route)) finishTracking();
  rainTask.hidden = !spot;
  if (spot) {
    const [x, z] = spot.entryPos;
    const p = scene.camera.position;
    const angle = wrapHeading(headingTo(p.x, p.z, x, z) - scene.yaw);
    const bearing = Math.abs(angle) < .35 ? '前方' : Math.abs(angle) > 2.8 ? '身后' : angle > 0 ? '左侧' : '右侧';
    const action = tracking.id ? '停止追踪' : '追踪入口';
    const label = spot.name + ' · ' + bearing + ' · 步行约 ' + Math.round(spot.walkM) + ' 米 · ' + action;
    const line = rainTask.querySelector('span');
    if (line.textContent !== label) line.textContent = label;
    rainTask.setAttribute('aria-pressed', String(Boolean(tracking.id)));
  }
  const frame = result?.frame;
  theater.toggleAttribute('data-bai', frame?.id === 'EVT-BAI' && frame.distance < 12);
  if (frame?.id === 'EVT-FRIEND' && frame.distance <= 55) choose('#scenic-memory').hidden = true;
  const verse = frame?.visible && frame.phase === 'verse';
  historyCue.hidden = !verse;
  let cue = '';
  if (verse) cue = '拂波云色重，洒叶雨声繁。';
  else if (subtitleOption.checked && result) {
    if (frame?.steps) cue = '[檐滴渐密 · 柱后脚步声]';
    else if (result.wind) cue = '[湖面风起 · 树叶翻动]';
    else if (result.roof && result.dwell < 3) cue = '[雨落瓦上 · 檐滴声]';
  }
  soundCaption.hidden = !cue;
  if (soundCaption.textContent !== cue) soundCaption.textContent = cue;
}

function explore(sample) {
  if (!sample.worldStage) {
    if (exploration) showExploration(null);
    exploration = null;
    return null;
  }
  const sound = audio.preferences();
  exploration = scheduler.tick({
    ...sample,
    campaignState: demo ? { awakened: demo.mode !== 'song' } : campaignState,
    travelling: sample.moving,
    manualId: tracking.id,
    present: !dialog.open && !campaignModalOpen() && !gameMap.isOpen(),
    subtitles: subtitleOption.checked,
    audible: audio.supported && !sound.muted && sound.volume > 0,
  });
  showExploration(exploration);
  return exploration;
}

function endDemo() {
  if (!demo) return;
  const previous = demo;
  scheduler = natural;
  tracking = previous.tracking;
  exploration = previous.exploration;
  switchingStage = true;
  try {
    if (previous.stage) scene.applyCampaignStage(previous.stage, { keepCamera: true });
    else if (previous.episode) scene.enter(previous.episode);
    else scene.applyCampaignStage('W4', { keepCamera: true });
    gameMap.setWorldStage(previous.stage ?? 'W4');
    gameMap.setThematicMode(Boolean(previous.stage));
    scene.camera.position.copy(previous.position);
    scene.yaw = previous.yaw;
    scene.pitch = previous.pitch;
    scene.route = previous.route && { ...previous.route, progressAt: scene.clock, progressPos: null };
    scene.focusedSite = previous.site && scene.world.sites.get(previous.site);
    scene.siteViewOrigin = previous.origin;
    scene.applyLakeLight();
    selected = previous.selected;
    selectGuide(previous.guideMode);
    scene.updateView();
  } finally {
    switchingStage = false;
    demo = null;
  }
  demoExit.hidden = true;
  choose('#clear-encounters').disabled = false;
  renderChapter();
  scene.reportNavigation();
  showExploration(exploration);
  resumeFlight();
}

demoExit.addEventListener('click', endDemo);
choose('#clear-encounters').addEventListener('click', event => {
  natural.resetHistory();
  event.currentTarget.textContent = '已重置自然偶遇记录';
});
devPanel.addEventListener('click', event => {
  const mode = event.target.closest('[data-demo]')?.dataset.demo;
  if (!mode || !scene?.world || scene.state === 'playing' || scene.memory) return;
  if (demo) endDemo();
  demo = {
    mode, tracking, exploration, selected, guideMode,
    stage: scene.campaignStage, episode, position: scene.camera.position.clone(),
    yaw: scene.yaw, pitch: scene.pitch, route: scene.route,
    site: scene.focusedSite?.id, origin: scene.siteViewOrigin,
  };
  tracking = createShelterTracking();
  exploration = null;
  scheduler = createEncounterScheduler({ demoMode: true, seed: DEMO_SEEDS[mode] });
  const song = mode === 'song';
  const [x, z] = willowLocation();
  scheduler.tick({
    now: mode === 'friend' ? 0 : 82, pos: [x, z - meters(65)],
    worldStage: song ? 'W1' : 'W4', campaignState: { awakened: !song },
  });
  showDeveloper(false);
  selectGuide('sights');
  showCampaignStage(song ? 'W1' : 'W4', { keepCamera: true });
  scene.placeDemoCamera(mode);
  demoExit.hidden = false;
  choose('#clear-encounters').disabled = true;
  resumeFlight();
});

const devToggle = choose('#dev-toggle');
function showDeveloper(show) {
  devPanel.hidden = !show;
  devToggle.setAttribute('aria-expanded', String(show));
  if (show && (scene?.lookMode === 'mouse' || scene?.lookMode === 'locked')) releaseForPanel();
}
devToggle.addEventListener('click', () => showDeveloper(devPanel.hidden));
document.addEventListener('pointerdown', event => {
  if (!devPanel.hidden && !event.target.closest('.developer')) showDeveloper(false);
}, true);
devPanel.addEventListener('click', event => {
  if (event.target.closest('#flight,#guide,#locate,#overview,#present')) showDeveloper(false);
});
window.addEventListener('keydown', event => {
  if (devPanel.hidden) return;
  if (event.code === 'Escape') {
    event.stopImmediatePropagation();
    event.preventDefault();
    showDeveloper(false);
    devToggle.focus({preventScroll:true});
  } else if (event.code === 'KeyM') showDeveloper(false);
}, true);
choose('#open-gamemap').addEventListener('click', () => gameMap.open());
window.addEventListener('keydown', event => {
  if (event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
  const tag = document.activeElement?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
  if (campaignModalOpen()) return;
  if (event.code === 'KeyM' && !dialog.open) {
    event.preventDefault();
    gameMap.toggle();
  } else if (event.code === 'Escape' && gameMap.isOpen()) {
    event.preventDefault();
    gameMap.close();
  }
});
choose('#map').addEventListener('click', () => {
  const map = choose('#map-body');
  map.hidden = !map.hidden;
  choose('#map').setAttribute('aria-expanded', String(!map.hidden));
  theater.dataset.minimap=String(!map.hidden);
  if (!map.hidden) {
    drawMap();
  }
});
choose('#lake-map').addEventListener('click',event=>{
  const canvas=event.currentTarget;
  const bounds=canvas.getBoundingClientRect();
  const x=(event.clientX-bounds.left)*canvas.width/bounds.width;
  const y=(event.clientY-bounds.top)*canvas.height/bounds.height;
  const prefer=mapPins.filter(pin=>pin.mode===guideMode && Math.hypot(x-pin.x,y-pin.y)<11);
  const pins=prefer.length ? prefer : mapPins.filter(pin=>Math.hypot(x-pin.x,y-pin.y)<11);
  const pin=pins.sort((a,b)=>Math.hypot(x-a.x,y-a.y)-Math.hypot(x-b.x,y-b.y))[0];
  if (pin) {
    selectGuide(pin.mode);
    gameMap.guideTo(pin.id);
    return;
  }
  if (scene?.lookMode === 'cursor') scene.setLookMode('idle');
  scene?.flyToPoint((x - mapOriginX) / mapScale, (y - mapOriginY) / mapScale, '小地图选点', false, { preserveEpoch: true });
  scene?.container.focus({ preventScroll: true });
});
const fullscreen = choose('#fullscreen');
fullscreen.hidden = !document.fullscreenEnabled;
fullscreen.addEventListener('click', () => {
  if (document.fullscreenElement) document.exitFullscreen().catch(error => console.warn(error));
  else theater.requestFullscreen().catch(error => console.warn(error));
});
document.addEventListener('fullscreenchange', () => {
  const active = Boolean(document.fullscreenElement);
  fullscreen.setAttribute('aria-pressed', String(active));
  fullscreen.setAttribute('aria-label', active ? '退出全屏' : '全屏');
  fullscreen.title = active ? '退出全屏' : '全屏';
  fullscreen.querySelector('span').textContent = fullscreen.title;
});
