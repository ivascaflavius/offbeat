// "Long Way Up": an original uplifting trance track that ships as a sample song.
// E minor, 138 BPM, 176 bars, about 5 minutes. It uses only what the app itself offers.
import { BAR, STEP } from '../js/state/project.js';
import { DRUM, MOVE, bars, buildSong, every, note } from './song-kit.js';

/* The harmony: Em C G D, then Am C D Bm. */
const CHORDS = [
  [52, 59, 64, 67], [52, 55, 60, 67], [50, 55, 62, 67], [50, 57, 62, 66],
  [52, 57, 60, 64], [52, 55, 60, 67], [54, 57, 62, 66], [54, 59, 62, 66],
];
const ROOTS = [28, 36, 31, 38, 33, 36, 38, 35];

/* ---------- drums ---------- */

const { KICK, CLAP, SNARE, HAT, OPEN, SHAKER, RIDE, CRASH } = DRUM;
const FOUR = [0, 4, 8, 12];
const OFFS = [2, 6, 10, 14];

const kicks = (bar) => every(bar, FOUR, KICK, 1);
const hats = (bar) => every(bar, [0, 1, 3, 4, 5, 7, 8, 9, 11, 12, 13, 15], HAT, 0.45);
const full = (bar) => [
  ...kicks(bar), ...every(bar, [4, 12], CLAP, 0.9), ...every(bar, OFFS, OPEN, 0.9), ...hats(bar),
];
const fill = (bar) => [
  ...full(bar).filter((n) => n.start < bar * BAR + 12 * STEP),
  ...[12, 13, 14, 14.5, 15, 15.5].map((s, i) => note(bar, s, 0.5, SNARE, 0.45 + i * 0.1)),
];
const drop = (bar) => [...full(bar), ...every(bar, OFFS, RIDE, 0.7), ...every(bar, [1, 5, 9, 13], SHAKER, 0.6)];

const DRUMS = {
  kick: bars(4).flatMap(kicks),
  light: bars(4).flatMap((b) => [...kicks(b), ...every(b, OFFS, OPEN, 0.7), ...(b === 3 ? every(b, [13, 15], SHAKER, 0.6) : [])]),
  full: [note(0, 0, 1, CRASH, 0.8), ...bars(7).flatMap(full), ...fill(7)],
  drop: [note(0, 0, 1, CRASH, 1), ...bars(7).flatMap(drop), ...fill(7)],
};

/* ---------- melodic parts, all eight bars ---------- */

const BASS = {
  offbeat: ROOTS.flatMap((root, bar) => OFFS.map((s) => note(bar, s, 1.6, root, 0.9))),
  // Three notes between the kicks: the rolling bass of the drop.
  rolling: ROOTS.flatMap((root, bar) => FOUR.flatMap((beat) =>
    [[1, 0.65], [2, 1], [3, 0.8]].map(([s, v]) => note(bar, beat + s, 0.85, root, v)))),
};

const PAD = CHORDS.flatMap((chord, bar) => chord.map((p) => note(bar, 0, 16, p, 0.8)));

const PLUCK = CHORDS.flatMap((chord, bar) => {
  const [a, b, c, d] = chord.map((p) => p + 12);
  const line = [d, b, c, d, b, c, d, c, d + 12 > 84 ? d : d + 12, b, c, d, b, c, a + 12, c];
  return line.map((p, i) => note(bar, i, 0.9, p, [0, 3, 6, 8, 11, 14].includes(i) ? 0.95 : 0.55));
});

const STABS = CHORDS.flatMap((chord, bar) =>
  [[0, 2.6], [3, 2.6], [6, 1.7], [8, 2.6], [11, 2.6], [14, 1.7]].flatMap(([s, length]) =>
    chord.slice(1).map((p) => note(bar, s, length, p + (p < 60 ? 12 : 0), s === 0 ? 0.9 : 0.72))));

const MELODY = [
  [[0, 6, 76], [6, 2, 78], [8, 4, 79], [12, 4, 78]],
  [[0, 6, 76], [6, 2, 74], [8, 8, 72]],
  [[0, 6, 74], [6, 2, 76], [8, 4, 79], [12, 4, 83]],
  [[0, 6, 81], [6, 2, 79], [8, 8, 78]],
  [[0, 6, 76], [6, 2, 78], [8, 4, 79], [12, 4, 81]],
  [[0, 6, 79], [6, 2, 76], [8, 8, 79]],
  [[0, 6, 78], [6, 2, 79], [8, 4, 81], [12, 4, 78]],
  [[0, 6, 83], [6, 2, 81], [8, 4, 78], [12, 4, 74]],
];
const LEAD = MELODY.flatMap((bar, i) => bar.map(([s, length, p]) => note(i, s, length * 0.96, p, 0.85)));

