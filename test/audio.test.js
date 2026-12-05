import assert from 'node:assert/strict';
import { access } from 'node:fs/promises';
import test from 'node:test';
import * as T from 'three';
import { createSoundscape } from '../src/audio.js';
import { keepSceneryPlants } from '../src/building-collision.js';
import { createInkTree, finishPlantBatch } from '../src/ink-flora.js';
import { historicBankDistance, historicShore, modernBankDistance, modernCoast } from '../src/lake-layout.js';
import { foliageGustTiming, planShoreCluster, renderFoliageGustBuffer, renderShoreClusterBuffer,
  renderShoreLapBuffer } from '../src/soundscape-dsp.js';
import { audioLimits, indexTreeCrowns, sampleBank, sampleFoliage, sampleShore, sampleWind,
  templeBellGain } from '../src/soundscape-math.js';
import { sceneTreeIndex } from '../src/soundscape-trees.js';
import { meters } from '../src/world.js';

const pose = (x, y, z) => ({ x: meters(x), y: meters(y), z: meters(z), rightX: 1, rightZ: 0 });
const noTrees = { nearbyTreeCount: 0, foliageGain: 0, foliagePan: 0 };

test('湖心、无树空地和高空的树梢增益归零，林地声像随朝向改变', () => {
  const index = indexTreeCrowns([-12, -9, -5].map(x => ({
    x: meters(x), z: meters(-4), bottom: meters(4), top: meters(9), radius: meters(3),
  })));
  assert.deepEqual(sampleFoliage(index, pose(0, 2, 60)), noTrees);
  assert.deepEqual(sampleFoliage(index, pose(0, 310, 0)), noTrees);
  const left = sampleFoliage(index, pose(0, 2, 0));
  const right = sampleFoliage(index, { ...pose(0, 2, 0), rightX: -1 });
  assert.equal(left.nearbyTreeCount, 3);
  assert.ok(left.foliageGain > 0 && left.foliageGain < audioLimits.foliage);
  assert.ok(left.foliagePan < 0 && right.foliagePan === -left.foliagePan);
  assert.ok(sampleFoliage(index, pose(0, 6, 0)).foliageGain > left.foliageGain);
});

test('树冠索引读取净空裁剪后的场景实例，忽略草地和远景渲染副本', t => {
  t.mock.method(T.TextureLoader.prototype, 'load', () => new T.Texture());
  const vegetation = new T.Group(), scenery = new T.Group();
  const batch = createInkTree('broad', 2);
  const matrix = new T.Matrix4().makeScale(meters(9), meters(9), meters(9));
  batch.setMatrixAt(0, matrix.clone().setPosition(meters(-80), 0, 0));
  batch.setMatrixAt(1, matrix.clone().setPosition(meters(4), 0, 0));
  finishPlantBatch(batch, 2, 0);
  scenery.add(batch);
  scenery.updateMatrixWorld(true);
  keepSceneryPlants(scenery, (_bounds, trunk) => trunk.min.x > meters(-40), () => {});
  batch.visible = false;
  const distant = createInkTree('pine', 1);
  delete distant.userData.plantKind;
  distant.position.x = meters(-60);
  vegetation.add(distant);
  const grass = new T.Mesh();
  grass.userData.plantKind = 'grass';
  grass.position.x = meters(-60);
  vegetation.add(grass);
  const pine = createInkTree('pine');
  pine.scale.setScalar(meters(8));
  pine.position.x = meters(8);
  vegetation.add(pine);
  const index = sceneTreeIndex(vegetation, scenery);
  assert.equal(batch.count, 1);
  assert.equal(sampleFoliage(index, pose(0, 2, 0)).nearbyTreeCount, 2);
  assert.deepEqual(sampleFoliage(index, pose(-65, 2, 0)), noTrees);
});

test('历史与现代岸距限制拍岸声，水面方位随转身换边', () => {
  assert.deepEqual(sampleShore({}, meters(310), 1, 0), { shoreGain: 0, shorePan: 0 });
  for (const [boundary, distance] of [[modernCoast, modernBankDistance], [historicShore, historicBankDistance]]) {
    const index = boundary.findIndex(([x, z]) => Math.abs(sampleBank(distance, x, z).waterX) > meters(1));
    const [x, z] = boundary[index];
    const bank = sampleBank(distance, x, z);
    const near = sampleShore(bank, meters(2), 1, 0);
    assert.ok(near.shoreGain > 0 && Math.abs(near.shorePan) > .15);
    assert.equal(sampleShore(bank, meters(2), -1, 0).shorePan, -near.shorePan);
    assert.equal(sampleShore(bank, meters(310), 1, 0).shoreGain, 0);
    assert.equal(sampleShore(bank, meters(26), 1, 0).shoreGain, 0);
    assert.equal(sampleShore(sampleBank(distance, -64, 15), meters(2), 1, 0).shoreGain, 0);
    assert.equal(sampleShore(sampleBank(distance, 0, 0), meters(2), 1, 0).shoreGain, 0);
  }
});


