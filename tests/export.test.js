import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { encodeMidi, keySignature, midiTracks, varLength } from '../js/export/midi.js';
import { crc32, makeZip } from '../js/export/zip.js';
import { progression, writeNotes } from '../js/export/notes-file.js';
import { soloed, stemTracks } from '../js/export/pack.js';
import { GUIDES, guideFacts } from '../data/guides.js';
import { INSTRUMENTS } from '../data/instruments.js';
import { demoProject } from '../data/demo.js';
import { longWayUp } from '../data/long-way-up.js';
import { checkProject, songEnd, songNotes } from '../js/state/project.js';

const song = checkProject(longWayUp(), INSTRUMENTS);

/** A small, separate MIDI reader, so the writer isn't checked by itself. */
function readMidi(bytes) {
  let at = 0;
  const u = (n) => { let v = 0; while (n--) v = v * 256 + bytes[at++]; return v; };
  const s = (n) => String.fromCharCode(...bytes.slice(at, (at += n)));
  const v = () => { let x = 0; let b; do { b = bytes[at++]; x = x * 128 + (b & 127); } while (b & 128); return x; };
  assert.equal(s(4), 'MThd'); assert.equal(u(4), 6);
  const file = { format: u(2), count: u(2), ppq: u(2), tracks: [] };
  while (at < bytes.length) {
    assert.equal(s(4), 'MTrk');
    const end = u(4) + at;
    const t = { notes: [], markers: [] };
    const on = new Map();
    let tick = 0;
    while (at < end) {
      tick += v();
      const status = u(1);
      if (status === 0xff) {
        const type = u(1); const size = v();
        if (type === 3) t.name = s(size);
        else if (type === 6) t.markers.push([s(size), tick]);
        else if (type === 0x51) t.tempo = u(3);
        else if (type === 0x59) t.key = [u(1), u(1)];
        else { if (type === 0x2f) t.end = tick; at += size; }
      } else {
        const pitch = u(1); const vel = u(1);
        t.channel = status & 15;
        if ((status & 0xf0) === 0x90) { assert.ok(!on.has(pitch), 'a note starts before the last one ended'); on.set(pitch, [tick, vel]); }
        else { const [start, velocity] = on.get(pitch); on.delete(pitch); t.notes.push([pitch, start, tick - start, velocity]); }
      }
    }
    assert.equal(on.size, 0, 'a note never ends');
    file.tracks.push(t);
  }
  return file;
}

test('MIDI numbers are written the standard way', () => {
  assert.deepEqual(varLength(0), [0]);
  assert.deepEqual(varLength(127), [127]);
  assert.deepEqual(varLength(128), [0x81, 0]);
  assert.deepEqual(varLength(0x3fff), [0xff, 0x7f]);
});

test('the MIDI file has the right tempo, names, sections and notes', () => {
  const midi = readMidi([...encodeMidi(song)]);
  assert.deepEqual([midi.format, midi.ppq, midi.count], [1, 96, midi.tracks.length]);
  const [head, ...parts] = midi.tracks;
  assert.equal(Math.round(60000000 / head.tempo), 138);
  assert.deepEqual(head.key, [1, 1]); // E minor: one sharp, minor
  assert.deepEqual(head.markers, song.sections.map((s) => [s.name, s.start]));
  assert.deepEqual(parts.map((p) => p.name), ['Drums', 'Bass', 'Pluck', 'Pad', 'Chords', 'Lead']);
  assert.equal(parts[0].channel, 9);
  midiTracks(song).forEach((track, i) => {
    const want = songNotes(song, track.id);
    assert.equal(parts[i].notes.length, want.length, track.name);
    assert.equal(parts[i].end, songEnd(song));
    const sort = (list) => list.map(([p, s]) => s * 200 + p).sort((a, b) => a - b);
    assert.deepEqual(sort(parts[i].notes), sort(want.map((n) => [n.pitch, n.start])));
  });
});

test('key signatures', () => {
  const sig = (root, scale) => keySignature({ root, scale });
  assert.deepEqual([sig('C', 'major'), sig('A', 'minor'), sig('G', 'major'), sig('E', 'minor'), sig('F', 'major'), sig('D', 'minor')], [0, 0, 1, 1, -1, -1]);
});

test('ZIP files open in other programs, with folders and accents', async (t) => {
  assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926);
  const big = new Uint8Array(9 * 1024 * 1024).map((_, i) => i * 7);
  const zip = await makeZip([{ name: 'Bucla mea/Stems/01 Tobă.wav', blob: new Blob([big]) }, { name: 'Bucla mea/Notes.txt', blob: new Blob(['hello']) }]);
  const path = join(mkdtempSync(join(tmpdir(), 'offbeat-')), 'x.zip');
  writeFileSync(path, new Uint8Array(await zip.arrayBuffer()));
  let out;
  try {
    out = execFileSync('python3', ['-c', 'import sys,zipfile;z=zipfile.ZipFile(sys.argv[1]);print(z.testzip());print(z.namelist());print(z.read(z.namelist()[1]))', path], { encoding: 'utf8', env: { ...process.env, PYTHONIOENCODING: 'utf8' } });
  } catch { t.skip('python3 is needed to read the file back'); return; }
  assert.equal(out.trim().replaceAll('\r', ''), "None\n['Bucla mea/Stems/01 Tobă.wav', 'Bucla mea/Notes.txt']\nb'hello'");
});

test('the notes file says how to rebuild the song', () => {
  const text = writeNotes(song, { stems: stemTracks(song) });
  for (const part of ['138 BPM', 'E minor', '176 bars, 5:06', 'Bar 113', 'Drop (32 bars)', 'Filter curve:', 'same length']) assert.ok(text.includes(part), part);
  assert.deepEqual(progression(checkProject(demoProject(), INSTRUMENTS)), ['A minor', 'F major', 'C major', 'G major']);
});

test('stems leave out silent tracks, and dry ones leave out effects', () => {
  const muted = { ...song, tracks: song.tracks.map((t) => ({ ...t, mute: t.id === 'pad' })) };
  assert.equal(stemTracks(muted).length, 6);
  const dry = soloed(song, 'lead', false);
  assert.ok(dry.tracks.every((t) => t.params.reverb === 0 && t.params.pump === 0));
  assert.ok(dry.automation.some((c) => c.param === 'filter') && !dry.automation.some((c) => c.param === 'reverb'));
});

test('every guide is a checklist with nothing left blank', () => {
  const stems = stemTracks(song);
  const facts = guideFacts(song, { stems, midi: midiTracks(song), synths: stems.slice(1), bars: 176, file: 'Long Way Up' });
  for (const guide of GUIDES) for (const step of guide.steps) {
    const text = step.text(facts);
    assert.ok(text.length > 20 && !/undefined|null|NaN/.test(text), `${guide.name}: ${text}`);
  }
});
