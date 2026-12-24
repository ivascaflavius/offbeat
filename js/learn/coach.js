// Runs one lesson: the Studio with most of it put away, and a coach above it that asks for one
// small thing at a time.
import { LESSONS, finish, goalOf, litRows, prepare, trackBefore } from '../../data/lessons.js';
import { INSTRUMENTS } from '../../data/instruments.js';
import { checkProject } from '../state/project.js';
import { saveSong } from '../state/storage.js';
import { $, press, toast } from '../ui/dom.js';

const TOOL_BARS = ['tools', 'song-tools', 'block-tools', 'curve-params'];
const check = (p) => checkProject(p, INSTRUMENTS);

export class Coach {
  #lesson = null;
  #index = 0;
  #at = -1; // -1: listen first, then each step, then "make it yours"
  #practice = false;
  #start = null; // the track when this lesson began, for Before
  #misses = 0;
  #hinted = false;
  #listening = null; // 'goal' or 'before' while something other than the track is playing
  #events = new Set();
  #opening = false;

  /** `studio` is what the coach may do to the Studio: { openTrack, setTab, editors, sound, engine, ... } */
  constructor({ store, saver, course, studio, onLeave }) {
    Object.assign(this, { store, saver, course, studio, onLeave });
    store.addEventListener('change', () => {
      if (this.active && !this.#opening) this.#changed();
    });
    studio.engine.addEventListener('state', () => {
      if (this.active && !studio.engine.playing && this.#listening) this.#stopListening();
    });
    $('coach-close').addEventListener('click', () => this.leave());
    $('coach-hear').addEventListener('click', () => this.#listen('goal'));
    $('coach-before').addEventListener('click', () => this.#listen('before'));
    $('coach-hint').addEventListener('click', () => this.#hint());
    $('coach-show').addEventListener('click', () => this.#showMe());
    $('coach-undo').addEventListener('click', () => store.undo());
    $('coach-skip').addEventListener('click', () => this.#skip());
    $('coach-open').addEventListener('click', () => studio.openGuide());
    $('coach-why').addEventListener('click', () => studio.explain(this.#lesson.why));
    $('coach-next').addEventListener('click', () => this.#forward());
  }

  get active() { return Boolean(this.#lesson); }
  get #step() { return this.#lesson.steps[this.#at]; }

  /** Open a lesson. A finished one is practised on a copy, so the track keeps its shape. */
  async open(index) {
    const lesson = LESSONS[index];
    const { course } = this;
    this.#practice = Boolean(course.done[lesson.id]);
    const resumed = !this.#practice && course.at?.lesson === lesson.id ? course.at.step : null;
    const base = this.#practice ? trackBefore(index) : course.project;
    this.#index = index;
    this.#at = resumed ?? -1;
    this.#events.clear();
    this.#start = check(resumed === null ? prepare(lesson, base) : base);
    this.#opening = true;
    if (this.active) await this.saver.flush();
    else this.returnTo = this.store.project;
    this.#lesson = lesson;
    await this.saver.divert(this.#practice ? async () => {} : (p) => course.save(p), this.#start);
    this.#opening = false;
    if (!this.#practice) {
      course.at = { lesson: lesson.id, step: this.#at };
      course.save(this.#start).catch(() => {});
    }
    this.studio.enterLesson();
    this.#show();
  }

  async leave() {
    if (!this.active) return;
    this.#stopListening();
    this.studio.engine.stop();
    await this.saver.flush();
    this.#lesson = null;
    this.#arrange(null, {});
    this.studio.leaveLesson();
    await this.saver.divert(null, this.returnTo);
    this.onLeave();
  }

  /** Something happened in the app that a step may be waiting for, such as an export. */
  event(name) {
    if (!this.active) return;
    this.#events.add(name);
    this.#changed();
  }

  /* ---------- what the learner sees ---------- */

  /** Put away everything this step doesn't need. */
  #arrange(lesson, step) {
    const { studio } = this;
    const tools = step.tools ?? lesson?.tools ?? [];
    for (const id of TOOL_BARS) {
      for (const child of $(id).children) {
        const wanted = id === 'curve-params' ? lesson?.curveParams?.includes(child.dataset.value) : tools.includes(child.id || child.dataset.tool);
        child.classList.toggle('off', Boolean(lesson) && !wanted);
      }
    }
    const controls = step.controls ?? lesson?.controls ?? [];
    $('tempo').classList.toggle('off', Boolean(lesson) && !controls.includes('tempo'));
    document.querySelector('.top').classList.toggle('off', Boolean(lesson) && !controls.includes('export'));
    studio.sound.limit(lesson ? controls : null);
    studio.grid.showRows(step.rows ?? lesson?.rows ?? null);
    studio.grid.targets = [];
    studio.roll.targets = [];
    studio.roll.lit = null;
    studio.roll.kicks = [];
    studio.roll.chords = Boolean(lesson?.chord);
    studio.roll.selecting = false;
    if (!lesson) {
      studio.grid.freeView();
      studio.roll.freeView();
    }
  }

  #show() {
    const lesson = this.#lesson;
    const { studio } = this;
    const step = this.#step ?? {};
    this.#misses = 0;
    this.#hinted = false;
    this.#arrange(lesson, step);

    const tab = step.tab ?? lesson.tab;
    const track = step.track ?? lesson.track;
    studio.openTrack(track, step.block);
    studio.setTab(tab);
    if (lesson.curveParams) studio.curve.show(track, lesson.curveParams[0]);
    const bars = tab !== 'notes' ? 0 : lesson.chord ? 4 : INSTRUMENTS[studio.trackOf(track).instrument].kind === 'fx' ? 8 : 1;
    if (bars) studio.editor.fitBars(bars, step.bar ?? 0);
    if (track === 'bass') studio.roll.kicks = [0, 96, 192, 288];
    this.#guide();
    if (step.targets) {
      const targets = step.targets(this.store.project);
      studio.roll.showPitches(targets.map((n) => n.pitch));
    }
    studio.refresh();
    this.#draw();
  }

  /** Outlines and lit rows follow the track, since a learner's chords may differ from ours. */
  #guide() {
    const { studio } = this;
    const step = this.#step;
    const { project } = this.store;
    const targets = step?.targets?.(project) ?? [];
    studio.grid.targets = targets;
    studio.roll.targets = targets;
    studio.roll.lit = litRows(project, this.#lesson);
  }

  #passes() {
    const step = this.#step;
    if (!step) return true;
    if (step.event) return this.#events.has(step.event) || step.check(this.store.project);
    return step.check(this.store.project);
  }

  #changed() {
    this.#listening = null;
    this.#guide();
    if (this.#passes() === true) $('coach-note').textContent = this.#step ? 'That’s it. Listen, then go on.' : '';
    else if (this.#misses === 0) $('coach-note').textContent = '';
    this.#draw();
  }

  #draw() {
    const lesson = this.#lesson;
    const last = lesson.steps.length;
    const at = this.#at;
    $('coach-title').textContent = `${this.#index + 1}. ${lesson.title}`;
    $('coach-progress').replaceChildren(...Array.from({ length: last + 2 }, (_, i) => {
      const dot = document.createElement('i');
      dot.className = i < at + 1 ? 'past' : i === at + 1 ? 'now' : '';
      return dot;
    }));
    $('coach-progress').setAttribute('aria-label', `Part ${at + 2} of ${last + 2}`);
    $('coach-say').textContent = at < 0 ? lesson.hear : at < last ? this.#step.say : lesson.free;
    const passed = this.#passes() === true;
    $('coach-next').textContent = at < 0 ? 'Start' : at === last ? (this.#practice ? 'Done' : 'Keep it') : passed ? 'Next' : 'Check';
    $('coach-next').classList.toggle('solid', at < 0 || at === last || passed);
    press($('coach-hear'), this.#listening === 'goal');
    $('coach-hear').textContent = this.#listening === 'goal' ? 'Stop' : 'Hear it';
    $('coach-hear').classList.toggle('solid', at < 0 && !this.#listening);
    $('coach-before').hidden = at < 0 || this.store.project === this.#start;
    press($('coach-before'), this.#listening === 'before');
    $('coach-hint').hidden = !(this.#misses > 1 && this.#step?.hint && !this.#hinted);
    $('coach-show').hidden = !(this.#step && !passed && (this.#hinted || (this.#misses > 1 && !this.#step.hint)) && !this.#step.event);
    $('coach-open').hidden = !this.#step?.guide;
    $('coach-undo').disabled = !this.store.canUndo;
    $('coach-why').hidden = at < last;
    $('coach-skip').hidden = at >= last;
  }

  /* ---------- listening ---------- */

  #listen(what) {
    const { engine } = this.studio;
    if (this.#listening === what) {
      if (what === 'goal') engine.stop();
      this.#stopListening();
      return;
    }
    const other = what === 'goal' ? check(goalOf(this.#lesson, this.store.project)) : this.#start;
    this.#listening = null;
    engine.hear(other);
    this.#listening = what;
    if (what === 'goal') engine.play(this.#lesson.hearFrom ?? 0);
    else if (!engine.playing) engine.play();
    this.#draw();
  }

  #stopListening() {
    if (!this.#listening) return;
    this.#listening = null;
    this.studio.engine.hear(this.store.project);
    if (this.active) this.#draw();
  }

  /* ---------- moving on ---------- */

  #forward() {
    const result = this.#passes();
    if (result !== true) {
      this.#misses++;
      $('coach-note').textContent = result;
      this.#draw();
      return;
    }
    if (this.#listening === 'goal') this.studio.engine.stop();
    this.#stopListening();
    if (this.#at >= this.#lesson.steps.length) {
      this.#complete('done');
      return;
    }
    this.#at++;
    $('coach-note').textContent = '';
    if (!this.#practice) {
      this.course.at = { lesson: this.#lesson.id, step: this.#at };
      this.course.save(this.store.project).catch(() => {});
    }
    this.#show();
  }

  #hint() {
    this.#hinted = true;
    $('coach-note').textContent = this.#step.hint;
    this.#draw();
  }

  #showMe() { this.store.commit(this.#step.show(this.store.project)); }

  /** Skipping adds the finished layer, so later lessons still have something to build on. */
  #skip() {
    if (this.#practice) {
      this.leave();
      return;
    }
    this.store.commit(this.#at < 0 ? finish(this.#lesson, this.#start)
      : this.#lesson.steps.slice(this.#at).reduce((p, s) => s.show(p), this.store.project));
    this.#complete('skipped');
  }

  async #complete(how) {
    const { course } = this;
    const lesson = this.#lesson;
    if (this.#practice) {
      toast('Good practice. Your own track was not changed.');
      this.leave();
      return;
    }
    course.done[lesson.id] = how;
    course.at = null;
    try {
      await course.save(this.store.project);
      if (this.#index === LESSONS.length - 1) await saveSong(this.store.project);
    } catch { toast('This browser is not saving your progress.'); }
    this.studio.engine.stop();
    if (this.#index < LESSONS.length - 1 && how === 'done') {
      toast(`Lesson ${this.#index + 1} done.`);
    }
    this.leave();
  }
}
