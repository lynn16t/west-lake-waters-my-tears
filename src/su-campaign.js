import {
  suConstructionNpcs, suFolkInterviews, suGaps, suIntroDialogue, suPrologue, suSixBridges,
  suSurveyPoints, suWillowPlantingSpots,
} from './su-campaign-data.js';

export { suConstructionNpcs, suIntroDialogue, suPrologue, suWillowPlantingSpots };
export const CAMPAIGN_STORAGE_KEY = 'west-lake-su-campaign-v1';
const stages = new Set(['W1', 'W2', 'W3', 'W4']);

// M4 previews the planting sites. The existing W3 construction gate controls planting.
export const suCampaignStages = {
  P0: { title: '北岸受命', objective: '到北岸拜见苏轼，领取勘察图。', prologue: suPrologue },
  M1: { title: suPrologue.title, objective: suPrologue.firstObjective, introDialogue: suIntroDialogue, targets: suSurveyPoints },
  M2: { title: '问水于民', objective: '走访岸边五户人家，听听湖水与他们的生计有什么关系。', npcs: suConstructionNpcs, targets: suFolkInterviews },
  M3: { title: '西湖不可废', objective: '向苏轼呈图，对照六座桥体逐一核验通航留口。', requiresBridgeStructuresVisible: true, targets: suGaps },
  M4: { title: '开湖有方', objective: '核齐六处留口后交图开工，记下压堤桥两头的植柳处。', requiresBridgeStructuresVisible: true, targets: suGaps, willowPlantingSpots: suWillowPlantingSpots },
  M5: { title: '一堤初筑', objective: '待六桥合拢，走过压堤桥，在桥头择一处植柳。', willowPlantingSpots: suWillowPlantingSpots },
  M6: { title: '千年一瞬', objective: '梦醒后，在今景回看筑堤前后的湖面。' },
};

function requiresBridges(node) {
  return suCampaignStages[node].requiresBridgeStructuresVisible === true;
}

const hasDepths = state => suSurveyPoints.every(spot => state.measurements[spot.id]);
const hasInterviews = state => suFolkInterviews.every(folk => state.interviews[folk.id]);

export function createInitialCampaignState() {
  return {
    worldStage: 'W1',
    node: 'P0',
    measurements: {},
    interviews: {},
    checkedGapIds: [],
    visitedBridges: [], craneReleased: false,
    requiresBridgeStructuresVisible: false,
    alignmentDelivered: false,
    constructionDone: false,
    bridgeCrossed: false,
    willowPlanted: false,
    willowSpot: null,
    willowPlantingSpotId: null,
    awakened: false,
    lastSafePos: null,
  };
}

export function measureDepthSpot(state, spotId, reading = null, now = new Date().toISOString()) {
  const spot = suSurveyPoints.find(item => item.id === spotId);
  if (!spot) throw new RangeError('未知测深点');
  const next = structuredClone(state);
  next.measurements[spotId] = { reading, time: now, label: spot.simulatedDepthLabel };
  const complete = hasDepths(next);
  if (['P0', 'M1'].includes(next.node)) next.node = complete ? 'M2' : 'M1';
  return { state: next, complete, measuredCount: Object.keys(next.measurements).length };
}

export function collectFolkInterview(state, folkId, now = new Date().toISOString()) {
  if (!hasDepths(state)) throw new Error('请先完成两处测深，再开展民情调查');
  if (!suFolkInterviews.some(item => item.id === folkId)) throw new RangeError('未知民情调查点');
  const next = structuredClone(state);
  next.interviews[folkId] = { time: now };
  const missing = suFolkInterviews.filter(item => !next.interviews[item.id]).map(item => item.id);
  if (!missing.length && next.node === 'M2') next.node = 'M3';
  next.requiresBridgeStructuresVisible = requiresBridges(next.node);
  return { state: next, missing, complete: !missing.length };
}

export function checkBridgeGap(state, bridgeId) {
  if (!hasDepths(state) || !hasInterviews(state)) throw new Error('请先完成测深与五类民情调查');
  if (!suSixBridges.some(bridge => bridge.id === bridgeId)) throw new RangeError('未知苏堤留口');
  const next = structuredClone(state);
  if (!next.checkedGapIds.includes(bridgeId)) next.checkedGapIds.push(bridgeId);
  if (next.node === 'M3') next.node = 'M4';
  next.requiresBridgeStructuresVisible = requiresBridges(next.node);
  const missing = suSixBridges.filter(bridge => !next.checkedGapIds.includes(bridge.id)).map(bridge => bridge.id);
  return { state: next, missing, complete: !missing.length };
}

