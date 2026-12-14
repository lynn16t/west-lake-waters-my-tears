import { offsetPoint } from './modern-plans.js';
import {
  SHELTER_SPOTS, distanceM, along, willowLocation, selectShelterRecommendation, isUnderQualifiedShelter,
} from './shelters.js';
import { createPersonalNotes, rainNote, readStored, writeStored } from './personal-notes.js';

export { SHELTER_SPOTS, selectShelterRecommendation, isUnderQualifiedShelter };
export const HISTORY_KEY = 'west-lake-encounter-history-v1';
const WEATHER_KEY = 'west-lake-weather-v1';
export const DEMO_SEEDS = { rain: 1, bai: 7 };
const BAI = 'EVT-BAI';
const FRIEND = 'EVT-FRIEND';
const beats = [
  [0, 'steps'], [3, 'entering'], [10, 'sleeves'], [18, 'verse'],
  [28, 'lake'], [35, 'boat'], [41, 'fading'],
];

export function weatherAt(now) {
  const phase = now % 300;
  return {
    period: phase < 72 ? 'dawn_mist' : 'day',
    wind: phase >= 82 && phase < 90,
    intensity: phase >= 90 && phase < 210 ? 1 : 0,
  };
}

function draw(seed) {
  // One Mulberry32 sample per eligible group. Keep NONE in the audit trail.
  let x = (seed + 0x6d2b79f5) | 0;
  x = Math.imul(x ^ (x >>> 15), 1 | x);
  x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
  const unit = ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  const candidates = [[BAI, 3], ['NONE', 7]];
  return { seed, candidates, result: unit * 10 < candidates[0][1] ? BAI : 'NONE' };
}

function placement(id, spot, willow, now, sample) {
  const options = id === FRIEND ? [1, -1].map(sign => ({
    start: offsetPoint(willow, .245, sign * .9, -6),
    end: offsetPoint(willow, .245, sign * .9, 13),
  })) : [1, -1].map(sign => ({
    start: offsetPoint(spot.pos, spot.angle ?? 0, sign * (spot.halfLengthM ? 3.3 : 1.85), -.75),
    end: offsetPoint(spot.pos, spot.angle ?? 0, sign * .94, -.44),
  }));
  for (const path of options) {
    if (distanceM(path.end, sample.pos) < .75) continue;
    if (sample.pathClear && !sample.pathClear(path)) continue;
    return {
      id, spot, ...path, startedAt: now, endsAt: now + (id === FRIEND ? 38 : 45),
      fragments: new Set(), continuous: true,
    };
  }
  return null;
}

const ramp = (n, start, end) => Math.max(0, Math.min(1, (n - start) / (end - start)));

function pose(actor, now, pos) {
  const t = now - actor.startedAt;
  const friend = actor.id === FRIEND;
  const progress = friend
    ? .42 * ramp(t, 0, 12) + .58 * ramp(t, 18, 36)
    : ramp(t, 3, 10);
  const position = along(actor.start, actor.end, progress);
  const distance = distanceM(position, pos);
  const fade = ramp(t, friend ? 0 : 3, friend ? 2 : 4) * (1 - ramp(now, actor.endsAt - 4, actor.endsAt));
  return {
    id: actor.id, position, distance, elapsed: t, endsAt: actor.endsAt,
    opacity: fade * ramp(distance, .55, 1.65),
    phase: friend ? (t < 12 || t > 18 ? 'walk' : 'lake') : beats.findLast(([at]) => t >= at)[1],
  };
}

