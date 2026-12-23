// Notes on a grid: tap to add, drag to move, drag the right edge to resize.
import { BAR, BEAT, STEP, clamp } from '../state/project.js';
import { INSTRUMENTS, TRANSITIONS } from '../../data/instruments.js';
import { isInKey, isRoot, noteName } from '../music/scales.js';
import { PatternView } from './pattern-view.js';

const EDGE = 12;
const MIN_HIT = 40;

export class PianoRoll extends PatternView {
  rows = [];
  selected = new Set();
  selecting = false;
  inKey = true;
  clipboard = null;
  #length = STEP * 2; // new notes copy the length last used
  #gesture = null;

  layout() { this.rowHeight = this.coarse ? 36 : 26; }
  home() { this.#showNotes(); }

  get isFx() { return INSTRUMENTS[this.track.instrument].kind === 'fx'; }

  onTrack() {
    this.select([]);
    const { range } = INSTRUMENTS[this.track.instrument];
    this.gutter = this.isFx ? 104 : 56;
    this.#length = this.isFx ? BAR : range?.[0] < 45 ? STEP * 2 : STEP;
    this.refresh();
    this.#showNotes();
  }

  /** Rebuild the rows, then keep only selected notes that still exist. */
  refresh() {
    if (!this.ready || INSTRUMENTS[this.track.instrument].kind === 'drums') return;
    if (this.isFx) {
      this.rows = TRANSITIONS.map((t) => t.pitch);
      this.#keepSelection();
      return;
    }
    const [low, high] = INSTRUMENTS[this.track.instrument].range;
    const { key } = this.store.project;
    // Notes outside the key keep their row, so nothing that sounds is ever hidden.
    const used = new Set(this.notes.map((n) => n.pitch));
    const middle = this.w && this.rows[this.rowAt(this.ruler + this.viewHeight / 2)];
    this.rows = [];
    for (let p = Math.max(high, ...used); p >= Math.min(low, ...used); p--) {
      if (!this.inKey || isInKey(p, key) || used.has(p)) this.rows.push(p);
    }
    if (middle) this.#center(middle);
    this.#keepSelection();
  }

  #keepSelection() {
    const present = new Set(this.notes);
    if ([...this.selected].some((n) => !present.has(n))) {
      this.select([...this.selected].filter((n) => present.has(n)));
    }
  }

