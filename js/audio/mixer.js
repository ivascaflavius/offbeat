// The signal path: track -> curve volume -> volume -> pan -> pump -> master, with shared reverb and echo.
// Works with a live AudioContext or an OfflineAudioContext, so export matches playback.
import { mulberry32 } from '../music/random.js';
import { CURVES, STEP, curveValue, getCurve, secondsPerTick } from '../state/project.js';
import { INSTRUMENTS } from '../../data/instruments.js';
import { filterCents } from './synth.js';

const SMOOTH = 0.012; // seconds; every live change is ramped so it cannot click
const PUMP_DOWN = 0.004;
const PUMP_HOLD = 0.055;
const PUMP_UP = 0.075;

function reverbImpulse(ctx) {
  const seconds = 2.4;
  const length = Math.floor(seconds * ctx.sampleRate);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const rnd = mulberry32(77 + ch);
    const data = buffer.getChannelData(ch);
    let low = 0;
    for (let i = 0; i < length; i++) {
      const t = i / ctx.sampleRate;
      // The tail gets darker as it fades, like a real room.
      const open = 0.65 * Math.exp(-t / 0.7) + 0.08;
      low += open * (rnd() * 2 - 1 - low);
      data[i] = low * Math.exp(-t / 0.42) * Math.min(1, t / 0.004) * (1 - i / length);
    }
  }
  return buffer;
}

/** Straight up to 0.7, then a smooth curve that never passes 0.98. Adds no delay. */
export function limitCurve(range = 4, points = 8193) {
  const curve = new Float32Array(points);
  for (let i = 0; i < points; i++) {
    const x = ((i / (points - 1)) * 2 - 1) * range;
    const a = Math.abs(x);
    curve[i] = Math.sign(x) * (a <= 0.7 ? a : 0.7 + 0.28 * Math.tanh((a - 0.7) / 0.28));
  }
  return curve;
}

export const isAudible = (project, track) => (project.tracks.some((t) => t.solo) ? track.solo : !track.mute);

export class Mixer {
  #strips = new Map();

  constructor(ctx, project, { meters = false } = {}) {
    this.ctx = ctx;
    this.meters = meters;
    const gain = (value) => {
      const node = ctx.createGain();
      node.gain.value = value;
      return node;
    };
    const filter = (type, frequency) => {
      const node = ctx.createBiquadFilter();
      node.type = type;
      node.frequency.value = frequency;
      return node;
    };

    this.master = gain(0.2); // the limiter curve covers a range of 4, so 0.25 would be full level
    const limiter = ctx.createWaveShaper();
    limiter.curve = limitCurve(4);
    // How loud it is for the listener. Always full in exports.
    this.listening = gain(1);
    this.master.connect(limiter).connect(this.listening).connect(ctx.destination);

    this.wetPump = gain(1);
    this.wetPump.connect(this.master);

    this.reverbIn = gain(1);
    const reverb = ctx.createConvolver();
    reverb.buffer = reverbImpulse(ctx);
    this.reverbIn.connect(filter('highpass', 280)).connect(reverb).connect(gain(1.1)).connect(this.wetPump);

    // Ping-pong echo, three sixteenths long. Both sides leave through one merger: it always asks
    // for the left first, so the feedback loop runs in the same order in every render.
    this.echoIn = gain(1);
    this.delays = [ctx.createDelay(2), ctx.createDelay(2)];
    const [left, right] = this.delays;
    const sides = ctx.createChannelMerger(2);
    this.echoIn.connect(filter('highpass', 380)).connect(left);
    left.connect(gain(0.65)).connect(right);
    right.connect(filter('lowpass', 3600)).connect(gain(0.4)).connect(left);
    left.connect(sides, 0, 0);
    right.connect(sides, 0, 1);
    sides.connect(gain(0.8)).connect(this.wetPump);
    const middle = gain(0.3); // a little of both in the centre, so it is not too wide
    middle.channelCount = 1;
    middle.channelCountMode = 'explicit';
    sides.connect(middle).connect(this.wetPump);

    this.update(project, true);
  }

