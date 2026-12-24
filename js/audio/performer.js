// Turns a project into sound on a context. Shared by live playback and export.
import { INSTRUMENTS, HAT_PITCH, KICK_PITCH, OPEN_HAT_PITCH, SNARE_PITCH } from '../../data/instruments.js';
import { PPQ, STEP, firstFrom, secondsPerTick, songNotes, songPasses } from '../state/project.js';
import { drumBuffers } from './drums.js';
import { VoiceBank, playSynth } from './synth.js';
import { noiseBuffer, playTransition } from './transitions.js';
import { Mixer, isAudible } from './mixer.js';
import { samples } from './samples.js';

/** Swing delays every second sixteenth, at most until the three-to-a-beat feel of a shuffle. */
export const swungBy = (project, tick) => (project.swing && tick % (STEP * 2) >= STEP ? project.swing * (STEP / 3) : 0);

export class Performer {
  #voices = [];
  #openHats = new Map();
  #livePass = new Map(); // frozen tracks: the pass that began as live notes, so it must end that way

  constructor(ctx, project, { maxVoices = Infinity, clips = null, meters = false } = {}) {
    this.ctx = ctx;
    this.project = project;
    this.maxVoices = maxVoices;
    this.clips = clips;
    this.mixer = new Mixer(ctx, project, { meters });
    this.bank = new VoiceBank(ctx);
    this.noise = noiseBuffer(ctx);
  }

  #kits = new Map();
  kit(instrument) {
    if (!this.#kits.has(instrument)) this.#kits.set(instrument, drumBuffers(this.ctx, instrument));
    return this.#kits.get(instrument);
  }

  /** One of the person's own sounds, for as long as its note. */
  #sample(track, pitch, velocity, time, duration, output) {
    const buffer = samples.at(this.project, pitch);
    if (!buffer) return;
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    const gain = this.ctx.createGain();
    gain.gain.value = velocity;
    source.connect(gain).connect(output);
    source.start(time);
    const endAt = time + Math.min(duration, buffer.duration);
    gain.gain.setTargetAtTime(0, endAt, 0.006);
    source.stop(endAt + 0.05);
    source.onended = () => gain.disconnect();
    this.#keep(source, gain, time, endAt, false);
  }

  /** duration and beat are in seconds. */
  playNote(track, { pitch, velocity }, time, duration, beat = 0.44) {
    const preset = INSTRUMENTS[track.instrument];
    const output = this.mixer.input(track.id);
    if (preset.kind === 'samples') {
      this.#sample(track, pitch, velocity, time, duration, output);
      return;
    }
    if (preset.kind === 'drums') {
      this.#hit(track, pitch, velocity, time, output);
      return;
    }
    this.#makeRoom(time);
    const note = { pitch, velocity, time, duration, beat };
    const voice = preset.kind === 'fx'
      ? playTransition(this.ctx, this.noise, output, note, (at, v) => this.#hit(track, SNARE_PITCH, v, at, output))
      : playSynth(this.ctx, this.bank, preset, track.params, this.mixer.bend(track.id), output, note);
    if (voice) this.#voices.push(voice);
  }

  #hit(track, pitch, velocity, time, output) {
    const isKit = INSTRUMENTS[track.instrument].kind === 'drums';
    const drum = this.kit(isKit ? track.instrument : 'trance-kit').get(pitch);
    const trackId = track.id;
    if (!drum) return;
    const source = this.ctx.createBufferSource();
    source.buffer = drum.buffer;
    const gain = this.ctx.createGain();
    gain.gain.value = drum.gain * velocity ** 1.5;
    source.connect(gain).connect(output);
    source.start(time);
    source.onended = () => gain.disconnect();
    // Both hats are one instrument: closing it silences an open one.
    if (pitch === HAT_PITCH || pitch === OPEN_HAT_PITCH) {
      this.#openHats.get(trackId)?.gain.setTargetAtTime(0, time, 0.004);
      this.#openHats.set(trackId, pitch === OPEN_HAT_PITCH ? gain : null);
    }
    this.#keep(source, gain, time, time + drum.buffer.duration, false);
  }

