// A standard MIDI file, type 1: one track for tempo, key and sections, then one per instrument.
import { INSTRUMENTS } from '../../data/instruments.js';
import { PPQ, STEP, songEnd, songNotes } from '../state/project.js';
import { NOTE_NAMES } from '../music/scales.js';

const DRUM_CHANNEL = 9;
const text = (s) => [...s.normalize('NFKD')].map((c) => c.charCodeAt(0)).filter((c) => c > 31 && c < 127);

/** MIDI's variable-length numbers: seven bits a byte, the last one without the top bit. */
export function varLength(n) {
  const out = [n & 0x7f];
  while ((n >>= 7)) out.unshift((n & 0x7f) | 0x80);
  return out;
}

const meta = (type, data) => [0xff, type, ...varLength(data.length), ...data];

/** Sharps (positive) or flats (negative) of a key: found by which white notes the key leaves out. */
export function keySignature(key) {
  const major = key.scale === 'major' ? NOTE_NAMES.indexOf(key.root) : (NOTE_NAMES.indexOf(key.root) + 3) % 12;
  const sharps = (major * 7) % 12;
  return sharps > 6 ? sharps - 12 : sharps;
}

/** events: [{ tick, order, bytes }] */
function chunk(events, end) {
  const sorted = [...events].sort((a, b) => a.tick - b.tick || a.order - b.order);
  const bytes = [];
  let last = 0;
  for (const { tick, bytes: data } of sorted) {
    bytes.push(...varLength(tick - last));
    for (const b of data) bytes.push(b);
    last = tick;
  }
  bytes.push(...varLength(Math.max(0, end - last)), 0xff, 0x2f, 0);
  const size = bytes.length;
  return [0x4d, 0x54, 0x72, 0x6b, size >>> 24, (size >> 16) & 255, (size >> 8) & 255, size & 255, ...bytes];
}

/** Tracks that make sense as notes. Transitions are sound effects, so they travel as audio only. */
export const midiTracks = (project) => project.tracks
  .filter((t) => ['drums', 'synth'].includes(INSTRUMENTS[t.instrument].kind) && songNotes(project, t.id).length);

export function encodeMidi(project) {
  const end = songEnd(project);
  const tempo = Math.round(60000000 / project.bpm);
  const tracks = midiTracks(project);
  const conductor = [
    { tick: 0, order: 0, bytes: meta(3, text(project.title)) },
    { tick: 0, order: 0, bytes: meta(0x51, [tempo >> 16, (tempo >> 8) & 255, tempo & 255]) },
    { tick: 0, order: 0, bytes: meta(0x58, [4, 2, 24, 8]) },
    { tick: 0, order: 0, bytes: meta(0x59, [keySignature(project.key) & 255, project.key.scale === 'minor' ? 1 : 0]) },
    ...project.sections.map((s) => ({ tick: s.start, order: 0, bytes: meta(6, text(s.name)) })),
  ];

  let channel = 0;
  const parts = tracks.map((track) => {
    const drums = INSTRUMENTS[track.instrument].kind === 'drums';
    if (channel === DRUM_CHANNEL) channel++;
    const ch = drums ? DRUM_CHANNEL : channel++ % 16;
    const events = [{ tick: 0, order: 0, bytes: meta(3, text(track.name)) }];
    // Two notes on one pitch must not overlap, or the first note's end would cut the second.
    const open = new Map();
    for (const written of songNotes(project, track.id)) {
      const late = written.start % (STEP * 2) >= STEP ? Math.round(project.swing * (STEP / 3)) : 0;
      const n = { ...written, start: written.start + late, length: Math.max(1, written.length - late) };
      const before = open.get(n.pitch);
      if (before && before.tick > n.start) before.tick = n.start;
      const off = { tick: n.start + n.length, order: 1, bytes: [0x80 | ch, n.pitch, 0] };
      open.set(n.pitch, off);
      events.push({ tick: n.start, order: 2, bytes: [0x90 | ch, n.pitch, Math.max(1, Math.round(n.velocity * 127))] }, off);
    }
    return chunk(events, end);
  });
  const header = [0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 1, 0, tracks.length + 1, PPQ >> 8, PPQ & 255];
  return new Uint8Array([...header, ...chunk(conductor, end), ...parts.flat()]);
}