  #meter(node) {
    if (!this.meters) return null;
    const analyser = this.ctx.createAnalyser();
    analyser.fftSize = 1024;
    node.connect(analyser);
    return analyser;
  }

  #addStrip(track) {
    const { ctx } = this;
    const gain = (value) => {
      const node = ctx.createGain();
      node.gain.value = value;
      return node;
    };
    const s = {
      input: gain(1), curve: gain(1), volume: gain(0), pan: ctx.createStereoPanner(), pump: gain(1),
      reverb: gain(0), echo: gain(0), bend: ctx.createConstantSource(), depth: 0,
      instrument: track.instrument, synth: INSTRUMENTS[track.instrument].kind === 'synth',
    };
    s.bend.offset.value = 0;
    s.bend.start();
    if (s.synth) s.input.connect(s.curve);
    else {
      // Synth voices have their own filter. Drums and transitions share one, wide open by default.
      const filter = ctx.createBiquadFilter();
      filter.frequency.value = Math.min(20000, ctx.sampleRate * 0.45);
      s.bend.connect(filter.detune);
      s.input.connect(filter).connect(s.curve);
    }
    s.curve.connect(s.volume).connect(s.pan);
    s.pan.connect(s.pump).connect(this.master);
    s.pan.connect(s.reverb).connect(this.reverbIn);
    s.pan.connect(s.echo).connect(this.echoIn);
    s.meter = this.#meter(s.pump);
    this.#strips.set(track.id, s);
    return s;
  }

  #removeStrip(id) {
    const s = this.#strips.get(id);
    s.bend.stop();
    for (const node of [s.pump, s.reverb, s.echo]) node.disconnect();
    this.#strips.delete(id);
  }

  input(trackId) { return this.#strips.get(trackId).input; }
  bend(trackId) { return this.#strips.get(trackId).bend; }

  /** Bring every level in line with the project. */
  update(project, instant = false) {
    const set = (param, value) => {
      if (instant) param.value = value;
      else param.setTargetAtTime(value, this.ctx.currentTime, SMOOTH);
    };
    for (const id of this.#strips.keys()) {
      const track = project.tracks.find((t) => t.id === id);
      if (track?.instrument !== this.#strips.get(id).instrument) this.#removeStrip(id);
    }
    for (const t of project.tracks) {
      const fresh = !this.#strips.has(t.id);
      const s = this.#strips.get(t.id) ?? this.#addStrip(t);
      if (fresh) s.pan.pan.value = t.pan;
      set(s.volume.gain, isAudible(project, t) ? t.volume ** 2 * 1.5 : 0);
      set(s.pan.pan, t.pan);
      s.depth = t.params.pump ?? 0;
      for (const param of CURVES) {
        const { target, map } = this.#dial(s, param);
        const curved = Boolean(getCurve(project, t.id, param));
        // A curve that was just removed may still have changes waiting.
        if (s[`${param}Curved`] && !curved) target.cancelScheduledValues(this.ctx.currentTime);
        s[`${param}Curved`] = curved;
        if (!curved) set(target, map(param === 'volume' ? 1 : t.params[param] ?? 0.5));
      }
    }
    const echo = Math.min(1.9, 3 * STEP * secondsPerTick(project.bpm));
    for (const d of this.delays) set(d.delayTime, echo);
  }

  /** The knob a curve turns, and how its 0 to 1 becomes that knob's own scale. */
  #dial(s, param) {
    if (param === 'volume') return { target: s.curve.gain, map: (v) => v ** 2 };
    if (param === 'filter') {
      return { target: s.bend.offset, map: s.synth ? filterCents : (v) => Math.min(0, v - 0.5) * 2 * 8400 };
    }
    return { target: s[param].gain, map: (v) => v };
  }

  /** Jump every curve to its value at a tick. Used when playback starts or loops back. */
  startCurves(project, tick, time, clear = false) {
    for (const { track, param, points } of project.automation) {
      const { target, map } = this.#dial(this.#strips.get(track), param);
      if (clear) target.cancelScheduledValues(0);
      target.setValueAtTime(map(curveValue(points, tick)), time);
    }
  }

  /** Follow the curves through (from, to]. One small ramp per step, wherever the window falls. */
  runCurves(project, from, to, timeAt) {
    for (const { track, param, points } of project.automation) {
      const { target, map } = this.#dial(this.#strips.get(track), param);
      for (let t = (Math.floor(from / STEP) + 1) * STEP; t <= to; t += STEP) {
        target.linearRampToValueAtTime(map(curveValue(points, t)), timeAt(t));
      }
    }
  }

  /** The loudest recent sample of a track, from 0 to about 1. */
  level(trackId) {
    const meter = this.#strips.get(trackId)?.meter;
    if (!meter) return 0;
    this.scratch ??= new Float32Array(1024);
    meter.getFloatTimeDomainData(this.scratch);
    let peak = 0;
    for (const x of this.scratch) peak = Math.max(peak, Math.abs(x));
    return peak;
  }

  setListening(volume, instant = false) {
    const { gain } = this.listening;
    if (instant) gain.value = volume ** 2;
    else gain.setTargetAtTime(volume ** 2, this.ctx.currentTime, SMOOTH);
  }

  /** Dip every pumping track under a kick at this time. */
  pump(time) {
    const dip = (param, depth) => {
      if (!depth) return;
      param.setTargetAtTime(1 - depth, time, PUMP_DOWN);
      param.setTargetAtTime(1, time + PUMP_HOLD, PUMP_UP);
    };
    for (const s of this.#strips.values()) dip(s.pump.gain, s.depth);
    dip(this.wetPump.gain, 0.45);
  }

  releasePump(time) {
    for (const { gain } of [this.wetPump, ...[...this.#strips.values()].map((s) => s.pump)]) {
      gain.cancelScheduledValues(time);
      gain.setTargetAtTime(1, time, 0.02);
    }
  }
}
