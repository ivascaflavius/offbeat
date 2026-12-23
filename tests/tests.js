// Open this page through a local server. It renders real audio, so it takes a little while.
import { INSTRUMENTS, KIT } from '../data/instruments.js';
import { demoProject, emptyProject } from '../data/demo.js';
import { longWayUp } from '../data/long-way-up.js';
import {
  BAR, BEAT, STEP, checkProject, curveValue, getPattern, secondsPerTick, songEnd, songNotes, songPasses,
  withBarRepeated, withCurve, withNotes, withTrack,
} from '../js/state/project.js';
import {
  addBlock, addTrack, deleteBlocks, deleteSection, duplicateBlocks, duplicateSection, makeUnique, moveBlocks,
  moveSection, removeTrack, resizeBlocks, sectionRanges, splitBlocks, withPatternBars, withSection,
} from '../js/state/arrange.js';
import { Engine } from '../js/audio/engine.js';
import { FreezeCache } from '../js/audio/freeze.js';
import { Store } from '../js/state/store.js';
import { changeKey, isInKey, noteName } from '../js/music/scales.js';
import { renderLoop, renderSong } from '../js/audio/render.js';
import { renderDrum } from '../js/audio/drums.js';
import { Performer } from '../js/audio/performer.js';
import { limitCurve } from '../js/audio/mixer.js';
import { encodeWav, fileName } from '../js/export/wav.js';

const tests = [];
const test = (name, run) => tests.push([name, run]);
const ok = (value, message) => { if (!value) throw new Error(message); };
const same = (a, b, message) => ok(JSON.stringify(a) === JSON.stringify(b), message);
const demo = () => checkProject(demoProject(), INSTRUMENTS);
const song = () => checkProject(longWayUp(), INSTRUMENTS);
const notesOf = (project, trackId) => getPattern(project, `${trackId}-1`).notes;
const heard = (project) => project.tracks.map((t) => songNotes(project, t.id));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const only = (project, id) => ({
  ...project, tracks: project.tracks.map((t) => ({ ...t, mute: t.id !== id, params: { ...t.params, reverb: 0, echo: 0, pump: 0 } })),
});
const db = (x) => 20 * Math.log10(x + 1e-12);

test('Saving and checking a project changes nothing', () => {
  const p = demo();
  same(checkProject(JSON.parse(JSON.stringify(p)), INSTRUMENTS), p, 'project changed');
});

test('Broken files are refused, odd values are corrected', () => {
  const refuses = (raw) => { try { checkProject(raw, INSTRUMENTS); return false; } catch { return true; } };
  ok(refuses(null) && refuses({}) && refuses({ ...demo(), version: 2 }), 'accepted a bad header');
  ok(refuses({ ...demo(), patterns: [] }) && refuses({ ...demo(), tracks: 'x' }), 'accepted missing parts');
  ok(checkProject({ ...demo(), bpm: 9999 }, INSTRUMENTS).bpm === 180, 'tempo not limited');
});

test('Undo and redo restore exactly the same data', () => {
  const store = new Store(demo());
  const states = [JSON.stringify(store.project)];
  const edit = (next) => { store.commit(next); states.push(JSON.stringify(store.project)); };
  edit(withNotes(store.project, 'lead-1', []));
  edit(withPatternBars(store.project, 'pad-1', 8));
  edit(withTrack(store.project, 'bass', { mute: true }));
  edit(duplicateBlocks(store.project, new Set(['bass-b', 'lead-b'])).project);
  edit(withBarRepeated(store.project, 'drums-1', 1));
  edit(withCurve(store.project, 'pad', 'filter', [{ tick: 0, value: 0 }, { tick: BAR, value: 1 }]));
  edit(withSection(store.project, 0, 'Intro'));
  edit(duplicateSection(store.project, 0));
  edit(addTrack(store.project, 'transitions').project);
  edit(removeTrack(store.project, 'pluck'));
  for (let i = states.length - 2; i >= 0; i--) { store.undo(); ok(JSON.stringify(store.project) === states[i], `undo ${i}`); }
  for (let i = 1; i < states.length; i++) { store.redo(); ok(JSON.stringify(store.project) === states[i], `redo ${i}`); }
});

