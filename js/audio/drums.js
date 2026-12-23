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

/** Samples for one drum, peak-normalised, with a short fade so the end never clicks. */
export function renderDrum(id, sampleRate) {
  const seed = 1000 + KIT.findIndex((d) => d.id === id);
  const [seconds, sample] = RECIPES[id](sampleRate, mulberry32(seed));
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

const samples = new Map();

export function drumBuffers(ctx) {
  if (!samples.has(ctx.sampleRate)) {
    samples.set(ctx.sampleRate, KIT.map((d) => renderDrum(d.id, ctx.sampleRate)));
  }
  return new Map(KIT.map((drum, i) => {
    const data = samples.get(ctx.sampleRate)[i];
    const buffer = ctx.createBuffer(1, data.length, ctx.sampleRate);
    buffer.copyToChannel(data, 0);
    return [drum.pitch, { buffer, gain: drum.gain }];
  }));
}
