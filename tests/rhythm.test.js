import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS, TEMPOS, calibrate, describe, judge, nextTempo, planRound } from '../js/learn/rhythm.js';
import { mulberry32 } from '../js/music/random.js';

const clicks = Array.from({ length: 16 }, (_, i) => 1 + i * 0.6);

test('calibration finds the delay, whatever it is, and ignores the first four clicks', () => {
  const rnd = mulberry32(3);
  for (const delay of [-0.03, 0, 0.04, 0.12, 0.25, 0.32]) {
    const taps = clicks.map((c, i) => c + delay + (i < 4 ? rnd() * 0.3 : (rnd() - 0.5) * 0.03));
    assert.ok(Math.abs(calibrate(taps, clicks) - delay) < 0.012, `${delay}: ${calibrate(taps, clicks)}`);
  }
});

test('calibration refuses too few or random taps', () => {
  assert.equal(calibrate(clicks.slice(0, 9), clicks), null);
  const rnd = mulberry32(9);
  assert.equal(calibrate(clicks.map((c) => c + rnd() * 0.5 - 0.1), clicks), null);
});

test('perfect taps score full marks at every level and tempo', () => {
  for (const level of LEVELS) for (const bpm of TEMPOS) {
    const { targets, step } = planRound(level, bpm);
    const r = judge(targets, targets, step);
    assert.equal(r.score, 1, `${level.name} at ${bpm}`);
    assert.equal(r.missed + r.extra, 0);
  }
});

test('early and late taps are told apart, and steady ones still count', () => {
  const { targets, step } = planRound(LEVELS[0], 90);
  const early = judge(targets.map((t) => t - 0.03), targets, step);
  assert.equal(early.tendency, -30);
  assert.ok(early.passed);
  assert.match(describe(early), /30 ms early/);
  const late = judge(targets.map((t) => t + 0.06), targets, step);
  assert.ok(!late.passed && late.close === targets.length);
  assert.match(describe(late), /60 ms late/);
});

test('missed and extra taps are noticed', () => {
  const { targets, step } = planRound(LEVELS[2], 100);
  assert.equal(judge([], targets, step).missed, targets.length);
  const frantic = judge(targets.flatMap((t) => [t, t + step, t + 2 * step, t - step]), targets, step);
  assert.ok(frantic.extra > targets.length && !frantic.passed);
});

test('a machine gun of taps does not pass', () => {
  const { targets, step, seconds } = planRound(LEVELS[5], 136);
  const taps = Array.from({ length: Math.floor(seconds / 0.05) }, (_, i) => i * 0.05);
  assert.ok(!judge(taps, targets, step).passed);
});

test('faster rounds take the click away for two of your bars', () => {
  const count = (bpm) => planRound(LEVELS[0], bpm).clicks.length;
  assert.equal(count(90), 24);
  assert.equal(count(124), 16);
  assert.equal(nextTempo(136), null);
});
