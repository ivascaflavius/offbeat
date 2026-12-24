// Naming and building chords. Pitch classes run from 0 (C) to 11 (B).
import { BAR, songNotes } from '../state/project.js';
import { NOTE_NAMES, isInKey } from './scales.js';

const THIRDS = [[3, 'minor'], [4, 'major'], [3, 'diminished']];

/** The triad in a set of pitches, as { root, kind }, or null. */
export function findTriad(pitches) {
  const classes = new Set(pitches.map((p) => p % 12));
  // Try the lowest note first: with four or more notes, the bass usually names the chord.
  const order = [...new Set([...pitches].sort((a, b) => a - b).map((p) => p % 12))];
  for (const root of order) {
    for (const [third, kind] of THIRDS) {
      const fifth = kind === 'diminished' ? 6 : 7;
      if (classes.has((root + third) % 12) && classes.has((root + fifth) % 12)) return { root, kind };
    }
  }
  return null;
}

export const chordName = ({ root, kind }) => `${NOTE_NAMES[root]} ${kind}`;

/** The three notes built on a pitch using only the key: every second note of the scale. */
export function triadOn(pitch, key) {
  const notes = [pitch];
  let steps = 0;
  for (let p = pitch + 1; notes.length < 3; p++) {
    if (isInKey(p, key) && ++steps % 2 === 0) notes.push(p);
  }
  return notes;
}

/** Notes of a track that sound during one bar of the song, in ticks from the bar's start. */
export const notesInBar = (project, trackId, bar) => songNotes(project, trackId)
  .filter((n) => n.start < (bar + 1) * BAR && n.start + n.length > bar * BAR);
