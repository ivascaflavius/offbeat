import test from 'node:test';
import assert from 'node:assert/strict';
import { chordName, findTriad, triadOn } from '../js/music/chords.js';
import { explain } from '../js/music/explain.js';
import { demoProject, emptyProject } from '../data/demo.js';
import { longWayUp } from '../data/long-way-up.js';
import { BAR } from '../js/state/project.js';

test('chords are recognised in any order, and named after their root', () => {
  const name = (pitches) => { const t = findTriad(pitches); return t && chordName(t); };
  assert.equal(name([57, 60, 64]), 'A minor');
  assert.equal(name([57, 60, 65]), 'F major');
  assert.equal(name([55, 60, 64]), 'C major');
  assert.equal(name([52, 59, 64, 67]), 'E minor');
  assert.equal(name([57, 60]), null);
});

test('one tap builds the chord that fits the key', () => {
  const key = { root: 'A', scale: 'minor' };
  assert.deepEqual(triadOn(57, key), [57, 60, 64]);
  assert.deepEqual(triadOn(53, key), [53, 57, 60]);
  assert.deepEqual(triadOn(59, key), [59, 62, 65]);
});

test('"Why does this work?" describes the starter loop truthfully', () => {
  const said = Object.fromEntries(explain(demoProject()).map((x) => [x.about, x.text]));
  assert.match(said.Kick, /every beat/);
  assert.match(said.Clap, /2 and 4/);
  assert.match(said.Bass, /between the kicks/);
  assert.match(said.Chords, /A minor, F major, C major, G major/);
  assert.match(said.Key, /A minor/);
});

test('sections without drums do not make the beat look broken', () => {
  const said = Object.fromEntries(explain(longWayUp()).map((x) => [x.about, x.text]));
  assert.match(said.Kick, /every beat/);
  assert.match(said.Chords, /E minor, C major, D major/);
});

test('it says nothing about parts that are not there', () => {
  assert.deepEqual(explain(emptyProject()).map((x) => x.about), ['Tempo']);
  const breakdown = explain(longWayUp(), 72 * BAR, 88 * BAR).map((x) => x.about);
  assert.ok(!breakdown.includes('Kick') && breakdown.includes('Chords') && breakdown.includes('Curves'), breakdown.join());
});

test('keyboard shortcuts leave ordinary typing alone', async () => {
  const { actionFor } = await import('../js/ui/keyboard.js');
  assert.equal(actionFor({ key: ' ' }), 'play');
  assert.equal(actionFor({ key: 'z', ctrl: true }), 'undo');
  assert.equal(actionFor({ key: 'Z', ctrl: true, shift: true }), 'redo');
  assert.equal(actionFor({ key: 'r', ctrl: true }), null);
  assert.equal(actionFor({ key: 'a' }), null);
});

test('timing help pulls a note towards the grid as far as asked', async () => {
  const { quantize } = await import('../js/learn/rhythm.js');
  assert.deepEqual([quantize(29, 1), quantize(29, 0), quantize(40, 0.5)], [24, 29, 44]);
});
