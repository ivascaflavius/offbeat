// The Sound tab: every setting of one track, each with a plain explanation.
import { CONTROLS, INSTRUMENTS, PRESETS } from '../../data/instruments.js';
import { getCurve, getTrack, withTrack } from '../state/project.js';
import { make, press } from './dom.js';

export class SoundPanel {
  #built = null;
  #only = null;

  constructor(root, { store, engine, onTrackMenu }) {
    Object.assign(this, { root, store, engine, onTrackMenu });
    engine.addEventListener('freeze', () => this.#syncFreeze());
  }

  #build(track) {
    this.#built = `${track.id}|${track.instrument}`;
    this.title = make('h2');
    this.freeze = make('button', { onclick: () => this.#toggleFreeze() });
    const menu = make('button', { textContent: 'Edit track', onclick: () => this.onTrackMenu(this.trackId) });
    this.reset = make('button', { textContent: 'Reset', onclick: () => this.#commit({ ...INSTRUMENTS[this.track.instrument].params }) });
    const top = make('div', { className: 'sound-top' }, this.title);
    if (INSTRUMENTS[track.instrument].kind === 'synth') top.append(this.freeze);
    top.append(this.reset, menu);

    this.controls = CONTROLS.filter((c) => c.param in INSTRUMENTS[track.instrument].params).map((c) => {
      const input = make('input', { type: 'range', min: 0, max: 1, step: 0.01 });
      const value = make('output');
      const about = make('small', { textContent: c.about });
      input.setAttribute('aria-label', `${c.name}: ${c.about}`);
      const next = () => ({ ...this.track.params, [c.param]: Number(input.value) });
      input.addEventListener('input', () => {
        value.textContent = percent(input.value);
        this.engine.hear(withTrack(this.store.project, this.trackId, { params: next() }));
      });
      input.addEventListener('change', () => this.#commit(next()));
      const row = make('label', { className: 'control' }, make('span', {}, make('b', { textContent: c.name }), ' ', about), value, input);
      return { param: c.param, text: c.about, input, value, about, row };
    });
    this.note = make('p', { className: 'sound-note' });
    const own = INSTRUMENTS[track.instrument].params;
    this.presets = Object.entries(PRESETS[track.instrument] ?? {}).map(([name, changes]) => {
      const params = { ...own, ...changes };
      return { params, button: make('button', { textContent: name, onclick: () => this.#commit(params) }) };
    });
    const presets = make('div', { className: 'presets' }, ...this.presets.map((p) => p.button));
    presets.hidden = !this.presets.length;
    this.root.replaceChildren(top, this.note, presets, make('div', { className: 'controls' }, ...this.controls.map((c) => c.row)));
  }

  get track() { return getTrack(this.store.project, this.trackId); }

  #commit(params) { this.store.commit(withTrack(this.store.project, this.trackId, { params })); }

  #toggleFreeze() {
    this.engine.unlock();
    this.store.commit(withTrack(this.store.project, this.trackId, { frozen: !this.track.frozen }));
  }

  #syncFreeze() {
    if (!this.freeze || !this.track) return;
    const { frozen } = this.track;
    press(this.freeze, frozen);
    this.freeze.textContent = !frozen ? 'Freeze' : this.engine.freezing ? 'Freezing…' : 'Unfreeze';
    this.freeze.title = 'A frozen track is lighter to play. It sounds the same and can still be edited.';
  }

  /** Lessons show only some of the controls. */
  limit(params) {
    this.#only = params;
    this.sync();
  }

  show(trackId) {
    this.trackId = trackId;
    this.sync();
  }

  sync() {
    const { track } = this;
    if (!track) return;
    if (this.#built !== `${track.id}|${track.instrument}`) this.#build(track);
    this.root.style.setProperty('--color', INSTRUMENTS[track.instrument].color);
    this.title.textContent = track.name;
    this.#syncFreeze();
    this.note.textContent = track.note;
    this.note.hidden = !track.note || Boolean(this.#only);
    for (const { params, button } of this.presets) {
      press(button, Object.keys(params).every((k) => Math.abs(params[k] - track.params[k]) < 0.005));
      button.hidden = Boolean(this.#only);
    }
    for (const c of this.controls) {
      const curved = Boolean(getCurve(this.store.project, track.id, c.param));
      c.row.hidden = Boolean(this.#only) && !this.#only.includes(c.param);
      c.input.disabled = curved;
      c.about.textContent = curved ? 'Follows its curve' : c.text;
      c.value.textContent = curved ? '' : percent(track.params[c.param]);
      if (c.input !== document.activeElement || !c.input.matches(':active')) c.input.value = track.params[c.param];
    }
  }
}

const percent = (value) => `${Math.round(value * 100)}%`;
