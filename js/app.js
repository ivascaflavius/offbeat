// Start-up, screens, and the wiring between the project, the sound and the editors.
import { INSTRUMENTS } from '../data/instruments.js';
import {
  BAR, BEAT, BPM_MAX, BPM_MIN, CURVES, clamp, getCurve, getPattern, getTrack, songEnd, trackBlocks,
  withBarRepeated, withTrack,
} from './state/project.js';
import {
  addTrack, deleteSection, duplicateSection, makeUnique, moveSection, removeTrack, withPatternBars, withSection, withoutMarker,
} from './state/arrange.js';
import { Store } from './state/store.js';
import { Autosave, loadLastSong } from './state/storage.js';
import { NOTE_NAMES, changeKey } from './music/scales.js';
import { Engine } from './audio/engine.js';
import { BeatGrid } from './editor/beat-grid.js';
import { PianoRoll } from './editor/piano-roll.js';
import { Timeline } from './editor/timeline.js';
import { CurveEditor } from './editor/curves.js';
import { drawRing } from './editor/ring.js';
import { $, make, press, segments, toast } from './ui/dom.js';
import { SoundPanel } from './ui/sound-panel.js';
import { MixerPanel } from './ui/mixer-panel.js';
import { firstSong, setUpSongs } from './ui/songs.js';
import { setUpExporter } from './ui/exporter.js';
import { createScreens } from './ui/screens.js';
import { drawLearn } from './ui/learn-screen.js';
import { Pads } from './ui/pads.js';
import { setUpIdeas } from './ui/ideas-dialog.js';
import { setUpShare, songFromLink } from './ui/share-dialog.js';
import { setUpSamples } from './ui/my-samples.js';
import { keepAwake, setUpDevice } from './ui/device.js';
import { canInstall, install, isApple, lookForUpdate, startUpdates, switchToUpdate, updateReady } from './ui/updates.js';
import { APP_VERSION } from './version.js';
import { SHORTCUTS, setUpKeyboard } from './ui/keyboard.js';
import { MoveScreen } from './ui/move-screen.js';
import { Course } from './learn/course.js';
import { Coach } from './learn/coach.js';
import { Trainer } from './learn/trainer.js';
import { explain } from './music/explain.js';

const remember = (key, value) => { try { localStorage.setItem(key, value); } catch { /* storage is off */ } };
const recall = (key) => { try { return localStorage.getItem(key); } catch { return null; } };

const first = await firstSong(loadLastSong);
const store = new Store(first.project);
const saver = new Autosave(store, (ok) => {
  if (!ok) toast('This browser is not saving your work. Save a project file before you leave.');
});
if (first.id) saver.id = first.id;
const engine = new Engine(store);

const grid = new BeatGrid($('grid'), { store, engine, playhead: $('notes-head') });
const roll = new PianoRoll($('roll'), { store, engine, playhead: $('notes-head') });
const timeline = new Timeline($('timeline'), $('heads'), { store, engine, playhead: $('timeline-head') });
const curve = new CurveEditor($('curve'), { store, engine, timeline, playhead: $('curve-head') });
const sound = new SoundPanel($('sound'), { store, engine, onTrackMenu: openTrackMenu });
const mixer = new MixerPanel($('mixer'), { store, engine });
let editor = grid;
const pads = new Pads({ store, engine, editorOf: () => editor });
let coach = null;
let tab = 'notes';

/* ---------- what is open ---------- */

const current = { trackId: null, blockId: null, patternId: null };
const warned = new Set();

