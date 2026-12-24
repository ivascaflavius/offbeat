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
    const same = this.notes.find((n) => n.pitch === pitch && n.start === start);
    // Tapping a hit with the other loudness changes it. Tapping it again removes it.
    const isSoft = same && same.velocity <= 0.6;
    this.stroke = { pitch, velocity, remove: Boolean(same) && isSoft === this.soft, last: start };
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

  #paint(start) {
    const { pitch, velocity, remove } = this.stroke;
    const others = this.notes.filter((n) => n.pitch !== pitch || n.start !== start);
    this.draft = remove ? others : [...others, { pitch, start, length: STEP, velocity }];
    this.draw();
  }

  end() { this.commit(this.draft); }
  cancel() { this.draft = null; this.draw(); }

  drawCells(g, c) {
    const hits = new Map(this.notes.map((n) => [`${n.pitch}:${n.start}`, n.velocity]));
    const first = Math.floor(this.scrollX / STEP) * STEP;
    const gap = this.stepWidth > 14 ? 2 : 1;
    this.rows.forEach((drum, row) => {
      const y = this.y(row);
      if (y > this.h || y + this.rowHeight < this.ruler) return;
      for (let t = first; t < this.length; t += STEP) {
        const x = this.x(t);
        if (x > this.w) break;
        const velocity = hits.get(`${drum.pitch}:${t}`);
        const beat = Math.floor((t % BAR) / STEP / 4);
        g.fillStyle = velocity ? this.color : beat % 2 ? c.black : c.raised;
        // Soft hits are shorter as well as paler, so they never rely on colour alone.
        const full = this.rowHeight - gap * 2;
        const height = velocity && velocity <= 0.6 ? full * 0.5 : full;
        g.globalAlpha = velocity && velocity <= 0.6 ? 0.8 : 1;
        g.beginPath();
        g.roundRect(x + gap, y + gap + full - height, Math.max(2, this.stepWidth - gap * 2), height, 5);
        g.fill();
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
