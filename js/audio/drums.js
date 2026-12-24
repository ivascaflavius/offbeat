// Drum hits are calculated once into buffers. Playing a hit is then a single cheap node,
// and every device gets exactly the same samples.
import { mulberry32 } from '../music/random.js';
import { KIT } from '../../data/instruments.js';

function biquad(type, freq, q, sampleRate) {
  const w = (2 * Math.PI * Math.min(freq, sampleRate * 0.45)) / sampleRate;
  const alpha = Math.sin(w) / (2 * q);
  const c = Math.cos(w);
  const a0 = 1 + alpha;
  const [b0, b1, b2] = {
    highpass: [(1 + c) / 2, -(1 + c), (1 + c) / 2],
    bandpass: [alpha, 0, -alpha],
  }[type];
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  return (x) => {
    const y = (b0 * x + b1 * x1 + b2 * x2 + 2 * c * y1 - (1 - alpha) * y2) / a0;
    x2 = x1; x1 = x; y2 = y1; y1 = y;
    return y;
  };
}

const METAL = [2093, 3127, 4186, 5421, 6779, 8372];
const metal = (t) => {
  let sum = 0;
  for (const f of METAL) sum += (t * f) % 1 < 0.5 ? 1 : -1;
  return sum / METAL.length;
};

const RECIPES = {
  kick(sr, rnd) {
    let phase = 0;
    return [0.34, (t) => {
      phase += (2 * Math.PI * (49 + 95 * Math.exp(-t / 0.03) + 420 * Math.exp(-t / 0.0055))) / sr;
      const body = Math.sin(phase) * Math.exp(-Math.max(0, t - 0.035) / 0.075);
      const click = (rnd() * 2 - 1) * Math.exp(-t / 0.0014) * 0.3;
      return Math.tanh(2 * body + click) / Math.tanh(2);
    }];
  },
  clap(sr, rnd) {
    const band = biquad('bandpass', 1450, 0.8, sr);
    const cut = biquad('highpass', 600, 0.7, sr);
    return [0.5, (t) => {
      let env = 0;
      for (const at of [0, 0.011, 0.021]) if (t >= at) env = Math.exp(-(t - at) / 0.005);
      if (t >= 0.031) env = 0.85 * Math.exp(-(t - 0.031) / 0.055) + 0.15 * Math.exp(-(t - 0.031) / 0.14);
      return cut(band(rnd() * 2 - 1)) * env;
    }];
  },
  snare(sr, rnd) {
    const cut = biquad('highpass', 1400, 0.7, sr);
    let phase = 0;
    return [0.32, (t) => {
      phase += (2 * Math.PI * (178 + 90 * Math.exp(-t / 0.012))) / sr;
      return Math.sin(phase) * Math.exp(-t / 0.055) * 0.7 + cut(rnd() * 2 - 1) * Math.exp(-t / 0.085) * 0.6;
    }];
  },
  hat(sr, rnd) {
    const cut = biquad('highpass', 7600, 0.8, sr);
    return [0.12, (t) => cut(metal(t) * 0.6 + (rnd() * 2 - 1) * 0.7) * Math.exp(-t / 0.021)];
  },
  openhat(sr, rnd) {
    const cut = biquad('highpass', 6800, 0.8, sr);
    return [0.4, (t) => cut(metal(t) * 0.7 + (rnd() * 2 - 1) * 0.7) * Math.exp(-t / 0.095)];
  },
  shaker(sr, rnd) {
    const band = biquad('bandpass', 6500, 0.9, sr);
    return [0.14, (t) => band(rnd() * 2 - 1) * Math.min(1, t / 0.012) * Math.exp(-t / 0.032)];
  },
  ride(sr, rnd) {
    const cut = biquad('highpass', 4200, 0.8, sr);
    return [0.8, (t) => cut(metal(t) + (rnd() * 2 - 1) * 0.25) * (0.5 * Math.exp(-t / 0.03) + 0.5 * Math.exp(-t / 0.26))];
  },
  crash(sr, rnd) {
    const cut = biquad('highpass', 3200, 0.7, sr);
    return [2.2, (t) => cut(metal(t) * 0.4 + (rnd() * 2 - 1)) * Math.exp(-t / 0.5)];
  },
};

/* The other kits share most recipes and replace what gives them their character. */

