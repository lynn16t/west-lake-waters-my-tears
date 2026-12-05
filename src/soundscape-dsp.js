const tau = 2 * Math.PI;
const clampUnit = value => Math.max(0, Math.min(1, value));
const ease = t => t * t * (3 - 2 * t);
const between = (random, low, high) => low + (high - low) * random();

function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

// RBJ biquads, in transposed direct form II.
function biquad(sampleRate, frequency, type, q = Math.SQRT1_2) {
  let b0, b1, b2, a1, a2;
  let s1 = 0, s2 = 0;
  function tune(hz) {
    const angle = tau * Math.min(hz / sampleRate, .45);
    const cosine = Math.cos(angle);
    const alpha = Math.sin(angle) / (2 * q);
    const scale = 1 / (1 + alpha);
    if (type === 'bandpass') {
      b0 = alpha * scale;
      b1 = 0;
      b2 = -b0;
    } else {
      const highpass = type === 'highpass';
      b0 = (1 + (highpass ? cosine : -cosine)) * .5 * scale;
      b1 = (highpass ? -2 : 2) * b0;
      b2 = b0;
    }
    a1 = -2 * cosine * scale;
    a2 = (1 - alpha) * scale;
  }
  function process(input) {
    const output = b0 * input + s1;
    s1 = b1 * input - a1 * output + s2;
    s2 = b2 * input - a2 * output;
    return output;
  }
  tune(frequency);
  return { process, tune };
}

function band(sampleRate, low, high) {
  const removeBass = biquad(sampleRate, low, 'highpass').process;
  const removeTreble = biquad(sampleRate, high, 'lowpass').process;
  return input => removeTreble(removeBass(input));
}

function butterworth(sampleRate, frequency, type, order) {
  const sections = Array.from({ length: order / 2 }, (_, index) => {
    const q = .5 / Math.cos(Math.PI * (index + .5) / order);
    return biquad(sampleRate, frequency, type, q).process;
  });
  return input => {
    for (const section of sections) input = section(input);
    return input;
  };
}

// Smooth, irregular gains for groups of leaves or small ripples.
function grainMotion(random, minRate, maxRate, low, high) {
  let from = between(random, low, high), to = between(random, low, high);
  let start = 0, end = 1 / between(random, minRate, maxRate);
  return time => {
    while (time >= end) {
      start = end;
      end += 1 / between(random, minRate, maxRate);
      from = to;
      to = between(random, low, high);
    }
    return from + (to - from) * ease((time - start) / (end - start));
  };
}

function shoreLapTiming(seed) {
  const random = seededRandom(seed ^ 0xa7314e59);
  const attack = between(random, .020, .045);
  const wash = between(random, .140, .280);
  const release = between(random, .060, .134);
  return { attack, wash, release, duration: attack + wash + release };
}

function addMicrobubbles(samples, sampleRate, random, attack, wash) {
  if (random() > .70) return;
  const count = Math.floor(between(random, 2, 6));
  for (let index = 0; index < count; index++) {
    const position = (index + between(random, .1, .9)) / count;
    const start = Math.round((attack + wash * (.12 + .65 * position)) * sampleRate);
    const duration = between(random, .012, .028);
    const frequency = between(random, 600, 1300);
    const rise = between(random, .15, .30);
    const strength = between(random, .004, .013) * (1 - .55 * position);
    for (let i = 0; i < duration * sampleRate; i++) {
      const time = i / sampleRate;
      const progress = time / duration;
      const phase = tau * frequency * time * (1 + .5 * rise * progress);
      const envelope = ease(clampUnit(time / .003)) * ease(1 - progress) * Math.exp(-2 * progress);
      samples[start + i] += strength * envelope * Math.sin(phase);
    }
  }
}

// Mono Float32 PCM. The variant is the relative strength of this lap in its cluster.
export function renderShoreLapBuffer(sampleRate, seed, variant = 1) {
  const random = seededRandom(seed);
  const { attack, wash, release, duration } = shoreLapTiming(seed);
  const contactLength = between(random, .053, .088);
  const washRise = between(random, .034, .055);
  const samples = new Float32Array(Math.ceil(sampleRate * duration));
  const swell = band(sampleRate, 400, 950);
  const contact = band(sampleRate, 480, 1800);
  const wetBody = biquad(sampleRate, between(random, 800, 1000), 'bandpass', 1.4).process;
  const wetEdge = biquad(sampleRate, between(random, 1450, 1720), 'bandpass', 1.5).process;
  const softenSplash = biquad(sampleRate, 2280, 'lowpass').process;
  const washHighpass = biquad(sampleRate, 390, 'highpass').process;
  const washLowpass = biquad(sampleRate, 1600, 'lowpass');
  const ripples = grainMotion(seededRandom(seed ^ 0xac89c743), 16, 32, .64, 1.22);
  const removeRumble = butterworth(sampleRate, 235, 'highpass', 4);
  const strength = clampUnit(variant / 1.1) * 1.1;
  addMicrobubbles(samples, sampleRate, seededRandom(seed ^ 0x709c0b63), attack, wash);

  for (let i = 1; i < samples.length - 1; i++) {
    const time = i / sampleRate;
    const white = 2 * random() - 1;
    const crest = ease(clampUnit((time - attack * .32) / (attack * .68)));
    const contactProgress = clampUnit((time - attack) / contactLength);
    const contactGain = crest * ease(1 - contactProgress) * Math.exp(-1.7 * contactProgress);
    const lift = .18 * swell(white) * ease(clampUnit(time / (attack * .56))) * (1 - crest);
    const splash = contactGain * softenSplash(.64 * contact(white) + .22 * wetBody(white) + .15 * wetEdge(white));

    const washTime = Math.max(0, time - attack * .67);
    const washProgress = washTime / wash;
    const fade = ease(clampUnit((duration - time) / release));
    washLowpass.tune(1600 * (550 / 1600) ** ease(clampUnit(washProgress)));
    const backwash = washLowpass.process(washHighpass(2 * random() - 1));
    const washGain = .59 * ease(clampUnit(washTime / washRise)) * Math.exp(-2.25 * washProgress);
    samples[i] = strength * fade * removeRumble(lift + splash + backwash * washGain * ripples(time) + samples[i]);
  }
  return samples;
}

