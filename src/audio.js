import { foliageGustEnvelope, foliageGustTiming, planShoreCluster, renderFoliageGustBuffer,
  renderShoreLapBuffer } from './soundscape-dsp.js';
import { audioLimits, relativePan, sampleBank, sampleFoliage, sampleShore, sampleWind,
  templeBellGain } from './soundscape-math.js';
import { meters } from './world.js';

const preferenceKey = 'west-lake-soundscape';
const fadeIn = 2;
const spatialInterval = 1 / 30;
const exitFade = .14;
const eventSampleRate = 24000;
const between = (low, high) => low + (high - low) * Math.random();
const randomSeed = () => Math.floor(Math.random() * 4294967296);

function readPreferences(defaultMuted) {
  try {
    const saved = JSON.parse(localStorage.getItem(preferenceKey));
    if (saved && Number.isFinite(saved.volume)) {
      return { muted: saved.muted === true, volume: Math.max(0, Math.min(1, saved.volume)) };
    }
  } catch { /* Storage can be disabled. */ }
  return { muted: defaultMuted, volume: .42 };
}

function windLoop(context) {
  const rate = 12000, length = rate * 11, blend = rate / 2;
  const buffer = context.createBuffer(1, length, rate);
  const raw = new Float32Array(length + blend);
  let seed = 51, body = 0;
  for (let i = 0; i < raw.length; i++) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    const white = seed / 2147483648 - 1;
    const time = i / rate;
    body += .065 * (white - body);
    const gust = .74 + .16 * Math.sin(time * 1.39) + .09 * Math.sin(time * 2.37 + 1);
    raw[i] = Math.tanh(body * 2.1 * gust);
  }
  const samples = buffer.getChannelData(0);
  samples.set(raw.subarray(0, length));
  for (let i = 0; i < blend; i++) {
    const mix = .5 - .5 * Math.cos(Math.PI * i / (blend - 1));
    samples[i] = raw[i + length] * (1 - mix) + raw[i] * mix;
  }
  return buffer;
}

function glide(param, value, time, constant = .055) {
  param.cancelScheduledValues(time);
  param.setTargetAtTime(value, time, constant);
}

function ramp(param, value, time, seconds) {
  if (param.cancelAndHoldAtTime) param.cancelAndHoldAtTime(time);
  else {
    const current = param.value;
    param.cancelScheduledValues(time);
    param.setValueAtTime(current, time);
  }
  param.linearRampToValueAtTime(value, time + seconds);
}

function spatialBus(context, output) {
  const input = context.createGain();
  const panner = context.createStereoPanner();
  input.gain.value = 0;
  input.connect(panner).connect(output);
  return { gain: input.gain, pan: panner.pan, input, level: 0, side: 0 };
}

function steer(bus, level, pan, time) {
  if (bus.level !== level) {
    if (level === 0) ramp(bus.gain, 0, time, exitFade);
    else glide(bus.gain, level, time);
    bus.level = level;
  }
  if (bus.side !== pan) {
    glide(bus.pan, pan, time);
    bus.side = pan;
  }
}

function createGraph(context) {
  const master = context.createGain();
  master.gain.value = 0;
  const compressor = context.createDynamicsCompressor();
  compressor.threshold.value = -15;
  compressor.knee.value = 12;
  compressor.ratio.value = 5;
  compressor.attack.value = .012;
  compressor.release.value = .24;
  const ceiling = context.createWaveShaper();
  const curve = new Float32Array(4097);
  const limit = audioLimits.outputPeak;
  for (let i = 0; i < curve.length; i++) {
    curve[i] = limit * Math.tanh((2 * i / (curve.length - 1) - 1) / limit);
  }
  ceiling.curve = curve;
  master.connect(compressor).connect(ceiling).connect(context.destination);

  const wind = spatialBus(context, master);
  const source = context.createBufferSource();
  source.buffer = windLoop(context);
  source.loop = true;
  const highpass = context.createBiquadFilter(), lowpass = context.createBiquadFilter();
  highpass.type = 'highpass';
  highpass.frequency.value = 75;
  highpass.Q.value = .65;
  lowpass.frequency.value = 620;
  lowpass.Q.value = .60;
  source.connect(highpass).connect(lowpass).connect(wind.input);
  source.start();
  return { master, wind, shore: spatialBus(context, master), foliage: spatialBus(context, master),
    bell: spatialBus(context, master), bird: spatialBus(context, master) };
}