function mockAudio(t) {
  const sources = [], gains = [], panners = [], shapers = [], oscillators = [], requests = [];
  const previousContext = globalThis.AudioContext;
  const previousStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  let current, saved, decodes = 0;
  class Param {
    level = 0;
    events = [];
    motion = null;
    get value() {
      if (!this.motion) return this.level;
      const { start, from, to, end } = this.motion;
      const progress = Math.min(1, Math.max(0, (current.currentTime - start) / (end - start)));
      return from + (to - from) * progress;
    }
    set value(value) { this.level = value; this.motion = null; }
    setValueAtTime(value, at) { this.value = value; this.events.push(['value', value, at]); }
    setTargetAtTime(value, at) { this.value = value; this.events.push(['target', value, at]); }
    linearRampToValueAtTime(value, at) {
      this.motion = { from: this.value, to: value, start: current.currentTime, end: at };
      this.events.push(['ramp', value, at]);
    }
    exponentialRampToValueAtTime(value, at) { this.events.push(['exponential', value, at]); }
    cancelScheduledValues() { this.value = this.value; }
    cancelAndHoldAtTime() { this.value = this.value; }
  }
  class Node {
    connect(node) { this.output = node; return node; }
    disconnect() { this.output = null; }
  }
  class Context {
    constructor() { current = this; }
    currentTime = 0;
    state = 'suspended';
    destination = new Node();
    async resume() { this.state = 'running'; }
    createGain() {
      const node = Object.assign(new Node(), { gain: new Param() });
      gains.push(node);
      return node;
    }
    createStereoPanner() {
      const node = Object.assign(new Node(), { pan: new Param() });
      panners.push(node);
      return node;
    }
    createDynamicsCompressor() {
      return Object.assign(new Node(), Object.fromEntries(['threshold', 'knee', 'ratio', 'attack', 'release']
        .map(key => [key, new Param()])));
    }
    createWaveShaper() { const shaper = new Node(); shapers.push(shaper); return shaper; }
    createBiquadFilter() { return Object.assign(new Node(), { frequency: new Param(), Q: new Param() }); }
    createBuffer(channels, size, sampleRate) {
      assert.equal(channels, 1);
      const pcm = new Float32Array(size);
      return { sampleRate, duration: size / sampleRate, getChannelData: () => pcm };
    }
    createBufferSource() {
      const node = Object.assign(new Node(), {
        loop: false,
        start(time) { this.started = time ?? current.currentTime; },
        stop(time) { this.stopped = time; },
      });
      sources.push(node);
      return node;
    }
    createOscillator() {
      const node = Object.assign(new Node(), { frequency: new Param(), start(time) { this.at = time; }, stop() {} });
      oscillators.push(node);
      return node;
    }
    async decodeAudioData() { decodes++; }
  }
  globalThis.AudioContext = Context;
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: () => saved, setItem: (_, value) => { saved = value; },
  } });
  t.mock.method(globalThis, 'fetch', async path => { requests.push(path); throw Error('Unexpected audio request'); });
  t.after(() => {
    if (previousContext === undefined) delete globalThis.AudioContext;
    else globalThis.AudioContext = previousContext;
    if (previousStorage) Object.defineProperty(globalThis, 'localStorage', previousStorage);
    else delete globalThis.localStorage;
  });
  return { sources, gains, panners, shapers, oscillators, requests,
    get context() { return current; }, get decodes() { return decodes; } };
}

function crown(x, z = 0) {
  return { x: meters(x), z: meters(z), radius: meters(2), bottom: meters(3), top: meters(8) };
}

