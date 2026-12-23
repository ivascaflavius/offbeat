// Start-up, screens, and the buttons around the editors.
import { INSTRUMENTS } from '../data/instruments.js';
import { demoProject, emptyProject } from '../data/demo.js';
import {
  BAR, BEAT, BPM_MAX, BPM_MIN, LOOP_BARS, checkProject, clamp, getNotes, getTrack,
  secondsPerTick, withBarRepeated, withLoopBars, withTrack,
} from './state/project.js';
import { Store } from './state/store.js';
import { autosave, loadCurrent } from './state/storage.js';
import { NOTE_NAMES, changeKey } from './music/scales.js';
import { Engine } from './audio/engine.js';
import { renderLoop } from './audio/render.js';
import { download, encodeWav, fileName } from './export/wav.js';
import { BeatGrid } from './editor/beat-grid.js';
import { PianoRoll } from './editor/piano-roll.js';
import { Lanes } from './editor/lanes.js';
import { drawRing } from './editor/ring.js';

const $ = (id) => document.getElementById(id);
const press = (button, on) => button.setAttribute('aria-pressed', on);

let toastTimer = 0;
function toast(message) {
  $('toast').textContent = message;
  $('toast').classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.remove('show'), 3500);
}

async function openSaved() {
  try {
    const saved = await loadCurrent();
    return saved ? checkProject(saved, INSTRUMENTS) : null;
  } catch {
    return null;
  }
}

const saved = await openSaved();
const store = new Store(saved ?? checkProject(demoProject(), INSTRUMENTS));
const engine = new Engine(store);
const grid = new BeatGrid($('grid'), { store, engine });
const roll = new PianoRoll($('roll'), { store, engine });
let editor = grid;
const lanes = new Lanes($('lanes'), { store, engine, onOpen: openTrack });

/* ---------- choosing a track ---------- */

function openTrack(id, tick) {
  const preset = INSTRUMENTS[getTrack(store.project, id).instrument];
  const isDrums = preset.kind === 'drums';
  const changed = editor.trackId !== id;
  const from = editor.scrollX;
  editor = isDrums ? grid : roll;
  $('grid').hidden = !isDrums;
  $('roll').hidden = isDrums;
  $('tool-soft').hidden = !isDrums;
  $('tool-select').hidden = $('tool-key').hidden = isDrums;
  document.querySelector('.editor').style.setProperty('--color', preset.color);
  if (changed) {
    editor.show(id);
    editor.scrollX = from;
    editor.limit();
  }
  if (tick !== undefined) editor.showTick(tick);
  editor.changed();
  syncTools();
}

function showView() {
  lanes.draw({ trackId: editor.trackId, from: editor.scrollX, to: editor.scrollX + editor.visibleTicks });
}
grid.onView = roll.onView = showView;

/* ---------- keeping the controls in step with the project ---------- */

function syncTools() {
  const track = getTrack(store.project, editor.trackId);
  if (document.activeElement !== $('volume')) $('volume').value = track.volume;
  $('volume').setAttribute('aria-label', `${track.name} volume`);
  const picked = editor === roll && (roll.selected.size > 0 || (roll.selecting && roll.clipboard));
  $('selection').hidden = !picked;
  $('tools').hidden = Boolean(picked);
  for (const id of ['sel-copy', 'sel-duplicate', 'sel-delete', 'velocity']) $(id).disabled = !roll.selected.size;
  $('sel-paste').disabled = !roll.clipboard;
  if (roll.selected.size) $('velocity').value = [...roll.selected][0].velocity;
  press($('tool-select'), roll.selecting);
  press($('tool-key'), roll.inKey);
  press($('tool-soft'), grid.soft);
  $('tool-repeat').disabled = store.project.loop.length === BAR;
}
roll.onSelect = () => { if (editor === roll) syncTools(); };

function sync() {
  if (!editor.trackId) return; // still on the home screen
  const { project } = store;
  $('title').textContent = project.title;
  document.title = `${project.title} - Offbeat`;
  $('undo').disabled = !store.canUndo;
  $('redo').disabled = !store.canRedo;
  if (document.activeElement !== $('bpm')) $('bpm').value = project.bpm;
  if (engine.startTick >= project.loop.length) engine.startTick = 0;
  roll.refresh();
  editor.limit();
  editor.changed();
  syncTools();
}
store.addEventListener('change', sync);

/* ---------- transport ---------- */

const play = () => engine.play().catch(() => toast('Your browser blocked the sound. Press play again.'));
$('play').addEventListener('click', () => (engine.playing ? engine.stop() : play()));

