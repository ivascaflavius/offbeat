// Live playback. A worker wakes the scheduler, which queues notes slightly ahead on the audio clock.
import { secondsPerTick } from '../state/project.js';
import { Performer } from './performer.js';

const LOOKAHEAD = 0.15;
const START_DELAY = 0.06;

export class Engine extends EventTarget {
  #store;
  #ctx = null;
  #performer = null;
  #worker = null;
  #frontier = 0; // next tick to schedule
  #anchors = []; // points where tick and time are known; a new one starts at each tempo change
  #bpm = 0;
  playing = false;
  startTick = 0;
  lateWakes = 0;
  volume = 0.5; // master volume, 0 to 1; not part of the project and never exported

  constructor(store) {
    super();
    this.#store = store;
    store.addEventListener('change', () => this.#performer?.mixer.update(store.project));
  }

  /** Must first run inside a tap or click, or browsers keep the audio silent. */
  #open() {
    if (!this.#ctx) {
      if (navigator.audioSession) navigator.audioSession.type = 'playback';
      this.#ctx = new AudioContext({ latencyHint: 'interactive' });
      const maxVoices = matchMedia('(pointer: coarse)').matches ? 48 : 96;
      this.#performer = new Performer(this.#ctx, this.#store.project, { maxVoices });
      this.#performer.mixer.setListening(this.volume, true);
      this.#ctx.addEventListener('statechange', () => {
        // A call or a locked screen can take the audio away. Stop cleanly, ready to play again.
        if (this.playing && this.#ctx.state !== 'running') this.stop();
      });
      this.#worker = new Worker(new URL('./clock-worker.js', import.meta.url));
      this.#worker.onmessage = () => this.#wake();
    }
    return this.#ctx.state === 'running' ? Promise.resolve() : this.#ctx.resume();
  }

  /** Call from a click so later sounds are allowed, on iPhones in particular. */
  unlock() { this.#open().catch(() => {}); }

  async play(fromTick = this.startTick) {
    await this.#open();
    if (this.playing) this.#performer.silence(this.#ctx.currentTime);
    this.#frontier = fromTick;
    this.#bpm = this.#store.project.bpm;
    this.#anchors = [{ tick: fromTick, time: this.#ctx.currentTime + START_DELAY, bpm: this.#bpm }];
    this.playing = true;
    this.#worker.postMessage('start');
    this.#wake();
    this.dispatchEvent(new Event('state'));
  }

  stop() {
    if (!this.playing) return;
    this.playing = false;
    this.#worker.postMessage('stop');
    this.#performer.silence(this.#ctx.currentTime);
    this.dispatchEvent(new Event('state'));
  }

  #timeAt(tick) {
    const a = this.#anchors.at(-1);
    return a.time + (tick - a.tick) * secondsPerTick(a.bpm);
  }

  #anchor(time) {
    this.#anchors.push({ tick: this.#frontier, time, bpm: this.#bpm });
    if (this.#anchors.length > 8) this.#anchors.shift();
  }

  #wake() {
    if (!this.playing) return;
    const { project } = this.#store;
    const now = this.#ctx.currentTime;

    if (project.bpm !== this.#bpm) {
      const time = this.#timeAt(this.#frontier);
      this.#bpm = project.bpm;
      this.#anchor(time);
    }
    // If the device stalled, carry on from now instead of rushing to catch up.
    if (this.#timeAt(this.#frontier) < now) {
      this.lateWakes++;
      this.#anchor(now + 0.02);
    }

    const a = this.#anchors.at(-1);
    const to = Math.ceil(a.tick + (now + LOOKAHEAD - a.time) / secondsPerTick(a.bpm));
    if (to <= this.#frontier) return;
    this.#performer.schedule(project, this.#frontier, to, (tick) => this.#timeAt(tick));
    this.#frontier = to;
  }

  /** The tick being heard right now, within the loop. */
  get position() {
    const { length } = this.#store.project.loop;
    if (!this.playing) return this.startTick % length;
    const heard = this.#ctx.currentTime - (this.#ctx.outputLatency || this.#ctx.baseLatency || 0);
    const a = this.#anchors.findLast((x) => x.time <= heard) ?? this.#anchors[0];
    const tick = a.tick + Math.max(0, heard - a.time) / secondsPerTick(a.bpm);
    return tick % length;
  }

  seek(tick) {
    this.startTick = tick;
    if (this.playing) this.play(tick);
    else this.dispatchEvent(new Event('state'));
  }

  /** Let the person hear a note they just touched. */
  async preview(track, pitch, velocity = 0.85) {
    const asked = performance.now();
    await this.#open();
    if (performance.now() - asked > 300) return; // too late to belong to the touch
    this.#performer.playNote(track, { pitch, velocity }, this.#ctx.currentTime + 0.005, 0.22);
  }

  setVolume(volume) {
    this.volume = volume;
    this.#performer?.mixer.setListening(volume);
  }

  previewVolume(trackId, volume) {
    this.#performer?.mixer.previewVolume(trackId, volume);
  }
}