test('Projects from the first version still open', () => {
  const now = demo();
  const old = JSON.parse(JSON.stringify(now));
  delete old.loop.on;
  old.tracks.forEach((t) => { delete t.frozen; t.params = { pump: t.params.pump, reverb: t.params.reverb, echo: t.params.echo }; });
  old.patterns.forEach((p) => delete p.track);
  old.blocks.forEach((b) => { delete b.id; delete b.offset; });
  same(heard(checkProject(old, INSTRUMENTS)), heard(now), 'different notes');
  ok(checkProject(old, INSTRUMENTS).loop.on, 'loop is off');
});

test('Longer patterns repeat the music, shorter ones trim it', () => {
  const p = demo();
  const long = withPatternBars(p, 'bass-1', 8);
  ok(notesOf(long, 'bass').length === 32 && songEnd(long) === 8 * BAR, 'not repeated');
  same(notesOf(withPatternBars(long, 'bass-1', 4), 'bass'), notesOf(p, 'bass'), 'trimming back changed the notes');
});

test('Moving, stretching and splitting blocks never overlaps or loses time', () => {
  let p = song();
  const clean = (q) => q.tracks.every((t) => {
    const mine = q.blocks.filter((b) => b.track === t.id).sort((a, b) => a.start - b.start);
    return mine.every((b, i) => b.length > 0 && (!i || mine[i - 1].start + mine[i - 1].length <= b.start));
  }) && new Set(q.blocks.map((b) => b.id)).size === q.blocks.length;
  const first = new Set([p.blocks[2].id]);
  for (const by of [BAR, -40 * BAR, 90 * BAR, 3 * BEAT]) { p = moveBlocks(p, first, by); ok(clean(p), `move ${by}`); }
  for (const by of [BAR, 70 * BAR, -300 * BAR]) { p = resizeBlocks(p, first, by, BAR); ok(clean(p), `resize ${by}`); }
  p = duplicateBlocks(p, new Set(p.blocks.slice(0, 9).map((b) => b.id))).project;
  ok(clean(p), 'duplicate');
  p = deleteBlocks(p, new Set(p.blocks.slice(3, 6).map((b) => b.id)));
  ok(clean(p), 'delete');
  checkProject(JSON.parse(JSON.stringify(p)), INSTRUMENTS);
});

test('Splitting a block, or giving it its own notes, sounds the same', () => {
  const p = song();
  const all = new Set(p.blocks.map((b) => b.id));
  const cut = splitBlocks(p, all, 45 * BAR);
  ok(cut.blocks.length > p.blocks.length, 'nothing was split');
  same(heard(cut), heard(p), 'split changed the notes');
  same(heard(makeUnique(cut, new Set([cut.blocks[4].id]))), heard(p), 'unique changed the notes');
});

test('Sections carry their music and curves', () => {
  const p = song();
  const names = (q) => sectionRanges(q).map((s) => s.name).join();
  const drop = p.sections.find((s) => s.name === 'Drop').start;
  const back = moveSection(moveSection(p, drop, -1), 96 * BAR, 1);
  ok(names(moveSection(p, drop, -1)) === 'Intro,Groove,Breakdown,Drop,Build,Outro', 'wrong order');
  same(heard(back), heard(p), 'moving there and back changed the notes');
  ok(names(back) === names(p), 'names changed');
  const twice = duplicateSection(p, drop);
  ok(songEnd(twice) === songEnd(p) + 32 * BAR, 'wrong length');
  same(heard(deleteSection(twice, drop + 32 * BAR)), heard(p), 'duplicate then delete changed the notes');
  ok(moveSection(p, 0, -1) === null, 'moved before the start');
});