/** A sine that drops in pitch, driven into a soft clip: every kick is one of these. */
const kick = ({ seconds, low, drops, hold, fade, drive, click }) => (sr, rnd) => {
  let phase = 0;
  return [seconds, (t) => {
    let hz = low;
    for (const [amount, time] of drops) hz += amount * Math.exp(-t / time);
    phase += (2 * Math.PI * hz) / sr;
    const body = Math.sin(phase) * Math.exp(-Math.max(0, t - hold) / fade);
    return Math.tanh(drive * body + (rnd() * 2 - 1) * Math.exp(-t / 0.002) * click) / Math.tanh(drive);
  }];
};
const snare = ({ hz, body, noise, bright, seconds }) => (sr, rnd) => {
  const cut = biquad('highpass', bright, 0.7, sr);
  let phase = 0;
  return [seconds, (t) => {
    phase += (2 * Math.PI * (hz + 70 * Math.exp(-t / 0.01))) / sr;
    return Math.sin(phase) * Math.exp(-t / body) * 0.7 + cut(rnd() * 2 - 1) * Math.exp(-t / noise) * 0.7;
  }];
};
const hiss = ({ from, fade, seconds, ring = 0.5 }) => (sr, rnd) => {
  const cut = biquad('highpass', from, 0.8, sr);
  return [seconds, (t) => cut(metal(t) * ring + (rnd() * 2 - 1) * 0.7) * Math.exp(-t / fade)];
};
/** Fewer steps and a slower sample rate, for the grain of old samplers. */
const dusty = (recipe) => (sr, rnd) => {
  const [seconds, sample] = recipe(sr, rnd);
  const every = Math.round(sr / 11025);
  let kept = 0;
  let count = 0;
  let smooth = 0;
  return [seconds, (t) => {
    const x = sample(t);
    if (count++ % every === 0) kept = Math.round(x * 40) / 40;
    smooth += 0.35 * (kept - smooth);
    return smooth;
  }];
};

const KITS = {
  'trance-kit': RECIPES,
  'house-kit': {
    ...RECIPES,
    kick: kick({ seconds: 0.42, low: 46, drops: [[70, 0.045], [180, 0.008]], hold: 0.05, fade: 0.1, drive: 1.5, click: 0.18 }),
    snare: snare({ hz: 200, body: 0.06, noise: 0.1, bright: 1800, seconds: 0.36 }),
    hat: hiss({ from: 8600, fade: 0.028, seconds: 0.14, ring: 0.8 }),
    openhat: hiss({ from: 7600, fade: 0.13, seconds: 0.5, ring: 0.9 }),
  },
  'hiphop-kit': {
    ...RECIPES,
    kick: kick({ seconds: 0.95, low: 41, drops: [[60, 0.03], [150, 0.007]], hold: 0.09, fade: 0.26, drive: 1.9, click: 0.12 }),
    snare: snare({ hz: 165, body: 0.075, noise: 0.13, bright: 1100, seconds: 0.45 }),
    hat: hiss({ from: 9200, fade: 0.016, seconds: 0.09, ring: 0.7 }),
    openhat: hiss({ from: 8000, fade: 0.11, seconds: 0.42, ring: 0.7 }),
  },
  'lofi-kit': {
    ...RECIPES,
    kick: dusty(kick({ seconds: 0.4, low: 52, drops: [[45, 0.03]], hold: 0.03, fade: 0.09, drive: 1.3, click: 0.05 })),
    snare: dusty(snare({ hz: 190, body: 0.05, noise: 0.08, bright: 900, seconds: 0.32 })),
    clap: dusty(RECIPES.clap),
    hat: dusty(hiss({ from: 5200, fade: 0.024, seconds: 0.12, ring: 0.2 })),
    openhat: dusty(hiss({ from: 4600, fade: 0.09, seconds: 0.36, ring: 0.2 })),
    ride: dusty(RECIPES.ride),
    crash: dusty(RECIPES.crash),
  },
};

/** Samples for one drum, peak-normalised, with a short fade so the end never clicks. */
export function renderDrum(id, sampleRate, kit = 'trance-kit') {
  const seed = 1000 + KIT.findIndex((d) => d.id === id);
  const [seconds, sample] = KITS[kit][id](sampleRate, mulberry32(seed));
  const out = new Float32Array(Math.ceil(seconds * sampleRate));
  let peak = 0;
  for (let i = 0; i < out.length; i++) {
    out[i] = sample(i / sampleRate);
    peak = Math.max(peak, Math.abs(out[i]));
  }
  const fade = Math.floor(0.01 * sampleRate);
  for (let i = 0; i < out.length; i++) {
    out[i] *= Math.min(1, (out.length - 1 - i) / fade) / peak;
  }
  return out;
}

const rendered = new Map();

/** A kit ready to play on a context: pitch -> { buffer, gain }. */
export function drumBuffers(ctx, kit = 'trance-kit') {
  const key = `${kit}@${ctx.sampleRate}`;
  if (!rendered.has(key)) rendered.set(key, KIT.map((d) => renderDrum(d.id, ctx.sampleRate, kit)));
  return new Map(KIT.map((drum, i) => {
    const data = rendered.get(key)[i];
    const buffer = ctx.createBuffer(1, data.length, ctx.sampleRate);
    buffer.copyToChannel(data, 0);
    return [drum.pitch, { buffer, gain: drum.gain }];
  }));
}
