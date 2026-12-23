// The Mixer tab: how loud each track is, and where it sits between left and right.
import { INSTRUMENTS } from '../../data/instruments.js';
import { getTrack, withTrack } from '../state/project.js';
import { make, press } from './dom.js';

export class MixerPanel {
  #built = null;
  #strips = [];

  constructor(root, { store, engine }) {
    Object.assign(this, { root, store, engine });
  }

  #change(id, changes) { this.store.commit(withTrack(this.store.project, id, changes)); }

  #slider(id, key, props, label) {
    const input = make('input', { type: 'range', step: 0.01, ...props });
    input.setAttribute('aria-label', label);
    input.addEventListener('input', () =>
      this.engine.hear(withTrack(this.store.project, id, { [key]: Number(input.value) })));
    input.addEventListener('change', () => this.#change(id, { [key]: Number(input.value) }));
    return input;
  }

  #build(tracks) {
    this.#strips = tracks.map(({ id, name, instrument }) => {
      const volume = this.#slider(id, 'volume', { min: 0, max: 1 }, `${name} volume`);
      const pan = this.#slider(id, 'pan', { min: -1, max: 1, step: 0.05 }, `${name} pan`);
      const bar = make('i');
      const toggle = (key, label) => make('button', {
        textContent: label, onclick: () => this.#change(id, { [key]: !getTrack(this.store.project, id)[key] }),
      });
      const mute = toggle('mute', 'Mute');
      const solo = toggle('solo', 'Solo');
      solo.dataset.full = '';
      const panRow = make('label', { className: 'pan' }, 'Left', pan, 'Right');
      panRow.dataset.full = '';
      const strip = make('div', { className: 'strip' }, make('span', { textContent: name }),
        make('div', { className: 'fader' }, volume, make('div', { className: 'meter' }, bar)),
        make('div', { className: 'buttons' }, mute, solo), panRow);
      strip.style.setProperty('--color', INSTRUMENTS[instrument].color);
      return { id, strip, volume, pan, bar, mute, solo, level: 0 };
    });
    this.root.replaceChildren(...this.#strips.map((s) => s.strip));
  }

  sync() {
    const { tracks } = this.store.project;
    const shape = JSON.stringify(tracks.map((t) => [t.id, t.name, t.instrument]));
    if (this.#built !== shape) {
      this.#built = shape;
      this.#build(tracks);
    }
    tracks.forEach((t, i) => {
      const s = this.#strips[i];
      if (!s.volume.matches(':active')) s.volume.value = t.volume;
      if (!s.pan.matches(':active')) s.pan.value = t.pan;
      press(s.mute, t.mute);
      press(s.solo, t.solo);
    });
  }

  /** Called every frame while this tab is open. */
  meter() {
    for (const s of this.#strips) {
      s.level = Math.max(this.engine.level(s.id), s.level * 0.88);
      s.bar.style.transform = `scaleX(${Math.min(1, s.level ** 0.6).toFixed(3)})`;
    }
  }
}
