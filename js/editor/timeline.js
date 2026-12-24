// The song: one lane per track, with blocks that play patterns. The names on the left are real
// buttons laid over the drawing.
import { INSTRUMENTS, KIT, namedRows } from '../../data/instruments.js';
import { BAR, BEAT, STEP, clamp, getPattern, songEnd, songPasses } from '../state/project.js';
import {
  addBlock, deleteBlocks, duplicateBlocks, makeUnique, moveBlocks, pasteBlocks, resizeBlocks, sectionRanges, splitBlocks,
} from '../state/arrange.js';
import { GridView } from './grid-view.js';

const EDGE = 14;
const HANDLE = 22;
const SPEAKER = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18V6L7.5 9.5z"/>
<path class="on" d="M15.5 9a4.2 4.2 0 0 1 0 6"/><path class="off" d="m16 9.5 5 5m0-5-5 5"/></svg>`;

/** A darker version of a #rrggbb colour. */
const shade = (color, keep) => `rgb(${[1, 3, 5].map((i) => Math.round(parseInt(color.slice(i, i + 2), 16) * keep)).join(' ')})`;

export class Timeline extends GridView {
  open = false; // true on the Song tab, where blocks can be changed
  selected = new Set();
  selecting = false;
  wholeSong = true; // zoomed out to fit, and staying that way when the space changes
  clipboard = null;
  current = null; // { trackId, blockId } open in the editor below
  window = null; // { from, to } the part of the block showing in that editor
  #gesture = null;
  #draft = null;
  #heads = new Map();
  #touchedAt = 0;

  constructor(canvas, heads, options) {
    super(canvas, options);
    this.heads = heads;
    // Focusing a half-hidden name must not scroll the names away from their lanes.
    heads.parentElement.addEventListener('scroll', (e) => { e.target.scrollTop = 0; });
    this.#dragNames();
    this.gutter = 128;
  }

  /** Dragging the names scrolls the list; a drag must not also count as a tap on a name. */
  #dragNames() {
    let from = null;
    let dragged = false;
    this.heads.addEventListener('pointerdown', (e) => {
      from = e.clientY;
      dragged = false;
    });
    this.heads.addEventListener('pointermove', (e) => {
      if (from === null || (!dragged && Math.abs(e.clientY - from) < 6)) return;
      dragged = true;
      this.pan(0, e.clientY - from);
      from = e.clientY;
    });
    for (const type of ['pointerup', 'pointercancel']) addEventListener(type, () => { from = null; });
    this.heads.addEventListener('click', (e) => { if (dragged) e.stopPropagation(); }, true);
    this.heads.addEventListener('wheel', (e) => this.pan(0, -e.deltaY), { passive: true });
  }

  get project() { return this.#draft ?? this.store.project; }
  get musicEnd() { return Math.max(songEnd(this.store.project), BAR); }
  // On the Song tab there is empty space after the music, to add to.
  get length() {
    return this.open ? Math.min(256 * BAR, this.musicEnd + Math.max(4 * BAR, Math.ceil(this.musicEnd / BAR / 8) * BAR)) : this.musicEnd;
  }
  get rows() { return this.store?.project.tracks ?? []; }
  set rows(_) { /* rows always follow the project */ }
  get firstStepWidth() { return 0.01; } // limit() widens this until the song fits
  get snap() { return this.stepWidth * 4 >= 22 ? BEAT : BAR; }

  layout() {
    this.gutter = this.w >= 700 ? 176 : 124;
    this.ruler = this.open ? 52 : 26;
    this.rowHeight = this.open ? 48 : this.coarse ? 40 : 36;
    if (this.wholeSong) this.stepWidth = 0.01;
  }

  limit() {
    if (this.wholeSong) this.stepWidth = 0.01;
    super.limit();
  }

  zoom(factor, atX) {
    this.wholeSong = false;
    super.zoom(factor, atX);
    const fit = this.viewWidth / (this.length / STEP);
    this.wholeSong = this.stepWidth <= fit * 1.001;
  }

  setOpen(open) {
    if (this.open === open) return;
    this.open = open;
    this.select([]);
    this.selecting = false;
    if (!this.w) return;
    this.wholeSong = true;
    this.layout();
    this.limit();
    this.changed();
  }

  /** The whole song in view again, after opening another project. */
  reset() {
    this.scrollX = this.scrollY = 0;
    this.wholeSong = true;
    this.select([]);
    this.limit();
    this.changed();
  }

  select(ids) {
    this.selected = new Set(ids);
    this.onSelect?.();
  }

  /** Forget selected blocks that no longer exist. */
  refresh() {
    const ids = new Set(this.store.project.blocks.map((b) => b.id));
    if ([...this.selected].some((id) => !ids.has(id))) this.select([...this.selected].filter((id) => ids.has(id)));
    this.limit();
  }

  showTrack(trackId) {
    const row = this.rows.findIndex((t) => t.id === trackId);
    const top = row * this.rowHeight;
    if (top < this.scrollY) this.scrollY = top;
    else if (top + this.rowHeight > this.scrollY + this.viewHeight) this.scrollY = top + this.rowHeight - this.viewHeight;
    this.limit();
  }

  /** While playing, turn the page when the playhead leaves the view, unless someone is looking around. */
  follow() {
    if (!this.w || !this.engine.playing || performance.now() - this.#touchedAt < 4000) return;
    const at = this.engine.position;
    if (at >= this.scrollX && at < this.scrollX + this.visibleTicks) return;
    this.scrollX = Math.floor(at / BAR) * BAR;
    this.limit();
  }

  /* ---------- names and mute buttons ---------- */

  syncHeads() {
    const { tracks } = this.store.project;
    for (const [id, head] of this.#heads) {
      if (!tracks.some((t) => t.id === id)) {
        head.row.remove();
        this.#heads.delete(id);
      }
    }
    tracks.forEach((track, i) => {
      let head = this.#heads.get(track.id);
      if (!head) {
        const make = (className) => Object.assign(document.createElement('button'), { type: 'button', className });
        head = { row: document.createElement('div'), name: make('lane-name'), mute: make('lane-mute') };
        head.row.className = 'lane-head';
        head.mute.innerHTML = SPEAKER;
        head.name.addEventListener('click', () => this.onTrack(track.id));
        head.name.addEventListener('focus', () => {
          if (!head.name.matches(':focus-visible')) return;
          this.showTrack(track.id);
          this.draw();
        });
        head.mute.addEventListener('click', () => this.onMute(track.id));
        head.row.append(head.name, head.mute);
        this.heads.append(head.row);
        this.#heads.set(track.id, head);
      }
      const { row, name, mute } = head;
      row.style.setProperty('--color', INSTRUMENTS[track.instrument].color);
      row.style.top = `${i * this.rowHeight}px`;
      row.style.height = `${this.rowHeight}px`;
      row.classList.toggle('current', track.id === this.current?.trackId);
      row.classList.toggle('muted', track.mute);
      if (name.textContent !== track.name) name.textContent = track.name;
      name.setAttribute('aria-pressed', track.id === this.current?.trackId);
      mute.setAttribute('aria-pressed', track.mute);
      mute.setAttribute('aria-label', `Mute ${track.name}`);
    });
    const { style } = this.heads.parentElement;
    style.top = `${this.ruler}px`;
    style.width = `${this.gutter}px`;
    this.heads.style.transform = `translateY(${-this.scrollY}px)`;
  }

  /* ---------- gestures ---------- */

  #blockAt(p) {
    const row = Math.floor((p.y - this.ruler + this.scrollY) / this.rowHeight);
    const track = this.rows[row];
    if (!track) return null;
    const tick = this.tickAt(p.x);
    // On touch, very short blocks still get a finger-sized target.
    const slack = this.coarse ? (8 / this.stepWidth) * STEP : 0;
    const mine = this.store.project.blocks.filter((b) => b.track === track.id);
    return {
      track,
      block: mine.find((b) => tick >= b.start && tick < b.start + b.length)
        ?? mine.find((b) => tick >= b.start - slack && tick < b.start + b.length + slack) ?? null,
    };
  }

  begin(p, e) {
    this.#touchedAt = performance.now();
    const { block } = this.#blockAt(p) ?? {};
    const picked = block && this.selected.has(block.id);
    const touch = e.pointerType !== 'mouse';
    this.#gesture = { type: 'pan' };
    if (!this.open) return;
    if (block && (picked || !touch) && !this.selecting) {
      if (!picked) this.select([block.id]);
      const right = this.x(block.start + block.length);
      const wide = (block.length / STEP) * this.stepWidth;
      this.#gesture = { type: right - p.x < Math.min(EDGE, wide / 3) ? 'resize' : 'move', by: 0 };
    } else if (this.selecting && !block) {
      this.#gesture = { type: 'box' };
    } else if (!touch && !block) {
      this.#gesture = { type: 'box', tap: true };
    }
  }

  drag(p, last) {
    this.#touchedAt = performance.now();
    const g = this.#gesture;
    if (!g) return;
    if (g.type === 'pan') {
      this.pan(p.x - last.x, p.y - last.y);
      return;
    }
    if (g.type === 'loop') {
      this.#dragLoop(g, p);
      return;
    }
    if (g.type === 'box') {
      g.box = {
        x0: Math.min(p.x, this.start.x), x1: Math.max(p.x, this.start.x),
        y0: Math.min(p.y, this.start.y), y1: Math.max(p.y, this.start.y),
      };
      const inside = this.store.project.blocks.filter((b) => {
        const y = this.y(this.rows.findIndex((t) => t.id === b.track));
        return this.x(b.start) < g.box.x1 && this.x(b.start + b.length) > g.box.x0 && y < g.box.y1 && y + this.rowHeight > g.box.y0;
      });
      this.select(inside.map((b) => b.id));
      this.draw();
      return;
    }
    const { snap } = this;
    const by = Math.round((this.tickAt(p.x) - this.tickAt(this.start.x)) / snap) * snap;
    if (by === g.by) return;
    g.by = by;
    const change = g.type === 'move' ? moveBlocks : resizeBlocks;
    const { project } = this.store;
    this.#draft = by ? change(project, this.selected, by, snap) : null;
    this.draw();
  }

  end() {
    const g = this.#gesture;
    const draft = this.#draft;
    this.#gesture = null;
    this.#draft = null;
    if (!g) return;
    if (draft) {
      this.store.commit(draft);
      return;
    }
    if (g.type === 'loop' || this.moved) {
      this.draw();
      return;
    }
    const at = this.#blockAt(this.start);
    if (!at) {
      this.select([]);
      this.draw();
      return;
    }
    const { track, block } = at;
    if (block) {
      if (this.selecting) {
        const ids = new Set(this.selected);
        if (!ids.delete(block.id)) ids.add(block.id);
        this.select(ids);
      } else if (this.open) this.select([block.id]);
      this.onOpen(track.id, block.id, (this.tickAt(this.start.x) - block.start + block.offset) % getPattern(this.store.project, block.pattern).length);
    } else if (this.selected.size) {
      this.select([]);
      this.draw();
    } else if (this.open && !this.selecting) {
      const start = Math.floor(this.tickAt(this.start.x) / BAR) * BAR;
      const pattern = this.current?.trackId === track.id && this.currentPattern
        ? this.currentPattern : this.store.project.patterns.find((q) => q.track === track.id).id;
      const added = addBlock(this.store.project, track.id, pattern, start);
      if (!added) return;
      this.store.commit(added.project);
      this.select(added.ids);
      this.onOpen(track.id, [...added.ids][0]);
    } else this.onTrack(track.id);
  }

  cancel() {
    this.#gesture = null;
    this.#draft = null;
    this.draw();
  }

  /** The ends of the loop can be dragged along the ruler. */
  grabRuler(p) {
    const { loop } = this.store.project;
    if (!this.open || !loop.on || p.y < this.ruler / 2) return false;
    const from = Math.abs(p.x - this.x(loop.start));
    const to = Math.abs(p.x - this.x(loop.start + loop.length));
    if (Math.min(from, to) > HANDLE) return false;
    this.#gesture = { type: 'loop', side: from < to ? 'start' : 'end' };
    return true;
  }

  #dragLoop(g, p) {
    const { project } = this.store;
    const { start, length } = project.loop;
    const at = clamp(Math.round(this.tickAt(p.x) / BAR) * BAR, 0, 256 * BAR);
    const stop = start + length;
    const loop = g.side === 'start'
      ? { ...project.loop, start: Math.min(at, stop - BAR), length: stop - Math.min(at, stop - BAR) }
      : { ...project.loop, length: Math.max(BAR, at - start) };
    this.#draft = { ...project, loop };
    this.draw();
  }

  tapRuler(p) {
    this.#touchedAt = performance.now();
    if (this.open && p.y < this.ruler / 2) {
      const tick = this.tickAt(p.x);
      const section = this.store.project.sections.findLast((s) => s.start <= tick);
      if (section) {
        this.onSection(section);
        return;
      }
    }
    const snap = this.open ? this.snap : BAR;
    this.engine.seek(clamp(Math.floor(this.tickAt(p.x) / snap) * snap, 0, this.length - snap));
  }

  cursor(p) {
    if (p.y < this.ruler) return 'pointer';
    const { block } = this.#blockAt(p) ?? {};
    if (!this.open) return 'pointer';
    if (!block) return 'cell';
    return this.x(block.start + block.length) - p.x < EDGE ? 'ew-resize' : 'grab';
  }

  /* ---------- actions on selected blocks ---------- */

  #apply(result) {
    if (!result) return false;
    this.store.commit(result.project);
    this.select(result.ids);
    this.draw();
    return true;
  }

  get playheadBar() { return Math.floor(this.engine.position / BAR) * BAR; }

  copy() {
    const blocks = this.store.project.blocks.filter((b) => this.selected.has(b.id));
    const from = Math.floor(Math.min(...blocks.map((b) => b.start)) / BAR) * BAR;
    this.clipboard = blocks.map((b) => ({ ...b, start: b.start - from }));
  }

  paste() { return this.#apply(pasteBlocks(this.store.project, this.clipboard ?? [], this.playheadBar)); }
  duplicate() { return this.#apply(duplicateBlocks(this.store.project, this.selected)); }
  remove() { this.store.commit(deleteBlocks(this.store.project, this.selected)); }

  /** Cut at the playhead, or halfway when the playhead is elsewhere. */
  split() {
    const { project } = this.store;
    const picked = project.blocks.filter((b) => this.selected.has(b.id));
    const at = Math.round(this.engine.position / BEAT) * BEAT;
    const inside = picked.some((b) => at > b.start && at < b.start + b.length);
    const [first] = picked;
    const middle = first.start + Math.max(BEAT, Math.round(first.length / 2 / BEAT) * BEAT);
    const next = splitBlocks(project, this.selected, inside ? at : middle);
    this.store.commit(next);
    return next !== project;
  }

  unique() {
    const next = makeUnique(this.store.project, this.selected);
    const changed = next !== this.store.project;
    this.store.commit(next);
    return changed;
  }

  /** The time the selected blocks cover, in whole bars. */
  get selectedRange() {
    const blocks = this.store.project.blocks.filter((b) => this.selected.has(b.id));
    const start = Math.floor(Math.min(...blocks.map((b) => b.start)) / BAR) * BAR;
    const stop = Math.ceil(Math.max(...blocks.map((b) => b.start + b.length)) / BAR) * BAR;
    return { start, length: stop - start };
  }

  /* ---------- drawing ---------- */

  draw() {
    super.draw();
    if (this.w) this.syncHeads();
  }

  drawCells(g, c) {
    const { project, rowHeight: h } = this;
    const barWidth = this.stepWidth * 16;
    project.tracks.forEach((track, row) => {
      const y = this.y(row);
      if (y > this.h || y + h < this.ruler) return;
      if (track.id === this.current?.trackId) {
        g.fillStyle = c.raised;
        g.fillRect(0, y, this.w, h);
      }
      g.fillStyle = c.black;
      g.fillRect(0, y + h - 1, this.w, 1);
    });

    let every = BAR;
    while (barWidth * (every / BAR) < 22) every *= 2;
    this.drawLines(g, c, every, 0.35);

    const index = new Map(project.tracks.map((t, i) => [t.id, i]));
    for (const block of project.blocks) {
      const track = project.tracks[index.get(block.track)];
      const y = this.y(index.get(block.track));
      const x = this.x(block.start);
      const w = (block.length / STEP) * this.stepWidth;
      if (x > this.w || x + w < this.gutter || y > this.h || y + h < this.ruler) continue;
      const { color } = INSTRUMENTS[track.instrument];
      const on = this.selected.has(block.id);
      g.globalAlpha = track.mute ? 0.35 : 1;
      g.beginPath();
      g.roundRect(x + 0.5, y + 3, Math.max(2, w - 1.5), h - 7, 5);
      g.fillStyle = shade(color, on ? 0.45 : 0.2);
      g.fill();
      if (on || (block.id === this.current?.blockId && !this.open)) {
        g.strokeStyle = on ? c.text : color;
        g.lineWidth = on ? 2 : 1;
        g.stroke();
      }
    }
    for (const track of project.tracks) this.#drawNotes(g, project, track, this.y(index.get(track.id)));
    g.globalAlpha = 1;
    this.#drawWindow(g);

    const box = this.#gesture?.box;
    if (box) {
      g.strokeStyle = c.text;
      g.lineWidth = 1;
      g.setLineDash([5, 4]);
      g.strokeRect(box.x0, box.y0, box.x1 - box.x0, box.y1 - box.y0);
      g.setLineDash([]);
    }
    g.fillStyle = c.panel;
    g.fillRect(0, this.ruler, this.gutter, this.h);
  }

  /** Small notes inside the blocks. */
  #drawNotes(g, project, track, y) {
    const h = this.rowHeight;
    if (y > this.h || y + h < this.ruler) return;
    const kind = INSTRUMENTS[track.instrument];
    const order = (kind.kind === 'drums' ? KIT : namedRows(project, track) ?? []).map((d) => d.pitch).reverse();
    const height = kind.kind === 'synth' ? (p) => p : (p) => order.indexOf(p);
    let low = kind.kind === 'synth' ? Infinity : 0;
    let high = kind.kind === 'synth' ? -Infinity : order.length - 1;
    if (kind.kind === 'synth') {
      for (const p of project.patterns) {
        if (p.track !== track.id) continue;
        for (const n of p.notes) { low = Math.min(low, n.pitch); high = Math.max(high, n.pitch); }
      }
    }
    const top = y + 8;
    const room = h - 19;
    const px = this.stepWidth / STEP;
    g.fillStyle = kind.color;
    for (const pass of songPasses(project, track.id)) {
      const x0 = this.x(pass.start);
      if (x0 > this.w) break;
      if (x0 + pass.length * px < this.gutter) continue;
      let lastX = -1;
      let lastY = -1;
      for (const n of pass.notes) {
        const at = n.start - pass.from;
        if (at < 0 || at >= pass.length) continue;
        const nx = x0 + at * px;
        const ny = top + (high === low ? 0.5 : (high - height(n.pitch)) / (high - low)) * room;
        // Far out, many notes share a pixel; drawing one of them is enough.
        if (Math.abs(nx - lastX) < 0.8 && Math.abs(ny - lastY) < 1) continue;
        lastX = nx;
        lastY = ny;
        const wide = kind.kind === 'drums' ? 2.5 : Math.min(n.length, pass.length - at) * px - 0.7;
        g.globalAlpha = (track.mute ? 0.35 : 1) * (0.4 + 0.6 * n.velocity);
        g.fillRect(nx, ny, clamp(wide, 1, Infinity), 2.5);
      }
    }
  }

  /** The part of the open block that the editor below is showing. */
  #drawWindow(g) {
    const { window: view, current } = this;
    const block = view && this.store.project.blocks.find((b) => b.id === current?.blockId);
    if (this.open || !block) return;
    const { length } = getPattern(this.store.project, block.pattern);
    if (view.to - view.from >= length - 1) return;
    const from = block.start + Math.max(0, view.from - block.offset);
    const to = Math.min(block.start + block.length, block.start + view.to - block.offset);
    const y = this.y(this.rows.findIndex((t) => t.id === block.track));
    if (to <= from) return;
    g.fillStyle = 'rgb(255 255 255 / .16)';
    g.beginPath();
    g.roundRect(this.x(from), y + 3, this.x(to) - this.x(from), this.rowHeight - 7, 4);
    g.fill();
  }

  drawRuler(g, c) {
    g.fillStyle = c.black;
    g.fillRect(0, 0, this.w, this.ruler);
    g.save();
    g.beginPath();
    g.rect(this.gutter, 0, this.w, this.ruler);
    g.clip();
    const { loop } = this.project;
    const half = this.open ? 26 : 0;
    if (this.open) {
      sectionRanges(this.project).forEach((s, i) => {
        if (s.name === null) return;
        const x = this.x(s.from);
        const w = this.x(s.to) - x;
        g.fillStyle = i % 2 ? c.raised : c.line;
        g.beginPath();
        g.roundRect(x + 0.5, 2, w - 1.5, 22, 4);
        g.fill();
        g.save();
        g.clip();
        g.fillStyle = c.text;
        g.font = '500 12px Lexend, sans-serif';
        g.textBaseline = 'middle';
        g.fillText(s.name, Math.max(x, this.gutter) + 6, 14);
        g.restore();
      });
    }
    if (loop.on) {
      const x0 = this.x(loop.start);
      const x1 = this.x(loop.start + loop.length);
      g.fillStyle = 'rgb(255 180 84 / .28)';
      g.fillRect(x0, half, x1 - x0, this.ruler - half);
      g.fillStyle = '#ffb454';
      const thick = this.open ? 4 : 2;
      g.fillRect(x0, half, thick, this.ruler - half);
      g.fillRect(x1 - thick, half, thick, this.ruler - half);
    }
    g.globalAlpha = 1;
    this.drawBarNumbers(g, c, (half + this.ruler) / 2 + 1);
    g.restore();
  }
}