function soundscapeRig(t, { crowns = [], bank = () => meters(80), temple = { x: 5, y: 0, z: 5 } } = {}) {
  const rig = mockAudio(t);
  const audio = createSoundscape();
  const camera = new T.PerspectiveCamera();
  audio.setEnvironment(indexTreeCrowns(crowns), bank, temple);
  return { rig, audio,
    async unlock() { audio.unlock(); await new Promise(setImmediate); },
    at(time, x, y = 2, z = 0, yaw = 0) {
      if (rig.context) rig.context.currentTime = time;
      camera.position.set(meters(x), meters(y), meters(z));
      camera.rotation.y = yaw;
      camera.updateMatrixWorld();
      audio.update(camera);
      return audio.debug();
    },
  };
}

test('声景等手势解锁并淡入 2 秒，记忆设置，全程无需取样或解码录音', async t => {
  t.mock.method(Math, 'random', () => .2);
  const { rig, audio, at, unlock } = soundscapeRig(t, { crowns: [crown(4)], bank: x => -x });
  assert.equal(at(0, 0).state, 'suspended');
  assert.equal(rig.context, undefined);
  await unlock();
  assert.equal(at(0, 0).state, 'running');
  assert.deepEqual(rig.gains[0].gain.events[0], ['ramp', audioLimits.master * .42, 2]);
  assert.equal(at(1, 0).masterGain, audioLimits.master * .42 / 2);
  assert.equal(at(2, 0).masterGain, audioLimits.master * .42);
  for (let time = 2.25; time < 45; time += .25) at(time, 0);
  assert.deepEqual(rig.requests, []);
  assert.equal(rig.decodes, 0);
  assert.ok(rig.sources.length > 2);
  for (const path of ['../src/poetry-voices.json', '../scripts/generate-poetry-voices.py', '../public/assets/audio/voices/']) {
    await assert.rejects(access(new URL(path, import.meta.url)), { code: 'ENOENT' });
  }
  const snapshot = audio.debug();
  for (const object of [snapshot, snapshot.levels, snapshot.foliage, snapshot.shore]) assert.ok(Object.isFrozen(object));
  assert.ok(rig.shapers[0].curve.at(-1) < audioLimits.outputPeak);
  audio.setPreferences({ muted: true, volume: 2 });
  assert.equal(at(45, 0).masterGain, 0);
  assert.deepEqual(createSoundscape().preferences(), { muted: true, volume: 1 });
});

test('无树开地、湖心与高空始终没有阵风，低空基础风声归零', async t => {
  const { rig, at, unlock } = soundscapeRig(t, { crowns: [crown(0)] });
  await unlock();
  for (const [time, x, y, z] of [[0, 60, 2, 0], [90, 60, 2, 0], [180, 0, 2, 200],
    [270, 0, 2, 200], [360, 0, 310, 0], [450, 0, 310, 0]]) {
    const state = at(time, x, y, z);
    assert.equal(state.nearbyTreeCount, 0);
    assert.equal(state.foliageGain, 0);
    assert.equal(state.levels.foliage, 0);
    assert.equal(state.foliage.state, 'idle');
    if (y < 24) assert.equal(state.levels.wind, 0);
  }
  assert.equal(rig.sources.length, 1);
  assert.equal(rig.sources[0].loop, true);
});

test('树叶按随机延迟和静默间隔触发，实际播放使用 DSP，飞离树冠限时淡出', async t => {
  const { rig, at, unlock } = soundscapeRig(t, { crowns: [crown(0)] });
  const draws = [.25, .10, .25, .90, .90];
  t.mock.method(Math, 'random', () => draws.shift() ?? .5);
  await unlock();
  at(0, 100);
  const entry = at(120, 0);
  assert.ok(entry.foliageGain > 0);
  assert.equal(entry.levels.foliage, 0);
  assert.deepEqual(entry.foliage, { state: 'waiting', remaining: 7.25 });
  assert.equal(at(127.20, 0).levels.foliage, 0);
  assert.equal(rig.sources.length, 1);
  assert.equal(at(127.28, 0).foliage.state, 'playing');
  const first = rig.sources[1];
  assert.equal(first.loop, false);
  assert.deepEqual(first.buffer.getChannelData(0),
    renderFoliageGustBuffer(first.buffer.sampleRate, undefined, Math.floor(.10 * 4294967296)));
  assert.ok(at(first.started + 2.5, 0).levels.foliage > 0);
  const end = first.started + first.buffer.duration;
  const rest = at(end + .05, 0);
  assert.equal(rest.levels.foliage, 0);
  assert.equal(rest.foliage.state, 'waiting');
  assert.ok(Math.abs(rest.foliage.remaining - 23.95) < 1e-9);
  assert.equal(at(end + 23.94, 0).levels.foliage, 0);
  assert.equal(rig.sources.length, 2);
  at(end + 24.04, 0);
  const second = rig.sources[2];
  assert.ok(second.started - end >= 18 && second.started - end <= 42);
  const active = at(second.started + 2.5, 0);
  assert.ok(active.levels.foliage > 0);
  const flight = second.started + 2.6;
  const leaving = at(flight, 0, 310);
  assert.equal(leaving.foliageGain, 0);
  assert.equal(leaving.foliage.state, 'fading');
  assert.ok(second.stopped > flight && second.stopped - flight <= .25);
  const easing = at(flight + .06, 0, 310);
  assert.ok(easing.levels.foliage > 0 && easing.levels.foliage < active.levels.foliage);
  assert.equal(at(flight + .25, 0, 310).levels.foliage, 0);
  const again = at(flight + .32, 0);
  assert.equal(again.foliage.state, 'waiting');
  assert.ok(again.foliage.remaining > 39 && again.foliage.remaining < 40);
  assert.equal(at(flight + 17, 0).levels.foliage, 0);
  const open = at(flight + 120, 100);
  assert.equal(open.foliage.state, 'idle');
  assert.equal(rig.sources.length, 3);
});

