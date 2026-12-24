// What every editor shares: a drawing surface over time, with scrolling, zooming and gestures.
import { BAR, BEAT, STEP, clamp } from '../state/project.js';

const MAX_STEP_WIDTH = 90;
const TAP_SLOP = 6;

const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

export class GridView {
  ruler = 34; // height of the strip with bar numbers
  gutter = 56; // width of the names on the left
  rowHeight = 36;
  scrollY = 0; // in pixels
  #pointers = new Map();
  #mode = null; // 'cells' | 'ruler' | 'gutter' | 'pan'
  #pan = null;

  constructor(canvas, { store, engine, playhead }) {
    // Set here, not as class fields, because some editors replace these with getters and setters.
    this.rows = [];
    this.scrollX = 0; // in ticks
    this.stepWidth = 0;
    this.playhead = playhead;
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
    // Without this, a tap that opens a dialog is followed by a click that lands on the dialog.
    canvas.addEventListener('touchend', (e) => { if (e.cancelable) e.preventDefault(); });
    canvas.addEventListener('wheel', (e) => this.#wheel(e), { passive: false });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  /** Subclasses say how long their music is, in ticks, and whether there is anything to draw. */
  get length() { return BAR; }
  get ready() { return true; }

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
      this.stepWidth = this.firstStepWidth;
      this.home?.();
    }
    this.resized?.();
    this.limit();
    this.draw();
  }

  get firstStepWidth() { return this.coarse ? 40 : 18; }
  get viewWidth() { return this.w - this.gutter; }
  get viewHeight() { return this.h - this.ruler; }
  get visibleTicks() { return (this.viewWidth / this.stepWidth) * STEP; }

  limit() {
    if (!this.w) return;
    const fit = this.viewWidth / (this.length / STEP);
    this.stepWidth = clamp(this.stepWidth, fit, Math.max(fit, MAX_STEP_WIDTH));
    this.scrollX = clamp(this.scrollX, 0, Math.max(0, this.length - this.visibleTicks));
    this.scrollY = clamp(this.scrollY, 0, Math.max(0, this.rows.length * this.rowHeight - this.viewHeight));
  }

  x(tick) { return this.gutter + ((tick - this.scrollX) / STEP) * this.stepWidth; }
  y(row) { return this.ruler + row * this.rowHeight - this.scrollY; }
  tickAt(x) { return this.scrollX + ((x - this.gutter) / this.stepWidth) * STEP; }
  rowAt(y) { return clamp(Math.floor((y - this.ruler + this.scrollY) / this.rowHeight), 0, this.rows.length - 1); }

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
    return clamp(Math.floor((this.scrollX + Math.min(this.visibleTicks, BAR) / 2) / BAR), 0, this.length / BAR - 1);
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
      if (this.#mode === 'cells' || this.#mode === 'grab') this.cancel();
      this.#mode = 'pan';
      this.#pan = this.#pinch();
      return;
    }
    if (this.#pointers.size > 2) return;
    this.start = p;
    this.moved = false;
    if (p.y < this.ruler) this.#mode = this.grabRuler?.(p) ? 'grab' : 'ruler';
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
    if (this.#mode === 'cells' || this.#mode === 'grab') this.drag(p, last);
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
    if (this.#mode === 'cells' || this.#mode === 'grab') this.end();
    if (this.#mode === 'ruler' && !this.moved && this.start.x > this.gutter) this.tapRuler(this.start);
    this.#mode = null;
  }

  #lost(e) {
    if (!this.#pointers.delete(e.pointerId)) return;
    if (this.#mode === 'cells' || this.#mode === 'grab') this.cancel();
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

  /** Tapping the ruler moves the playhead there. */
  tapRuler(p) {
    this.engine.seek(this.songTick(clamp(Math.floor(this.tickAt(p.x) / BEAT) * BEAT, 0, this.length - BEAT)));
  }

  /** Move the view by pixels. */
  pan(dx, dy) {
    this.scrollX -= (dx / this.stepWidth) * STEP;
    this.scrollY -= dy;
    this.limit();
    this.changed();
  }

  songTick(tick) { return tick; }
  get playheadTick() { return this.engine.position; }

  cursor(p) {
    if (p.y < this.ruler) return 'grab';
    return p.x < this.gutter ? 'pointer' : 'cell';
  }

  /* ---------- drawing ---------- */

  draw() {
    if (!this.w || !this.ready || this.canvas.hidden) return;
    const { g, colors: c, w, h } = this;
    g.fillStyle = c.panel;
    g.fillRect(0, 0, w, h);

    g.save();
    g.beginPath();
    g.rect(0, this.ruler, w, h - this.ruler);
    g.clip();
    this.drawCells(g, c);
    g.restore();
    this.drawRuler(g, c);
    this.movePlayhead();
  }

  /** Vertical lines: faint for steps, clearer for beats, strongest for bars. */
  drawLines(g, c, step = STEP, barStrength = 0.8) {
    const from = Math.floor(this.scrollX / step) * step;
    for (let t = from; t <= Math.min(this.length, this.scrollX + this.visibleTicks); t += step) {
      const strong = t % BAR === 0;
      g.fillStyle = strong ? c.quiet : c.line;
      g.globalAlpha = strong ? barStrength : t % BEAT === 0 ? 1 : 0.45;
      g.fillRect(Math.round(this.x(t)), this.ruler, 1, this.h);
    }
    g.globalAlpha = 1;
  }

  label(g, c, row, text, strong) {
    g.fillStyle = strong ? c.text : c.quiet;
    g.font = `${strong ? 600 : 400} 12px Lexend, sans-serif`;
    g.textBaseline = 'middle';
    g.fillText(text, 8, this.y(row) + this.rowHeight / 2 + 1);
  }

  drawRuler(g, c, top = 0) {
    g.fillStyle = c.black;
    g.fillRect(0, 0, this.w, this.ruler);
    g.save();
    g.beginPath();
    g.rect(this.gutter, 0, this.w, this.ruler);
    g.clip();
    this.drawBarNumbers(g, c, (top + this.ruler) / 2 + 1);
    g.restore();
  }

  drawBarNumbers(g, c, y) {
    g.textBaseline = 'middle';
    const beatWidth = this.stepWidth * 4;
    // When bars are narrow, number every 2nd, 4th, 8th or 16th one.
    let skip = 1;
    while (beatWidth * 4 * skip < 30) skip *= 2;
    for (let t = Math.floor(this.scrollX / BAR) * BAR; t < this.length; t += BEAT) {
      const beat = (t % BAR) / BEAT;
      if (beat && beatWidth < 26) continue;
      if (!beat && (t / BAR) % skip) continue;
      const x = this.x(t);
      if (x > this.w) break;
      g.fillStyle = beat ? c.quiet : c.text;
      g.font = beat ? '400 12px Lexend, sans-serif' : '600 13px Lexend, sans-serif';
      const bar = t / BAR + 1;
      g.fillText(beat ? String(beat + 1) : beatWidth >= 14 ? `Bar ${bar}` : String(bar), x + 4, y);
    }
  }

  /** The playhead is its own element, so playing never needs the whole picture redrawn. */
  movePlayhead() {
    if (!this.w || !this.ready || this.canvas.hidden) return;
    const tick = this.playheadTick;
    const x = tick < 0 ? -1 : this.x(tick);
    const seen = x >= this.gutter && x <= this.w;
    this.playhead.hidden = !seen;
    if (seen) this.playhead.style.transform = `translateX(${x - 1}px)`;
  }
}
