// The signal path: track -> volume -> pan -> pump -> master, with shared reverb and echo.
// Works with a live AudioContext or an OfflineAudioContext, so export matches playback.
import { mulberry32 } from '../music/random.js';
import { STEP, secondsPerTick } from '../state/project.js';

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

export class Mixer {
  #strips = new Map();

  constructor(ctx, project) {
    this.ctx = ctx;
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

    // Ping-pong echo, three sixteenths long.
    this.echoIn = gain(1);
    this.delays = [ctx.createDelay(2), ctx.createDelay(2)];
    const feedback = gain(0.4);
    const pan = [ctx.createStereoPanner(), ctx.createStereoPanner()];
    pan[0].pan.value = -0.75;
    pan[1].pan.value = 0.75;
    this.echoIn.connect(filter('highpass', 380)).connect(this.delays[0]);
    this.delays[0].connect(pan[0]).connect(this.wetPump);
    this.delays[0].connect(gain(0.65)).connect(this.delays[1]);
    this.delays[1].connect(pan[1]).connect(this.wetPump);
    this.delays[1].connect(filter('lowpass', 3600)).connect(feedback).connect(this.delays[0]);

    for (const track of project.tracks) {
      const s = {
        input: gain(1), volume: gain(0), pan: ctx.createStereoPanner(), pump: gain(1),
        reverb: gain(0), echo: gain(0), depth: 0,
      };
      s.input.connect(s.volume).connect(s.pan);
      s.pan.connect(s.pump).connect(this.master);
      s.pan.connect(s.reverb).connect(this.reverbIn);
      s.pan.connect(s.echo).connect(this.echoIn);
      this.#strips.set(track.id, s);
    }
    this.update(project, true);
  }

  input(trackId) { return this.#strips.get(trackId).input; }

  /** Bring every level in line with the project. */
  update(project, instant = false) {
    const set = (param, value) => {
      if (instant) param.value = value;
      else param.setTargetAtTime(value, this.ctx.currentTime, SMOOTH);
    };
    const soloed = project.tracks.some((t) => t.solo);
    for (const t of project.tracks) {
      const s = this.#strips.get(t.id);
      set(s.volume.gain, t.mute || (soloed && !t.solo) ? 0 : t.volume ** 2 * 1.5);
      set(s.pan.pan, t.pan);
      set(s.reverb.gain, t.params.reverb ?? 0);
      set(s.echo.gain, t.params.echo ?? 0);
      s.depth = t.params.pump ?? 0;
    }
    const echo = Math.min(1.9, 3 * STEP * secondsPerTick(project.bpm));
    for (const d of this.delays) set(d.delayTime, echo);
  }

  /** Change one track's volume while a slider is moving, before it is committed. */
  previewVolume(trackId, volume) {
    this.#strips.get(trackId).volume.gain.setTargetAtTime(volume ** 2 * 1.5, this.ctx.currentTime, SMOOTH);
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
