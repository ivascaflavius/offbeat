// One synth voice: detuned saws, an optional sub, a low-pass filter and an envelope.
import { pitchToHz } from '../music/scales.js';
import { clamp } from '../state/project.js';

// Uneven spacing keeps seven saws from beating in an obvious pattern.
const SPREAD = {
  1: [0],
  2: [-1, 1],
  3: [-1, 0, 0.93],
  5: [-1, -0.46, 0, 0.51, 0.95],
  7: [-1, -0.57, -0.18, 0, 0.18, 0.56, 0.98],
};
// Where each saw's wave starts, as a fraction of a cycle. Fixed, so export matches playback.
const PHASES = [0.13, 0.71, 0.38, 0, 0.87, 0.52, 0.26];
const PARTIALS = 512;

export function sawWaves(ctx) {
  return PHASES.map((phase) => {
    const real = new Float32Array(PARTIALS);
    const imag = new Float32Array(PARTIALS);
    for (let n = 1; n < PARTIALS; n++) {
      real[n] = Math.sin(2 * Math.PI * n * phase) / n;
      imag[n] = Math.cos(2 * Math.PI * n * phase) / n;
    }
    return ctx.createPeriodicWave(real, imag);
  });
}

/** What the sound sliders do to an instrument. In the middle, nothing. */
function shaped(preset, params) {
  const at = (name) => (params[name] ?? 0.5) - 0.5;
  const res = at('resonance');
  return {
    resonance: res > 0 ? preset.resonance + res * 26 : preset.resonance * (1 + res * 2),
    attack: preset.attack * 2 ** (at('attack') * (at('attack') > 0 ? 14 : 4)),
    release: preset.release * 2 ** (at('release') * 6),
    saws: params.saws === undefined ? preset.saws : 1 + 2 * Math.round(params.saws * ((preset.saws - 1) / 2)),
    width: preset.width * (params.width ?? 1),
    detune: preset.detune * (at('detune') > 0 ? 1 + at('detune') * 3 : 1 + at('detune') * 2),
  };
}

/** The filter slider in cents, three octaves each way. */
export const filterCents = (value) => (value - 0.5) * 7200;

/**
 * Schedule one note. `bend` is a node whose output bends the filter, so sliders and curves
 * also move notes that are already sounding. Returns { releaseAt, endAt, kill(time) }.
 */
export function playSynth(ctx, waves, instrument, params, bend, output, { pitch, velocity, time, duration }) {
  const preset = { ...instrument, ...shaped(instrument, params) };
  const hz = pitchToHz(pitch);
  const sources = [];

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.Q.value = preset.resonance;
  const bright = (hz / 261) ** 0.35 * (0.6 + 0.4 * velocity);
  const ceiling = Math.min(18000, ctx.sampleRate * 0.45);
  const rest = clamp(preset.cutoff * bright, 40, ceiling);
  const open = clamp((preset.cutoff + preset.sweep) * bright, 40, ceiling);
  filter.frequency.setValueAtTime(open, time);
  filter.detune.automationRate = 'k-rate'; // much cheaper, and still smooth
  bend.connect(filter.detune);
  if (open !== rest) filter.frequency.setTargetAtTime(rest, time, preset.sweepTime);

  // Saws alternate left and right for width. Narrow sounds share one channel.
  const wide = instrument.width > 0;
  const merger = wide ? ctx.createChannelMerger(2) : null;
  const sides = wide ? [ctx.createGain(), ctx.createGain()] : [filter];
  if (wide) {
    sides[0].connect(merger, 0, 0);
    sides[1].connect(merger, 0, 1);
    merger.connect(filter);
  }
  const offsets = SPREAD[preset.saws];
  const level = 1 / Math.sqrt(preset.saws);
  offsets.forEach((offset, i) => {
    const osc = ctx.createOscillator();
    osc.setPeriodicWave(waves[i]);
    osc.frequency.value = hz;
    osc.detune.value = offset * preset.detune;
    const near = ctx.createGain();
    near.gain.value = level;
    osc.connect(near);
    if (wide) {
      const side = i % 2;
      near.connect(sides[side]);
      if (offset === 0) near.connect(sides[1 - side]);
      else if (preset.width < 1) {
        const far = ctx.createGain();
        far.gain.value = level * (1 - preset.width);
        osc.connect(far).connect(sides[1 - side]);
      }
    } else {
      near.connect(filter);
    }
    sources.push(osc);
  });

  if (preset.sub) {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = hz * 2 ** (preset.subOctave ?? 0);
    const gain = ctx.createGain();
    gain.gain.value = preset.sub;
    osc.connect(gain).connect(filter);
    sources.push(osc);
  }

  const amp = ctx.createGain();
  const peak = preset.gain * velocity;
  const releaseAt = time + duration;
  const endAt = releaseAt + preset.release * 7;
  amp.gain.setValueAtTime(0, time);
  if (duration > preset.attack) {
    amp.gain.linearRampToValueAtTime(peak, time + preset.attack);
    amp.gain.setTargetAtTime(peak * preset.sustain, time + preset.attack, preset.decay);
  } else {
    amp.gain.linearRampToValueAtTime(peak * (duration / preset.attack), releaseAt);
  }
  amp.gain.setTargetAtTime(0, releaseAt, preset.release);

  const out = ctx.createGain();
  filter.connect(amp).connect(out).connect(output);
  for (const s of sources) {
    s.start(time);
    s.stop(endAt);
  }
  sources[0].onended = () => {
    out.disconnect();
    bend.disconnect(filter.detune);
  };

  return {
    releaseAt, endAt,
    kill(at, fade = 0.005) {
      out.gain.setTargetAtTime(0, at, fade / 4);
      for (const s of sources) s.stop(at + fade * 2);
    },
  };
}