  /** Remember a playing buffer so that stopping can fade it. */
  #keep(source, gain, time, endAt, counts = true) {
    this.#voices.push({
      releaseAt: endAt, endAt, light: !counts,
      kill(at, fade = 0.005) {
        gain.gain.cancelScheduledValues(at);
        gain.gain.setTargetAtTime(0, at, fade / 4);
        source.stop(Math.max(at + fade * 2, time));
      },
    });
  }

  /** At the voice limit, fade out whichever synth voice is closest to finished. */
  #makeRoom(time) {
    if (this.#voices.length > 400) this.#voices = this.#voices.filter((v) => v.endAt > time);
    if (this.maxVoices === Infinity) return;
    const synths = this.#voices.filter((v) => !v.light && v.endAt > time);
    if (synths.length < this.maxVoices) return;
    const oldest = synths.reduce((a, b) => (b.releaseAt < a.releaseAt ? b : a));
    oldest.kill(time);
    this.#voices.splice(this.#voices.indexOf(oldest), 1);
  }

  #playClip(track, buffer, time, skipped, until) {
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    const gain = this.ctx.createGain();
    if (skipped) {
      gain.gain.setValueAtTime(0, time);
      gain.gain.linearRampToValueAtTime(1, time + 0.01);
    }
    source.connect(gain).connect(this.mixer.input(track.id));
    source.start(time, skipped);
    source.onended = () => gain.disconnect();
    const endAt = Math.min(time + buffer.duration - skipped, until + 0.1);
    if (until < Infinity) {
      gain.gain.setTargetAtTime(0, until, 0.02);
      source.stop(until + 0.1);
    }
    this.#keep(source, gain, time, endAt);
  }

  /** Frozen passes that start in the window. Returns a test for notes that a clip already covers. */
  #scheduleClips(project, track, from, to, timeAt, limit) {
    if (!this.clips || !track.frozen) return () => false;
    const passes = songPasses(project, track.id);
    for (let i = firstFrom(passes, from); i < passes.length && passes[i].start < to; i++) {
      const pass = passes[i];
      const clip = this.clips.get(project, track, pass);
      this.#livePass.set(track.id, clip ? null : pass.start);
      const cut = pass.start + pass.length > limit;
      if (clip) this.#playClip(track, clip, timeAt(pass.start), 0, cut ? timeAt(limit) : Infinity);
    }
    return (note) => {
      const i = firstFrom(passes, note.start + 1) - 1;
      return this.#livePass.get(track.id) !== passes[i].start;
    };
  }

  /**
   * Schedule everything that starts in [from, to). timeAt turns a song tick into context time.
   * Notes are cut at `limit`, where the loop jumps back. Muted tracks still play silently when
   * live, so unmuting is instant.
   */
  schedule(project, from, to, timeAt, { limit = Infinity, skipMuted = false } = {}) {
    this.project = project;
    const perTick = secondsPerTick(project.bpm);
    for (const track of project.tracks) {
      const isKit = INSTRUMENTS[track.instrument].kind === 'drums';
      const silent = skipMuted && !isAudible(project, track);
      if (silent && !isKit) continue;
      const covered = this.#scheduleClips(project, track, from, to, timeAt, limit);
      const notes = songNotes(project, track.id);
      for (let i = firstFrom(notes, from); i < notes.length && notes[i].start < to; i++) {
        const n = notes[i];
        const time = timeAt(n.start + swungBy(project, n.start));
        if (!silent && !covered(n)) {
          this.playNote(track, n, time, Math.min(n.length, limit - n.start) * perTick, PPQ * perTick);
        }
        if (isKit && n.pitch === KICK_PITCH) this.mixer.pump(time);
      }
    }
    this.mixer.runCurves(project, from, to, timeAt);
  }

  /** Start in the middle: set the curves, and pick up long notes that are already going. */
  enter(project, tick, time, { limit = Infinity, clear = false, skipMuted = false } = {}) {
    this.mixer.startCurves(project, tick, time, clear);
    const perTick = secondsPerTick(project.bpm);
    for (const track of project.tracks) {
      if (INSTRUMENTS[track.instrument].kind !== 'synth') continue;
      if (skipMuted && !isAudible(project, track)) continue;
      const passes = songPasses(project, track.id);
      const pass = passes[firstFrom(passes, tick) - 1];
      if (!pass || pass.start + pass.length <= tick) continue;
      const clip = track.frozen && this.clips?.get(project, track, pass);
      this.#livePass.set(track.id, clip ? null : pass.start);
      if (clip) {
        const cut = pass.start + pass.length > limit;
        this.#playClip(track, clip, time, (tick - pass.start) * perTick, cut ? time + (limit - tick) * perTick : Infinity);
        continue;
      }
      const notes = songNotes(project, track.id);
      for (let i = firstFrom(notes, pass.start); i < notes.length && notes[i].start < tick; i++) {
        const left = Math.min(notes[i].start + notes[i].length, limit) - tick;
        if (left > 0) this.playNote(track, notes[i], time, left * perTick);
      }
    }
  }

  silence(time) {
    for (const v of this.#voices) if (v.endAt > time) v.kill(time, 0.03);
    this.#voices = [];
    this.#openHats.clear();
    this.#livePass.clear();
    this.mixer.releasePump(time);
  }
}