const dots = [...$('beats').children];
function frame() {
  const beat = Math.floor((engine.position % BAR) / BEAT);
  dots.forEach((dot, i) => dot.classList.toggle('on', engine.playing && i === beat));
  lanes.movePlayhead();
  editor.draw();
  if (engine.playing) requestAnimationFrame(frame);
}
engine.addEventListener('state', () => {
  $('studio').classList.toggle('playing', engine.playing);
  $('play').setAttribute('aria-label', engine.playing ? 'Stop' : 'Play');
  requestAnimationFrame(frame);
});

// On phones, leaving the page stops the music. On a computer it keeps going in the background.
document.addEventListener('visibilitychange', () => {
  if (document.hidden && matchMedia('(pointer: coarse)').matches) engine.stop();
});

// Master volume belongs to the device, so it is remembered here and not in the project.
const VOLUME_KEY = 'offbeat-master-volume';
try {
  const kept = localStorage.getItem(VOLUME_KEY);
  if (kept !== null && Number(kept) >= 0 && Number(kept) <= 1) engine.volume = Number(kept);
} catch { /* storage is off: use the default */ }
$('master').value = engine.volume;
$('master').addEventListener('input', () => engine.setVolume(Number($('master').value)));
$('master').addEventListener('change', () => {
  try { localStorage.setItem(VOLUME_KEY, $('master').value); } catch { /* not remembered */ }
});

function setTempo(bpm) {
  const next = Math.round(clamp(bpm, BPM_MIN, BPM_MAX));
  if (next !== store.project.bpm) store.commit({ ...store.project, bpm: next }, { mergeKey: 'tempo' });
}
$('slower').addEventListener('click', () => setTempo(store.project.bpm - 1));
$('faster').addEventListener('click', () => setTempo(store.project.bpm + 1));
$('bpm').addEventListener('change', () => {
  const value = Number($('bpm').value);
  if (value) setTempo(value);
  $('bpm').value = store.project.bpm;
});
$('bpm').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('bpm').blur(); });

/* ---------- editing tools ---------- */

$('undo').addEventListener('click', () => store.undo());
$('redo').addEventListener('click', () => store.redo());
$('zoom-in').addEventListener('click', () => editor.zoom(1.4));
$('zoom-out').addEventListener('click', () => editor.zoom(1 / 1.4));
$('tool-soft').addEventListener('click', () => { grid.soft = !grid.soft; syncTools(); });
$('tool-select').addEventListener('click', () => {
  roll.selecting = !roll.selecting;
  if (roll.selecting) toast('Drag a box around notes, or tap them.');
  syncTools();
});
$('tool-key').addEventListener('click', () => {
  roll.inKey = !roll.inKey;
  roll.refresh();
  roll.draw();
  syncTools();
  toast(roll.inKey ? 'Showing notes that fit the key.' : 'Showing every note.');
});
$('tool-repeat').addEventListener('click', () => {
  const bar = editor.currentBar;
  roll.select([]);
  store.commit(withBarRepeated(store.project, editor.trackId, bar));
  toast(`Bar ${bar + 1} now repeats through the loop.`);
});
$('volume').addEventListener('input', () => engine.previewVolume(editor.trackId, Number($('volume').value)));
$('volume').addEventListener('change', () => {
  store.commit(withTrack(store.project, editor.trackId, { volume: Number($('volume').value) }));
  $('volume').blur();
});

$('sel-copy').addEventListener('click', () => { roll.copy(); syncTools(); toast('Copied. Go to a bar, then paste.'); });
$('sel-paste').addEventListener('click', () => { if (!roll.paste()) toast('Those notes do not fit here.'); });
$('sel-duplicate').addEventListener('click', () => { if (!roll.duplicate()) toast('There is no room after these notes.'); });
$('sel-delete').addEventListener('click', () => roll.remove());
$('sel-done').addEventListener('click', () => {
  roll.selecting = false;
  roll.select([]);
  roll.draw();
});
$('velocity').addEventListener('input', () => roll.setVelocity(Number($('velocity').value)));

/* ---------- menu ---------- */

for (const dialog of document.querySelectorAll('dialog')) {
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog || e.target.closest('[data-close]')) dialog.close();
  });
}

function segments(root, values, onPick) {
  for (const value of values) {
    const button = Object.assign(document.createElement('button'), { type: 'button', textContent: value });
    button.addEventListener('click', () => onPick(value));
    root.append(button);
  }
  return (current) => [...root.children].forEach((b, i) => press(b, values[i] === current));
}