/** Open a track, at one of its blocks, optionally with a moment of the pattern in view. */
function openTrack(trackId, blockId, tick) {
  const { project } = store;
  const track = getTrack(project, trackId) ?? project.tracks[0];
  const blocks = trackBlocks(project, track.id).sort((a, b) => a.start - b.start);
  const at = engine.position;
  const block = blocks.find((b) => b.id === blockId)
    ?? blocks.find((b) => at >= b.start && at < b.start + b.length) ?? blocks[0];
  const patternId = block?.pattern ?? project.patterns.find((p) => p.track === track.id).id;
  Object.assign(current, { trackId: track.id, blockId: block?.id ?? null, patternId });

  const preset = INSTRUMENTS[track.instrument];
  const isDrums = preset.kind === 'drums';
  const from = editor.scrollX;
  const before = editor.patternId;
  editor = isDrums ? grid : roll;
  $('grid').hidden = !isDrums;
  $('roll').hidden = isDrums;
  $('tool-soft').hidden = $('tool-roll').hidden = !isDrums;
  $('tool-sample').hidden = preset.kind !== 'samples';
  $('tool-idea').hidden = !isDrums && preset.kind !== 'synth';
  $('tool-select').hidden = isDrums;
  $('tool-key').hidden = $('tool-chord').hidden = preset.kind !== 'synth';
  $('panel').style.setProperty('--color', preset.color);
  editor.show(track.id, patternId, current.blockId);
  if (before !== patternId) editor.scrollX = from;
  if (tick !== undefined && editor.w) editor.showTick(tick);
  timeline.current = current;
  timeline.currentPattern = patternId;
  timeline.showTrack(track.id);
  curve.show(track.id);
  sound.show(track.id);
  editor.limit();
  editor.changed();
  syncTools();
}

function setTab(next) {
  tab = next;
  $('studio').dataset.tab = tab;
  for (const button of $('tabs').querySelectorAll('[data-tab]')) press(button, button.dataset.tab === tab);
  timeline.setOpen(tab === 'song');
  timeline.window = null;
  sync();
}
$('tabs').addEventListener('click', (e) => {
  const button = e.target.closest('[data-tab]');
  if (button) setTab(button.dataset.tab);
});

function setView(view) {
  remember('offbeat-view', view);
  $('studio').classList.toggle('simple', view === 'simple');
  document.body.dataset.view = view;
  $('more').hidden = view === 'full';
  markView(view);
  if (view === 'simple' && (tab === 'sound' || tab === 'curves')) setTab('notes');
}
const markView = segments($('views'), [['simple', 'Simple'], ['full', 'Full']], setView);
$('more').addEventListener('click', () => {
  setView('full');
  toast('Sound and Curves are open. Go back to Simple in the song menu.');
});

grid.onView = roll.onView = () => {
  timeline.window = tab === 'notes' ? { from: editor.scrollX, to: editor.scrollX + editor.visibleTicks } : null;
  timeline.draw();
};
timeline.onView = () => { if (tab === 'curves') curve.draw(); };
timeline.onTrack = (id) => openTrack(id);
timeline.onOpen = (trackId, blockId, tick) => openTrack(trackId, blockId, tab === 'notes' ? tick : undefined);
timeline.onMute = (id) => store.commit(withTrack(store.project, id, { mute: !getTrack(store.project, id).mute }));
timeline.onSelect = () => syncTools();
timeline.onSection = (section) => openSection(section);
roll.onSelect = () => { if (editor === roll) syncTools(); };
curve.onPick = () => syncTools();

// Editing a shared pattern changes every copy. Say so once, with a way out.
grid.onEdit = roll.onEdit = () => {
  if (coach?.active) return;
  const { patternId, blockId } = current;
  const uses = store.project.blocks.filter((b) => b.pattern === patternId).length;
  if (uses < 2 || warned.has(patternId)) return;
  warned.add(patternId);
  toast(`This pattern plays in ${uses} places. They all change together.`, {
    label: 'Only here',
    run: () => {
      // Take back the shared edit, then make it again on a copy.
      const edited = getPattern(store.project, patternId).notes;
      store.undo();
      const unique = makeUnique(store.project, new Set([blockId]));
      const copy = unique.blocks.find((b) => b.id === blockId).pattern;
      store.commit({ ...unique, patterns: unique.patterns.map((p) => (p.id === copy ? { ...p, notes: edited } : p)) });
      openTrack(current.trackId, blockId);
    },
  });
};