test('近岸轻拍分簇播放，声像随转身换边，离岸清除待播轻拍', async t => {
  const clusterSeed = 1600;
  t.mock.method(Math, 'random', () => clusterSeed / 4294967296);
  const { rig, at, unlock } = soundscapeRig(t, { bank: x => -x });
  await unlock();
  for (const [time, x, y] of [[0, 60, 2], [60, -60, 2], [120, 0, 35], [180, 0, 35]]) {
    const quiet = at(time, x, y);
    assert.equal(quiet.shoreGain, 0);
    assert.equal(quiet.shore.state, 'idle');
    assert.equal(quiet.levels.shore, 0);
  }
  assert.equal(rig.sources.length, 1);
  assert.equal(at(181, 0).shore.state, 'waiting');
  const hits = planShoreCluster(clusterSeed);
  assert.equal(hits.length, 3);
  const first = at(181.55, 0);
  assert.equal(first.shore.state, 'playing');
  assert.equal(first.shore.remainingLaps, 2);
  assert.ok(first.levels.shore > 0);
  assert.ok(first.shorePan > 0 && first.shore.pan > 0);
  const turned = at(181.60, 0, 2, 0, Math.PI);
  assert.ok(turned.shorePan < 0 && turned.shore.pan < 0 && rig.panners[1].pan.value < 0);
  assert.ok(Math.abs(turned.shore.pan - turned.shorePan) <= .12);
  for (let index = 0; index < hits.length; index++) {
    const hit = hits[index];
    const source = rig.sources[index + 1];
    assert.equal(source.loop, false);
    assert.deepEqual(source.buffer.getChannelData(0), renderShoreLapBuffer(source.buffer.sampleRate, hit.seed, hit.strength));
    const end = source.started + source.buffer.duration;
    assert.equal(at(end + .001, 0).levels.shore, 0);
    const next = hits[index + 1];
    if (next) {
      at(source.started + next.delay + .037, 0);
      const gap = rig.sources[index + 2].started - source.started;
      assert.ok(gap >= .32 && gap <= .68 + 1 / 30);
    } else {
      assert.equal(at(end + 1.79, 0).levels.shore, 0);
      assert.equal(rig.sources.length, 4);
      assert.equal(at(end + 1.83, 0).shore.state, 'playing');
      const departure = end + 1.88;
      const high = at(departure, 0, 50);
      assert.equal(high.shoreGain, 0);
      assert.equal(high.shore.remainingLaps, 0);
      assert.ok(rig.sources[4].stopped - departure <= .14 + 1e-9);
      assert.equal(at(departure + .25, 0, 50).levels.shore, 0);
      assert.equal(at(departure + 50, 80).shore.state, 'idle');
      assert.equal(rig.sources.length, 5);
    }
  }
});

function meanSquares(samples) {
  let sum = 0;
  for (const value of samples) sum += value ** 2;
  return sum / samples.length;
}

