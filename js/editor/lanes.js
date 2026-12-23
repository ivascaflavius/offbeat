// The whole loop at a glance: one lane per track. Tap a lane to edit that track at that place.
import { INSTRUMENTS, KIT } from '../../data/instruments.js';
import { BAR, clamp, getNotes, withTrack } from '../state/project.js';

const SPEAKER = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18V6L7.5 9.5z"/>
<path class="on" d="M15.5 9a4.2 4.2 0 0 1 0 6"/><path class="off" d="m16 9.5 5 5m0-5-5 5"/></svg>`;

export class Lanes {
  #rows = new Map();

  constructor(root, { store, engine, onOpen }) {
    this.store = store;
    this.engine = engine;
    this.root = root;
    for (const track of store.project.tracks) {
      const lane = document.createElement('div');
      lane.className = 'lane';
      lane.style.setProperty('--color', INSTRUMENTS[track.instrument].color);
      const name = Object.assign(document.createElement('button'), { type: 'button', className: 'lane-name' });
      const canvas = document.createElement('canvas');
      canvas.setAttribute('aria-hidden', 'true');
      const mute = Object.assign(document.createElement('button'), { type: 'button', className: 'lane-mute', innerHTML: SPEAKER });
      name.addEventListener('click', () => onOpen(track.id));
      canvas.addEventListener('click', (e) => {
        const at = clamp(e.offsetX / canvas.clientWidth, 0, 0.999);
        onOpen(track.id, at * store.project.loop.length);
      });
      mute.addEventListener('click', () => {
        const now = store.project.tracks.find((t) => t.id === track.id);
        store.commit(withTrack(store.project, track.id, { mute: !now.mute }));
      });
      lane.append(name, canvas, mute);
      root.append(lane);
      this.#rows.set(track.id, { lane, name, canvas, mute });
    }
    this.head = Object.assign(document.createElement('div'), { className: 'playhead' });
    root.append(this.head);
    new ResizeObserver(() => { this.draw(); this.movePlayhead(); }).observe(root);
  }

  /** view: { trackId, from, to } marks the part of the loop open in the editor. */
  draw(view = this.view) {
    this.view = view;
    const { project } = this.store;
    for (const track of project.tracks) {
      const { lane, name, canvas, mute } = this.#rows.get(track.id);
      const current = track.id === view?.trackId;
      lane.classList.toggle('current', current);
      lane.classList.toggle('muted', track.mute);
      name.textContent = track.name;
      name.setAttribute('aria-pressed', current);
      mute.setAttribute('aria-pressed', track.mute);
      mute.setAttribute('aria-label', `Mute ${track.name}`);
      this.#drawLane(canvas, project, track, current ? view : null);
    }
  }

  #drawLane(canvas, project, track, view) {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w) return;
    const ratio = devicePixelRatio || 1;
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
    const g = canvas.getContext('2d');
    g.scale(ratio, ratio);
    const { length } = project.loop;

    if (view && view.to - view.from < length - 1) {
      g.fillStyle = 'rgb(255 255 255 / .1)';
      g.beginPath();
      g.roundRect((view.from / length) * w, 1, ((view.to - view.from) / length) * w, h - 2, 4);
      g.fill();
    }
    g.fillStyle = 'rgb(255 255 255 / .16)';
    for (let t = BAR; t < length; t += BAR) g.fillRect((t / length) * w, 6, 1, h - 12);

    const notes = getNotes(project, track.id);
    const drums = INSTRUMENTS[track.instrument].kind === 'drums';
    const order = KIT.map((d) => d.pitch);
    const values = notes.map((n) => (drums ? -order.indexOf(n.pitch) : n.pitch));
    const low = drums ? 1 - order.length : Math.min(...values);
    const high = drums ? 0 : Math.max(...values);
    const pad = 7;
    const size = 3;
    g.fillStyle = INSTRUMENTS[track.instrument].color;
    notes.forEach((n, i) => {
      const place = high === low ? 0.5 : (high - values[i]) / (high - low);
      const wide = drums ? Math.min(3, (w / length) * 20) : (n.length / length) * w - 1;
      g.globalAlpha = 0.4 + 0.6 * n.velocity;
      g.fillRect((n.start / length) * w, pad + place * (h - pad * 2 - size), Math.max(1.5, wide), size);
    });
  }

  movePlayhead() {
    const canvas = this.#rows.values().next().value.canvas;
    const x = (this.engine.position / this.store.project.loop.length) * canvas.clientWidth;
    this.head.style.transform = `translateX(${x}px)`;
  }
}