/* ---------- keeping the controls in step with the project ---------- */

function syncTools() {
  const { project } = store;
  const pattern = getPattern(project, current.patternId);
  if (!pattern) return;
  const picked = editor === roll && (roll.selected.size > 0 || (roll.selecting && roll.clipboard));
  $('selection').hidden = !picked;
  $('tools').hidden = Boolean(picked);
  for (const id of ['sel-copy', 'sel-duplicate', 'sel-delete', 'velocity']) $(id).disabled = !roll.selected.size;
  $('sel-paste').disabled = !roll.clipboard;
  if (roll.selected.size) $('velocity').value = [...roll.selected][0].velocity;
  press($('tool-select'), roll.selecting);
  press($('tool-key'), roll.inKey);
  press($('tool-chord'), roll.chords);
  press($('tool-pads'), pads.open);
  press($('tool-soft'), grid.soft);
  press($('tool-roll'), grid.hits > 1);
  $('tool-roll-label').textContent = grid.hits > 1 ? `${grid.hits} hits` : '1 hit';
  $('tool-repeat').disabled = pattern.length <= BAR;
  $('pattern-bars').value = pattern.length / BAR;

  $('block-tools').hidden = !timeline.selected.size;
  $('song-tools').hidden = timeline.selected.size > 0;
  press($('song-select'), timeline.selecting);
  $('song-paste').disabled = !timeline.clipboard;
  $('block-edit').disabled = timeline.selected.size !== 1;

  markParam(curve.param);
  const drawn = getCurve(project, current.trackId, curve.param);
  $('curve-delete').disabled = curve.picked === null || !drawn?.points.some((p) => p.tick === curve.picked);
  $('curve-clear').disabled = !drawn;
}

function sync() {
  const { project } = store;
  if (!current.trackId) return; // still on the home screen
  const block = project.blocks.find((b) => b.id === current.blockId);
  const stale = !getTrack(project, current.trackId) || !getPattern(project, current.patternId)
    || (block ? block.pattern !== current.patternId || block.track !== current.trackId : current.blockId !== null);
  if (stale) openTrack(current.trackId, current.blockId);

  $('title').textContent = project.title;
  document.title = `${project.title} - Offbeat`;
  $('undo').disabled = !store.canUndo;
  $('redo').disabled = !store.canRedo;
  if (document.activeElement !== $('bpm')) $('bpm').value = project.bpm;
  press($('loop'), project.loop.on);
  if (!engine.playing && engine.startTick >= Math.max(songEnd(project), BAR)) engine.startTick = 0;
  timeline.refresh();
  roll.refresh();
  editor.limit();
  editor.changed();
  if (tab === 'curves') curve.draw();
  pads.sync();
  sound.sync();
  mixer.sync();
  syncTools();
}
store.addEventListener('change', sync);

/* ---------- transport ---------- */

const play = () => engine.play().catch(() => toast('Your browser blocked the sound. Press play again.'));
$('play').addEventListener('click', () => (engine.playing ? engine.stop() : play()));

const dots = [...$('beats').children];
let framing = false;
function frame() {
  const beat = Math.floor((engine.position % BAR) / BEAT);
  dots.forEach((dot, i) => dot.classList.toggle('on', engine.playing && i === beat));
  const before = timeline.scrollX;
  timeline.follow();
  if (timeline.scrollX !== before) timeline.changed();
  timeline.movePlayhead();
  if (tab === 'notes') editor.movePlayhead();
  if (tab === 'curves') curve.movePlayhead();
  if (tab === 'mixer') mixer.meter();
  framing = engine.playing;
  if (framing) requestAnimationFrame(frame);
}
engine.addEventListener('state', () => {
  $('studio').classList.toggle('playing', engine.playing);
  $('play').setAttribute('aria-label', engine.playing ? 'Stop' : 'Play');
  if (!framing) {
    framing = true;
    requestAnimationFrame(frame);
  }
  if (!engine.playing) setTimeout(() => mixer.meter(), 60);
  syncAwake();
});

