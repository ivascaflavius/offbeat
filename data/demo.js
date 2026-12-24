// The loop that plays on the first visit: original, A minor, 136 BPM, chords Am F C G.
import { BAR, STEP } from '../js/state/project.js';
import { INSTRUMENTS } from './instruments.js';

const TRACKS = [
  ['drums', 'Drums', 'trance-kit', 0.85],
  ['bass', 'Bass', 'offbeat-bass', 0.8],
  ['pluck', 'Pluck', 'pluck', 0.7],
  ['pad', 'Pad', 'pad', 0.75],
  ['lead', 'Lead', 'supersaw', 0.7],
];

const note = (bar, step, length, pitch, velocity) => ({
  pitch, start: bar * BAR + step * STEP, length: Math.round(length * STEP), velocity,
});

function drums() {
  const out = [note(0, 0, 1, 49, 0.8)];
  for (let bar = 0; bar < 4; bar++) {
    for (let step = 0; step < 16; step++) {
      if (step % 4 === 0) out.push(note(bar, step, 1, 36, 1));
      if (step % 8 === 4) out.push(note(bar, step, 1, 39, 0.9));
      if (step % 4 === 2) out.push(note(bar, step, 1, 46, 0.9));
      else out.push(note(bar, step, 1, 42, step % 4 === 0 ? 0.6 : 0.45));
    }
  }
  return out;
}

const bass = () => [33, 29, 36, 31].flatMap((root, bar) =>
  [2, 6, 10, 14].map((step) => note(bar, step, 1.6, root, 0.9)));

const CHORDS = [[57, 60, 64], [57, 60, 65], [55, 60, 64], [55, 59, 62]];
const pad = () => CHORDS.flatMap((chord, bar) => chord.map((p) => note(bar, 0, 16, p, 0.8)));

const pluck = () => CHORDS.flatMap((chord, bar) => {
  const [low, mid, high] = chord.map((p) => p + 12);
  const steps = [low, mid, high, mid, low + 12, high, mid, high];
  return Array.from({ length: 16 }, (_, i) =>
    note(bar, i, 0.9, steps[i % 8], i % 4 === 0 ? 0.9 : i % 2 ? 0.55 : 0.72));
});

const lead = () => [
  [[0, 3, 76], [3, 3, 72], [6, 2, 74], [8, 6, 76], [14, 2, 79]],
  [[0, 3, 77], [3, 3, 76], [6, 2, 72], [8, 6, 69], [14, 2, 72]],
  [[0, 3, 76], [3, 3, 74], [6, 2, 72], [8, 6, 79], [14, 2, 76]],
  [[0, 3, 74], [3, 3, 71], [6, 2, 74], [8, 4, 76], [12, 4, 74]],
].flatMap((bar, i) => bar.map(([step, length, pitch]) => note(i, step, length * 0.95, pitch, 0.85)));

function build(title, notes) {
  const length = 4 * BAR;
  return {
    format: 'offbeat', version: 1, title, bpm: 136, swing: 0,
    key: { root: 'A', scale: 'minor' },
    loop: { start: 0, length, on: true },
    tracks: TRACKS.map(([id, name, instrument, volume]) => ({
      id, name, instrument, params: { ...INSTRUMENTS[instrument].params },
      volume, pan: 0, mute: false, solo: false, note: '', frozen: false,
    })),
    patterns: TRACKS.map(([id]) => ({ id: `${id}-1`, track: id, length, notes: notes[id] ?? [] })),
    blocks: TRACKS.map(([id]) => ({ id: `${id}-b`, track: id, pattern: `${id}-1`, start: 0, length, offset: 0 })),
    automation: [],
    sections: [],
    samples: [],
  };
}

export const demoProject = () => build('First sunrise', {
  drums: drums(), bass: bass(), pluck: pluck(), pad: pad(), lead: lead(),
});
export const emptyProject = () => build('Untitled', {});