const markBars = segments($('bars'), LOOP_BARS, (bars) => {
  const before = store.project.loop.length / BAR;
  store.commit(withLoopBars(store.project, bars));
  markBars(bars);
  if (bars < before) toast('The extra bars were removed. Undo brings them back.');
});
$('key-root').append(...NOTE_NAMES.map((n) => new Option(n, n)));

$('menu-open').addEventListener('click', () => {
  $('name').value = store.project.title;
  $('key-root').value = store.project.key.root;
  $('key-scale').value = store.project.key.scale;
  markBars(store.project.loop.length / BAR);
  $('menu').showModal();
});
$('name').addEventListener('change', () => {
  const title = $('name').value.trim() || 'Untitled';
  if (title !== store.project.title) store.commit({ ...store.project, title });
});
$('name').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('menu').close(); });

function setKey() {
  const from = store.project.key;
  const key = { root: $('key-root').value, scale: $('key-scale').value };
  if (key.root === from.root && key.scale === from.scale) return;
  const melodic = new Set(store.project.blocks
    .filter((b) => INSTRUMENTS[getTrack(store.project, b.track).instrument].kind !== 'drums')
    .map((b) => b.pattern));
  store.commit({
    ...store.project, key,
    patterns: store.project.patterns.map((p) => (melodic.has(p.id)
      ? { ...p, notes: p.notes.map((n) => ({ ...n, pitch: clamp(changeKey(n.pitch, from, key), 0, 127) })) }
      : p)),
  });
}
$('key-root').addEventListener('change', setKey);
$('key-scale').addEventListener('change', setKey);

function startWith(project, message) {
  store.commit(checkProject(project, INSTRUMENTS));
  $('menu').close();
  if (message) toast(message);
}
$('new-demo').addEventListener('click', () => startWith(demoProject(), 'Starter loop loaded. Undo brings yours back.'));
$('new-empty').addEventListener('click', () => {
  const { project } = store;
  store.commit({ ...project, patterns: project.patterns.map((p) => ({ ...p, notes: [] })) });
  $('menu').close();
  toast('All notes cleared. Undo brings them back.');
});

/* ---------- export ---------- */

let repeats = 4;
const markRepeats = segments($('repeats'), [1, 2, 4, 8], (n) => { repeats = n; describeExport(); });
function describeExport() {
  const { loop, bpm } = store.project;
  const seconds = Math.round(loop.length * secondsPerTick(bpm) * repeats);
  markRepeats(repeats);
  $('export-note').textContent = `About ${seconds} seconds. The file starts and ends exactly on the loop, so it repeats without a gap. Master volume does not change it.`;
}
$('export-open').addEventListener('click', () => {
  describeExport();
  $('exporter').showModal();
});
$('export-go').addEventListener('click', async () => {
  const button = $('export-go');
  const { project } = store;
  if (!project.tracks.some((t) => !t.mute && getNotes(project, t.id).length)) {
    toast('There is nothing to hear yet. Add some notes first.');
    return;
  }
  button.disabled = true;
  button.textContent = 'Exporting…';
  try {
    const audio = await renderLoop(project, 44100);
    download(encodeWav(audio, 44100, repeats), fileName(project.title));
    $('exporter').close();
    toast('WAV exported.');
  } catch {
    toast('The export did not finish. Close other tabs and try again.');
  } finally {
    button.disabled = false;
    button.textContent = 'Export WAV';
  }
});

/* ---------- home ---------- */

function openStudio(trackId = 'drums') {
  $('home').classList.remove('active');
  $('studio').classList.add('active');
  openTrack(trackId, 0);
  sync();
}
$('home-play').addEventListener('click', () => { play(); openStudio(); });
$('home-demo').addEventListener('click', () => {
  startWith(demoProject());
  play();
  openStudio();
});
$('home-empty').addEventListener('click', () => {
  engine.unlock();
  startWith(emptyProject());
  openStudio();
  toast('Tap squares to place drum hits, then press play.');
});
if (saved) {
  $('home-text').textContent = `“${saved.title}” is where you left it.`;
  $('home-demo').hidden = false;
}
const showRing = () => drawRing($('ring'), store.project);
new ResizeObserver(showRing).observe($('ring'));

autosave(store, (ok) => { if (!ok) toast('This browser is not saving your work. Export it before you leave.'); });
document.fonts.ready.then(() => editor.draw());
document.documentElement.dataset.ready = 'true';