// On phones, leaving the page stops the music. On a computer it keeps going in the background.
document.addEventListener('visibilitychange', () => {
  if (document.hidden && matchMedia('(pointer: coarse)').matches) engine.stop();
});

let offeredFreeze = false;
engine.addEventListener('struggle', () => {
  if (offeredFreeze) return;
  // The track with the most voices to play is the one worth freezing.
  const { project } = store;
  const cost = (t) => project.patterns.filter((p) => p.track === t.id)
    .reduce((sum, p) => sum + (p.notes.reduce((a, n) => a + n.length, 0) / p.length) * INSTRUMENTS[t.instrument].saws, 0);
  const [heavy] = project.tracks
    .filter((t) => !t.frozen && !t.mute && INSTRUMENTS[t.instrument].kind === 'synth')
    .sort((a, b) => cost(b) - cost(a));
  if (!heavy) return;
  offeredFreeze = true;
  toast(`This device is falling behind. Freezing ${heavy.name} makes the song lighter to play.`, {
    label: 'Freeze it',
    run: () => {
      store.commit(withTrack(store.project, heavy.id, { frozen: true }));
      offeredFreeze = false;
    },
  });
});

$('loop').addEventListener('click', () => {
  const { loop } = store.project;
  store.commit({ ...store.project, loop: { ...loop, on: !loop.on } });
  toast(loop.on ? 'Loop off. The song plays to its end.' : `Loop on, from bar ${loop.start / BAR + 1}.`);
});
function loopRange({ start, length }) {
  store.commit({ ...store.project, loop: { start, length, on: true } });
  engine.seek(start);
}

// Master volume belongs to the device, so it is remembered here and not in the project.
const kept = recall('offbeat-master-volume');
if (kept !== null && Number(kept) >= 0 && Number(kept) <= 1) engine.volume = Number(kept);
$('master').value = engine.volume;
$('master').addEventListener('input', () => engine.setVolume(Number($('master').value)));
$('master').addEventListener('change', () => remember('offbeat-master-volume', $('master').value));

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
$('undo').addEventListener('click', () => store.undo());
$('redo').addEventListener('click', () => store.redo());

/* ---------- song tools ---------- */

$('song-in').addEventListener('click', () => timeline.zoom(1.5));
$('song-out').addEventListener('click', () => timeline.zoom(1 / 1.5));
$('song-select').addEventListener('click', () => {
  timeline.selecting = !timeline.selecting;
  if (timeline.selecting) toast('Drag a box around blocks, or tap them.');
  syncTools();
});
$('song-paste').addEventListener('click', () => { if (!timeline.paste()) toast('There is no room at the playhead.'); });
$('song-section').addEventListener('click', () => {
  const start = timeline.playheadBar;
  openSection(store.project.sections.find((s) => s.start === start) ?? { start, name: '', fresh: true });
});
$('block-edit').addEventListener('click', () => setTab('notes'));
$('block-duplicate').addEventListener('click', () => timeline.duplicate());
$('block-copy').addEventListener('click', () => {
  timeline.copy();
  timeline.selecting = false;
  timeline.select([]);
  timeline.draw();
  toast('Copied. Tap the bar numbers to move the playhead, then paste.');
});
$('block-loop').addEventListener('click', () => loopRange(timeline.selectedRange));
$('block-split').addEventListener('click', () => { if (!timeline.split()) toast('This block is too short to split.'); });
$('block-unique').addEventListener('click', () => {
  toast(timeline.unique() ? 'These blocks have their own notes now.' : 'No other block uses these notes, so they are already unique.');
});
$('block-delete').addEventListener('click', () => timeline.remove());
$('block-done').addEventListener('click', () => {
  timeline.selecting = false;
  timeline.select([]);
  timeline.draw();
});

/* ---------- sections ---------- */