function spectrum(samples, sampleRate, windowed = false) {
  const size = 2 ** Math.ceil(Math.log2(samples.length));
  const real = new Float64Array(size), imaginary = new Float64Array(size);
  // Load samples in bit-reversed order for an in-place radix-2 FFT.
  for (let i = 0, reversed = 0; i < samples.length; i++) {
    const window = windowed ? .5 - .5 * Math.cos(2 * Math.PI * i / (samples.length - 1)) : 1;
    real[reversed] = samples[i] * window;
    let bit = size / 2;
    while (bit && (reversed & bit)) {
      reversed ^= bit;
      bit >>= 1;
    }
    reversed ^= bit;
  }
  for (let span = 2; span <= size; span *= 2) {
    const half = span / 2;
    for (let k = 0; k < half; k++) {
      const angle = -2 * Math.PI * k / span;
      const cos = Math.cos(angle), sin = Math.sin(angle);
      for (let i = k; i < size; i += span) {
        const j = i + half;
        const re = real[j] * cos - imaginary[j] * sin;
        const im = real[j] * sin + imaginary[j] * cos;
        real[j] = real[i] - re;
        imaginary[j] = imaginary[i] - im;
        real[i] += re;
        imaginary[i] += im;
      }
    }
  }
  const power = real.slice(0, size / 2 + 1).map((re, i) => {
    const mirror = i === 0 || i === size / 2 ? 1 : 2;
    return mirror * (re ** 2 + imaginary[i] ** 2);
  });
  const total = power.reduce((sum, value) => sum + value, 0);
  return { shares: power.map(value => value / total), binHz: sampleRate / size };
}

function bandShare({ shares, binHz }, low, high) {
  const bins = shares.subarray(Math.ceil(low / binHz), Math.ceil(high / binHz));
  return bins.reduce((sum, value) => sum + value, 0);
}

function narrowPeakShare({ shares, binHz }) {
  // A short note spreads across adjacent FFT bins. Measure a 36 Hz strip.
  const width = Math.max(1, Math.round(36 / binHz));
  let peak = 0, energy = 0;
  for (let i = 0; i < shares.length; i++) {
    energy += shares[i] - (shares[i - width] ?? 0);
    peak = Math.max(peak, energy);
  }
  return peak;
}

test('轻拍 DSP 柔起后回落，低于 150 Hz 的能量极低，簇内保留静默', () => {
  const rate = 24000;
  for (const seed of [0, 17, 1600, 65536, 0x2ab40ff1, 0xffffffff]) {
    const pcm = renderShoreLapBuffer(rate, seed);
    assert.ok(pcm.length / rate >= .22 && pcm.length / rate <= .46);
    assert.equal(pcm[0], 0);
    assert.equal(pcm.at(-1), 0);
    assert.ok(meanSquares(pcm) > .0007);
    assert.ok(Math.max(...pcm.map(Math.abs)) < .85);
    const lap = spectrum(pcm, rate);
    assert.ok(bandShare(lap, 0, 150) < .0001);
    assert.ok(bandShare(lap, 480, 1800) > .65);
    assert.ok(narrowPeakShare(lap) < .16);

    const lift = pcm.subarray(0, Math.round(.012 * rate));
    const contact = pcm.subarray(Math.round(.014 * rate), Math.round(.084 * rate));
    const wash = pcm.subarray(Math.round(.145 * rate), Math.round(.215 * rate));
    assert.ok(meanSquares(lift) < meanSquares(contact) * .15);
    assert.ok(meanSquares(wash) > meanSquares(contact) * .001);
    assert.ok(meanSquares(wash) < meanSquares(contact) * .25);
    const contactSpectrum = spectrum(contact, rate, true);
    const washSpectrum = spectrum(wash, rate, true);
    assert.ok(narrowPeakShare(contactSpectrum) < .20);
    assert.ok(bandShare(washSpectrum, 200, 950) > bandShare(contactSpectrum, 200, 950) + .20);
  }
  const seed = 1600;
  const cluster = renderShoreClusterBuffer(rate, seed);
  let offset = 0, priorEnd = 0;
  for (const hit of planShoreCluster(seed)) {
    if (priorEnd) assert.ok(hit.delay >= .32 && hit.delay <= .68);
    offset += Math.round(hit.delay * rate);
    const lap = renderShoreLapBuffer(rate, hit.seed, hit.strength);
    assert.ok(offset >= priorEnd);
    assert.ok(cluster.subarray(priorEnd, offset).every(sample => sample === 0));
    assert.deepEqual(cluster.subarray(offset, offset + lap.length), lap);
    priorEnd = offset + lap.length;
  }
  assert.equal(cluster.length, priorEnd);
  assert.deepEqual(renderShoreClusterBuffer(rate, seed), cluster);
  assert.notDeepEqual(renderShoreLapBuffer(rate, 1), renderShoreLapBuffer(rate, 2));
});

