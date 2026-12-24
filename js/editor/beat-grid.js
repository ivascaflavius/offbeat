// Drum steps. Tap a square to add or remove a hit; drag along a row to paint several.
import { BAR, STEP, clamp } from '../state/project.js';
import { KIT } from '../../data/instruments.js';
import { PatternView } from './pattern-view.js';

const LOUD = 1;
const SOFT = 0.5;

export class BeatGrid extends PatternView {
  rows = KIT; // a lesson may show only some of them
  gutter = 78;
  soft = false;
  hits = 1; // how many hits one tap puts inside a step: 1 to 4

  layout() {
    this.rowHeight = clamp(this.viewHeight / this.rows.length, 40, 72);
  }

  showRows(pitches) {
    this.rows = pitches ? KIT.filter((d) => pitches.includes(d.pitch)) : KIT;
    if (!this.w) return;
    this.layout();
    this.limit();
  }

  press(row) { this.engine.preview(this.track, this.rows[row].pitch, { velocity: 1 }); }

  #step(x) { return clamp(Math.floor(this.tickAt(x) / STEP), 0, this.length / STEP - 1) * STEP; }

  begin(p) {
    const row = this.rowAt(p.y);
    const { pitch } = this.rows[row];
    const start = this.#step(p.x);
    const velocity = this.soft ? SOFT : LOUD;
    const inside = this.#inStep(pitch, start);
    const [same] = inside;
    // Tapping a hit with another loudness or number of hits changes it. Tapping it again removes it.
    const isSoft = same && same.velocity <= 0.6;
    this.stroke = { pitch, velocity, remove: Boolean(same) && isSoft === this.soft && inside.length === this.hits, last: start };
    this.#paint(start);
    if (!this.stroke.remove && !this.engine.playing) this.engine.preview(this.track, pitch, { velocity });
  }

  drag(p) {
    const to = this.#step(p.x);
    const from = this.stroke.last;
    const by = Math.sign(to - from) * STEP;
    for (let s = from; s !== to;) this.#paint((s += by));
    this.stroke.last = to;
  }

  /** Hits that start within a step. Played live, they may sit a little after its beginning. */
  #inStep(pitch, start) {
    return this.notes.filter((n) => n.pitch === pitch && n.start >= start && n.start < start + STEP);
  }

  #paint(start) {
    const { pitch, velocity, remove } = this.stroke;
    const old = new Set(this.#inStep(pitch, start));
    const others = this.notes.filter((n) => !old.has(n));
    const length = STEP / this.hits;
    this.draft = remove ? others : [...others, ...Array.from({ length: this.hits }, (_, i) => ({
      pitch, start: start + i * length, length, velocity: velocity * (i ? 0.8 : 1),
    }))];
    this.draw();
  }

  end() { this.commit(this.draft); }
  cancel() { this.draft = null; this.draw(); }

  drawCells(g, c) {
    const hits = new Map();
    for (const n of this.notes) {
      const cell = `${n.pitch}:${Math.floor(n.start / STEP) * STEP}`;
      hits.set(cell, [...(hits.get(cell) ?? []), n]);
    }
    const first = Math.floor(this.scrollX / STEP) * STEP;
    const gap = this.stepWidth > 14 ? 2 : 1;
    this.rows.forEach((drum, row) => {
      const y = this.y(row);
      if (y > this.h || y + this.rowHeight < this.ruler) return;
      for (let t = first; t < this.length; t += STEP) {
        const x = this.x(t);
        if (x > this.w) break;
        const inside = hits.get(`${drum.pitch}:${t}`);
        const velocity = inside?.[0].velocity;
        const beat = Math.floor((t % BAR) / STEP / 4);
        g.fillStyle = velocity ? this.color : beat % 2 ? c.black : c.raised;
        // Soft hits are shorter as well as paler, so they never rely on colour alone.
        const full = this.rowHeight - gap * 2;
        const height = velocity && velocity <= 0.6 ? full * 0.5 : full;
        g.globalAlpha = velocity && velocity <= 0.6 ? 0.8 : 1;
        g.beginPath();
        g.roundRect(x + gap, y + gap + full - height, Math.max(2, this.stepWidth - gap * 2), height, 5);
        g.fill();
        // Several hits in one step, or one played off the grid, show as cuts in the square.
        if (inside && (inside.length > 1 || inside[0].start !== t)) {
          g.globalAlpha = 1;
          g.fillStyle = c.black;
          for (const n of inside) if (n.start !== t) g.fillRect(x + ((n.start - t) / STEP) * this.stepWidth, y + gap, 2, full);
        }
      }
      g.globalAlpha = 1;
    });
    for (const n of this.targets) {
      const row = this.rows.findIndex((d) => d.pitch === n.pitch);
      if (row >= 0 && !hits.has(`${n.pitch}:${n.start}`)) this.outline(g, this.x(n.start), this.y(row), this.stepWidth, this.rowHeight);
    }
    g.fillStyle = c.quiet;
    for (let t = Math.ceil(this.scrollX / BAR) * BAR; t < this.length; t += BAR) {
      g.fillRect(Math.round(this.x(t)) - 1, this.ruler, 2, this.h);
    }
    g.fillStyle = c.panel;
    g.fillRect(0, this.ruler, this.gutter, this.h);
    this.rows.forEach((drum, row) => this.label(g, c, row, drum.name, false));
  }
}
