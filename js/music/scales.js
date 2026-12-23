export const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

const SCALES = {
  minor: [0, 2, 3, 5, 7, 8, 10],
  major: [0, 2, 4, 5, 7, 9, 11],
};

export const noteName = (pitch) => NOTE_NAMES[pitch % 12] + (Math.floor(pitch / 12) - 1);
export const pitchToHz = (pitch) => 440 * 2 ** ((pitch - 69) / 12);

const above = (pitch, key) => (((pitch - NOTE_NAMES.indexOf(key.root)) % 12) + 12) % 12;
export const isRoot = (pitch, key) => above(pitch, key) === 0;
export const isInKey = (pitch, key) => SCALES[key.scale].includes(above(pitch, key));

/** Move a pitch to another key, keeping its place in the scale (third stays third). */
export function changeKey(pitch, from, to) {
  let shift = NOTE_NAMES.indexOf(to.root) - NOTE_NAMES.indexOf(from.root);
  if (shift > 6) shift -= 12;
  if (shift < -5) shift += 12;
  const degree = SCALES[from.scale].indexOf(above(pitch, from));
  const bend = degree < 0 ? 0 : SCALES[to.scale][degree] - SCALES[from.scale][degree];
  return pitch + shift + bend;
}
