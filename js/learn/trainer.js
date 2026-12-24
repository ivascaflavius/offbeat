// The Rhythm screen: hear a pattern, tap along, and see how close you were.
import { $, make, press, toast } from '../ui/dom.js';
import { playClick } from '../audio/click.js';
import {
  CLOSE, COUNT_IN, LEVELS, LISTEN, ON_TIME, TEMPOS, calibrate, describe, judge, nearestTarget, nextTempo, planRound,
} from './rhythm.js';

const PROGRESS = 'offbeat-rhythm-v1';
const DELAY = 'offbeat-tap-delay-v1';
const read = (key) => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
const write = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* not remembered */ } };

/** Seconds between a sound being played and this person's tap on it, or null before calibrating. */
export function tapDelay() {
  const saved = read(DELAY);
  return typeof saved === 'number' && Math.abs(saved) < 0.6 ? saved : null;
}

export class Trainer {
  #level = LEVELS[0];
  #bpm = TEMPOS[0];
  #progress = {}; // level id -> fastest tempo passed
  #round = null; // { kind, plan, start, taps, sounds }

  constructor({ engine }) {
    this.engine = engine;
    const saved = read(PROGRESS);
    for (const { id } of LEVELS) if (TEMPOS.includes(saved?.[id])) this.#progress[id] = saved[id];

    this.cells = Array.from({ length: 16 }, (_, i) => make('i', { className: i % 4 ? '' : 'beat' }));
    $('rhythm-strip').append(...this.cells);
    $('rhythm-levels').append(...LEVELS.map((level) => make('button', { onclick: () => this.#pick(level) },
      make('b', { textContent: level.name }), make('small'))));
    $('rhythm-tempos').append(...TEMPOS.map((bpm) => make('button', {
      textContent: bpm, onclick: () => { this.#bpm = bpm; this.#idle(); },
    })));
    $('rhythm-start').addEventListener('click', () => (this.#round ? this.stop() : this.#begin()));
    $('rhythm-calibrate').addEventListener('click', () => this.#beginCalibration());
    $('rhythm-pad').addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.#tap(e.timeStamp);
    });
    // A keyboard works too, for anyone without a pointer.
    $('rhythm-pad').addEventListener('keydown', (e) => {
      if (e.repeat || (e.key !== ' ' && e.key !== 'Enter')) return;
      e.preventDefault();
      this.#tap(e.timeStamp);
    });
  }

  show() {
    this.#idle();
    $('rhythm-say').textContent = tapDelay() === null
      ? 'First, tap along to 16 clicks. This measures the delay of your speaker or headphones, so it never counts against you.'
      : this.#level.about;
  }

  #pick(level) {
    this.stop();
    this.#level = level;
    this.#bpm = nextTempo(this.#progress[level.id]) ?? this.#progress[level.id] ?? TEMPOS[0];
    $('rhythm-say').textContent = level.about;
    this.#idle();
  }

  #idle() {
    const ready = tapDelay() !== null;
    [...$('rhythm-levels').children].forEach((button, i) => {
      const best = this.#progress[LEVELS[i].id];
      press(button, LEVELS[i] === this.#level);
      button.lastChild.textContent = best === TEMPOS.at(-1) ? 'Done at full speed' : best ? `Passed at ${best} BPM` : LEVELS[i].about;
    });
    [...$('rhythm-tempos').children].forEach((button, i) => press(button, TEMPOS[i] === this.#bpm));
    this.cells.forEach((cell, i) => {
      cell.classList.toggle('target', ready && this.#level.steps.includes(i));
      cell.classList.remove('now');
    });
    $('rhythm-start').textContent = this.#round ? 'Stop' : ready ? 'Start' : 'Measure the delay';
    $('rhythm-start').classList.toggle('solid', !this.#round);
    $('rhythm-calibrate').hidden = !ready;
    $('rhythm').classList.toggle('running', Boolean(this.#round));
    $('rhythm-pad').disabled = !this.#round;
    if (!this.#round) $('rhythm-cue').textContent = 'Tap here';
  }

  #begin() {
    if (tapDelay() === null) this.#beginCalibration();
    else {
      $('rhythm-say').textContent = this.#level.about;
      this.#run('round', planRound(this.#level, this.#bpm));
    }
  }

  #beginCalibration() {
    this.stop();
    const clicks = Array.from({ length: 16 }, (_, i) => ({ time: i * 0.6, strong: i % 4 === 0 }));
    $('rhythm-say').textContent = 'Tap with every click. The first few are only for finding the beat.';
    this.#run('calibration', { clicks, examples: [], targets: [], step: 0.15, seconds: 16 * 0.6 + 0.3 });
  }

  async #run(kind, plan) {
    this.engine.stop();
    const { ctx, output, drums } = await this.engine.audio();
    const start = ctx.currentTime + 0.35;
    const sounds = [];
    const drum = (pitch, time, level) => {
      const source = ctx.createBufferSource();
      source.buffer = drums.get(pitch).buffer;
      const gain = ctx.createGain();
      gain.gain.value = level;
      source.connect(gain).connect(output);
      source.start(time);
      sounds.push(source);
    };
    plan.clicks.forEach(({ time, strong }, i) => {
      // Counting in is a click; the beat you tap against is a kick.
      if (kind === 'calibration' || i < COUNT_IN * 4) sounds.push(playClick(ctx, output, start + time, strong));
      else drum(36, start + time, 0.7);
    });
    for (const time of plan.examples) drum(39, start + time, 0.6);
    this.#round = { kind, plan, start, taps: [], sounds };
    this.engine.inUse = true;
    this.#idle();
    $('rhythm-result').textContent = '';
    this.#frame();
  }

  stop() {
    if (!this.#round) return;
    for (const s of this.#round.sounds) { try { s.stop(); } catch { /* already over */ } }
    this.#round = null;
    this.engine.inUse = false;
    this.#idle();
  }

  #tap(at) {
    const round = this.#round;
    if (!round) return;
    const pad = $('rhythm-pad');
    pad.classList.remove('hit');
    void pad.offsetWidth; // restart the flash
    pad.classList.add('hit');
    const time = this.engine.heardTime(at) - round.start - (round.kind === 'round' ? tapDelay() : 0);
    round.taps.push(time);
    if (round.kind === 'calibration') {
      $('rhythm-cue').textContent = `${Math.min(16, round.taps.length)} of 16`;
      return;
    }
    const i = nearestTarget(time, round.plan.targets, round.plan.step);
    if (i < 0) {
      if (time > round.plan.targets[0] - 0.2) $('rhythm-cue').textContent = 'Extra';
      return;
    }
    const off = (time - round.plan.targets[i]) * 1000;
    $('rhythm-cue').textContent = Math.abs(off) <= ON_TIME ? 'On time' : off < 0 ? (off < -CLOSE ? 'Too early' : 'A bit early') : off > CLOSE ? 'Too late' : 'A bit late';
  }

  #frame = () => {
    const round = this.#round;
    if (!round) return;
    const now = this.engine.heardTime(performance.now()) - round.start;
    const { plan, kind } = round;
    if (now > plan.seconds + 0.45) {
      this.#finish();
      return;
    }
    const cell = Math.floor(now / plan.step);
    this.cells.forEach((c, i) => c.classList.toggle('now', now >= 0 && i === cell % 16));
    if (kind === 'round' && now >= 0) {
      const bar = Math.floor(now / plan.bar);
      if (bar < COUNT_IN) $('rhythm-cue').textContent = String((Math.floor(cell / 4) % 4) + 1);
      else if (bar < COUNT_IN + LISTEN) $('rhythm-cue').textContent = 'Listen';
      else if (!round.told) {
        round.told = true;
        $('rhythm-cue').textContent = 'Now you';
      }
    }
    requestAnimationFrame(this.#frame);
  };

  #finish() {
    const { kind, plan, taps } = this.#round;
    this.#round = null;
    this.engine.inUse = false;
    if (kind === 'calibration') {
      const delay = calibrate(taps, plan.clicks.map((c) => c.time));
      if (delay === null) {
        $('rhythm-say').textContent = 'Those taps were too uneven to measure. Try again, one tap for every click.';
      } else {
        write(DELAY, delay);
        const ms = Math.round(delay * 1000);
        $('rhythm-say').textContent = `Measured: your taps arrive ${Math.abs(ms)} ms ${ms < 0 ? 'before' : 'after'} the sound, and that is now taken into account.${ms > 150 ? ' Wireless headphones cause most of it, so speakers or a cable feel better for playing live.' : ''}`;
      }
      this.#idle();
      return;
    }
    const mine = taps.filter((t) => t > plan.targets[0] - 0.15);
    const result = judge(mine, plan.targets, plan.step);
    const words = describe(result);
    $('rhythm-result').textContent = `${words} ${result.onTime} of ${plan.targets.length} on time, ${result.close} close.`;
    if (result.passed) {
      const best = this.#progress[this.#level.id] ?? 0;
      this.#progress[this.#level.id] = Math.max(best, this.#bpm);
      write(PROGRESS, this.#progress);
      const next = nextTempo(this.#bpm);
      if (next) {
        toast(`Passed at ${this.#bpm} BPM. The next round is a little faster.`);
        this.#bpm = next;
      } else {
        const after = LEVELS[LEVELS.indexOf(this.#level) + 1];
        toast(after ? `Full speed. ${after.name} is next.` : 'Full speed, on every level. That is a solid sense of rhythm.');
      }
    }
    this.#idle();
  }
}
