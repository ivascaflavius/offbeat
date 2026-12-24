// Live playback. A worker wakes the scheduler, which queues notes slightly ahead on the audio clock.
import { BAR, BEAT, secondsPerTick, songEnd } from '../state/project.js';
import { playClick } from './click.js';
import { FreezeCache } from './freeze.js';
import { Performer } from './performer.js';

const LOOKAHEAD = 0.15;
const START_DELAY = 0.06;
const FREEZE_DELAY = 400;
const SLEEP_AFTER = 45_000; // silent for this long, the audio hardware is let go
const STRUGGLE = 0.06; // seconds of missing sound in one check that count as falling behind

export class Engine extends EventTarget {
  #store;
  #project; // what is heard: the store's project, or a slider's change before it is committed
  #ctx = null;
  #performer = null;
  #worker = null;
  #clips = new FreezeCache();
  #freezeTimer = 0;
  #frontier = 0; // next song tick to schedule
  #anchors = []; // moments where song tick and time are both known: starts, tempo changes, loop jumps
  #endsAt = Infinity;
  #health = null;
  #sleepTimer = 0;
  /** Set by the rhythm trainer, which plays its own sounds, so the audio stays on. */
  inUse = false;
  playing = false;
  metronome = false;
  startTick = 0;
  volume = 0.5; // master volume, 0 to 1; not part of the project and never exported

  constructor(store) {
    super();
    this.#store = store;
    this.#project = store.project;
    store.addEventListener('open', () => {
      this.stop();
      this.startTick = 0;
    });
    store.addEventListener('change', () => {
      this.hear(store.project);
      this.#freeze();
    });
  }