let section = null; // { start, name, fresh? }
function openSection(next) {
  section = { ...next };
  $('section-title').textContent = `Section at bar ${section.start / BAR + 1}`;
  $('section-name').value = section.name;
  $('section-actions').hidden = Boolean(section.fresh);
  $('section').showModal();
}
function nameSection(name) {
  if (!name || name === section.name) return;
  section.name = name;
  store.commit(withSection(store.project, section.start, name), { mergeKey: `section-${section.start}` });
}
$('section-name').addEventListener('change', () => nameSection($('section-name').value.trim()));
$('section-name').addEventListener('keydown', (e) => { if (e.key === 'Enter') { $('section-name').blur(); $('section').close(); } });
$('section-names').append(...['Intro', 'Groove', 'Breakdown', 'Build', 'Drop', 'Outro'].map((name) => make('button', {
  textContent: name,
  onclick: () => {
    nameSection(name);
    $('section').close();
  },
})));
const onSection = (id, run) => $(id).addEventListener('click', () => {
  $('section').close();
  const next = run(store.project, section.start);
  if (next) store.commit(next);
  else toast('That would leave the song empty or longer than 256 bars.');
});
onSection('section-duplicate', duplicateSection);
onSection('section-delete', deleteSection);
onSection('section-unmark', withoutMarker);
for (const [id, by] of [['section-earlier', -1], ['section-later', 1]]) {
  $(id).addEventListener('click', () => {
    $('section').close();
    const next = moveSection(store.project, section.start, by);
    if (next) store.commit(next);
    else toast(by < 0 ? 'This is already the first section.' : 'This is already the last section.');
  });
}
$('section-loop').addEventListener('click', () => {
  $('section').close();
  const { sections } = store.project;
  const after = sections.find((s) => s.start > section.start)?.start ?? Math.max(songEnd(store.project), section.start + BAR);
  loopRange({ start: section.start, length: after - section.start });
});

/* ---------- tracks ---------- */

$('song-track').addEventListener('click', () => $('track-add').showModal());
$('track-kinds').append(...Object.entries(INSTRUMENTS).map(([id, preset]) => make('button', {
  onclick: () => {
    $('track-add').close();
    if (id === 'samples' && !store.project.samples.length) {
      $('sample-file').click();
      return;
    }
    const added = addTrack(store.project, id);
    if (!added) {
      toast('A song can have up to 16 tracks.');
      return;
    }
    store.commit(added.project);
    openTrack(added.id);
  },
}, make('b', { textContent: preset.name }), make('small', { textContent: preset.about }))));

function openTrackMenu(id) {
  $('track-name').value = getTrack(store.project, id).name;
  $('track-delete').disabled = store.project.tracks.length < 2;
  const { instrument } = getTrack(store.project, id);
  // Drums can become other drums, and synths other synths; their notes would make no sense elsewhere.
  const same = Object.entries(INSTRUMENTS).filter(([, i]) => i.kind === INSTRUMENTS[instrument].kind);
  $('track-instrument').replaceChildren(...same.map(([key, i]) => new Option(i.name, key, false, key === instrument)));
  $('track-instrument').disabled = same.length < 2;
  $('track-edit').showModal();
}
$('track-name').addEventListener('change', () => {
  const name = $('track-name').value.trim();
  if (name) store.commit(withTrack(store.project, current.trackId, { name }));
});
$('track-name').addEventListener('keydown', (e) => { if (e.key === 'Enter') { $('track-name').blur(); $('track-edit').close(); } });
$('track-instrument').addEventListener('change', () => {
  const instrument = $('track-instrument').value;
  const track = getTrack(store.project, current.trackId);
  const before = INSTRUMENTS[track.instrument];
  const { name, params } = INSTRUMENTS[instrument];
  // A track still called after its instrument takes the new name.
  store.commit(withTrack(store.project, track.id, {
    instrument, params: { ...params }, frozen: false, name: track.name === before.name ? name : track.name,
  }));
  $('track-name').value = getTrack(store.project, track.id).name;
  openTrack(track.id, current.blockId);
});
$('track-delete').addEventListener('click', () => {
  $('track-edit').close();
  const { name } = getTrack(store.project, current.trackId);
  store.commit(removeTrack(store.project, current.trackId));
  toast(`${name} deleted.`, { label: 'Undo', run: () => store.undo() });
});

