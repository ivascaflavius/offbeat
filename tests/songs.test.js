import test from 'node:test';
import assert from 'node:assert/strict';
import { INSTRUMENTS, KIT, PRESETS } from '../data/instruments.js';
import { demoProject } from '../data/demo.js';
import { longWayUp } from '../data/long-way-up.js';
import { cornerLights, longShadows, nightTrain, rainOnGlass } from '../data/more-songs.js';
import { BAR, checkProject, secondsPerTick, songEnd, songNotes } from '../js/state/project.js';
import { isInKey } from '../js/music/scales.js';
import { codeIn, fromCode, toCode, toLink } from '../js/state/share.js';
import { ideas } from '../js/music/ideas.js';

const songs = [longWayUp, nightTrain, cornerLights, rainOnGlass, longShadows].map((f) => checkProject(f(), INSTRUMENTS));
const plain = (x) => JSON.parse(JSON.stringify(x));

for (const song of songs) {
  test(`${song.title}: in key, within range, explained, and two to five and a half minutes long`, () => {
    const minutes = (songEnd(song) * secondsPerTick(song.bpm)) / 60;
    assert.ok(minutes > 1.9 && minutes < 5.5, `${minutes}`);
    for (const t of song.tracks) {
      assert.ok(t.note.length > 20 && t.note.length <= 200, t.name);
      const preset = INSTRUMENTS[t.instrument];
      const notes = songNotes(song, t.id);
      assert.ok(notes.length, `${t.name} is empty`);
      if (preset.kind === 'synth') {
        for (const n of notes) {
          assert.ok(isInKey(n.pitch, song.key), `${t.name}: ${n.pitch} at bar ${n.start / BAR + 1}`);
          assert.ok(n.pitch >= preset.range[0] && n.pitch <= preset.range[1], `${t.name}: ${n.pitch} out of range`);
        }
      }
      if (preset.kind === 'drums') assert.ok(notes.every((n) => KIT.some((d) => d.pitch === n.pitch)));
    }
    assert.ok(song.sections.length >= 4 && song.sections[0].start === 0);
  });

  test(`${song.title}: survives being turned into a link and back`, async () => {
    const code = await toCode(song);
    const back = checkProject(await fromCode(code), INSTRUMENTS);
    assert.deepEqual({ ...plain(back), patterns: 0 }, { ...plain(song), patterns: 0 });
    song.patterns.forEach((p, i) => {
      assert.equal(back.patterns[i].notes.length, p.notes.length);
      p.notes.forEach((n, k) => {
        const m = back.patterns[i].notes[k];
        assert.deepEqual([m.pitch, m.start, m.length], [n.pitch, n.start, n.length]);
        assert.ok(Math.abs(m.velocity - n.velocity) < 0.006);
      });
    });
    const link = await toLink(song, 'https://ivascaflavius.github.io/offbeat/');
    assert.ok(link, `${code.length} characters`);
    assert.equal(codeIn(new URL(link).hash), code);
  });
}

test('links that are damaged or hostile are refused', async () => {
  await assert.rejects(fromCode('not-a-song'));
  assert.equal(codeIn('#song=<script>'), null);
  const bomb = await toCode({ ...demoProject(), title: 'x'.repeat(6e6) });
  await assert.rejects(fromCode(bomb), /too much/);
});

test('presets only change settings their instrument has', () => {
  for (const [id, list] of Object.entries(PRESETS)) {
    assert.ok(Object.keys(list).length >= 3 && Object.keys(list).length <= 5, id);
    for (const [name, params] of Object.entries(list)) for (const [key, value] of Object.entries(params)) {
      assert.ok(key in INSTRUMENTS[id].params && value >= 0 && value <= 1, `${id} ${name} ${key}`);
    }
  }
  for (const [id, i] of Object.entries(INSTRUMENTS)) if (i.kind === 'synth') assert.ok(PRESETS[id], id);
});

test('ideas stay in key and in range, differ, and repeat with the same seed', () => {
  const p = checkProject(demoProject(), INSTRUMENTS);
  for (const track of p.tracks) for (const empty of [false, true]) {
    const pattern = p.patterns.find((q) => q.track === track.id);
    const from = empty ? { ...pattern, notes: [] } : pattern;
    for (let seed = 1; seed < 400; seed += 57) {
      const made = ideas(p, track, from, seed);
      assert.equal(made.length, 3, track.name);
      assert.deepEqual(ideas(p, track, from, seed), made);
      assert.equal(new Set(made.map((m) => JSON.stringify(m.notes))).size, 3);
      const preset = INSTRUMENTS[track.instrument];
      for (const { notes } of made) for (const n of notes) {
        assert.ok(n.start >= 0 && n.start + n.length <= pattern.length && n.length > 0);
        if (preset.kind === 'synth') assert.ok(isInKey(n.pitch, p.key) && n.pitch >= preset.range[0] && n.pitch <= preset.range[1], `${track.name} ${n.pitch}`);
      }
    }
  }
});