  #row(pitch) {
    const i = this.rows.findIndex((p) => p <= pitch);
    return i < 0 ? this.rows.length - 1 : i;
  }

  #center(pitch) {
    this.scrollY = this.#row(pitch) * this.rowHeight - this.viewHeight / 2 + this.rowHeight / 2;
    this.limit();
  }

  #showNotes() {
    if (!this.w || !this.ready || !this.rows.length) return;
    const pitches = this.notes.map((n) => n.pitch);
    if (this.isFx) {
      this.scrollY = 0;
      return;
    }
    this.#center(pitches.length
      ? (Math.min(...pitches) + Math.max(...pitches)) / 2
      : INSTRUMENTS[this.track.instrument].home);
  }

  select(notes) {
    this.selected = new Set(notes);
    this.onSelect?.();
  }

  /* ---------- gestures ---------- */

  get snap() { return this.stepWidth >= 60 ? STEP / 2 : this.stepWidth < 8 ? BEAT : STEP; }

  #box(n) {
    const row = this.#row(n.pitch);
    return { x: this.x(n.start), y: this.y(row), w: (n.length / STEP) * this.stepWidth, h: this.rowHeight };
  }

  /** The note under a point. On touch screens, short notes get a wider invisible target. */
  #hit(p) {
    const inside = [];
    for (const n of this.notes) {
      const b = this.#box(n);
      if (p.y < b.y || p.y >= b.y + b.h) continue;
      const extra = this.coarse ? Math.max(4, (MIN_HIT - b.w) / 2) : 3;
      if (p.x < b.x - extra || p.x > b.x + b.w + extra) continue;
      const exact = p.x >= b.x && p.x < b.x + b.w;
      const reach = Math.min(EDGE, b.w * 0.35);
      const edge = p.x > b.x + b.w - reach;
      inside.push({ note: n, edge, exact, far: Math.abs(p.x - b.x - b.w / 2) });
    }
    inside.sort((a, b) => b.exact - a.exact || a.far - b.far);
    // An extended target must not block adding a note in the next free square.
    const best = inside[0];
    if (best && !best.exact && !best.edge) return null;
    return best;
  }

  begin(p) {
    const hit = this.#hit(p);
    const before = this.notes;
    if (hit) {
      if (!this.selected.has(hit.note)) {
        this.select(this.selecting ? [...this.selected, hit.note] : [hit.note]);
      } else if (this.selecting) this.#gesture = null;
      this.#sound(hit.note.pitch, hit.note.velocity);
      this.#gesture = { type: hit.edge ? 'resize' : 'move', before, grabbed: hit.note, group: new Set(this.selected) };
    } else if (this.selecting) {
      this.#gesture = { type: 'box', before, box: null };
    } else {
      const pitch = this.rows[this.rowAt(p.y)];
      const start = Math.floor(this.tickAt(p.x) / this.snap) * this.snap;
      if (start < 0 || start >= this.length) return;
      const note = { pitch, start, length: Math.min(this.#length, this.length - start), velocity: 0.85 };
      this.#gesture = { type: 'add', before, note };
      this.draft = [...before, note];
      this.#sound(pitch, note.velocity);
    }
    this.draw();
  }

  drag(p) {
    const g = this.#gesture;
    if (!g) return;
    const { snap } = this;
    const dx = Math.round((this.tickAt(p.x) - this.tickAt(this.start.x)) / snap) * snap;

    if (g.type === 'add') {
      const end = Math.ceil(this.tickAt(p.x) / snap) * snap;
      const note = { ...g.note, length: clamp(end - g.note.start, snap, this.length - g.note.start) };
      this.draft = [...g.before, note];
      g.added = note;
    } else if (g.type === 'resize') {
      this.#replace(g, (n) => ({ ...n, length: clamp(n.length + dx, Math.min(snap, n.length), this.length - n.start) }));
      g.resized = true;
    } else if (g.type === 'move') {
      const group = [...g.group];
      const rows = group.map((n) => this.#row(n.pitch));
      const by = clamp(this.rowAt(p.y) - this.rowAt(this.start.y),
        -Math.min(...rows), this.rows.length - 1 - Math.max(...rows));
      const shift = clamp(dx, -Math.min(...group.map((n) => n.start)),
        this.length - Math.max(...group.map((n) => n.start + n.length)));
      this.#replace(g, (n) => ({ ...n, start: n.start + shift, pitch: this.rows[this.#row(n.pitch) + by] }));
      const pitch = this.rows[this.#row(g.grabbed.pitch) + by];
      if (pitch !== (g.heard ?? g.grabbed.pitch)) this.#sound(pitch, g.grabbed.velocity);
      g.heard = pitch;
    } else if (g.type === 'box') {
      g.box = {
        x0: Math.min(p.x, this.start.x), x1: Math.max(p.x, this.start.x),
        y0: Math.min(p.y, this.start.y), y1: Math.max(p.y, this.start.y),
      };
      this.select(this.notes.filter((n) => {
        const b = this.#box(n);
        return b.x < g.box.x1 && b.x + b.w > g.box.x0 && b.y < g.box.y1 && b.y + b.h > g.box.y0;
      }));
    }
    this.draw();
  }

  /** Show changed copies of the grabbed notes. Notes that did not change keep their identity. */
  #replace(g, change) {
    const moved = new Set();
    this.draft = g.before.map((n) => {
      if (!g.group.has(n)) return n;
      const next = change(n);
      const same = next.start === n.start && next.pitch === n.pitch && next.length === n.length;
      moved.add(same ? n : next);
      return same ? n : next;
    });
    this.selected = moved;
  }

  end() {
    const g = this.#gesture;
    this.#gesture = null;
    if (!g) return;
    if (g.type === 'box') {
      if (!g.box) this.select([]);
      this.draw();
      return;
    }
    if (g.type === 'add') {
      this.select([]);
      this.#length = (g.added ?? g.note).length;
      this.commit(this.draft);
    } else if (this.draft && this.draft.some((n, i) => n !== g.before[i])) {
      if (g.resized) this.#length = [...this.selected][0].length;
      this.#commitSelected(this.draft);
    } else {
      this.draft = null;
      this.draw();
    }
  }

  cancel() {
    const g = this.#gesture;
    this.#gesture = null;
    this.draft = null;
    if (g?.group) this.selected = g.group;
    this.onSelect?.();
    this.draw();
  }

  /** On a clash, the notes being edited win over the ones they land on. */
  #commitSelected(notes, options) {
    this.commit([...notes.filter((n) => !this.selected.has(n)), ...this.selected], options);
    this.onSelect?.();
  }

  press(row) { this.engine.preview(this.track, this.rows[row], { seconds: this.isFx ? 1.2 : 0.22 }); }
  #sound(pitch, velocity) {
    if (!this.engine.playing) this.engine.preview(this.track, pitch, { velocity, seconds: this.isFx ? 1.2 : 0.22 });
  }

  cursor(p) {
    if (p.y < this.ruler || p.x < this.gutter) return super.cursor(p);
    const hit = this.#hit(p);
    if (hit) return hit.edge ? 'ew-resize' : 'move';
    return this.selecting ? 'crosshair' : 'cell';
  }

  /* ---------- selection actions ---------- */

  copy() {
    const from = Math.min(...[...this.selected].map((n) => n.start));
    const base = Math.floor(from / BEAT) * BEAT;
    this.clipboard = [...this.selected].map((n) => ({ ...n, start: n.start - base }));
  }

  /** Paste into the bar on screen. Returns false when nothing fits. */
  paste() {
    return this.#place(this.clipboard ?? [], this.currentBar * BAR);
  }

  /** Repeat the selection straight after itself, on the next beat. */
  duplicate() {
    const notes = [...this.selected];
    const from = Math.floor(Math.min(...notes.map((n) => n.start)) / BEAT) * BEAT;
    const to = Math.ceil(Math.max(...notes.map((n) => n.start + n.length)) / BEAT) * BEAT;
    return this.#place(notes, to - from);
  }

  #place(notes, shift) {
    const fresh = notes
      .map((n) => ({ ...n, start: n.start + shift }))
      .filter((n) => n.start < this.length)
      .map((n) => ({ ...n, length: Math.min(n.length, this.length - n.start) }));
    if (!fresh.length) return false;
    const old = this.pattern.notes;
    this.selected = new Set(fresh);
    this.#commitSelected([...old, ...fresh]);
    const first = Math.min(...fresh.map((n) => n.start));
    if (first >= this.scrollX + this.visibleTicks) this.showTick(first);
    return true;
  }

  remove() {
    const gone = this.selected;
    this.select([]);
    this.commit(this.notes.filter((n) => !gone.has(n)));
  }

  setVelocity(velocity) {
    const changed = new Map([...this.selected].map((n) => [n, { ...n, velocity }]));
    const notes = this.notes.map((n) => changed.get(n) ?? n);
    this.selected = new Set(changed.values());
    this.#commitSelected(notes, { mergeKey: `velocity-${this.patternId}` });
  }

  /* ---------- drawing ---------- */

  drawCells(g, c) {
    const { key } = this.store.project;
    const root = (pitch) => !this.isFx && isRoot(pitch, key);
    this.rows.forEach((pitch, row) => {
      const y = this.y(row);
      if (y > this.h || y + this.rowHeight < this.ruler) return;
      if (root(pitch)) {
        g.fillStyle = c.raised;
        g.fillRect(this.gutter, y, this.w, this.rowHeight);
      } else if (!this.isFx && !isInKey(pitch, key)) {
        g.fillStyle = c.black;
        g.fillRect(this.gutter, y, this.w, this.rowHeight);
      }
      g.fillStyle = c.black;
      g.fillRect(this.gutter, y + this.rowHeight - 1, this.w, 1);
    });
    this.drawLines(g, c, this.stepWidth >= 9 ? STEP : BEAT);

    for (const n of this.notes) {
      const b = this.#box(n);
      if (b.x > this.w || b.x + b.w < this.gutter || b.y > this.h) continue;
      const on = this.selected.has(n);
      const width = Math.max(4, b.w - 2);
      g.beginPath();
      g.roundRect(b.x + 1, b.y + 2, width, b.h - 5, 5);
      g.globalAlpha = 0.45 + 0.55 * n.velocity;
      g.fillStyle = on ? c.text : this.color;
      g.fill();
      g.globalAlpha = 1;
      if (width > 16) {
        g.fillStyle = 'rgb(0 0 0 / .4)';
        g.fillRect(b.x + width - 5, b.y + 8, 2, b.h - 17);
      }
    }
    const box = this.#gesture?.box;
    if (box) {
      g.strokeStyle = c.text;
      g.setLineDash([5, 4]);
      g.strokeRect(box.x0, box.y0, box.x1 - box.x0, box.y1 - box.y0);
      g.setLineDash([]);
    }

    g.fillStyle = c.panel;
    g.fillRect(0, this.ruler, this.gutter, this.h);
    this.rows.forEach((pitch, row) => this.label(g, c, row,
      this.isFx ? TRANSITIONS[row].name : noteName(pitch), root(pitch)));
  }
}