test('阵风 DSP 平滑起落，叶声分布在 1100–4500 Hz，支持 Node 按种子和指定时长复现', () => {
  const rate = 16000, seed = 9489371;
  const { attack, sustain, release, duration } = foliageGustTiming(seed);
  assert.ok(attack >= 1.5 && attack <= 2.4);
  assert.ok(sustain >= 2.2 && sustain <= 4.0);
  assert.ok(release >= 1.8 && release <= 2.8);
  const pcm = renderFoliageGustBuffer(rate, undefined, seed);
  const size = Math.round(rate * .25);
  const middle = Math.round(rate * (attack + sustain / 2));
  assert.equal(pcm.length, Math.round(rate * duration));
  assert.equal(pcm[0], 0);
  assert.equal(pcm.at(-1), 0);
  const middleEnergy = meanSquares(pcm.subarray(middle, middle + size));
  assert.ok(middleEnergy > .001);
  assert.ok(meanSquares(pcm.subarray(0, size)) < middleEnergy / 30);
  assert.ok(meanSquares(pcm.subarray(pcm.length - size)) < middleEnergy / 30);
  assert.deepEqual(renderFoliageGustBuffer(rate, undefined, seed), pcm);
  assert.equal(renderFoliageGustBuffer(rate, 6, seed).length, rate * 6);

  const browserRate = 24000;
  for (const variant of [0, seed, 0xffffffff]) {
    const gust = renderFoliageGustBuffer(browserRate, undefined, variant);
    const start = Math.round(foliageGustTiming(variant).attack * browserRate);
    const leafSpectrum = spectrum(gust.subarray(start, start + 2 * browserRate), browserRate, true);
    assert.ok(bandShare(leafSpectrum, 0, 950) < .001);
    assert.ok(bandShare(leafSpectrum, 1100, 4500) > .97);
    for (const [low, high] of [[1100, 1700], [1700, 2500], [2500, 3500], [3500, 4500]]) {
      assert.ok(bandShare(leafSpectrum, low, high) > .05);
    }
  }
});

test('净慈寺钟声相隔至少 32 秒，鸟鸣只在三棵以上树冠处出现且相隔至少 18 秒', async t => {
  t.mock.method(Math, 'random', () => 0);
  const { rig, at, unlock } = soundscapeRig(t, {
    crowns: [0, 4, 8, 100].map(x => crown(x)), temple: { x: 0, y: 0, z: 0 },
  });
  await unlock();
  at(0, 0);
  assert.equal(at(3.4, 0).bellGain, 0);
  assert.ok(at(3.6, 0).bellGain > 0);
  assert.equal(rig.oscillators.length, 4);
  const isolated = at(4.6, 100);
  assert.equal(isolated.nearbyTreeCount, 1);
  assert.equal(isolated.birdGain, 0);
  assert.equal(isolated.bellGain, 0);
  assert.equal(rig.oscillators.length, 4);
  assert.ok(at(5, 0).birdGain > 0);
  assert.equal(rig.oscillators.length, 7);
  assert.equal(at(5.3, 100).birdGain, 0);
  assert.equal(at(22.95, 0).birdGain, 0);
  assert.ok(at(23.05, 0).birdGain > 0);
  assert.equal(rig.oscillators.length, 10);
  assert.ok(rig.oscillators[7].at - rig.oscillators[4].at >= 18);
  assert.equal(at(35.55, 0).bellGain, 0);
  assert.ok(at(35.65, 0).bellGain > 0);
  assert.ok(rig.oscillators[10].at - rig.oscillators[0].at >= 32);
});

test('风声、远钟与鸟鸣维持轻柔的增益上限', () => {
  assert.equal(sampleWind(meters(2)), 0);
  assert.ok(sampleWind(meters(310)) < .005 && sampleWind(meters(310)) > sampleWind(meters(2)));
  assert.ok(audioLimits.master < .6 && audioLimits.outputPeak < .2);
  assert.ok(templeBellGain(meters(12)) > 0 && templeBellGain(meters(12)) < .04);
  assert.equal(templeBellGain(meters(55)), 0);
  assert.ok(audioLimits.bird < .025);
});

