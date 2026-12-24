// Freeze: a synth track's patterns rendered to audio, so playing them costs almost nothing.
// Each distinct pass is rendered once. Anything not ready, or changed since, plays live instead,
// so a frozen track can still be edited and always sounds right.
import { INSTRUMENTS } from '../../data/instruments.js';
import { PPQ, STEP, curveValue, getCurve, passNotes, secondsPerTick, songPasses } from '../state/project.js';
import { VoiceBank, filterCents, playSynth } from './synth.js';
import { swungBy } from './performer.js';

const MAX_SECONDS = 240; // about 90 MB of audio; the rest plays live

const noteIds = new WeakMap();
let nextId = 1;
const idOf = (notes) => {
  if (!noteIds.has(notes)) noteIds.set(notes, nextId++);
  return noteIds.get(notes);
};

/** Two passes with the same key sound exactly the same. */
function clipKey(project, track, pass) {
  const { filter, resonance, attack, release, detune, saws, width } = track.params;
  const curve = getCurve(project, track.id, 'filter');
  let sweep = filter;
  if (curve) {
    const from = curveValue(curve.points, pass.start);
    const inside = curve.points.filter((p) => p.tick > pass.start && p.tick < pass.start + pass.length);
    const to = curveValue(curve.points, pass.start + pass.length);
    const flat = to === from && inside.every((p) => p.value === from);
    sweep = flat ? from : `${from}>${inside.map((p) => `${p.tick - pass.start}:${p.value}`)}>${to}`;
  }
  return [track.instrument, project.bpm, project.swing, idOf(pass.notes), pass.from, pass.length,
    sweep, resonance, attack, release, detune, saws, width].join('|');
}

async function renderPass(project, track, pass, sampleRate) {
  const preset = INSTRUMENTS[track.instrument];
  const perTick = secondsPerTick(project.bpm);
  const release = preset.release * 2 ** ((track.params.release - 0.5) * 6);
  const seconds = pass.length * perTick + Math.min(6, release * 7);
  const ctx = new OfflineAudioContext(2, Math.ceil(seconds * sampleRate), sampleRate);
  const bend = ctx.createConstantSource();
  const curve = getCurve(project, track.id, 'filter');
  const at = (tick) => filterCents(curve ? curveValue(curve.points, pass.start + tick) : track.params.filter);
  bend.offset.setValueAtTime(at(0), 0);
  if (curve) {
    for (let t = STEP; t <= pass.length; t += STEP) bend.offset.linearRampToValueAtTime(at(t), t * perTick);
  }
  bend.start();
  const bank = new VoiceBank(ctx);
  for (const n of passNotes(pass)) {
    playSynth(ctx, bank, preset, track.params, bend, ctx.destination, {
      pitch: n.pitch, velocity: n.velocity, time: (n.start + swungBy(project, pass.start + n.start)) * perTick, duration: n.length * perTick, beat: PPQ * perTick,
    });
  }
  return ctx.startRendering();
}

export class FreezeCache {
  #clips = new Map();
  #job = 0;

  get(project, track, pass) { return this.#clips.get(clipKey(project, track, pass)); }

  /** Render what frozen tracks still need and drop what they don't. A newer call replaces this one. */
  async prepare(project, sampleRate) {
    const job = ++this.#job;
    const wanted = new Map();
    let seconds = 0;
    for (const track of project.tracks.filter((t) => t.frozen)) {
      for (const pass of songPasses(project, track.id)) {
        const key = clipKey(project, track, pass);
        if (wanted.has(key)) continue;
        seconds += pass.length * secondsPerTick(project.bpm);
        if (seconds > MAX_SECONDS) break;
        wanted.set(key, [track, pass]);
      }
    }
    for (const key of this.#clips.keys()) if (!wanted.has(key)) this.#clips.delete(key);
    for (const [key, [track, pass]] of wanted) {
      if (this.#clips.has(key)) continue;
      const clip = await renderPass(project, track, pass, sampleRate);
      if (job !== this.#job) return false;
      this.#clips.set(key, clip);
    }
    return true;
  }
}
