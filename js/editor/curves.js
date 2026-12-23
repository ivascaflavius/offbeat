// Curves (automation): how one setting changes through the song. Lines up with the timeline above.
import { BAR, BEAT, STEP, clamp, curveValue, getCurve, getTrack, trackBlocks, withCurve } from '../state/project.js';
import { INSTRUMENTS } from '../../data/instruments.js';
import { GridView } from './grid-view.js';

const HIT = 24;
const PAD = 14;

export class CurveEditor extends GridView {
  param = 'filter';
  picked = null; // tick of the chosen point
  #gesture = null;
  #draft = null;

  constructor(canvas, options) {
    super(canvas, options);
    this.timeline = options.timeline;
  }

  // Time, scroll and zoom belong to the timeline, so both always show the same bars.
  get length() { return this.timeline?.length ?? BAR; }
  get stepWidth() { return this.timeline?.stepWidth ?? 1; }
  set stepWidth(v) { if (this.timeline) this.timeline.stepWidth = v; }
  get scrollX() { return this.timeline?.scrollX ?? 0; }
  set scrollX(v) { if (this.timeline) this.timeline.scrollX = v; }
  get firstStepWidth() { return this.stepWidth; }
  limit() { this.timeline?.limit(); }
  layout() { this.gutter = this.timeline.gutter; }
  changed() {
    this.timeline.changed();
    this.draw();
  }

  get ready() { return Boolean(this.track); }
  get track() { return getTrack(this.store.project, this.trackId); }
  get color() { return INSTRUMENTS[this.track.instrument].color; }
  get points() { return this.#draft ?? getCurve(this.store.project, this.trackId, this.param)?.points ?? []; }
  get snap() { return this.stepWidth * 4 >= 22 ? BEAT : BAR; }

  show(trackId, param = this.param) {
    this.trackId = trackId;
    this.param = param;
    this.picked = null;
    this.#draft = null;
    this.gutter = this.timeline.gutter;
    this.onPick?.();
    this.draw();
  }

  valueY(value) { return this.ruler + PAD + (1 - value) * (this.viewHeight - PAD * 2); }
  valueAt(y) { return clamp(1 - (y - this.ruler - PAD) / (this.viewHeight - PAD * 2), 0, 1); }

  begin(p) {
    const near = this.points
      .map((point) => ({ point, far: Math.hypot(this.x(point.tick) - p.x, this.valueY(point.value) - p.y) }))
      .sort((a, b) => a.far - b.far)[0];
    const before = this.points;
    if (near?.far < HIT) {
      this.#gesture = { before, point: near.point };
      this.picked = near.point.tick;
    } else {
      const tick = clamp(Math.round(this.tickAt(p.x) / this.snap) * this.snap, 0, this.length);
      const point = { tick, value: this.valueAt(p.y) };
      this.#draft = [...before.filter((q) => q.tick !== tick), point].sort((a, b) => a.tick - b.tick);
      this.#gesture = { before: this.#draft, point, added: true };
      this.picked = tick;
    }
    this.onPick?.();
    this.draw();
  }

  /** Points move freely up and down, and sideways only between their neighbours. */
  drag(p) {
    const g = this.#gesture;
    if (!g) return;
    const i = g.before.indexOf(g.point);
    const lo = i ? g.before[i - 1].tick + STEP : 0;
    const hi = i < g.before.length - 1 ? g.before[i + 1].tick - STEP : this.length;
    const tick = clamp(Math.round(this.tickAt(p.x) / this.snap) * this.snap, lo, hi);
    const next = { tick, value: this.valueAt(p.y) };
    this.#draft = g.before.map((q) => (q === g.point ? next : q));
    this.picked = tick;
    this.engine.hear(withCurve(this.store.project, this.trackId, this.param, this.#draft));
    this.draw();
  }

  end() {
    const draft = this.#draft;
    this.#gesture = this.#draft = null;
    if (draft) this.store.commit(withCurve(this.store.project, this.trackId, this.param, draft));
    else this.draw();
  }

  cancel() {
    this.#gesture = this.#draft = null;
    this.engine.hear(this.store.project);
    this.draw();
  }

  removePicked() {
    const points = this.points.filter((p) => p.tick !== this.picked);
    this.picked = null;
    this.store.commit(withCurve(this.store.project, this.trackId, this.param, points));
    this.onPick?.();
  }

  clear() {
    this.picked = null;
    this.store.commit(withCurve(this.store.project, this.trackId, this.param, []));
    this.onPick?.();
  }

  cursor(p) { return p.y < this.ruler ? 'pointer' : 'crosshair'; }

  drawCells(g, c) {
    const { points } = this;
    g.fillStyle = c.raised;
    for (const b of trackBlocks(this.store.project, this.trackId)) {
      g.fillRect(this.x(b.start), this.ruler, (b.length / STEP) * this.stepWidth - 1, this.h);
    }
    let every = BAR;
    while (this.stepWidth * 16 * (every / BAR) < 22) every *= 2;
    this.drawLines(g, c, every, 0.35);

    const fixed = this.param === 'volume' ? 1 : this.track.params[this.param] ?? 0.5;
    const flat = [{ tick: 0, value: points.length ? 0 : fixed }];
    const line = points.length ? points : flat;
    const first = { tick: 0, value: curveValue(line, 0) };
    const last = { tick: this.length, value: curveValue(line, this.length) };
    g.beginPath();
    for (const p of [first, ...line, last]) g.lineTo(this.x(p.tick), this.valueY(p.value));
    g.strokeStyle = this.color;
    g.lineWidth = 2.5;
    if (!points.length) g.setLineDash([6, 6]);
    g.stroke();
    g.setLineDash([]);
    if (points.length) {
      g.lineTo(this.x(this.length), this.h);
      g.lineTo(this.x(0), this.h);
      g.globalAlpha = 0.16;
      g.fillStyle = this.color;
      g.fill();
      g.globalAlpha = 1;
    } else {
      g.fillStyle = c.quiet;
      g.font = '400 14px Lexend, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('Tap to add points', this.gutter + this.viewWidth / 2, this.h - 26);
      g.textAlign = 'left';
    }
    for (const p of points) {
      const on = p.tick === this.picked;
      g.beginPath();
      g.arc(this.x(p.tick), this.valueY(p.value), on ? 9 : 6, 0, Math.PI * 2);
      g.fillStyle = on ? c.text : this.color;
      g.fill();
    }
    const shown = points.find((p) => p.tick === this.picked);
    if (shown) {
      g.fillStyle = c.text;
      g.font = '600 13px Lexend, sans-serif';
      g.textBaseline = 'middle';
      const x = this.x(shown.tick);
      g.fillText(`${Math.round(shown.value * 100)}%`, x > this.w - 60 ? x - 50 : x + 14, this.valueY(shown.value));
    }

    g.fillStyle = c.panel;
    g.fillRect(0, this.ruler, this.gutter, this.h);
    g.fillStyle = c.quiet;
    g.font = '400 12px Lexend, sans-serif';
    g.textBaseline = 'middle';
    for (const v of [1, 0.5, 0]) g.fillText(`${v * 100}%`, 12, this.valueY(v));
  }
}
