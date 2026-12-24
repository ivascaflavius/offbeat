// What the sample songs are written with: short ways to put down notes, and one way to build a project.
import { BAR, STEP } from '../js/state/project.js';
import { INSTRUMENTS } from './instruments.js';

/** A note at a bar and a sixteenth. Lengths are in sixteenths too. */
export const note = (bar, step, length, pitch, velocity) => ({
  pitch, start: Math.round(bar * BAR + step * STEP), length: Math.round(length * STEP), velocity,
});
export const bars = (n) => Array.from({ length: n }, (_, i) => i);
/** One drum on several steps of a bar. */
export const every = (bar, steps, pitch, velocity) => steps.map((s) => note(bar, s, 1, pitch, velocity));
export const DRUM = { KICK: 36, SNARE: 38, CLAP: 39, HAT: 42, OPEN: 46, SHAKER: 70, RIDE: 51, CRASH: 49 };
export const MOVE = { RISER: 64, ROLL: 63, REVERSE: 62, IMPACT: 61, FALL: 60 };

/**
 * tracks: [{ id, name, instrument, volume, pan, params, note, parts: { name: notes }, places: [[part, bar, bars]] }]
 * curves: [[track, param, [[bar, value], ...]]], sections: [[name, bar]]
 */
export function buildSong({ title, bpm, swing = 0, key, loop, tracks, curves = [], sections }) {
  const patterns = [];
  const blocks = [];
  for (const { id: track, parts, places } of tracks) {
    for (const [name, notes] of Object.entries(parts)) {
      const last = Math.max(...notes.map((n) => n.start + n.length));
      patterns.push({ id: `${track}-${name}`, track, length: Math.ceil(last / BAR) * BAR, notes });
    }
    for (const [name, bar, length] of places) {
      blocks.push({
        id: `b${blocks.length + 1}`, track, pattern: `${track}-${name}`, start: bar * BAR, length: length * BAR, offset: 0,
      });
    }
  }
  return {
    format: 'offbeat', version: 1, title, bpm, swing, key,
    loop: { start: loop[0] * BAR, length: loop[1] * BAR, on: false },
    tracks: tracks.map(({ id, name, instrument, volume, pan = 0, params = {}, note: about = '' }) => ({
      id, name, instrument, params: { ...INSTRUMENTS[instrument].params, ...params },
      volume, pan, mute: false, solo: false, note: about, frozen: false,
    })),
    patterns, blocks,
    automation: curves.map(([track, param, points]) => ({
      track, param, points: points.map(([bar, value]) => ({ tick: Math.round(bar * BAR), value })),
    })),
    sections: sections.map(([name, bar]) => ({ name, start: bar * BAR })),
    samples: [],
  };
}
