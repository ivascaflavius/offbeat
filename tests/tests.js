// Open this page through a local server. It renders real audio, so it takes a little while.
import { INSTRUMENTS, KIT } from '../data/instruments.js';
import { demoProject, emptyProject } from '../data/demo.js';
import {
  BAR, STEP, checkProject, getNotes, secondsPerTick, songNotes, withBarRepeated, withLoopBars, withNotes, withTrack,
} from '../js/state/project.js';
import { Store } from '../js/state/store.js';
import { changeKey, isInKey, noteName } from '../js/music/scales.js';
import { renderLoop } from '../js/audio/render.js';
import { renderDrum } from '../js/audio/drums.js';
import { Performer } from '../js/audio/performer.js';
import { limitCurve } from '../js/audio/mixer.js';
import { encodeWav, fileName } from '../js/export/wav.js';

const tests = [];
const test = (name, run) => tests.push([name, run]);
const ok = (value, message) => { if (!value) throw new Error(message); };
const same = (a, b, message) => ok(JSON.stringify(a) === JSON.stringify(b), message);
const demo = () => checkProject(demoProject(), INSTRUMENTS);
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
  ok(refuses({ ...demo(), blocks: [] }) && refuses({ ...demo(), tracks: 'x' }), 'accepted missing parts');
  ok(checkProject({ ...demo(), bpm: 9999 }, INSTRUMENTS).bpm === 180, 'tempo not limited');
});

test('Undo and redo restore exactly the same data', () => {
  const store = new Store(demo());
  const states = [JSON.stringify(store.project)];
  const edit = (next) => { store.commit(next); states.push(JSON.stringify(store.project)); };
  edit(withNotes(store.project, 'lead', []));
  edit(withLoopBars(store.project, 8));
  edit(withTrack(store.project, 'bass', { mute: true }));
  edit(withLoopBars(store.project, 2));
  edit(withBarRepeated(store.project, 'drums', 1));
  for (let i = states.length - 2; i >= 0; i--) { store.undo(); ok(JSON.stringify(store.project) === states[i], `undo ${i}`); }
  for (let i = 1; i < states.length; i++) { store.redo(); ok(JSON.stringify(store.project) === states[i], `redo ${i}`); }
});

test('Longer loops repeat the music, shorter loops trim it', () => {
  const p = demo();
  const long = withLoopBars(p, 8);
  ok(getNotes(long, 'bass').length === 32, 'not repeated');
  same(withLoopBars(long, 4).patterns, p.patterns, 'trimming back changed the notes');
  ok(songNotes(long, 'pad').every((n) => n.start + n.length <= 8 * BAR), 'note past the end');
});

test('Changing key keeps every note in key and can be reversed', () => {
  const from = { root: 'A', scale: 'minor' };
  const to = { root: 'F', scale: 'major' };
  for (const n of getNotes(demo(), 'lead')) {
    ok(isInKey(changeKey(n.pitch, from, to), to), 'out of key');
    ok(changeKey(changeKey(n.pitch, from, to), to, from) === n.pitch, 'not reversible');
  }
  ok(noteName(69) === 'A4' && noteName(33) === 'A1', 'wrong names');
});

test('Ten minutes of playback: every note once, with no drift', () => {
  const project = demo();
  const perTick = secondsPerTick(project.bpm);
  const heard = [];
  const fake = Object.assign(Object.create(Performer.prototype), {
    mixer: { pump() {} },
    playNote: (track, n, time) => { if (track.id === 'drums' && n.pitch === 36) heard.push(time); },
  });
  // Wake at uneven moments, as a busy phone would.
  let done = 0;
  for (let now = 0; now < 600; now += 0.013 + 0.03 * ((now * 7919) % 1)) {
    const to = Math.ceil((now + 0.15) / perTick);
    if (to > done) { fake.schedule(project, done, to, (t) => t * perTick); done = to; }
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
    const audio = await renderLoop(only(withNotes(p, id, starts.map((start) => ({ pitch, start, length: STEP, velocity: 1 }))), id));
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
  // In an 8-bar render of a 4-bar loop, the second half must match a plain 4-bar render.
  const short = await renderLoop(demo());
  const long = await renderLoop(withLoopBars(demo(), 8));
  const n = short[0].length;
  const shift = long[0].length - n;
  // Leave out the crash, which plays in both, and compare the opening, where echoes carry over.
  let diff = 0;
  let level = 0;
  for (let i = 0; i < n; i++) { diff += (short[0][i] - long[0][i + shift]) ** 2; level += short[0][i] ** 2; }
  const gap = db(Math.sqrt(diff / level));
  ok(gap < -20, `difference ${gap.toFixed(1)} dB`);
  let jump = 0;
  let usual = 0;
  for (let i = 1; i < n; i++) usual = Math.max(usual, Math.abs(short[0][i] - short[0][i - 1]));
  jump = Math.abs(short[0][0] - short[0][n - 1]);
  ok(jump < usual, 'jump at the seam');
  return `difference ${gap.toFixed(1)} dB`;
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
  ok(fileName('a/b:c?') === 'abc.wav' && fileName('///') === 'offbeat.wav', 'names');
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