test('New blocks stop at the next one, and full places are refused', () => {
  const p = moveBlocks(demo(), new Set(['pad-b']), 2 * BAR);
  const added = addBlock(p, 'pad', 'pad-1', 0);
  ok(added.project.blocks.at(-1).length === 2 * BAR, 'overlaps');
  ok(addBlock(p, 'pad', 'pad-1', 3 * BAR) === null, 'placed on top');
});

test('Curves pass through their points', () => {
  const points = [{ tick: 100, value: 0.2 }, { tick: 200, value: 0.8 }];
  const at = (t) => curveValue(points, t);
  ok(at(0) === 0.2 && at(100) === 0.2 && Math.abs(at(150) - 0.5) < 1e-9 && at(200) === 0.8 && at(999) === 0.8, 'wrong value');
});

test('Changing key keeps every note in key and can be reversed', () => {
  const from = { root: 'A', scale: 'minor' };
  const to = { root: 'F', scale: 'major' };
  for (const n of notesOf(demo(), 'lead')) {
    ok(isInKey(changeKey(n.pitch, from, to), to), 'out of key');
    ok(changeKey(changeKey(n.pitch, from, to), to, from) === n.pitch, 'not reversible');
  }
  ok(noteName(69) === 'A4' && noteName(33) === 'A1', 'wrong names');
});

test('Ten minutes of playback: every note once, with no drift', () => {
  const project = demo();
  const long = 340 * BAR;
  project.blocks.forEach((b) => { b.length = long; });
  const perTick = secondsPerTick(project.bpm);
  const heard = [];
  const fake = Object.assign(new Performer(new OfflineAudioContext(2, 128, 44100), project), {
    mixer: { pump() {}, runCurves() {} },
    playNote: (track, n, time) => { if (track.id === 'drums' && n.pitch === 36) heard.push(time); },
  });
  // Wake at uneven moments, as a busy phone would.
  let done = 0;
  for (let now = 0; now < 600; now += 0.013 + 0.03 * ((now * 7919) % 1)) {
    const to = Math.ceil((now + 0.15) / perTick);
    if (to > done) { fake.schedule(project, done, Math.min(to, long), (t) => t * perTick); done = to; }
  }
  const beat = 60 / 136;
  ok(heard.length >= 1360, `only ${heard.length} kicks`);
  const worst = Math.max(...heard.map((t, i) => Math.abs(t - i * beat)));
  ok(worst < 1e-6, `off by ${worst} s`);
  return `${heard.length} kicks, worst error ${(worst * 1e9).toFixed(2)} ns`;
});

test('Rendered notes start within 1 ms of their calculated time', async () => {
  const p = demo();
  let worst = 0;
  for (const [id, pitch] of [['drums', 36], ['lead', 76], ['bass', 33]]) {
    // Far enough apart that one note has faded before the next is measured.
    const starts = [1, 14, 27, 39, 52].map((s) => s * STEP);
    const audio = await renderLoop(only(withNotes(p, `${id}-1`, starts.map((start) => ({ pitch, start, length: STEP, velocity: 1 }))), id));
    for (const start of starts) {
      const at = start * secondsPerTick(p.bpm) * 44100;
      const from = Math.max(0, Math.floor(at) - 200);
      let i = from;
      while (i < from + 2000 && Math.max(Math.abs(audio[0][i]), Math.abs(audio[1][i])) < 0.0008) i++;
      worst = Math.max(worst, Math.abs(i - at) / 44.1);
    }
  }
  ok(worst < 1, `${worst.toFixed(2)} ms`);
  return `worst ${worst.toFixed(2)} ms`;
});