/* ---------- note tools ---------- */

$('zoom-in').addEventListener('click', () => editor.zoom(1.4));
$('zoom-out').addEventListener('click', () => editor.zoom(1 / 1.4));
$('tool-soft').addEventListener('click', () => { grid.soft = !grid.soft; syncTools(); });
$('tool-roll').addEventListener('click', () => {
  grid.hits = (grid.hits % 4) + 1;
  syncTools();
  if (grid.hits === 2) toast('Each tap now puts quick hits inside one step. Tap again for more.');
});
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
$('tool-chord').addEventListener('click', () => {
  roll.chords = !roll.chords;
  syncTools();
  if (roll.chords) toast('One tap adds a chord that fits the key, for a whole bar.');
});
$('tool-pads').addEventListener('click', () => {
  pads.toggle();
  syncTools();
  if (pads.open) toast('Press play, then tap the pads. What you play is written into the pattern.');
});
$('tool-repeat').addEventListener('click', () => {
  const bar = editor.currentBar;
  roll.select([]);
  store.commit(withBarRepeated(store.project, current.patternId, bar));
  toast(`Bar ${bar + 1} now repeats through the pattern.`);
});
$('pattern-bars').addEventListener('change', () => {
  const bars = Number($('pattern-bars').value);
  const shorter = bars * BAR < getPattern(store.project, current.patternId).length;
  store.commit(withPatternBars(store.project, current.patternId, bars));
  toast(shorter ? 'The bars after that were removed. Undo brings them back.' : 'The notes repeat to fill the new bars.');
});

$('sel-copy').addEventListener('click', () => { roll.copy(); syncTools(); toast('Copied. Go to a bar, then paste.'); });
$('sel-paste').addEventListener('click', () => { if (!roll.paste()) toast('Those notes do not fit here.'); });
$('sel-duplicate').addEventListener('click', () => { if (!roll.duplicate()) toast('There is no room after these notes.'); });
$('sel-arp').addEventListener('click', () => roll.arpeggiate());
$('sel-delete').addEventListener('click', () => roll.remove());
$('sel-done').addEventListener('click', () => {
  roll.selecting = false;
  roll.select([]);
  roll.draw();
});
$('velocity').addEventListener('input', () => roll.setVelocity(Number($('velocity').value)));

/* ---------- curves ---------- */

const PARAM_NAMES = { filter: 'Filter', volume: 'Volume', reverb: 'Reverb', echo: 'Echo' };
const markParam = segments($('curve-params'), CURVES.map((p) => [p, PARAM_NAMES[p]]), (param) => {
  curve.show(current.trackId, param);
  syncTools();
});
$('curve-delete').addEventListener('click', () => curve.removePicked());
$('curve-clear').addEventListener('click', () => curve.clear());

/* ---------- menu ---------- */

$('key-root').append(...NOTE_NAMES.map((n) => new Option(n, n)));
$('menu-open').addEventListener('click', () => {
  $('name').value = store.project.title;
  $('key-root').value = store.project.key.root;
  $('key-scale').value = store.project.key.scale;
  $('swing').value = store.project.swing;
  $('swing-value').textContent = `${Math.round(store.project.swing * 100)}%`;
  $('menu').showModal();
});
$('name').addEventListener('change', () => {
  const title = $('name').value.trim() || 'Untitled';
  if (title !== store.project.title) store.commit({ ...store.project, title });
});
$('name').addEventListener('keydown', (e) => { if (e.key === 'Enter') { $('name').blur(); $('menu').close(); } });

