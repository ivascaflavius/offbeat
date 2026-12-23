// What the beat grid and piano roll share: drawing surface, scrolling, zooming and gestures.
import { BAR, BEAT, STEP, clamp, getNotes, getTrack, withNotes } from '../state/project.js';
import { INSTRUMENTS } from '../../data/instruments.js';

export const RULER = 34;
const MAX_STEP_WIDTH = 90;
const TAP_SLOP = 6;

const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

export class GridView {
  gutter = 56;
  rowHeight = 36;
  scrollX = 0; // in ticks
  scrollY = 0; // in pixels
  stepWidth = 0;
  draft = null; // notes shown while a gesture is in progress
  #pointers = new Map();
  #mode = null; // 'cells' | 'ruler' | 'gutter' | 'pan'
  #pan = null;

  constructor(canvas, { store, engine }) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d');
    this.store = store;
    this.engine = engine;
    this.colors = {
      black: css('--black'), panel: css('--panel'), raised: css('--raised'),
      line: css('--line'), text: css('--text'), quiet: css('--quiet'),
    };
    this.coarse = matchMedia('(pointer: coarse)').matches;
    new ResizeObserver(() => this.#resize()).observe(canvas);
    canvas.addEventListener('pointerdown', (e) => this.#down(e));
    canvas.addEventListener('pointermove', (e) => this.#move(e));
    canvas.addEventListener('pointerup', (e) => this.#up(e));
    canvas.addEventListener('pointercancel', (e) => this.#lost(e));
    canvas.addEventListener('wheel', (e) => this.#wheel(e), { passive: false });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  /* ---------- the track being edited ---------- */

  show(trackId) {
    this.trackId = trackId;
    this.draft = null;
    this.onTrack?.();
    this.draw();
  }

  get track() { return getTrack(this.store.project, this.trackId); }
  get color() { return INSTRUMENTS[this.track.instrument].color; }
  get notes() { return this.draft ?? getNotes(this.store.project, this.trackId); }
  get loop() { return this.store.project.loop.length; }

  commit(notes, options) {
    this.draft = null;
    this.store.commit(withNotes(this.store.project, this.trackId, notes), options);
  }

  /* ---------- geometry ---------- */

  #resize() {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    if (!w || !h) return;
    const ratio = Math.min(devicePixelRatio || 1, 3);
    this.canvas.width = Math.round(w * ratio);
    this.canvas.height = Math.round(h * ratio);
    this.g.setTransform(ratio, 0, 0, ratio, 0, 0);
    const first = !this.w;
    this.w = w;
    this.h = h;
    this.layout?.();
    if (first) {
      this.stepWidth = this.coarse ? 40 : 18;
      this.home?.();
    }
    this.limit();
    this.draw();
  }

  get viewWidth() { return this.w - this.gutter; }
  get viewHeight() { return this.h - RULER; }
  get visibleTicks() { return (this.viewWidth / this.stepWidth) * STEP; }

  limit() {
    if (!this.w) return;
    const fit = this.viewWidth / (this.loop / STEP);
    this.stepWidth = clamp(this.stepWidth, fit, Math.max(fit, MAX_STEP_WIDTH));
    this.scrollX = clamp(this.scrollX, 0, Math.max(0, this.loop - this.visibleTicks));
    this.scrollY = clamp(this.scrollY, 0, Math.max(0, this.rows.length * this.rowHeight - this.viewHeight));
  }

  x(tick) { return this.gutter + ((tick - this.scrollX) / STEP) * this.stepWidth; }
  y(row) { return RULER + row * this.rowHeight - this.scrollY; }
  tickAt(x) { return this.scrollX + ((x - this.gutter) / this.stepWidth) * STEP; }
  rowAt(y) { return clamp(Math.floor((y - RULER + this.scrollY) / this.rowHeight), 0, this.rows.length - 1); }

  zoom(factor, atX = this.gutter + this.viewWidth / 2) {
    const tick = this.tickAt(atX);
    this.stepWidth *= factor;
    this.limit();
    this.scrollX += tick - this.tickAt(atX);
    this.limit();
    this.changed();
  }

  /** The bar that fills most of the view. */
  get currentBar() {
    return clamp(Math.floor((this.scrollX + Math.min(this.visibleTicks, BAR) / 2) / BAR), 0, this.loop / BAR - 1);
  }

  showTick(tick) {
    const bar = Math.floor(tick / BAR) * BAR;
    this.scrollX = this.visibleTicks >= BAR ? bar : Math.floor(tick / (BAR / 2)) * (BAR / 2);
    this.limit();
    this.changed();
  }

  changed() {
    this.draw();
    this.onView?.();
  }

  /* ---------- gestures ---------- */

  #at(e) {
    const box = this.canvas.getBoundingClientRect();
    return { x: e.clientX - box.left, y: e.clientY - box.top };
  }

  #down(e) {
    if (e.button > 0) return;
    this.canvas.setPointerCapture(e.pointerId);
    const p = this.#at(e);
    this.#pointers.set(e.pointerId, p);

    if (this.#pointers.size === 2) {
      if (this.#mode === 'cells') this.cancel();
      this.#mode = 'pan';
      this.#pan = this.#pinch();
      return;
    }
    if (this.#pointers.size > 2) return;
    this.start = p;
    this.moved = false;
    if (p.y < RULER) this.#mode = 'ruler';
    else if (p.x < this.gutter) {
      this.#mode = 'gutter';
      this.press?.(this.rowAt(p.y));
    } else {
      this.#mode = 'cells';
      this.begin(p, e);
    }
  }

  #move(e) {
    const p = this.#at(e);
    const last = this.#pointers.get(e.pointerId);
    if (!last) {
      if (e.pointerType === 'mouse') this.canvas.style.cursor = this.cursor(p);
      return;
    }
    this.#pointers.set(e.pointerId, p);
    if (this.#mode === 'pan') {
      if (this.#pointers.size < 2) return;
      const now = this.#pinch();
      const before = this.#pan;
      this.scrollX -= ((now.x - before.x) / this.stepWidth) * STEP;
      this.scrollY -= now.y - before.y;
      this.#pan = now;
      if (Math.abs(now.gap - before.gap) > 0.5 && before.gapX > 30) this.zoom(now.gapX / before.gapX, now.x);
      this.limit();
      this.changed();
      return;
    }
    if (!this.moved && Math.hypot(p.x - this.start.x, p.y - this.start.y) < TAP_SLOP) return;
    this.moved = true;
    if (this.#mode === 'cells') this.drag(p);
    else {
      if (this.#mode === 'ruler') this.scrollX -= ((p.x - last.x) / this.stepWidth) * STEP;
      else this.scrollY -= p.y - last.y;
      this.limit();
      this.changed();
    }
  }

  #up(e) {
    if (!this.#pointers.delete(e.pointerId)) return;
    if (this.#mode === 'pan') {
      if (!this.#pointers.size) this.#mode = null;
      return;
    }
    if (this.#mode === 'cells') this.end();
    if (this.#mode === 'ruler' && !this.moved && this.start.x > this.gutter) {
      this.engine.seek(clamp(Math.floor(this.tickAt(this.start.x) / BEAT) * BEAT, 0, this.loop - BEAT));
    }
    this.#mode = null;
  }

  #lost(e) {
    if (!this.#pointers.delete(e.pointerId)) return;
    if (this.#mode === 'cells') this.cancel();
    if (!this.#pointers.size) this.#mode = null;
  }

  #pinch() {
    const [a, b] = [...this.#pointers.values()];
    return {
      x: (a.x + b.x) / 2, y: (a.y + b.y) / 2,
      gapX: Math.abs(a.x - b.x), gap: Math.hypot(a.x - b.x, a.y - b.y),
    };
  }

  #wheel(e) {
    e.preventDefault();
    if (e.ctrlKey || e.metaKey) {
      this.zoom(Math.exp(-e.deltaY * 0.004), Math.max(this.gutter, this.#at(e).x));
      return;
    }
    const unit = e.deltaMode === 1 ? 24 : 1;
    const dx = (e.shiftKey ? e.deltaY : e.deltaX) * unit;
    const dy = e.shiftKey ? 0 : e.deltaY * unit;
    this.scrollX += (dx / this.stepWidth) * STEP;
    this.scrollY += dy;
    this.limit();
    this.changed();
  }

  cursor(p) {
    if (p.y < RULER) return 'grab';
    return p.x < this.gutter ? 'pointer' : 'cell';
  }

  /* ---------- drawing ---------- */

  draw() {
    if (!this.w || !this.trackId || this.canvas.hidden) return;
    const { g, colors: c, w, h } = this;
    g.fillStyle = c.panel;
    g.fillRect(0, 0, w, h);

    g.save();
    g.beginPath();
    g.rect(0, RULER, w, h - RULER);
    g.clip();
    this.drawCells(g, c);
    g.restore();
    this.#drawRuler(g, c);
    this.#drawPlayhead(g, c);
  }

  /** Vertical lines: faint for steps, clearer for beats, strongest for bars. */
  drawLines(g, c, step = STEP) {
    const from = Math.floor(this.scrollX / step) * step;
    for (let t = from; t <= Math.min(this.loop, this.scrollX + this.visibleTicks); t += step) {
      const strong = t % BAR === 0;
      g.fillStyle = strong ? c.quiet : c.line;
      g.globalAlpha = strong ? 0.8 : t % BEAT === 0 ? 1 : 0.45;
      g.fillRect(Math.round(this.x(t)), RULER, 1, this.h);
    }
    g.globalAlpha = 1;
  }

  label(g, c, row, text, strong) {
    g.fillStyle = strong ? c.text : c.quiet;
    g.font = `${strong ? 600 : 400} 12px Lexend, sans-serif`;
    g.textBaseline = 'middle';
    g.fillText(text, 8, this.y(row) + this.rowHeight / 2 + 1);
  }

  #drawRuler(g, c) {
    g.fillStyle = c.black;
    g.fillRect(0, 0, this.w, RULER);
    g.save();
    g.beginPath();
    g.rect(this.gutter, 0, this.w, RULER);
    g.clip();
    g.textBaseline = 'middle';
    const beatWidth = this.stepWidth * 4;
    for (let t = Math.floor(this.scrollX / BAR) * BAR; t < this.loop; t += BEAT) {
      const beat = (t % BAR) / BEAT;
      if (beat && beatWidth < 26) continue;
      const x = this.x(t);
      if (x > this.w) break;
      g.fillStyle = beat ? c.quiet : c.text;
      g.font = beat ? '400 12px Lexend, sans-serif' : '600 13px Lexend, sans-serif';
      g.fillText(beat ? String(beat + 1) : `Bar ${t / BAR + 1}`, x + 4, RULER / 2 + 1);
    }
    g.restore();
  }

  #drawPlayhead(g, c) {
    const x = this.x(this.engine.position);
    if (x < this.gutter || x > this.w) return;
    g.fillStyle = c.text;
    g.fillRect(x - 1, 0, 2, this.h);
  }
}