export function createEncounterScheduler({
  storage = globalThis.localStorage, demoMode = false, seed, spots = SHELTER_SPOTS,
  notes = createPersonalNotes(demoMode ? null : storage),
} = {}) {
  const saved = demoMode ? {} : readStored(storage, WEATHER_KEY, {});
  const storedHistory = readStored(storage, HISTORY_KEY, []);
  const history = new Set(Array.isArray(storedHistory) ? storedHistory : []);
  let rain = saved.rain ?? null;
  let wetSince = saved.wetSince ?? null;
  let now = saved.now ?? 0;
  let lastSave = now;
  let stay = null;
  let actor = null;
  let departed = false;
  let friendAttempted = false;
  let tracking = {};
  let lastCheck = null;
  let recommendation = null;
  let dirty = false;

  function save() {
    if (!demoMode) writeStored(storage, WEATHER_KEY, { now, rain, wetSince });
    dirty = false;
    lastSave = now;
  }

  function sampleRain(wet) {
    if (rain && rain.stoppedAt != null && (wetSince ?? now) - rain.stoppedAt > 30) {
      rain = null;
      dirty = true;
    }
    if (!wet) {
      if (rain && rain.stoppedAt == null) {
        rain.stoppedAt = now;
        dirty = true;
      }
      wetSince = null;
      return false;
    }
    wetSince ??= now;
    if (rain?.stoppedAt != null && now - wetSince < 5) return false;
    if (rain?.stoppedAt != null) {
      rain.stoppedAt = null;
      dirty = true;
    }
    if (!rain && now - wetSince >= 5) {
      rain = { id: 'EVT-RAIN-' + now, completed: false, draw: null };
      dirty = true;
    }
    return Boolean(rain);
  }

  function shelter(sample, raining) {
    const roof = raining && spots.find(spot => isUnderQualifiedShelter(spot, sample));
    if (!roof || sample.moving || sample.present === false) stay = null;
    else if (roof.id !== stay?.id) stay = { id: roof.id, since: now };
    if (!raining || rain.completed || roof) {
      recommendation = null;
      lastCheck = null;
      tracking = {};
    } else if (!lastCheck || now - lastCheck.now >= 1 || distanceM(lastCheck.pos, sample.pos) >= 5
      || lastCheck.manualId !== sample.manualId || lastCheck.worldStage !== sample.worldStage
      || sample.occupied || tracking.pending) {
      recommendation = selectShelterRecommendation(sample, spots, tracking);
      lastCheck = sample;
    }
    const dwell = stay ? now - stay.since : 0;
    if (roof && !rain.completed && dwell >= 2) {
      rain.completed = true;
      rain.buildingId = roof.id;
      rain.time = sample.period === 'dawn_mist' ? '清晨' : '日间';
      notes.record(rainNote(rain.id, roof, [], false, rain.time));
      dirty = true;
    }
    return { roof, dwell };
  }

  function observe(sample) {
    if (!actor) return null;
    if (now >= actor.endsAt) {
      if (actor.id === BAI && actor.fragments.size === beats.length && actor.continuous) {
        notes.record(rainNote(actor.rainId, actor.spot, [...actor.fragments], true, actor.time), true);
      }
      actor = null;
      return null;
    }
    const frame = pose(actor, now, sample.pos);
    const present = sample.worldStage === 'W4' && !sample.conflict && sample.present !== false;
    const visible = present && frame.distance <= 32 && frame.opacity > .05
      && (sample.canSee ? sample.canSee(frame) : sample.visible === true);
    const steps = present && frame.phase === 'steps' && frame.distance < 10
      && (sample.subtitles || sample.audible);
    const witnessed = visible || steps;
    if (!witnessed && frame.opacity > .05) actor.continuous = false;
    if (witnessed && !actor.fragments.has(frame.phase)) {
      if (!demoMode && !history.has(actor.id)) {
        history.add(actor.id);
        writeStored(storage, HISTORY_KEY, [...history]);
      }
      if (actor.id === FRIEND && !actor.fragments.size) {
        notes.record({
          id: FRIEND, kind: 'friend', title: '堤上晨雾', place: '压堤桥柳畔',
          time: '清晨 · 薄雾', text: '清晨，压堤桥柳畔，雾中一袭青衫。',
        });
      }
      actor.fragments.add(frame.phase);
      if (actor.id === BAI) {
        notes.record(rainNote(actor.rainId, actor.spot, [...actor.fragments], false, actor.time), true);
      }
    }
    return { ...frame, visible, steps: Boolean(steps) };
  }

  function tick(input) {
    // 01. All durations, including re-entry and rain gaps, use elapsed game seconds.
    now = Math.max(now, input.now ?? now + input.dt);
    const sample = { ...weatherAt(now), ...input, now };
    const wet = sample.intensity >= .6;
    const raining = sampleRain(wet);
    const { roof, dwell } = shelter(sample, raining);
    const willow = willowLocation(sample.campaignState?.willowSpot);
    const range = distanceM(sample.pos, willow);
    const modern = sample.worldStage === 'W4';
    const awake = modern && sample.campaignState?.awakened === true;
    const returned = awake && departed && range <= 22 && sample.clearanceM <= 9
      && (demoMode || sample.travelling !== false);
    if (!awake || returned) departed = false;
    else if (range >= 50 && sample.travelling !== false) departed = true;

    // 02. Check era, role, source, location, weather and free standing room.
    const available = modern && sample.identity !== 'song' && sample.reviewed !== false
      && sample.standing !== false && sample.present !== false;
    const bai = available && raining && roof?.region === '孤山' && dwell >= 12
      && roof.safeCapacity - (sample.occupied?.[roof.id] ?? 0) >= 2;
    const friend = available && returned && sample.period === 'dawn_mist' && !wet;

    // 03. Never retry a resolved rain group, even if nobody was drawn.
    const eligible = id => (demoMode || !history.has(id))
      && !actor && !sample.conflict && !sample.busy?.includes(id);
    let chosen = null;
    // 04. The return is a fixed hidden scene. Only the rain group takes a lottery.
    if (friend && !friendAttempted && eligible(FRIEND)) {
      friendAttempted = true;
      chosen = FRIEND;
    } else if (bai && !rain.draw && eligible(BAI)) {
      rain.draw = {
        ...draw(seed ?? Math.floor(Math.random() * 4294967296)),
        at: now, buildingId: roof.id,
      };
      dirty = true;
      if (rain.draw.result === BAI) chosen = BAI;
    }
    // 05. A failed path consumes the draw without reserving a performer.
    if (chosen) {
      actor = placement(chosen, roof, willow, now, sample);
      if (actor && chosen === BAI) {
        actor.rainId = rain.id;
        actor.time = rain.time;
      }
    }
    // 06. The camera affects testimony only. It cannot change the actor's clock.
    const frame = observe(sample);
    if (dirty || now - lastSave >= 5) save();
    return {
      now, wet, wind: sample.wind, period: sample.period, rainId: rain?.id, raining,
      completed: Boolean(rain?.completed), draw: rain?.draw, roof, recommendation, frame, dwell,
    };
  }
  function resetHistory() {
    if (demoMode) return;
    history.clear();
    friendAttempted = false;
    try {
      storage?.removeItem(HISTORY_KEY);
    } catch {
      writeStored(storage, HISTORY_KEY, []);
    }
  }

  return {
    tick, save, notes, demoMode, resetHistory,
    history: () => [...history],
    get now() { return now; },
  };
}

// Temporary tracking borrows the focus. A later player selection always wins.
export function createShelterTracking() {
  let prior = null;
  let id = null;
  return {
    get id() { return id; },
    start(spot, route) {
      if (!id) prior = route;
      id = spot.id;
    },
    finish(current, valid) {
      const restore = current ?? (prior && valid(prior) ? prior : null);
      id = null;
      prior = null;
      return restore;
    },
  };
}