function setKey() {
  const { project } = store;
  const from = project.key;
  const key = { root: $('key-root').value, scale: $('key-scale').value };
  if (key.root === from.root && key.scale === from.scale) return;
  const synths = new Set(project.tracks.filter((t) => INSTRUMENTS[t.instrument].kind === 'synth').map((t) => t.id));
  store.commit({
    ...project, key,
    patterns: project.patterns.map((p) => (synths.has(p.track)
      ? { ...p, notes: p.notes.map((n) => ({ ...n, pitch: clamp(changeKey(n.pitch, from, key), 0, 127) })) }
      : p)),
  });
}
$('swing').addEventListener('input', () => {
  const swing = Number($('swing').value);
  $('swing-value').textContent = `${Math.round(swing * 100)}%`;
  engine.hear({ ...store.project, swing });
});
$('swing').addEventListener('change', () => store.commit({ ...store.project, swing: Number($('swing').value) }));
$('menu-keys').addEventListener('click', () => {
  $('menu').close();
  $('keys').showModal();
});
$('keys-list').append(...SHORTCUTS.flatMap(([keys, what]) => [
  make('dt', { textContent: /Mac|iP/.test(navigator.platform) ? keys.replaceAll('Ctrl', '⌘') : keys }), make('dd', { textContent: what })]));
$('key-root').addEventListener('change', setKey);
$('key-scale').addEventListener('change', setKey);

/* ---------- songs, export and home ---------- */

const screens = createScreens({
  onShow: () => syncAwake(),
  onBack(screen) {
    if (screen === 'move') screens.show('studio');
    else if (screen === 'studio' && coach.active) coach.leave();
    else if (screen === 'rhythm') {
      trainer.stop();
      openLearn();
    } else goHome();
  },
});

/** The screen stays lit while music plays, and in a lesson or the rhythm trainer. */
function syncAwake() {
  keepAwake(engine.playing || Boolean(coach?.active) || screens.current === 'rhythm');
}

function goHome() {
  engine.stop();
  lookForUpdate();
  pads.close();
  screens.show('home');
  $('home-text').textContent = `“${store.project.title}” is where you left it.`;
  drawRing($('ring'), store.project);
}

function openStudio() {
  screens.show('studio');
  const { tracks, blocks } = store.project;
  const isSong = blocks.length > tracks.length * 1.5;
  openTrack(tracks[0].id, undefined, 0);
  setTab(isSong ? 'song' : 'notes');
  timeline.reset();
}
const songs = setUpSongs({
  store, saver,
  onOpen() {
    warned.clear();
    engine.unlock();
    openStudio();
  },
});
setUpExporter({ store, engine, onExport: (name) => coach.event(name), onGuide: openGuide });

const moveScreen = new MoveScreen();
function openGuide() {
  engine.stop();
  moveScreen.show(store.project);
  screens.show('move');
  coach.event('guide');
}
$('menu-move').addEventListener('click', () => {
  $('menu').close();
  openGuide();
});
$('move-back').addEventListener('click', () => screens.show('studio'));
$('move-export').addEventListener('click', () => {
  $('export-open').click();
  $('export-what').querySelector('[data-value=pack]').click();
});

/* ---------- learning ---------- */

const trainer = new Trainer({ engine });
const course = new Course();
await course.load();
coach = new Coach({
  store, saver, course,
  studio: {
    engine, grid, roll, curve, sound,
    get editor() { return editor; },
    trackOf: (id) => getTrack(store.project, id),
    openTrack: (id, block) => openTrack(id, block),
    setTab,
    refresh: sync,
    openGuide,
    explain: (text) => showWhy([{ text }, ...explain(store.project)]),
    enterLesson() {
      pads.close();
      $('studio').classList.add('lesson');
      $('studio').classList.remove('simple');
      screens.show('studio');
      timeline.reset();
    },
    leaveLesson() {
      $('studio').classList.remove('lesson');
      $('studio').classList.toggle('simple', document.body.dataset.view === 'simple');
    },
  },
  onLeave() {
    current.trackId = null; // the song from before is open again
    openLearn();
  },
});