  /** Must first run inside a tap or click, or browsers keep the audio silent. */
  #open() {
    if (!this.#ctx) {
      if (navigator.audioSession) navigator.audioSession.type = 'playback';
      this.#ctx = new AudioContext({ latencyHint: 'interactive' });
      const maxVoices = matchMedia('(pointer: coarse)').matches ? 48 : 96;
      this.#performer = new Performer(this.#ctx, this.#project, { maxVoices, clips: this.#clips, meters: true });
      this.#performer.mixer.setListening(this.volume, true);
      this.#rest();
      this.#ctx.addEventListener('statechange', () => {
        // A call or a locked screen can take the audio away. Stop cleanly, ready to play again.
        if (this.playing && this.#ctx.state !== 'running') this.stop();
      });
      this.#worker = new Worker(new URL('./clock-worker.js', import.meta.url));
      this.#worker.onmessage = () => this.#wake();
      this.#freeze();
    }
    this.#sleepLater();
    return this.#ctx.state === 'running' ? Promise.resolve() : this.#ctx.resume();
  }

  /** An open audio context uses power even in silence. The next sound wakes it up again. */
  #sleepLater() {
    clearTimeout(this.#sleepTimer);
    this.#sleepTimer = setTimeout(() => {
      if (this.playing || this.inUse) this.#sleepLater();
      else this.#ctx.suspend().catch(() => {});
    }, SLEEP_AFTER);
  }
  get asleep() { return this.#ctx?.state === 'suspended'; }

  /** Call from a click so later sounds are allowed, on iPhones in particular. */
  unlock() { this.#open().catch(() => {}); }

  /** For the rhythm trainer: the context, where to send sound, and the drum samples. */
  async audio() {
    await this.#open();
    return { ctx: this.#ctx, output: this.#performer.mixer.listening, drums: this.#performer.kit('trance-kit') };
  }

  /** The audio time a person was hearing at a moment of the page's clock, such as event.timeStamp. */
  heardTime(at) {
    const ctx = this.#ctx;
    const stamp = ctx.getOutputTimestamp?.();
    if (stamp?.contextTime > 0 && Math.abs(ctx.currentTime - stamp.contextTime) < 1) {
      return stamp.contextTime + (at - stamp.performanceTime) / 1000;
    }
    return ctx.currentTime - (ctx.outputLatency || ctx.baseLatency || 0) + (at - performance.now()) / 1000;
  }

  /** The song tick a person was hearing at that moment. `delay` is their own, from calibration. */
  heardTick(at, delay = 0) { return this.#tickAt(this.heardTime(at) - delay); }

  #tickAt(time) {
    const a = this.#anchors.findLast((x) => x.time <= time) ?? this.#anchors[0];
    return a.tick + Math.max(0, time - a.time) / secondsPerTick(a.bpm);
  }

  /** Play a version of the project that may not be committed yet, such as a slider being moved. */
  hear(project) {
    this.#project = project;
    if (!this.#performer) return;
    this.#performer.project = project;
    this.#performer.mixer.update(project);
    if (!this.playing) this.#rest();
  }

  /** While stopped, curves sit at their value under the playhead. */
  #rest() {
    this.#performer?.mixer.startCurves(this.#project, this.startTick, this.#ctx.currentTime, true);
  }

  #freeze() {
    clearTimeout(this.#freezeTimer);
    if (!this.#ctx) return;
    this.#freezeTimer = setTimeout(async () => {
      const waiting = this.#project.tracks.some((t) => t.frozen);
      this.freezing = waiting;
      this.dispatchEvent(new Event('freeze'));
      const done = await this.#clips.prepare(this.#store.project, this.#ctx.sampleRate).catch(() => true);
      if (!done) return;
      this.freezing = false;
      this.dispatchEvent(new Event('freeze'));
    }, FREEZE_DELAY);
  }

  async play(fromTick = this.startTick) {
    await this.#open();
    const now = this.#ctx.currentTime;
    if (this.playing) this.#performer.silence(now);
    const from = fromTick < this.#lastTick() ? fromTick : 0;
    const time = now + START_DELAY;
    this.#frontier = from;
    this.#anchors = [{ tick: from, time, bpm: this.#project.bpm }];
    this.#endsAt = Infinity;
    this.#health = null;
    this.#performer.enter(this.#project, from, time, { limit: this.#limit().tick, clear: true });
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
    this.#rest();
    this.dispatchEvent(new Event('state'));
  }

  #lastTick() {
    const { loop } = this.#project;
    return Math.max(songEnd(this.#project) || BAR, loop.on ? loop.start + loop.length : 0);
  }

  /** Where the music next jumps back or ends. */
  #limit() {
    const { loop } = this.#project;
    const loopEnd = loop.start + loop.length;
    if (loop.on && this.#frontier < loopEnd) return { tick: loopEnd, jumps: true };
    return { tick: songEnd(this.#project) || BAR, jumps: false };
  }

  #timeAt = (tick) => {
    const a = this.#anchors.at(-1);
    return a.time + (tick - a.tick) * secondsPerTick(a.bpm);
  };

  #anchor(tick, time) {
    this.#anchors.push({ tick, time, bpm: this.#project.bpm });
    if (this.#anchors.length > 12) this.#anchors.shift();
  }

  #wake() {
    if (!this.playing) return;
    const project = this.#project;
    const now = this.#ctx.currentTime;
    if (now > this.#endsAt) {
      this.stop();
      return;
    }
    if (this.#endsAt < Infinity) return;
    this.#checkHealth(now);

    if (project.bpm !== this.#anchors.at(-1).bpm) this.#anchor(this.#frontier, this.#timeAt(this.#frontier));
    // If the device stalled, carry on from now instead of rushing to catch up.
    if (this.#timeAt(this.#frontier) < now) this.#anchor(this.#frontier, now + 0.02);

    for (let guard = 0; guard < 64; guard++) {
      const limit = this.#limit();
      if (this.#frontier >= limit.tick) {
        this.#endsAt = this.#timeAt(this.#frontier) + 0.4; // let the last notes ring
        return;
      }
      const a = this.#anchors.at(-1);
      const to = Math.min(limit.tick, Math.ceil(a.tick + (now + LOOKAHEAD - a.time) / secondsPerTick(a.bpm)));
      if (to <= this.#frontier) return;
      this.#performer.schedule(project, this.#frontier, to, this.#timeAt, { limit: limit.jumps ? limit.tick : Infinity });
      if (this.metronome) {
        for (let t = Math.ceil(this.#frontier / BEAT) * BEAT; t < to; t += BEAT) {
          playClick(this.#ctx, this.#performer.mixer.listening, this.#timeAt(t), t % BAR === 0);
        }
      }
      this.#frontier = to;
      if (limit.jumps && to === limit.tick) {
        const time = this.#timeAt(to);
        this.#frontier = project.loop.start;
        this.#anchor(project.loop.start, time);
        this.#performer.enter(project, project.loop.start, time, { limit: limit.tick });
      }
    }
  }

  /** The audio clock falls behind real time when the device can't keep up. */
  #checkHealth(now) {
    const wall = performance.now() / 1000;
    this.#health ??= { wall, now };
    if (wall - this.#health.wall < 3) return;
    const lost = wall - this.#health.wall - (now - this.#health.now);
    this.#health = { wall, now };
    if (lost > STRUGGLE) this.dispatchEvent(new Event('struggle'));
  }

  /** The song tick being heard right now. */
  get position() {
    if (!this.playing) return this.startTick;
    const heard = this.#ctx.currentTime - (this.#ctx.outputLatency || this.#ctx.baseLatency || 0);
    return this.#tickAt(heard);
  }

  seek(tick) {
    this.startTick = tick;
    if (this.playing) this.play(tick);
    else {
      this.#rest();
      this.dispatchEvent(new Event('state'));
    }
  }

  /** Let the person hear a note they just touched. */
  async preview(track, pitch, { velocity = 0.85, seconds = 0.22 } = {}) {
    const asked = performance.now();
    await this.#open();
    if (performance.now() - asked > 300) return; // too late to belong to the touch
    this.#performer.playNote(track, { pitch, velocity }, this.#ctx.currentTime + 0.005, seconds);
  }

  setVolume(volume) {
    this.volume = volume;
    this.#performer?.mixer.setListening(volume);
  }

  /** Meter level of a track. */
  level(trackId) { return this.playing ? this.#performer.mixer.level(trackId) : 0; }
}