export function planShoreCluster(seed, count) {
  const random = seededRandom(seed);
  const choice = random();
  count ??= choice < .28 ? 1 : choice < .80 ? 2 : 3;
  let minDelay = 0;
  return Array.from({ length: count }, (_, index) => {
    const delay = index === 0 ? 0 : between(random, minDelay, .68);
    const seed = Math.floor(random() * 4294967296);
    const strength = index === 0 ? between(random, .86, 1.07) : between(random, .58, .96);
    const panOffset = between(random, -.12, .12);
    // Let each retreat finish before the next lap starts, including sample rounding.
    minDelay = Math.max(.32, shoreLapTiming(seed).duration + .01);
    return { delay, seed, strength, panOffset };
  });
}

// Mono Float32 PCM including the silent spaces between laps.
export function renderShoreClusterBuffer(sampleRate, seed, count) {
  let at = 0;
  const laps = planShoreCluster(seed, count).map(lap => {
    at += Math.round(lap.delay * sampleRate);
    return { at, pcm: renderShoreLapBuffer(sampleRate, lap.seed, lap.strength) };
  });
  const last = laps.at(-1);
  const samples = new Float32Array(last ? last.at + last.pcm.length : 0);
  for (const lap of laps) samples.set(lap.pcm, lap.at);
  return samples;
}

export function foliageGustTiming(seed, duration) {
  const random = seededRandom(seed);
  const attack = between(random, 1.5, 2.4);
  const sustain = between(random, 2.2, 4.0);
  const release = between(random, 1.8, 2.8);
  const naturalDuration = attack + sustain + release;
  const scale = duration === undefined ? 1 : duration / naturalDuration;
  return { attack: attack * scale, sustain: sustain * scale, release: release * scale,
    duration: duration ?? naturalDuration };
}

export function foliageGustEnvelope(time, { attack, release, duration }) {
  return ease(clampUnit(Math.min(time / attack, (duration - time) / release)));
}

function leafStream(sampleRate, seed, frequency, q, gain) {
  const noise = seededRandom(seed);
  const motion = seededRandom(seed ^ 0x8cc98fe9);
  const grain = grainMotion(motion, 7, 19, .24, 1.12);
  const swayRate = tau * between(motion, .4, 1.3);
  const phase = between(motion, 0, tau);
  const bandIn = biquad(sampleRate, frequency, 'bandpass', q).process;
  const bandOut = biquad(sampleRate, frequency, 'bandpass', q).process;
  return time => {
    const sway = .76 + .24 * Math.sin(swayRate * time + phase);
    const rustle = bandOut(bandIn(2 * noise() - 1));
    return gain * sway * grain(time) * rustle;
  };
}

// Passing undefined for duration preserves the seeded attack, sustain and release lengths.
export function renderFoliageGustBuffer(sampleRate, duration, seed) {
  const timing = foliageGustTiming(seed, duration);
  const random = seededRandom(seed ^ 0x5ad36e71);
  const leaves = [[1350, 2.0, .57], [2100, 2.2, .68], [3050, 2.6, .62], [3900, 3, .46]]
    .map(([frequency, q, gain]) => leafStream(sampleRate, Math.floor(random() * 4294967296), frequency, q, gain));
  const removeWind = butterworth(sampleRate, 1170, 'highpass', 8);
  const softenTreble = butterworth(sampleRate, 4200, 'lowpass', 4);
  const samples = new Float32Array(Math.round(sampleRate * timing.duration));
  for (let i = 1; i < samples.length - 1; i++) {
    const time = i / sampleRate;
    let rustle = 0;
    for (const leaf of leaves) rustle += leaf(time);
    const envelope = foliageGustEnvelope(time, timing);
    samples[i] = envelope * softenTreble(removeWind(rustle));
  }
  return samples;
}
