// "Give me an idea": variations of a pattern, or a first version of an empty one. The same seed
// always gives the same idea, and everything stays in the song's key.
import { INSTRUMENTS } from '../../data/instruments.js';
import { BAR, BEAT, STEP, tidyNotes } from '../state/project.js';
import { notesInBar } from './chords.js';
import { NOTE_NAMES, isInKey } from './scales.js';
import { mulberry32 } from './random.js';

const [KICK, SNARE, CLAP, HAT, OPEN, SHAKER, RIDE] = [36, 38, 39, 42, 46, 70, 51];
const pick = (rnd, list) => list[Math.floor(rnd() * list.length)];
const hit = (pitch, start, velocity) => ({ pitch, start, length: STEP, velocity });

/** Move a pitch along the scale by whole steps of it. */
function along(pitch, steps, key) {
  let p = pitch;
  for (let left = Math.abs(steps); left;) {
    p += Math.sign(steps);
    if (isInKey(p, key)) left--;
  }
  return p;
}

/* ---------- drums ---------- */

const GROOVES = [
  { kick: [0, 4, 8, 12], clap: [4, 12], open: [2, 6, 10, 14], hat: [0, 1, 3, 4, 5, 7, 8, 9, 11, 12, 13, 15] },
  { kick: [0, 4, 8, 12], clap: [4, 12], open: [2, 6, 10, 14], hat: [3, 7, 11, 15] },
  { kick: [0, 6, 10], clap: [4, 12], open: [14], hat: [0, 2, 4, 6, 8, 10, 12] },
  { kick: [0, 7, 10], clap: [4, 12], open: [], hat: [0, 2, 3, 4, 6, 8, 10, 11, 12, 14] },
];

function newBeat(rnd, bars) {
  const g = pick(rnd, GROOVES);
  return Array.from({ length: bars }, (_, bar) => [
    ...g.kick.map((s) => hit(KICK, bar * BAR + s * STEP, 1)), ...g.clap.map((s) => hit(CLAP, bar * BAR + s * STEP, 0.9)),
    ...g.open.map((s) => hit(OPEN, bar * BAR + s * STEP, 0.85)), ...g.hat.map((s) => hit(HAT, bar * BAR + s * STEP, s % 4 ? 0.45 : 0.6)),
  ]).flat();
}

function varyBeat(rnd, notes, length) {
  const bars = length / BAR;
  const out = notes.map((n) => ({ ...n }));
  const free = (pitch, start) => !out.some((n) => n.pitch === pitch && n.start === start);
  // A layer that isn't there yet, played softly over the whole pattern.
  const [pitch, steps] = pick(rnd, [[SHAKER, [0, 2, 4, 6, 8, 10, 12, 14]], [SHAKER, [2, 3, 6, 7, 10, 11, 14, 15]], [RIDE, [2, 6, 10, 14]], [HAT, [1, 3, 5, 7, 9, 11, 13, 15]]]);
  for (let bar = 0; bar < bars; bar++) for (const s of steps) if (free(pitch, bar * BAR + s * STEP)) out.push(hit(pitch, bar * BAR + s * STEP, 0.4 + rnd() * 0.15));
  // An extra kick just before a bar line, in every second bar.
  if (rnd() < 0.5) for (let bar = 1; bar < bars; bar += 2) if (free(KICK, (bar + 1) * BAR - 2 * STEP)) out.push(hit(KICK, (bar + 1) * BAR - 2 * STEP, 0.85));
  // A fill at the very end.
  const fill = pick(rnd, [[12, 13, 14, 15], [10, 12, 14, 15], [8, 11, 14], [13, 14, 15]]);
  const drum = pick(rnd, [SNARE, SNARE, CLAP]);
  fill.forEach((s, i) => { if (free(drum, length - BAR + s * STEP)) out.push(hit(drum, length - BAR + s * STEP, 0.5 + (0.4 * i) / fill.length)); });
  return out;
}

/* ---------- melodic parts ---------- */

/** The pitch classes that sound best in each bar: the chord another track plays, or the key's own. */
function harmony(project, trackId, bars, from, order = [0, 1, 2, 3]) {
  const { key } = project;
  const root = NOTE_NAMES.indexOf(key.root);
  const home = key.scale === 'minor' ? [[0, 3, 7], [8, 0, 3], [3, 7, 10], [10, 2, 5]] : [[0, 4, 7], [7, 11, 2], [9, 0, 4], [5, 9, 0]];
  return Array.from({ length: bars }, (_, bar) => {
    for (const t of project.tracks) {
      if (t.id === trackId || INSTRUMENTS[t.instrument].kind !== 'synth') continue;
      const held = notesInBar(project, t.id, from + bar).filter((n) => n.length >= BEAT * 2);
      const classes = [...new Set(held.map((n) => n.pitch % 12))];
      if (classes.length >= 3) return classes;
    }
    return home[order[bar % 4]].map((c) => (c + root) % 12);
  });
}

/** The nearest pitch to `near` that belongs to one of these classes. */
const nearest = (classes, near) => {
  for (let d = 0; d < 12; d++) for (const p of [near + d, near - d]) if (classes.includes(p % 12)) return p;
  return near;
};

const RHYTHMS = {
  bass: [[2, 6, 10, 14], [1, 2, 3, 5, 6, 7, 9, 10, 11, 13, 14, 15], [0, 3, 6, 10, 13], [2, 3, 6, 10, 11, 14]],
  tune: [[0, 3, 6, 8, 14], [0, 6, 8, 12], [0, 4, 6, 10, 12], [0, 3, 6, 9, 12], [2, 4, 6, 10]],
  run: [[0, 2, 3, 5, 6, 8, 10, 11, 13, 14], [0, 3, 6, 8, 11, 14], [0, 1, 2, 4, 5, 6, 8, 9, 10, 12, 13, 14]],
};