export function recordCampaignFeature(state, feature) {
  try {
    const { id } = feature;
    if (id.startsWith('SURVEY-')) {
      const next = measureDepthSpot(state, id).state;
      return { ok: true, state: next, message: next.measurements[id].label };
    }
    if (id.startsWith('FOLK-')) {
      const next = collectFolkInterview(state, id).state;
      return { ok: true, state: next, message: '已记录民情 · ' + Object.keys(next.interviews).length + '/5' };
    }
    if (id.startsWith('gap-bridge-')) {
      const next = checkBridgeGap(state, id.replace(/^gap-/, '')).state;
      return { ok: true, state: next, message: '已核验留口 · ' + next.checkedGapIds.length + '/6' };
    }
    throw new Error('此要素不属于勘察项目');
  } catch (error) {
    return { ok: false, message: error.message };
  }
}

export function deliverEngineeringPlan(state) {
  if (!hasDepths(state) || !hasInterviews(state)) throw new Error('请先完成测深与民情调查');
  if (suSixBridges.some(bridge => !state.checkedGapIds.includes(bridge.id))) {
    throw new Error('请先核对六处桥孔留口');
  }
  return { ...state, alignmentDelivered: true, constructionDone: false, requiresBridgeStructuresVisible: false, worldStage: 'W2', node: 'M5' };
}

export function finishConstruction(state) {
  if (!state.alignmentDelivered) throw new Error('请先交付工程图');
  return { ...state, constructionDone: true, worldStage: 'W3', node: 'M5' };
}

export function visitBridge(state, id, distanceM) {
  if (state.worldStage!=='W3' || !state.constructionDone || !suSixBridges.some(b=>b.id===id))
    throw new Error('请先等六桥合拢');
  if (!(distanceM>=0 && distanceM<=45)) throw new Error('靠近桥心 45 米内即可打卡');
  if (state.visitedBridges.includes(id)) return state;
  return {...state,visitedBridges:[...state.visitedBridges,id]};
}

export function completeConstructionAndWillow(state, willowSpot, onCgEvent) {
  if (!state.constructionDone || state.worldStage !== 'W3') throw new Error('请等待六桥合拢后再植柳。');
  if (state.willowPlanted) return state;
  // Keep the saved camera independent of the ground anchor used by the performance.
  const camera = willowSpot ?? state.lastSafePos;
  const distance = spot => Math.hypot(spot.pos[0] - camera?.x, spot.pos[1] - camera?.z);
  const planting = suWillowPlantingSpots.reduce((best, spot) => distance(spot) < distance(best) ? spot : best);
  onCgEvent?.(planting.cgEvent, planting);
  return {
    ...state,
    bridgeCrossed: true,
    willowPlanted: true,
    willowSpot: structuredClone(camera),
    willowPlantingSpotId: planting.id,
    node: 'M6',
  };
}

export function awakenToModern(state) {
  if (!state.willowPlanted) throw new Error('请先完成植柳告别');
  return { ...state, awakened: true, worldStage: 'W4' };
}

export function serializeCampaignState(state) {
  return JSON.stringify(state);
}

export function deserializeCampaignState(value) {
  try {
    const parsed = typeof value === 'string' ? JSON.parse(value) : value;
    if (!parsed || !stages.has(parsed.worldStage) || !Object.hasOwn(suCampaignStages, parsed.node)) {
      return createInitialCampaignState();
    }
    return {
      ...createInitialCampaignState(),
      ...parsed,
      requiresBridgeStructuresVisible: requiresBridges(parsed.node),
      measurements: parsed.measurements ?? {},
      interviews: parsed.interviews ?? {},
      visitedBridges: suSixBridges.filter(b=>Array.isArray(parsed.visitedBridges) && parsed.visitedBridges.includes(b.id)).map(b=>b.id),
      craneReleased: parsed.craneReleased===true,
      checkedGapIds: suSixBridges.map(bridge => bridge.id)
        .filter(id => Array.isArray(parsed.checkedGapIds) && parsed.checkedGapIds.includes(id)),
    };
  } catch {
    return createInitialCampaignState();
  }
}

export function loadCampaignState(storage = globalThis.localStorage) {
  try {
    return deserializeCampaignState(storage?.getItem(CAMPAIGN_STORAGE_KEY));
  } catch {
    return createInitialCampaignState();
  }
}

export function saveCampaignState(state, storage = globalThis.localStorage) {
  try {
    storage.setItem(CAMPAIGN_STORAGE_KEY, serializeCampaignState(state));
    return true;
  } catch {
    return false;
  }
}

export function visiblePeopleAtStage(chapterList, worldStage) {
  if (worldStage === 'W4') return [...chapterList];
  return chapterList.filter(chapter => {
    const year = Number(String(chapter.date).match(/\d{3,4}/)?.[0]);
    return chapter.id !== 'today' && year <= 1127;
  });
}