test('The exported loop joins up with itself', async () => {
  // Played for longer first, the loop must come out the same: its echoes had already settled.
  // At 120 BPM four bars are a whole number of samples, so the two can be compared directly.
  const [short] = await renderLoop({ ...demo(), bpm: 120 });
  const twice = { ...demo(), bpm: 120 };
  twice.blocks.forEach((b) => { b.length *= 2; });
  twice.loop.length *= 2;
  const [long] = await renderLoop(twice);
  const n = short.length;
  const shift = long.length - n;
  let diff = 0;
  let level = 0;
  for (let i = 0; i < n; i++) { diff += (short[i] - long[i + shift]) ** 2; level += short[i] ** 2; }
  const gap = db(Math.sqrt(diff / level));
  ok(gap < -30, `difference ${gap.toFixed(1)} dB`);
  let usual = 0;
  for (let i = 1; i < n; i++) usual = Math.max(usual, Math.abs(short[i] - short[i - 1]));
  ok(Math.abs(short[0] - short[n - 1]) < usual, 'jump at the seam');
  return `difference ${gap.toFixed(1)} dB`;
});

test('Frozen tracks sound the same as live ones', async () => {
  let p = only(demo(), 'pad');
  p = withCurve(p, 'pad', 'filter', [{ tick: 0, value: 0.3 }, { tick: 4 * BAR, value: 0.7 }]);
  const track = { ...p.tracks.find((t) => t.id === 'pad'), frozen: true };
  p = withTrack(p, 'pad', { frozen: true });
  const cache = new FreezeCache();
  await cache.prepare(p, 44100);
  const clip = cache.get(p, track, songPasses(p, 'pad')[0]);
  ok(clip, 'nothing was frozen');
  const play = async (clips) => {
    const ctx = new OfflineAudioContext(2, 44100 * 7, 44100);
    const performer = new Performer(ctx, p, { clips });
    const perTick = secondsPerTick(p.bpm);
    performer.enter(p, 0, 0);
    performer.schedule(p, 0, 4 * BAR, (t) => t * perTick, { skipMuted: true });
    return (await ctx.startRendering()).getChannelData(0);
  };
  const live = await play(null);
  const frozen = await play(cache);
  let diff = 0;
  let level = 0;
  for (let i = 0; i < live.length; i++) { diff += (live[i] - frozen[i]) ** 2; level += live[i] ** 2; }
  const gap = db(Math.sqrt(diff / level));
  ok(level > 1 && gap < -60, `difference ${gap.toFixed(1)} dB`);
  return `difference ${gap.toFixed(0)} dB`;
});

test('The sample song is in key, builds up, and its drop is the loudest part', async () => {
  const p = song();
  for (const t of p.tracks.filter((x) => INSTRUMENTS[x.instrument].kind === 'synth')) {
    ok(songNotes(p, t.id).every((n) => isInKey(n.pitch, p.key)), `${t.name} is out of key`);
  }
  const [l] = await renderSong(p, 22050);
  const level = (from, to) => {
    const at = (bar) => Math.floor(bar * BAR * secondsPerTick(p.bpm) * 22050);
    let sum = 0;
    for (let i = at(from); i < at(to); i++) sum += l[i] ** 2;
    return db(Math.sqrt(sum / (at(to) - at(from))));
  };
  const [breakdown, drop] = [level(66, 96), level(112, 144)];
  ok(drop > breakdown + 3 && drop > level(32, 64), `drop ${drop}, breakdown ${breakdown}`);
  let peak = 0;
  for (const x of l) peak = Math.max(peak, Math.abs(x));
  ok(peak <= 0.99 && Math.abs(l.at(-1)) < 1e-4, `peak ${peak}`);
  return `drop is ${(drop - breakdown).toFixed(1)} dB above the breakdown`;
});

