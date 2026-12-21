import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as T from 'three';
import {
  createEncounterScheduler, createShelterTracking, DEMO_SEEDS, HISTORY_KEY,
  SHELTER_SPOTS, selectShelterRecommendation, isUnderQualifiedShelter, weatherAt,
} from '../src/encounter-scheduler.js';
import { NOTES_KEY, createPersonalNotes, resolveNote } from '../src/personal-notes.js';
import { CAMPAIGN_STORAGE_KEY, createInitialCampaignState, measureDepthSpot } from '../src/su-campaign.js';
import { meters } from '../src/world.js';
import { distanceM, willowLocation } from '../src/shelters.js';
import { LakeScene } from '../src/scene.js';
import { createSoundscape } from '../src/audio.js';

function memory() {
  const data = new Map();
  return {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
    removeItem: key => data.delete(key),
    snapshot: () => Object.fromEntries(data),
  };
}

const [hill, gallery, closed, north, pier, pending] = SHELTER_SPOTS;
const visit = {
  worldStage: 'W4', pos: hill.pos, intensity: 1, covered: true,
  clearanceM: 1.68, period: 'day', visible: true, subtitles: true,
  campaignState: { awakened: true },
};
const tick = (s, now, patch) => s.tick({ ...visit, now, ...patch });
const newVisit = options => createEncounterScheduler({ storage: memory(), seed: DEMO_SEEDS.bai, ...options });

function rain(s, patch = {}, start = 0) {
  for (const n of [0, 2, 4, 4.99]) {
    const step = tick(s, start + n, patch);
    assert.equal(step.completed, false);
    assert.ok(!step.frame);
  }
  return tick(s, start + 5, patch);
}

test('T01 · W1–W3 北岸连续降雨只发避雨提示，保留主线与输入', () => {
  for (const worldStage of ['W1', 'W2', 'W3']) {
    const s = newVisit();
    const campaignState = Object.freeze(createInitialCampaignState());
    const song = { worldStage, campaignState, pos: north.entryPos, covered: false };
    tick(s, 0, song);
    assert.equal(tick(s, 4.99, song).recommendation, null);
    assert.equal(tick(s, 5, song).recommendation.id, north.id);
    const inside = { worldStage, campaignState, pos: north.pos };
    tick(s, 6, inside);
    assert.equal(tick(s, 8, inside).completed, true);
    assert.equal(tick(s, 18, inside).draw, null);
    assert.deepEqual(s.history(), []);
    assert.deepEqual(campaignState, createInitialCampaignState());
    assert.equal(tick(s, 19, { ...inside, pos: hill.pos }).roof, undefined);
  }
});

test('T02 · 入口、权限、容量、时代和路网过滤，直距 35 米的 A 绕水后输给 B', () => {
  const candidate = (id, direct, path) => {
    const pos = [meters(direct), 0];
    return { ...hill, id, pos, entryPos: pos, pathWalkDistFn: () => path };
  };
  const a = candidate('A', 35, 86);
  const b = candidate('B', 52, 64);
  const invalid = [
    { ...a, open: false }, { ...a, verified: false }, { ...a, entryPos: null },
    { ...a, safeCapacity: 0 }, { ...a, visibleWorlds: ['W1'] },
    candidate('disconnected', 10, Infinity), candidate('far', 151, 152), candidate('lake', 32, 2200),
  ];
  const sample = { ...visit, now: 0, pos: [0, 0] };
  assert.equal(selectShelterRecommendation(sample, [a, b, ...invalid]).id, 'B');
  assert.equal(selectShelterRecommendation(sample, invalid), null);
  assert.equal(selectShelterRecommendation({ ...sample, occupied: { A: 4 } }, [a]), null);
  for (const item of [closed, pending]) {
    assert.equal(selectShelterRecommendation({ ...sample, pos: item.pos }, [item]), null);
  }
  const dry = newVisit();
  tick(dry, 0, sample);
  const result = tick(dry, 5, { pos: [0, 0] });
  assert.ok(result.raining);
  assert.equal(result.recommendation, null);
  assert.equal(selectShelterRecommendation({ ...visit, pos: pier.entryPos }, [pier]).id, pier.id);
});

