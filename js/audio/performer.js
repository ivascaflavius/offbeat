// Turns project notes into sound on a context. Shared by live playback and export.
import { INSTRUMENTS, KICK_PITCH, HAT_PITCH, OPEN_HAT_PITCH } from '../../data/instruments.js';
import { songNotes, secondsPerTick } from '../state/project.js';
import { drumBuffers } from './drums.js';
import { playSynth, sawWaves } from './synth.js';
import { Mixer } from './mixer.js';

export class Performer {
  #voices = [];
  #openHat = null;

  constructor(ctx, project, { maxVoices = Infinity } = {}) {
    this.ctx = ctx;
    this.maxVoices = maxVoices;
    this.mixer = new Mixer(ctx, project);
    this.drums = drumBuffers(ctx);
    this.waves = sawWaves(ctx);
  }

  playNote(track, { pitch, velocity }, time, duration) {
    const preset = INSTRUMENTS[track.instrument];
    const output = this.mixer.input(track.id);
    if (preset.kind === 'drums') this.#hit(pitch, velocity, time, output);
    else {
      this.#makeRoom(time);
      this.#voices.push(playSynth(this.ctx, this.waves, preset, track.params, output,
        { pitch, velocity, time, duration }));
    }
  }

  #hit(pitch, velocity, time, output) {
    const drum = this.drums.get(pitch);
    if (!drum) return;
    const source = this.ctx.createBufferSource();
    source.buffer = drum.buffer;
    const gain = this.ctx.createGain();
    gain.gain.value = drum.gain * velocity ** 1.5;
    source.connect(gain).connect(output);
    source.start(time);
    // Both hats are one instrument: closing it silences an open one.
    if (pitch === HAT_PITCH || pitch === OPEN_HAT_PITCH) {
      this.#openHat?.gain.setTargetAtTime(0, time, 0.004);
      this.#openHat = pitch === OPEN_HAT_PITCH ? gain : null;
    }
  }

  /** At the voice limit, fade out whichever voice is closest to finished. */
  #makeRoom(time) {
    if (this.maxVoices === Infinity) return;
    this.#voices = this.#voices.filter((v) => v.endAt > time);
    if (this.#voices.length < this.maxVoices) return;
    this.#voices.sort((a, b) => a.releaseAt - b.releaseAt);
    this.#voices.shift().kill(time);
  }

  /**
   * Schedule every note that starts in [from, to). Ticks count up across loop passes.
   * timeAt turns such a tick into context time. Muted tracks still play silently when live,
   * so unmuting is instant.
   */
  schedule(project, from, to, timeAt, { skipMuted = false } = {}) {
    const { length } = project.loop;
    const perTick = secondsPerTick(project.bpm);
    for (let pass = Math.floor(from / length); pass * length < to; pass++) {
      const offset = pass * length;
      for (const track of project.tracks) {
        const isKit = INSTRUMENTS[track.instrument].kind === 'drums';
        for (const n of songNotes(project, track.id)) {
          const tick = offset + n.start;
          if (n.start >= length || tick >= to) break;
          if (tick < from) continue;
          const time = timeAt(tick);
          if (!(skipMuted && track.mute)) this.playNote(track, n, time, n.length * perTick);
          if (isKit && n.pitch === KICK_PITCH) this.mixer.pump(time);
        }
      }
    }
  }

  silence(time) {
    for (const v of this.#voices) if (v.endAt > time) v.kill(time, 0.03);
    this.#voices = [];
    this.#openHat = null;
    this.mixer.releasePump(time);
  }
}
