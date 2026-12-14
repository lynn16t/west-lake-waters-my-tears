import { suFolkInterviews, suSurveyPoints, suSixBridges } from './su-campaign-data.js';
export const CAMPAIGN_STORAGE_KEY = 'west-lake-su-campaign-v1';
const stages = new Set(['W1', 'W2', 'W3', 'W4']);
const nodes = new Set(['P0', 'M1', 'M2', 'M3', 'M4', 'M5', 'M6']);
const hasDepths = state => suSurveyPoints.every(spot => state.measurements[spot.id]);
const hasInterviews = state => suFolkInterviews.every(folk => state.interviews[folk.id]);

export function createInitialCampaignState() {
  return {
    worldStage: 'W1',
    node: 'P0',
    measurements: {},
    interviews: {},
    checkedGapIds: [],
    alignmentDelivered: false,
    constructionDone: false,
    bridgeCrossed: false,
    willowPlanted: false,
    willowSpot: null,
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
  return { state: next, missing, complete: !missing.length };
}

export function checkBridgeGap(state, bridgeId) {
  if (!hasDepths(state) || !hasInterviews(state)) throw new Error('请先完成测深与五类民情调查');
  if (!suSixBridges.some(bridge => bridge.id === bridgeId)) throw new RangeError('未知苏堤留口');
  const next = structuredClone(state);
  if (!next.checkedGapIds.includes(bridgeId)) next.checkedGapIds.push(bridgeId);
  if (next.node === 'M3') next.node = 'M4';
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
  return { ...state, alignmentDelivered: true, constructionDone: false, worldStage: 'W2', node: 'M5' };
}

export function finishConstruction(state) {
  if (!state.alignmentDelivered) throw new Error('请先交付工程图');
  return { ...state, constructionDone: true, worldStage: 'W3', node: 'M5' };
}

export function completeConstructionAndWillow(state, willowSpot) {
  if (!state.constructionDone || state.worldStage !== 'W3') throw new Error('请等待六桥合拢后再植柳。');
  return {
    ...state,
    bridgeCrossed: true,
    willowPlanted: true,
    willowSpot: structuredClone(willowSpot ?? state.lastSafePos),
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
    if (!parsed || !stages.has(parsed.worldStage) || !nodes.has(parsed.node)) {
      return createInitialCampaignState();
    }
    return {
      ...createInitialCampaignState(),
      ...parsed,
      measurements: parsed.measurements ?? {},
      interviews: parsed.interviews ?? {},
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