test('T03 · 推荐 A，走进 B 撤标并独立完成，孤山以外不出诗人', () => {
  for (const other of [gallery, pier]) {
    const s = newVisit();
    const before = { pos: hill.entryPos, covered: false };
    tick(s, 0, before);
    assert.equal(tick(s, 5, before).recommendation.id, hill.id);
    const under = { pos: other.pos };
    assert.equal(tick(s, 6, under).recommendation, null);
    assert.equal(tick(s, 7.9, under).completed, false);
    assert.equal(tick(s, 8, under).completed, true);
    const result = tick(s, 18, under);
    assert.equal(result.frame?.id, other === pier ? undefined : 'EVT-BAI');
    assert.equal(s.notes.list()[0].buildingId, other.id);
    assert.equal(tick(s, 19, before).recommendation, null);
  }
});

test('T04 · 檐下起雨，无绕路指引，站定 2 秒，复雨和读档沿用同场结果', () => {
  const storage = memory();
  let s = newVisit({ storage, seed: DEMO_SEEDS.rain });
  assert.equal(isUnderQualifiedShelter(hill, { ...visit, covered: false }), false);
  assert.equal(isUnderQualifiedShelter(hill, { ...visit, clearanceM: 8 }), false);
  tick(s, 0);
  tick(s, 4, { intensity: .2 });
  tick(s, 5, { moving: true });
  assert.ok(!tick(s, 9.9, { moving: true }).raining);
  assert.equal(tick(s, 10).recommendation, null);
  tick(s, 11, { moving: true });
  assert.ok(!tick(s, 12).completed);
  assert.ok(tick(s, 14).completed);
  tick(s, 15, { covered: false });
  tick(s, 16);
  assert.equal(tick(s, 19.99).draw, null);
  const first = tick(s, 20);
  assert.equal(first.draw.result, 'NONE');
  assert.equal(tick(s, 29, { intensity: 0 }).raining, false);
  s = newVisit({ storage });
  assert.equal(tick(s, 59).raining, false);
  assert.equal(tick(s, 63).raining, false);
  assert.equal(tick(s, 64).rainId, first.rainId);
  assert.deepEqual(tick(s, 67).draw, first.draw);
  assert.equal(s.notes.list().length, 1);
  tick(s, 74, { intensity: 0 });
  tick(s, 105);
  assert.notEqual(tick(s, 110).rainId, first.rainId);
  assert.ok(tick(s, 122).frame);
});

test('T05 · 改荐需近 15 米并持续 3 秒，手动追踪、失效与第三目标优先', () => {
  let d = 90;
  const a = { ...hill, pathWalkDistFn: () => 80 };
  const b = { ...hill, id: 'B', pathWalkDistFn: () => d };
  const state = {};
  const at = (now, manualId) => selectShelterRecommendation({ ...visit, now, manualId }, [a, b], state).id;
  assert.equal(at(0), a.id);
  d = 66;
  assert.equal(at(4), a.id);
  d = 65;
  assert.equal(at(5), a.id);
  assert.equal(at(7.99), a.id);
  assert.equal(at(8), b.id);
  assert.equal(at(9, a.id), a.id);
  a.open = false;
  assert.equal(at(10, a.id), b.id);
  const focus = createShelterTracking();
  const prior = { id: 'main' };
  focus.start(b, prior);
  assert.equal(focus.finish(null, () => true), prior);
  focus.start(b, prior);
  assert.equal(focus.finish(null, () => false), null);
  focus.start(b, prior);
  const third = { id: 'third' };
  assert.equal(focus.finish(third, () => true), third);
  assert.equal(focus.id, null);
});