function newPart(rnd, project, track, bars, from) {
  const preset = INSTRUMENTS[track.instrument];
  const order = pick(rnd, [[0, 1, 2, 3], [0, 2, 1, 3], [1, 3, 0, 0], [0, 3, 1, 2]]);
  const chords = harmony(project, track.id, bars, from, order);
  const out = [];
  if (preset.attack > 0.05) {
    // Slow sounds hold chords, in one of a few positions and rhythms.
    const centre = preset.home + pick(rnd, [0, 3, 5, 8]);
    const hold = pick(rnd, [[[0, 16]], [[0, 16]], [[0, 10], [10, 6]], [[0, 8], [8, 8]], [[0, 6], [6, 6], [12, 4]]]);
    chords.forEach((classes, bar) => {
      for (const [s, l] of hold) for (const c of classes) out.push({ pitch: nearest([c], centre), start: bar * BAR + s * STEP, length: l * STEP, velocity: 0.8 });
    });
    return out;
  }
  const bass = preset.range[0] < 30;
  const quick = track.instrument === 'pluck' || track.instrument === 'guitar' || track.instrument === 'bells';
  const rhythm = pick(rnd, bass ? RHYTHMS.bass : quick ? RHYTHMS.run : RHYTHMS.tune);
  const other = pick(rnd, bass ? [rhythm] : quick ? RHYTHMS.run : RHYTHMS.tune);
  let at = preset.home + (bass ? 0 : 4);
  chords.forEach((classes, bar) => {
    const steps = bar % 2 && rnd() < 0.6 ? other : rhythm;
    steps.forEach((s, i) => {
      const next = steps[i + 1] ?? 16;
      if (bass) at = nearest([classes[0]], preset.home);
      else if (i === 0 || rnd() < 0.55) at = nearest(classes, at + pick(rnd, [-4, -2, 2, 4, 5]));
      else at = along(at, pick(rnd, [-1, 1, 1, -2]), project.key);
      if (at > preset.home + 16) at -= 12;
      if (at < preset.home - 8) at += 12;
      out.push({ pitch: at, start: bar * BAR + s * STEP, length: Math.round(Math.min(next - s, bass ? 2 : 6) * STEP * 0.9), velocity: s % 4 ? 0.7 : 0.9 });
    });
  });
  return out;
}

function varyPart(rnd, project, track, notes, length, from) {
  const { key } = project;
  const chords = harmony(project, track.id, length / BAR, from);
  const half = length >= 2 * BAR ? length / 2 : 0;
  const held = notes.filter((n) => n.length >= BAR / 2).length > notes.length / 2;
  const kind = pick(rnd, held ? ['octave', 'rhythm'] : ['answer', 'neighbours', 'octave', 'gaps', 'rhythm']);
  const out = [];
  for (const n of notes) {
    const classes = chords[Math.floor(n.start / BAR)];
    const late = n.start >= half;
    if (kind === 'answer' && late) out.push({ ...n, pitch: rnd() < 0.6 ? nearest(classes, along(n.pitch, pick(rnd, [-2, -1, 1, 2]), key)) : n.pitch });
    else if (kind === 'neighbours' && n.start % BEAT && rnd() < 0.45) out.push({ ...n, pitch: along(n.pitch, pick(rnd, [-1, 1]), key) });
    else if (kind === 'octave' && late && (held || rnd() < 0.4)) out.push({ ...n, pitch: n.pitch + 12 });
    else if (kind === 'gaps' && n.start % BEAT && rnd() < 0.35) continue;
    else if (kind === 'rhythm' && n.length >= STEP * 2) {
      const cut = held ? STEP * pick(rnd, [3, 4]) : Math.max(1, Math.floor(n.length / STEP / 2)) * STEP;
      for (let t = 0; t + STEP / 2 < n.length; t += cut) out.push({ ...n, start: n.start + t, length: Math.round(Math.min(cut, n.length - t) * 0.85), velocity: t ? n.velocity * 0.8 : n.velocity });
    } else out.push({ ...n });
  }
  return out;
}

/** One idea for a pattern. `from` is the bar of the song it plays at, so it can follow the chords there. */
export function idea(project, track, pattern, seed, from = 0) {
  const rnd = mulberry32(seed);
  const { notes, length } = pattern;
  const { kind, range } = INSTRUMENTS[track.instrument];
  if (kind !== 'drums' && kind !== 'synth') return notes;
  let made;
  if (kind === 'drums') made = notes.length ? varyBeat(rnd, notes, length) : newBeat(rnd, length / BAR);
  else {
    made = notes.length ? varyPart(rnd, project, track, notes, length, from) : newPart(rnd, project, track, length / BAR, from);
    made = made.map((n) => {
      let { pitch } = n;
      while (pitch > range[1]) pitch -= 12;
      while (pitch < range[0]) pitch += 12;
      return pitch === n.pitch ? n : { ...n, pitch };
    });
  }
  return tidyNotes(made, length);
}

/** Different ideas, starting from a seed: [{ seed, notes }]. Skips ones that change nothing. */
export function ideas(project, track, pattern, seed, from = 0, count = 3) {
  const out = [];
  const seen = new Set([JSON.stringify(pattern.notes)]);
  for (let s = seed; out.length < count && s < seed + 200; s++) {
    const notes = idea(project, track, pattern, s, from);
    const shape = JSON.stringify(notes);
    if (seen.has(shape) || !notes.length) continue;
    seen.add(shape);
    out.push({ seed: s, notes });
  }
  return out;
}
