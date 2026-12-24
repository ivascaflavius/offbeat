// Notes on a grid: tap to add, drag to move, drag the right edge to resize.
import { BAR, BEAT, STEP, clamp } from '../state/project.js';
import { INSTRUMENTS, TRANSITIONS, namedRows } from '../../data/instruments.js';
import { isInKey, isRoot, noteName } from '../music/scales.js';
import { triadOn } from '../music/chords.js';
import { PatternView } from './pattern-view.js';

const EDGE = 12;
const MIN_HIT = 40;

export class PianoRoll extends PatternView {
  rows = [];
  selected = new Set();
  selecting = false;
  inKey = true;
  chords = false; // one tap adds a whole chord
  lit = null; // per bar, the pitch classes a lesson lights up
  kicks = []; // ticks of kicks to mark, while a lesson is about playing around them
  clipboard = null;
  #length = STEP * 2; // new notes copy the length last used
  #gesture = null;

  /** Bring some pitches into view. */
  showPitches(pitches) {
    if (!this.w || this.isFx || !pitches.length) return;
    this.#center((Math.min(...pitches) + Math.max(...pitches)) / 2);
    this.draw();
  }

  layout() { this.rowHeight = this.coarse ? 36 : 26; }
  home() { this.#showNotes(); }

  /** Rows with names instead of notes: transitions and samples. */
  get names() { return namedRows(this.store.project, this.track); }
  get isFx() { return Boolean(this.names); }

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
      this.rows = this.names.map((t) => t.pitch);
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
    if (!this.rows.length) return;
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
      const added = this.#newNotes(pitch, start);
      this.#gesture = { type: 'add', before, added };
      this.draft = [...before, ...added];
      for (const n of added) this.#sound(n.pitch, n.velocity / Math.sqrt(added.length));
    }
    this.draw();
  }

  /** What one tap adds: a note, a chord that fits the key, or a transition of a useful length. */
  #newNotes(pitch, start) {
    const make = (p, length) => ({ pitch: p, start, length: Math.min(length, this.length - start), velocity: 0.85 });
    if (this.isFx) {
      const sample = this.names.find((t) => t.pitch === pitch);
      if (sample.seconds) {
        const ticks = Math.ceil((sample.seconds * this.store.project.bpm * BEAT) / 60 / STEP) * STEP;
        return [make(pitch, Math.max(STEP, ticks))];
      }
      const { id } = TRANSITIONS.find((t) => t.pitch === pitch);
      // Sounds that build up are most useful when they last until the end of the pattern.
      return [make(pitch, ['riser', 'roll', 'reverse'].includes(id) ? this.length : BAR)];
    }
    if (!this.chords) return [make(pitch, this.#length)];
    const bar = Math.floor(start / BAR) * BAR;
    const [, high] = INSTRUMENTS[this.track.instrument].range;
    return triadOn(pitch, this.store.project.key).filter((p) => p <= high + 12)
      .map((p) => ({ ...make(p, BAR), start: bar, length: Math.min(BAR, this.length - bar) }));
  }

  drag(p) {
    const g = this.#gesture;
    if (!g) return;
    const { snap } = this;
    const dx = Math.round((this.tickAt(p.x) - this.tickAt(this.start.x)) / snap) * snap;

    if (g.type === 'add') {
      const end = Math.ceil(this.tickAt(p.x) / snap) * snap;
      const [{ start }] = g.added;
      g.added = g.added.map((n) => ({ ...n, length: clamp(end - start, snap, this.length - start) }));
      this.draft = [...g.before, ...g.added];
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
      if (!this.isFx && !this.chords) this.#length = g.added[0].length;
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

  press(row) {
    if (!this.rows.length) return; this.engine.preview(this.track, this.rows[row], { seconds: this.isFx ? 1.2 : 0.22 }); }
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

  /** Turn held chords into a run of sixteenths, up and down through their notes. */
  arpeggiate() {
    const groups = new Map();
    for (const n of this.selected) groups.set(n.start, [...(groups.get(n.start) ?? []), n]);
    const fresh = [...groups.values()].flatMap((group) => {
      const pitches = [...new Set(group.map((n) => n.pitch))].sort((a, b) => a - b);
      const order = [...pitches, ...pitches.slice(1, -1).reverse()];
      const { start } = group[0];
      const length = Math.max(...group.map((n) => n.length));
      return Array.from({ length: Math.max(1, Math.floor(length / STEP)) }, (_, i) => ({
        pitch: order[i % order.length], start: start + i * STEP, length: Math.round(STEP * 0.9), velocity: i % 4 ? 0.65 : 0.9,
      }));
    });
    const old = this.notes.filter((n) => !this.selected.has(n));
    this.selected = new Set(fresh);
    this.#commitSelected([...old, ...fresh]);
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

  /** Lit rows and kick marks, for lessons. */
  #drawGuides(g) {
    if (this.lit) {
      g.fillStyle = this.color;
      g.globalAlpha = 0.2;
      this.lit.forEach((classes, bar) => {
        const x = Math.max(this.gutter, this.x(bar * BAR));
        const w = Math.min(this.w, this.x((bar + 1) * BAR)) - x;
        if (w <= 0) return;
        this.rows.forEach((pitch, row) => {
          if (classes.has(pitch % 12)) g.fillRect(x, this.y(row), w - 1, this.rowHeight - 1);
        });
      });
    }
    g.fillStyle = '#ffb454';
    g.globalAlpha = 0.28;
    for (const t of this.kicks) {
      for (let at = t; at < this.length; at += BAR) g.fillRect(this.x(at), this.ruler, this.stepWidth, this.h);
    }
    g.globalAlpha = 1;
  }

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
    this.#drawGuides(g);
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
    for (const n of this.targets) {
      if (this.notes.some((m) => m.pitch === n.pitch && m.start === n.start)) continue;
      const b = this.#box(n);
      this.outline(g, b.x, b.y, b.w, b.h);
    }

    const box = this.#gesture?.box;
    if (box) {
      g.strokeStyle = c.text;
      g.setLineDash([5, 4]);
      g.strokeRect(box.x0, box.y0, box.x1 - box.x0, box.y1 - box.y0);
      g.setLineDash([]);
    }

    if (!this.rows.length) {
      g.fillStyle = c.quiet;
      g.font = '400 14px Lexend, sans-serif';
      g.fillText('Add a sound to begin', this.gutter + 14, this.ruler + 28);
    }
    g.fillStyle = c.panel;
    g.fillRect(0, this.ruler, this.gutter, this.h);
    this.rows.forEach((pitch, row) => this.label(g, c, row,
      this.isFx ? this.names[row].name.slice(0, 15) : noteName(pitch), root(pitch)));
  }
}