function openLearn() {
  screens.show('learn');
  drawLearn(course, (index) => {
    engine.unlock();
    coach.open(index).catch(() => toast('That lesson did not open. Reload the page and try again.'));
  });
}
$('home-learn').addEventListener('click', openLearn);
$('learn-back').addEventListener('click', goHome);
$('learn-rhythm').addEventListener('click', () => {
  screens.show('rhythm');
  trainer.show();
});
$('rhythm-back').addEventListener('click', () => {
  trainer.stop();
  openLearn();
});
$('learn-open').addEventListener('click', async () => {
  await saver.open(course.project);
  await saver.save();
  openStudio();
  toast('This is a copy, so change anything. The lessons keep their own.');
});

function showWhy(points) {
  $('why-text').replaceChildren(...points.map(({ about, text }) => (about
    ? make('p', {}, make('b', { textContent: about }), text) : make('p', { textContent: text }))));
  $('why').showModal();
}
$('menu-why').addEventListener('click', () => {
  $('menu').close();
  const { loop } = store.project;
  const points = loop.on ? explain(store.project, loop.start, loop.start + loop.length) : explain(store.project);
  showWhy(points.length ? points : [{ text: 'There is nothing to explain yet. Add a few drum hits first.' }]);
});
$('menu-home').addEventListener('click', () => {
  $('menu').close();
  goHome();
});
setUpIdeas({ store, engine, editorOf: () => editor });
setUpShare({ store, songs });
setUpSamples({
  store, engine,
  openTrack(id) {
    if (screens.current !== 'studio') openStudio();
    openTrack(id);
    setTab('notes');
  },
  isBusy: () => Boolean(coach?.active),
});
setUpKeyboard({
  isOpen: () => screens.current === 'studio',
  act(action) {
    const on = (id) => ($(id).disabled || !$(id).offsetParent ? false : $(id).click());
    const blocks = tab === 'song';
    if (action === 'play') return $('play').click();
    if (action === 'undo' || action === 'redo') return on(action === 'undo' && coach.active ? 'coach-undo' : action);
    if (action.startsWith('tab-')) {
      const button = $('tabs').querySelectorAll('[data-tab]')[Number(action.at(-1)) - 1];
      return button.offsetParent ? button.click() : false;
    }
    if (action.startsWith('zoom')) return tab === 'notes' ? on(action) : on(action.replace('zoom', 'song'));
    if (action === 'paste' && !blocks) return editor === roll && roll.clipboard ? void roll.paste() : false;
    if (action === 'paste') return on('song-paste');
    return on(`${blocks ? 'block' : 'sel'}-${action}`);
  },
});
$('menu-songs').addEventListener('click', () => { $('menu').close(); songs.show(); });
$('menu-save').addEventListener('click', () => {
  $('menu').close();
  songs.saveFile();
});

/* ---------- the app itself ---------- */

$('about-version').textContent = APP_VERSION;
$('home-about').addEventListener('click', () => $('about').showModal());
$('home-install').addEventListener('click', () => (isApple() ? $('install').showModal() : install()));
$('home-update').addEventListener('click', async () => {
  await saver.flush();
  if (!await switchToUpdate()) toast('Offbeat is open in another tab. Close that one first.');
});
setUpDevice();
startUpdates(() => {
  $('home-update').hidden = !updateReady();
  $('home-install').hidden = !canInstall();
});

$('home-play').addEventListener('click', () => { play(); openStudio(); });
$('home-songs').addEventListener('click', () => songs.show());
$('home-new').addEventListener('click', async () => {
  engine.unlock();
  await songs.startEmpty();
  toast('Tap squares to place drum hits, then press play.');
});
if (first.saved) $('home-text').textContent = `“${store.project.title}” is where you left it.`;
new ResizeObserver(() => drawRing($('ring'), store.project)).observe($('ring'));

const linked = await songFromLink();
if (linked) {
  try {
    await songs.open(linked);
    await saver.save();
    toast(`“${store.project.title}” is your own copy now. Change anything.`);
  } catch (error) { toast(error.message); }
}

setView(recall('offbeat-view') === 'full' ? 'full' : 'simple');
document.fonts.ready.then(() => { if (current.trackId) sync(); });
document.documentElement.dataset.ready = 'true';