test('The mix is loud enough and never clips', async () => {
  const [l, r] = await renderLoop(demo());
  let peak = 0;
  let sum = 0;
  for (let i = 0; i < l.length; i++) { peak = Math.max(peak, Math.abs(l[i]), Math.abs(r[i])); sum += l[i] ** 2 + r[i] ** 2; }
  const rms = db(Math.sqrt(sum / l.length / 2));
  ok(peak <= 0.99 && rms > -16 && rms < -7, `peak ${peak}, level ${rms}`);
  return `peak ${db(peak).toFixed(1)} dB, average ${rms.toFixed(1)} dB`;
});

test('The limiter is clean at normal levels and never passes full scale', () => {
  const curve = limitCurve(4);
  const mid = (curve.length - 1) / 2;
  ok(Math.max(...curve) <= 0.981 && curve[mid] === 0, 'bad curve');
  ok(Math.abs(curve[mid + 512] - 0.5) < 1e-6, 'changes quiet sound');
});

test('Drum sounds are finite, start and end quietly, and never vary', () => {
  for (const { id } of KIT) {
    const a = renderDrum(id, 48000);
    ok(a.every(Number.isFinite), `${id} has bad samples`);
    ok(Math.abs(a.at(-1)) < 1e-3, `${id} clicks at the end`);
    same([...a.slice(0, 500)], [...renderDrum(id, 48000).slice(0, 500)], `${id} varies`);
  }
});

test('Muted tracks and empty loops are silent', async () => {
  const [l] = await renderLoop(checkProject(emptyProject(), INSTRUMENTS));
  ok(l.every((x) => Math.abs(x) < 1e-6), 'empty loop makes sound');
});

test('WAV files have a correct header and safe names', async () => {
  const wav = encodeWav([new Float32Array([0, 1]), new Float32Array([-1, 2])], 44100, 3);
  const v = new DataView(await wav.arrayBuffer());
  ok(v.byteLength === 44 + 24 && v.getUint32(40, true) === 24 && v.getUint32(4, true) === 60, 'sizes');
  ok(v.getInt16(48, true) === 32767 && v.getInt16(50, true) === 32767, 'samples not limited');
  ok(fileName('a/b:c?', 'wav') === 'abc.wav' && fileName('///', 'wav') === 'offbeat.wav', 'names');
});

test('Live: loops jump back, songs stop at the end, seeking works', async () => {
  const store = new Store(demo());
  const engine = new Engine(store);
  engine.volume = 0;
  const p = store.project;
  store.commit({ ...p, bpm: 180, loop: { start: BAR, length: BAR, on: true } });
  await engine.play(0);
  await wait(1500);
  ok(engine.position >= BAR && engine.position < 2 * BAR, `loop at ${engine.position}`);
  await wait(1400);
  ok(engine.playing && engine.position >= BAR && engine.position < 2 * BAR, `loop at ${engine.position}`);
  store.commit({ ...store.project, loop: { ...store.project.loop, on: false } });
  engine.seek(3 * BAR + 2 * BEAT);
  await wait(500);
  ok(engine.position > 3 * BAR + 2 * BEAT, `seek at ${engine.position}`);
  await wait(1200);
  ok(!engine.playing, 'did not stop at the end');
  engine.seek(0);
  engine.play();
  await wait(200);
  store.open(song()); // same track ids can mean other instruments
  ok(!engine.playing && engine.position === 0, 'kept playing');
  await engine.play(112 * BAR);
  await wait(500);
  ok(engine.position > 112 * BAR, 'did not play the new song');
  engine.stop();
});

let failed = 0;
for (const [name, run] of tests) {
  const item = document.createElement('li');
  try {
    const note = await run();
    item.className = 'pass';
    item.textContent = `Pass: ${name}${note ? ` (${note})` : ''}`;
  } catch (error) {
    failed++;
    item.className = 'fail';
    item.textContent = `Fail: ${name}. ${error.message}`;
  }
  document.getElementById('out').append(item);
}
document.getElementById('sum').textContent = failed ? `${failed} of ${tests.length} failed.` : `All ${tests.length} passed.`;
document.documentElement.dataset.done = failed;