/* ---------- transitions ---------- */

const { RISER, ROLL, REVERSE, IMPACT, FALL } = MOVE;
const RISE = [note(0, 0, 8 * 16, RISER, 0.9), note(7, 0, 16, REVERSE, 0.8)];
const RISE_ROLL = [...RISE, note(4, 0, 4 * 16, ROLL, 0.75)];
const LAND = [note(0, 0, 16, IMPACT, 0.9), note(0, 0, 4 * 16, FALL, 0.8)];

/* ---------- the arrangement: [pattern, first bar, bars] ---------- */

const TRACKS = [
  {
    id: 'drums', name: 'Drums', instrument: 'trance-kit', volume: 0.85, parts: DRUMS,
    note: 'Starts with only the kick, for DJs. A new layer joins every eight bars until the drop.',
    places: [['kick', 0, 8], ['light', 8, 16], ['full', 24, 40], ['kick', 104, 7],
      ['drop', 112, 32], ['full', 144, 16], ['light', 160, 8], ['kick', 168, 8]],
  },
  {
    id: 'bass', name: 'Bass', instrument: 'offbeat-bass', volume: 0.8, parts: BASS,
    note: 'Offbeat in the groove. In the drop it plays three notes between kicks, which is why the drop feels faster.',
    places: [['offbeat', 16, 32], ['rolling', 48, 16], ['rolling', 112, 40], ['offbeat', 152, 16]],
  },
  {
    id: 'pluck', name: 'Pluck', instrument: 'pluck', volume: 0.62, parts: { main: PLUCK },
    note: 'One pattern for the whole song. Its filter curve does the work: it opens, closes and opens again.',
    places: [['main', 16, 48], ['main', 80, 64], ['main', 144, 24]],
  },
  {
    id: 'pad', name: 'Pad', instrument: 'pad', volume: 0.72, parts: { main: PAD },
    note: 'Holds the chords and pumps under the kick. In the breakdown there is no kick, so it stands still.',
    places: [['main', 40, 104], ['main', 144, 16]],
  },
  {
    id: 'stabs', name: 'Chords', instrument: 'supersaw', volume: 0.58, params: { reverb: 0.3, echo: 0.1, pump: 0.8, detune: 0.6 },
    parts: { main: STABS }, note: 'Only plays in the drop. Saving a layer for later is what makes a drop feel big.',
    places: [['main', 112, 32]],
  },
  {
    id: 'lead', name: 'Lead', instrument: 'supersaw', volume: 0.68, params: { reverb: 0.4, echo: 0.3 }, parts: { main: LEAD },
    note: 'You hear the tune dark and far away first. By the drop you already know it.',
    places: [['main', 72, 32], ['main', 104, 7], ['main', 112, 32]],
  },
  {
    id: 'moves', name: 'Transitions', instrument: 'transitions', volume: 0.72, parts: { rise: RISE, riseroll: RISE_ROLL, land: LAND },
    note: 'A riser before each change and an impact on it, so nothing starts by surprise.',
    places: [['rise', 24, 8], ['land', 32, 8], ['rise', 56, 8], ['land', 64, 8], ['riseroll', 104, 8],
      ['land', 112, 8], ['rise', 136, 8], ['land', 144, 8]],
  },
];

const CURVES = [
  ['pluck', 'filter', [[16, 0.12], [40, 0.5], [64, 0.5], [80, 0.15], [112, 0.6], [144, 0.55], [168, 0.1]]],
  ['pad', 'filter', [[40, 0.2], [62, 0.45], [64, 0.35], [96, 0.6], [112, 0.6], [144, 0.5], [160, 0.15]]],
  ['lead', 'filter', [[72, 0.08], [88, 0.3], [111, 0.62], [112, 0.55]]],
  ['lead', 'reverb', [[72, 0.6], [111, 0.6], [112, 0.34]]],
  ['drums', 'filter', [[104, 0.5], [111, 0.12], [112, 0.5]]],
  ['drums', 'volume', [[168, 1], [175, 0.6]]],
];

const SECTIONS = [['Intro', 0], ['Groove', 32], ['Breakdown', 64], ['Build', 96], ['Drop', 112], ['Outro', 144]];

export const longWayUp = () => buildSong({
  title: 'Long Way Up', bpm: 138, key: { root: 'E', scale: 'minor' }, loop: [112, 16],
  tracks: TRACKS, curves: CURVES, sections: SECTIONS,
});