test('T06 · 两组种子、排除优先、无可用路径时只留雨景', () => {
  for (const [key, seed] of Object.entries(DEMO_SEEDS)) {
    const s = newVisit({ demoMode: true, seed });
    const result = rain(s);
    assert.equal(result.draw.result, key === 'bai' ? 'EVT-BAI' : 'NONE');
    assert.deepEqual(result.draw.candidates, [['EVT-BAI', 3], ['NONE', 7]]);
    assert.deepEqual(s.history(), []);
    assert.ok(result.completed);
  }
  for (const patch of [
    { reviewed: false }, { conflict: true }, { busy: ['EVT-BAI'] },
    { identity: 'song' }, { standing: false }, { occupied: { [hill.id]: 3 } },
  ]) assert.equal(rain(newVisit(), patch).draw, null);
  const s = newVisit();
  assert.equal(rain(s, { pathClear: () => false }).frame, null);
  assert.equal(tick(s, 30).frame, null);
  assert.deepEqual(s.history(), []);
});

test('T07 · 迟到、中途走远、雨停后回头只见剩余片段', () => {
  const s = newVisit();
  rain(s, { subtitles: false, visible: false });
  assert.deepEqual(s.history(), []);
  assert.equal(tick(s, 7, { visible: false, subtitles: false }).frame.phase, 'steps');
  assert.deepEqual(s.history(), []);
  assert.equal(tick(s, 17).frame.phase, 'sleeves');
  assert.deepEqual(s.history(), ['EVT-BAI']);
  tick(s, 24, { pos: [0, 0], intensity: 0 });
  const end = tick(s, 43, { intensity: 0 });
  assert.equal(end.frame.phase, 'boat');
  assert.equal(end.frame.elapsed, 38);
  assert.equal(tick(s, 50).frame, null);
  const entry = s.notes.list()[0];
  assert.equal(entry.kind, 'midway');
  assert.match(entry.text, /我来时/);
  assert.doesNotMatch(entry.text, /走入|脚步|拂波/);
  assert.match(entry.text, /望舟/);
});

test('T08 · 默认静音，可选环境声字幕，弱动效保留脚步和诗句的时间', () => {
  assert.equal(createSoundscape({ defaultMuted: true }).preferences().muted, true);
  assert.equal(weatherAt(82).wind, true);
  for (const subtitles of [false, true]) {
    const s = newVisit();
    const result = rain(s, { subtitles, audible: false, reduced: true });
    assert.equal(result.frame.steps, subtitles);
    assert.equal(tick(s, 24).frame.phase, 'verse');
  }
});

test('T09 · 听雨与全程手札，建筑换版后按编号查原诗和取景说明', () => {
  const only = newVisit({ seed: DEMO_SEEDS.rain });
  rain(only);
  const plain = only.notes.list()[0];
  assert.equal(plain.kind, 'shelter-only');
  assert.doesNotMatch(plain.text, /白居易|未见|错过|解锁/);
  assert.equal(plain.source, undefined);
  const s = newVisit();
  rain(s);
  for (let now = 6; now <= 50; now++) tick(s, now);
  const [note] = s.notes.list();
  assert.equal(note.kind, 'full');
  assert.match(note.text, /脚步.*走入.*衣袖.*拂波.*望舟/);
  const next = resolveNote(note, [{ ...hill, name: '新版亭廊', version: 12 }]);
  assert.equal(next.place, '新版亭廊');
  assert.equal(next.sourceId, 'HIS-001');
  assert.match(next.source.poem.join(''), /或拟湖中宿，留船在寺门/);
  assert.match(next.source.staging, /现代亭廊借景，非唐代遗构/);
});

test('T10 · 全图往返保持入口、地点号与追踪，演示不写入自然游览', async () => {
  const storage = memory();
  const s = newVisit({ storage });
  const before = { pos: hill.entryPos, covered: false };
  tick(s, 0, before);
  const first = tick(s, 5, before).recommendation;
  const snapshot = storage.snapshot();
  rain(newVisit({ storage, demoMode: true }));
  assert.deepEqual(storage.snapshot(), snapshot);
  for (const present of [false, true]) {
    const result = tick(s, present ? 7 : 6, { ...before, present, manualId: first.id });
    assert.equal(result.recommendation.id, first.id);
    assert.deepEqual(result.recommendation.entryPos, first.entryPos);
  }
  const map = await readFile(new URL('../src/game-map.js', import.meta.url), 'utf8');
  assert.match(map, /worldToScreen\(\.\.\.shelter.entryPos\)/);
});

