import test from 'node:test';
import assert from 'node:assert/strict';
import { FORM, LESSONS, STAGES, finish, goalOf, newCourse, prepare, trackBefore } from '../data/lessons.js';
import { INSTRUMENTS } from '../data/instruments.js';
import { BAR, checkProject, songEnd, songNotes } from '../js/state/project.js';
import { isInKey } from '../js/music/scales.js';

const plain = (x) => JSON.parse(JSON.stringify(x));

test('there are sixteen lessons of 2 to 5 minutes, in stage order', () => {
  assert.equal(LESSONS.length, 16);
  assert.equal(new Set(LESSONS.map((l) => l.id)).size, 16);
  LESSONS.forEach((l, i) => {
    assert.ok(l.minutes >= 2 && l.minutes <= 5 && STAGES[l.stage], l.id);
    assert.ok(!i || l.stage >= LESSONS[i - 1].stage, l.id);
  });
});

for (const [i, lesson] of LESSONS.entries()) {
  test(`lesson ${i + 1}, ${lesson.title}: each step starts undone, and "Show me" completes it`, () => {
    let project = prepare(lesson, trackBefore(i));
    for (const [n, step] of lesson.steps.entries()) {
      const before = step.check(project);
      assert.equal(typeof before, 'string', `step ${n + 1} is already done`);
      project = step.show(project);
      if (step.event) continue;
      assert.equal(step.check(project), true, `step ${n + 1}: ${step.check(project)}`);
    }
    // Later steps must not undo earlier ones, except where a slider is moved on purpose.
    if (lesson.tab !== 'sound') for (const step of lesson.steps) if (!step.event) assert.equal(step.check(project), true, step.say);
    assert.deepEqual(plain(checkProject(plain(project), INSTRUMENTS)), plain(project), 'not a valid project');
  });
}

test('every step says little: two sentences, in plain words', () => {
  for (const lesson of LESSONS) {
    for (const text of [lesson.hear, lesson.free, lesson.why, ...lesson.steps.flatMap((s) => [s.say, s.hint].filter(Boolean))]) {
      assert.ok(text.length <= 150, `${lesson.title}: ${text.length} characters: ${text}`);
      assert.ok(text.split(/[.?!]['’”]?(?:\s|$)/).filter(Boolean).length <= 3, text);
    }
  }
});

test('outlined notes are ones that would pass, and lie inside the pattern', () => {
  LESSONS.forEach((lesson, i) => {
    let project = prepare(lesson, trackBefore(i));
    for (const step of lesson.steps) {
      if (step.targets) {
        const track = step.track ?? lesson.track;
        const pattern = step.block ? project.blocks.find((b) => b.id === step.block).pattern : `${track}-1`;
        const { length } = project.patterns.find((p) => p.id === pattern);
        for (const n of step.targets(project)) assert.ok(n.start + n.length <= length, `${lesson.title}: ${JSON.stringify(n)}`);
      }
      project = step.show(project);
    }
  });
});

test('the finished track is two minutes long, in key, and has every section', () => {
  const track = LESSONS.reduce((p, l) => finish(l, p), newCourse());
  assert.equal(songEnd(track), 64 * BAR);
  assert.deepEqual(track.sections.map((s) => s.name), FORM.map(([name]) => name));
  for (const t of track.tracks.filter((x) => INSTRUMENTS[x.instrument].kind === 'synth')) {
    assert.ok(songNotes(track, t.id).every((n) => isInKey(n.pitch, track.key)), t.name);
  }
  assert.ok(goalOf(LESSONS[9], trackBefore(9)).automation.length === 1);
});

test('lessons cope with unusual but valid choices', () => {
  // Other chords than the suggested ones must carry through to the bass, pluck and lead.
  let p = trackBefore(4);
  p = prepare(LESSONS[4], p);
  const chords = [[52, 55, 59], [50, 53, 57], [59, 62, 65], [57, 60, 64]];
  p = { ...p, patterns: p.patterns.map((q) => (q.id === 'pad-1' ? {
    ...q, notes: chords.flatMap((c, bar) => c.map((pitch) => ({ pitch, start: bar * BAR, length: BAR, velocity: 0.8 }))),
  } : q)) };
  for (const step of LESSONS[4].steps) assert.equal(step.check(p), true);
  for (const lesson of LESSONS.slice(5, 8)) {
    p = finish(lesson, p);
    for (const step of lesson.steps) assert.equal(step.check(p), true, lesson.title);
  }
});
