// Sounds that lead from one section to the next. Most stretch to the length of their note.
import { mulberry32 } from '../music/random.js';
import { TRANSITIONS } from '../../data/instruments.js';

export function noiseBuffer(ctx) {
  const buffer = ctx.createBuffer(1, 2 * ctx.sampleRate, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  const rnd = mulberry32(4242);
  for (let i = 0; i < data.length; i++) data[i] = rnd() * 2 - 1;
  return buffer;
}

const LEVEL = { riser: 1.3, reverse: 0.8, impact: 0.85, fall: 0.9 };

/**
 * Schedule one sound. `snare(time, velocity)` plays a drum hit, for the roll.
 * Returns a voice like the synth's, or null for sounds made of drum hits.
 */
export function playTransition(ctx, noise, output, { pitch, velocity, time, duration, beat }, snare) {
  const { id } = TRANSITIONS.find((t) => t.pitch === pitch) ?? {};
  if (!id) return null;
  if (id === 'roll') {
    // Eighths, then sixteenths, then thirty-seconds, getting louder all the way.
    for (let at = 0; at < duration - 0.001;) {
      const done = at / duration;
      snare(time + at, velocity * (0.3 + 0.7 * done));
      at += beat / (done < 0.5 ? 2 : done < 0.75 ? 4 : 8);
    }
    return null;
  }

  const out = ctx.createGain();
  out.connect(output);
  const amp = ctx.createGain();
  amp.connect(out);
  const peak = LEVEL[id] * velocity;
  const length = id === 'impact' ? 2.2 : Math.max(0.1, duration);
  const stop = time + length;

  const hiss = ctx.createBufferSource();
  hiss.buffer = noise;
  hiss.loop = true;
  const filter = ctx.createBiquadFilter();
  const tone = ctx.createOscillator();
  const toneGain = ctx.createGain();
  hiss.connect(filter).connect(amp);
  tone.connect(toneGain).connect(amp);

  if (id === 'riser') {
    filter.type = 'bandpass';
    filter.Q.value = 1.4;
    filter.frequency.setValueAtTime(300, time);
    filter.frequency.exponentialRampToValueAtTime(9000, stop);
    tone.type = 'sawtooth';
    tone.frequency.setValueAtTime(110, time);
    tone.frequency.exponentialRampToValueAtTime(880, stop);
    toneGain.gain.value = 0.13;
    amp.gain.setValueAtTime(0.0001, time);
    amp.gain.exponentialRampToValueAtTime(peak, stop - 0.02);
    amp.gain.linearRampToValueAtTime(0, stop);
  } else if (id === 'reverse') {
    filter.type = 'highpass';
    filter.frequency.value = 3500;
    toneGain.gain.value = 0;
    amp.gain.setValueAtTime(0.0001, time);
    amp.gain.exponentialRampToValueAtTime(peak, stop - 0.01);
    amp.gain.linearRampToValueAtTime(0, stop);
  } else if (id === 'fall') {
    filter.type = 'bandpass';
    filter.Q.value = 1.2;
    filter.frequency.setValueAtTime(8000, time);
    filter.frequency.exponentialRampToValueAtTime(200, stop);
    toneGain.gain.value = 0;
    amp.gain.setValueAtTime(0, time);
    amp.gain.linearRampToValueAtTime(peak, time + 0.01);
    amp.gain.exponentialRampToValueAtTime(0.001, stop);
  } else {
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2200, time);
    filter.frequency.exponentialRampToValueAtTime(90, time + 0.7);
    tone.frequency.setValueAtTime(110, time);
    tone.frequency.exponentialRampToValueAtTime(36, time + 0.35);
    amp.gain.setValueAtTime(0, time);
    amp.gain.linearRampToValueAtTime(peak, time + 0.003);
    amp.gain.setTargetAtTime(0, time + 0.05, 0.38);
  }
  const sources = [hiss, tone];
  for (const s of sources) {
    s.start(time);
    s.stop(stop + 0.02);
  }
  hiss.onended = () => out.disconnect();
  return {
    releaseAt: stop, endAt: stop + 0.02,
    kill(at, fade = 0.005) {
      out.gain.setTargetAtTime(0, at, fade / 4);
      for (const s of sources) s.stop(at + fade * 2);
    },
  };
}