function playBuffer(context, bus, samples) {
  const buffer = context.createBuffer(1, samples.length, eventSampleRate);
  buffer.getChannelData(0).set(samples);
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.connect(bus.input);
  source.onended = () => source.disconnect();
  const start = context.currentTime;
  source.start(start);
  return { source, start, end: start + buffer.duration, fading: false };
}

function fadeEvent(event, time) {
  event.fading = true;
  event.end = Math.min(event.end, time + exitFade);
  event.source.stop(event.end);
}

function eventStatus(event, nextAt, time) {
  if (event && time < event.end) {
    return { state: event.fading ? 'fading' : 'playing', remaining: event.end - time };
  }
  return nextAt === null ? { state: 'idle', remaining: 0 }
    : { state: 'waiting', remaining: Math.max(0, nextAt - time) };
}

function tone(context, bus, at, duration, high, low, strength, attack) {
  const oscillator = context.createOscillator(), envelope = context.createGain();
  oscillator.frequency.setValueAtTime(high, at);
  oscillator.frequency.exponentialRampToValueAtTime(low, at + duration);
  envelope.gain.setValueAtTime(0, at);
  envelope.gain.linearRampToValueAtTime(strength, at + attack);
  envelope.gain.exponentialRampToValueAtTime(.0001, at + duration);
  envelope.gain.linearRampToValueAtTime(0, at + duration + .03);
  oscillator.connect(envelope).connect(bus.input);
  oscillator.start(at);
  oscillator.stop(at + duration + .03);
  oscillator.onended = () => { oscillator.disconnect(); envelope.disconnect(); };
}

