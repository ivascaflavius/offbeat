// Playing live: pads for the open track, recorded into its pattern while the music plays.
import { INSTRUMENTS, KIT, TRANSITIONS } from '../../data/instruments.js';
import { BEAT, STEP, clamp, withNotes } from '../state/project.js';
import { isInKey, noteName } from '../music/scales.js';
import { tapDelay } from '../learn/trainer.js';
import { $, make, press, toast } from './dom.js';

const PADS = 8;

/** Pull a time towards the grid. help: 0 leaves it alone, 1 puts it exactly on the step. */
export const quantize = (tick, help, grid = STEP) => {
  const target = Math.round(tick / grid) * grid;
  return Math.round(tick + (target - tick) * help);
};

export class Pads {
  open = false;
  #built = null;
  #held = new Map();

  constructor({ store, engine, editorOf }) {
    Object.assign(this, { store, engine, editorOf });
    $('pads-click').addEventListener('click', () => {
      engine.metronome = !engine.metronome;
      press($('pads-click'), engine.metronome);
    });
  }

  toggle() {
    this.open = !this.open;
    $('pads').hidden = !this.open;
    if (!this.open) {
      this.engine.metronome = false;
      press($('pads-click'), false);
    } else if (tapDelay() === null) {
      toast('For better timing, measure your delay once in the Rhythm trainer.');
    }
    this.sync();
  }

  close() { if (this.open) this.toggle(); }

  sync() {
    if (!this.open) return;
    const { track, ready } = this.editorOf();
    if (!ready) return;
    const { key } = this.store.project;
    const shape = `${track.id}|${track.instrument}|${key.root}${key.scale}`;
    if (shape === this.#built) return;
    this.#built = shape;
    const preset = INSTRUMENTS[track.instrument];
    let sounds = [];
    if (preset.kind === 'drums') sounds = KIT;
    else if (preset.kind === 'fx') sounds = TRANSITIONS;
    else for (let p = preset.home; sounds.length < PADS; p++) if (isInKey(p, key)) sounds.push({ pitch: p, name: noteName(p) });
    $('pads-keys').replaceChildren(...sounds.map(({ pitch, name }) => {
      const pad = make('button', { textContent: name });
      pad.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        pad.setPointerCapture(e.pointerId);
        this.#down(e, pitch);
      });
      for (const type of ['pointerup', 'pointercancel']) pad.addEventListener(type, (e) => this.#up(e));
      pad.addEventListener('keydown', (e) => {
        if (e.repeat || (e.key !== ' ' && e.key !== 'Enter')) return;
        e.preventDefault();
        this.#down({ timeStamp: e.timeStamp, pointerId: 'key' }, pitch);
        this.#up({ timeStamp: e.timeStamp + 120, pointerId: 'key' });
      });
      return pad;
    }));
  }

  /** Where in the open pattern a touch landed, or null when the pattern isn't playing. */
  #place(at) {
    const editor = this.editorOf();
    const tick = this.engine.heardTick(at, tapDelay() ?? 0);
    const block = this.store.project.blocks.find((b) =>
      b.pattern === editor.patternId && tick >= b.start && tick < b.start + b.length);
    return block ? (tick - block.start + block.offset) % editor.length : null;
  }

  #down(e, pitch) {
    const editor = this.editorOf();
    this.engine.preview(editor.track, pitch, { velocity: 0.9 });
    if (this.engine.playing) this.#held.set(e.pointerId, { pitch, at: e.timeStamp, tick: this.#place(e.timeStamp) });
  }

  #up(e) {
    const held = this.#held.get(e.pointerId);
    this.#held.delete(e.pointerId);
    const editor = this.editorOf();
    if (!held || !this.engine.playing || !editor.ready) return;
    if (held.tick === null) {
      toast('This pattern is not playing right now. Loop it to record into it.');
      return;
    }
    const help = Number($('pads-help').value);
    const { pattern, track } = editor;
    // A tap just before the loop point belongs to its start.
    const start = quantize(held.tick, help) % pattern.length;
    const drums = INSTRUMENTS[track.instrument].kind === 'drums';
    const perTick = 60 / this.store.project.bpm / BEAT;
    const played = (e.timeStamp - held.at) / 1000 / perTick;
    const length = drums ? STEP : clamp(quantize(played, help), STEP, pattern.length - start);
    this.store.commit(withNotes(this.store.project, pattern.id,
      [...pattern.notes, { pitch: held.pitch, start, length, velocity: 0.9 }]), { mergeKey: 'record' });
  }
}