const willow = willowLocation();
function returnTrip(s, patch = {}) {
  const base = {
    period: 'dawn_mist', campaignState: { awakened: true }, intensity: 0, pos: willow, ...patch,
  };
  assert.equal(tick(s, 0, base).frame, null);
  tick(s, 1, { ...base, pos: [0, 0] });
  return tick(s, 2, base);
}

test('S09 · 晨雾折返，实见才入册，无交互、占位淡出、不重播', () => {
  for (const patch of [
    { period: 'day' }, { campaignState: { awakened: false } }, { worldStage: 'W3' },
    { conflict: true }, { pathClear: () => false },
  ]) assert.equal(returnTrip(newVisit(), patch).frame, null);
  const missed = newVisit();
  returnTrip(missed, { visible: false });
  tick(missed, 41);
  assert.deepEqual(missed.notes.list(), []);
  assert.deepEqual(missed.history(), []);
  const s = newVisit();
  const start = returnTrip(s).frame;
  assert.equal(start.id, 'EVT-FRIEND');
  for (const key of ['name', 'marker', 'task', 'interact']) assert.ok(!(key in start));
  const here = { campaignState: { awakened: true }, pos: willow, intensity: 0, period: 'dawn_mist' };
  const first = tick(s, 6, here).frame;
  assert.equal(tick(s, 6.01, { ...here, pos: first.position }).frame.opacity, 0);
  tick(s, 10, { ...here, pos: [0, 0] });
  const later = tick(s, 16, here).frame;
  assert.equal(later.phase, 'lake');
  assert.ok(distanceM(first.position, later.position) > 3);
  assert.equal(tick(s, 41, here).frame, null);
  assert.equal(s.notes.list().length, 1);
  assert.match(s.notes.list()[0].text, /清晨.*压堤桥/);
});

test('S10 · 编辑、清空、删除和读档独立于主线凭据与自然去重，只有演示可复现', () => {
  const storage = memory();
  const original = measureDepthSpot(createInitialCampaignState(), 'SURVEY-WEED').state;
  storage.setItem(CAMPAIGN_STORAGE_KEY, JSON.stringify(original));
  const notes = createPersonalNotes(storage);
  const s = newVisit({ storage });
  returnTrip(s);
  tick(s, 5, { pos: willow, intensity: 0 });
  tick(s, 42, { intensity: 0 });
  rain(s, {}, 50);
  for (let now = 56; now <= 100; now++) tick(s, now);
  const history = storage.getItem(HISTORY_KEY);
  assert.deepEqual(JSON.parse(history), ['EVT-FRIEND', 'EVT-BAI']);
  assert.deepEqual(notes.list().map(n => n.kind), ['full', 'friend']);
  for (const { id } of notes.list()) {
    notes.edit(id, '雨中');
    assert.equal(createPersonalNotes(storage).list().find(n => n.id === id).memo, '雨中');
    notes.edit(id, '');
    notes.remove(id);
  }
  tick(s, 113);
  assert.equal(storage.getItem(NOTES_KEY), '[]');
  assert.deepEqual(JSON.parse(storage.getItem(CAMPAIGN_STORAGE_KEY)), original);
  const reload = newVisit({ storage });
  tick(reload, 120, { intensity: 0 });
  assert.equal(rain(reload, {}, 160).draw, null);
  assert.equal(returnTrip(newVisit({ storage })).frame, null);
  const snapshot = storage.snapshot();
  assert.equal(rain(newVisit({ storage, demoMode: true })).frame.id, 'EVT-BAI');
  assert.equal(returnTrip(newVisit({ storage, demoMode: true })).frame.id, 'EVT-FRIEND');
  assert.equal(storage.getItem(HISTORY_KEY), history);
  assert.deepEqual(storage.snapshot(), snapshot);
  reload.resetHistory();
  assert.equal(storage.getItem(HISTORY_KEY), null);
  assert.deepEqual(JSON.parse(storage.getItem(CAMPAIGN_STORAGE_KEY)), original);
});