export function createSoundscape({ defaultMuted = false } = {}) {
  const Context = globalThis.AudioContext ?? globalThis.webkitAudioContext;
  const supported = typeof Context === 'function' && !!Context.prototype.createStereoPanner;
  const preferences = readPreferences(defaultMuted);
  const pose = {}, bank = {};
  const mix = { foliageGain: 0, foliagePan: 0, nearbyTreeCount: 0, shoreGain: 0, shorePan: 0,
    windGain: 0, bellGain: 0, birdGain: 0 };
  let context, graph, unlocked = false, resuming, fadeInUntil = 0;
  let trees, bankDistance, temple;
  let nextWrite = 0, nextBell = Infinity, nextBird = Infinity;
  let bellUntil = 0, birdUntil = 0, birdPan = 0;
  let gust = null, nextGustAt = null, gustRestUntil = 0;
  let lap = null, nextLapAt = null, cluster = [];
  let oldBankX, oldBankZ, environmentPan = 0, templeGain = 0;
  let nextStep = 0, nextDrop = 0;
  let weatherBus;

  function masterLevel(seconds) {
    if (!graph) return;
    const time = context.currentTime;
    const level = preferences.muted ? 0 : audioLimits.master * preferences.volume;
    ramp(graph.master.gain, level, time, level > 0 ? Math.max(seconds, fadeInUntil - time) : seconds);
  }

  function unlock() {
    if (!supported || resuming || unlocked && context.state === 'running') return;
    try {
      context ??= new Context({ latencyHint: 'interactive' });
      resuming = context.resume().then(() => {
        if (context.state !== 'running') return;
        if (!graph) {
          graph = createGraph(context);
          fadeInUntil = context.currentTime + fadeIn;
          masterLevel(fadeIn);
        }
        unlocked = true;
      }).catch(error => console.warn('声景暂时无法启动', error)).finally(() => { resuming = null; });
    } catch (error) {
      console.warn('声景暂时无法启动', error);
    }
  }

  function updateFoliage(time, eligible) {
    if (gust && time >= gust.end) gust = null;
    if (!eligible) {
      if (gust && !gust.fading) {
        fadeEvent(gust, time);
        gustRestUntil = gust.end + gust.rest;
      }
      nextGustAt = null;
    } else {
      nextGustAt ??= Math.max(time + between(5, 14), gustRestUntil);
      if (!gust && time >= nextGustAt) {
        const seed = randomSeed();
        const timing = foliageGustTiming(seed);
        const samples = renderFoliageGustBuffer(eventSampleRate, undefined, seed);
        gust = { ...playBuffer(context, graph.foliage, samples), timing, rest: between(18, 42) };
        gustRestUntil = gust.end + gust.rest;
        nextGustAt = gustRestUntil;
      }
    }
    steer(graph.foliage, eligible && !gust?.fading ? mix.foliageGain : 0, mix.foliagePan, time);
  }

  function updateShore(time, eligible) {
    if (lap && time >= lap.end) lap = null;
    if (!eligible) {
      if (lap && !lap.fading) fadeEvent(lap, time);
      nextLapAt = null;
      cluster = [];
    } else {
      nextLapAt ??= time + between(.5, 1.25);
      if (!lap && time >= nextLapAt) {
        if (!cluster.length) cluster = planShoreCluster(randomSeed());
        const { seed, strength, panOffset } = cluster.shift();
        const samples = renderShoreLapBuffer(eventSampleRate, seed, strength);
        lap = { ...playBuffer(context, graph.shore, samples), strength, panOffset };
        const nextLap = cluster[0];
        nextLapAt = nextLap ? lap.start + nextLap.delay : lap.end + between(1.8, 4.5);
      }
    }
    const side = Math.max(-1, Math.min(1, mix.shorePan + (lap?.panOffset ?? 0)));
    steer(graph.shore, eligible && !lap?.fading ? mix.shoreGain : 0, side, time);
  }

  function accents(time, audible) {
    if (audible && templeGain > 0 && time >= nextBell) {
      bellUntil = time + 4;
      nextBell = time + between(32, 42);
      for (const [hz, duration, strength] of [[205, 3.9, .47], [318, 2.8, .23], [473, 1.85, .14], [686, 1.2, .068]]) {
        tone(context, graph.bell, time, duration, hz, hz * .998, strength, .145);
      }
    }
    if (audible && mix.nearbyTreeCount >= 3 && time >= nextBird) {
      birdUntil = time + .75;
      nextBird = time + between(18, 30);
      birdPan = mix.foliagePan;
      tone(context, graph.bird, time, .135, 1380, 1190, .40, .032);
      tone(context, graph.bird, time + .22, .16, 1530, 1310, .32, .037);
      tone(context, graph.bird, time + .43, .19, 1460, 1100, .24, .038);
    }
    mix.bellGain = audible && time < bellUntil ? templeGain : 0;
    mix.birdGain = audible && time < birdUntil && mix.nearbyTreeCount >= 3
      ? audioLimits.bird * mix.foliageGain / audioLimits.foliage : 0;
    steer(graph.bell, mix.bellGain, environmentPan, time);
    steer(graph.bird, mix.birdGain, birdPan, time);
  }

  return {
    supported,
    preferences: () => ({ ...preferences }),
    unlock,
    setPreferences(patch) {
      const before = preferences.muted ? 0 : preferences.volume;
      if (typeof patch.muted === 'boolean') preferences.muted = patch.muted;
      if (Number.isFinite(patch.volume)) preferences.volume = Math.max(0, Math.min(1, patch.volume));
      try { localStorage.setItem(preferenceKey, JSON.stringify(preferences)); } catch { /* Optional storage. */ }
      if (before !== (preferences.muted ? 0 : preferences.volume)) masterLevel(.12);
    },
    setEnvironment(treeIndex, distance, bell) {
      trees = treeIndex;
      bankDistance = distance;
      temple = bell;
      pose.x = oldBankX = undefined;
    },
    update(camera, weather) {
      if (!trees) return;
      const { x, y, z } = camera.position;
      const matrix = camera.matrixWorld.elements;
      const rightX = matrix[0], rightZ = matrix[2];
      if (x !== pose.x || y !== pose.y || z !== pose.z || rightX !== pose.rightX || rightZ !== pose.rightZ) {
        Object.assign(pose, { x, y, z, rightX, rightZ });
        sampleFoliage(trees, pose, mix);
        const altitude = y - meters(.04);
        if (altitude < meters(24) && (x !== oldBankX || z !== oldBankZ)) {
          sampleBank(bankDistance, x, z, bank);
          oldBankX = x;
          oldBankZ = z;
        }
        sampleShore(bank, altitude, rightX, rightZ, mix);
        mix.windGain = sampleWind(altitude);
        const dx = temple.x - x, dz = temple.z - z;
        templeGain = templeBellGain(Math.hypot(dx, temple.y - y, dz));
        environmentPan = templeGain ? relativePan(dx, dz, rightX, rightZ) : 0;
      }
      if (!unlocked || context.state !== 'running') return;
      const time = context.currentTime;
      if (time < nextWrite) return;
      nextWrite = time + spatialInterval;
      const audible = !preferences.muted && preferences.volume > 0;
      updateFoliage(time, audible && mix.nearbyTreeCount > 0);
      updateShore(time, audible && mix.shoreGain > 0);
      const gustGain = weather?.wind ? .09 : weather?.wet ? .05 : 0;
      steer(graph.wind, audible ? mix.windGain + gustGain : 0, 0, time);
      if (audible && weather?.wet) {
        weatherBus ??= spatialBus(context, graph.master);
        steer(weatherBus, .46, -.22, time);
        if (weather.steps && time >= nextStep) {
          tone(context, weatherBus, time, .16, 165, 58, .11, .012);
          nextStep = time + .59;
        }
        if (weather.roof && time >= nextDrop) {
          tone(context, weatherBus, time, .07, between(950, 1450), 520, .038, .004);
          nextDrop = time + between(.12, .43);
        }
      }
      if (nextBell === Infinity) nextBell = time + 3.5;
      if (nextBird === Infinity) nextBird = time + 4.5;
      accents(time, audible);
    },
    debug() {
      const time = context?.currentTime ?? 0;
      const running = context?.state === 'running';
      const gustEnvelope = gust && time < gust.end ? foliageGustEnvelope(time - gust.start, gust.timing) : 0;
      const lapStrength = lap && time < lap.end ? lap.strength : 0;
      const levels = Object.freeze({
        wind: running ? graph?.wind.gain.value ?? 0 : 0,
        foliage: running && gustEnvelope ? graph.foliage.gain.value * gustEnvelope : 0,
        shore: running && lapStrength ? graph.shore.gain.value * lapStrength : 0,
        bell: running && time < bellUntil ? graph.bell.gain.value : 0,
        bird: running && time < birdUntil ? graph.bird.gain.value : 0,
      });
      return Object.freeze({
        supported, state: context?.state ?? (supported ? 'suspended' : 'unsupported'), unlocked,
        ...preferences, masterGain: graph?.master.gain.value ?? 0, ...mix, levels,
        foliage: Object.freeze(eventStatus(gust, nextGustAt, time)),
        shore: Object.freeze({ ...eventStatus(lap, nextLapAt, time), remainingLaps: cluster.length,
          pan: graph?.shore.side ?? 0 }),
      });
    },
  };
}
