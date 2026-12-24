// Four more original sample songs, each showing what makes its style.
import { DRUM, MOVE, bars, buildSong, every, note } from './song-kit.js';

const { KICK, SNARE, CLAP, HAT, OPEN, SHAKER, RIDE, CRASH } = DRUM;
const { RISER, REVERSE, IMPACT, FALL } = MOVE;
const FOUR = [0, 4, 8, 12];
const OFFS = [2, 6, 10, 14];
const chordBars = (chords, steps, velocity) => chords.flatMap((chord, bar) =>
  steps.flatMap(([s, length, v = 1]) => chord.map((p) => note(bar, s, length, p, velocity * v))));

/* ---------- progressive trance: slow changes, long lines ---------- */

export function nightTrain() {
  const chords = [[50, 57, 62, 65], [46, 58, 62, 65], [48, 55, 64, 67], [45, 57, 60, 64]]; // Dm Bb C Am
  const roots = [26, 34, 36, 33];
  const groove = (bar) => [...every(bar, FOUR, KICK, 1), ...every(bar, OFFS, OPEN, 0.75), ...every(bar, [1, 3, 5, 7, 9, 11, 13, 15], SHAKER, 0.5)];
  const arp = chords.flatMap((c, bar) => [0, 3, 6, 8, 11, 14].map((s, i) => note(bar, s, 2, c[[1, 2, 3, 2, 3, 1][i]] + 12, i % 2 ? 0.65 : 0.85)));
  const tune = [[0, 0, 10, 69], [0, 12, 4, 72], [1, 0, 8, 70], [1, 8, 8, 65], [2, 0, 10, 67], [2, 12, 4, 69], [3, 0, 16, 64]]
    .map(([b, s, l, p]) => note(b, s, l * 0.97, p, 0.8));
  return buildSong({
    title: 'Night Train', bpm: 126, key: { root: 'D', scale: 'minor' }, loop: [56, 16],
    tracks: [
      {
        id: 'drums', name: 'Drums', instrument: 'trance-kit', volume: 0.82, note: 'Shakers instead of loud hats. Progressive trance rolls along rather than hitting you.',
        parts: { kick: bars(4).flatMap((b) => every(b, FOUR, KICK, 1)), groove: bars(4).flatMap(groove), full: [note(0, 0, 1, CRASH, 0.6), ...bars(8).flatMap((b) => [...groove(b), ...every(b, [4, 12], CLAP, 0.7)])] },
        places: [['kick', 0, 8], ['groove', 8, 16], ['full', 24, 16], ['full', 56, 24], ['groove', 80, 8], ['kick', 88, 8]],
      },
      {
        id: 'bass', name: 'Bass', instrument: 'sub-bass', volume: 0.8, params: { filter: 0.62, pump: 0.4 }, note: 'Long, low notes under everything. They change with the chords, and never hurry.',
        parts: { main: roots.flatMap((r, bar) => [[2, 1.6], [6, 1.6], [10, 1.6], [13, 1], [14, 1.6]].map(([s, l]) => note(bar, s, l, r, 0.9))) },
        places: [['main', 16, 24], ['main', 56, 32]],
      },
      {
        id: 'arp', name: 'Pluck', instrument: 'pluck', volume: 0.74, pan: -0.15, params: { echo: 0.5 }, note: 'Three, three, two: the pattern from the rhythm trainer. The echo fills the gaps.',
        parts: { main: arp }, places: [['main', 8, 80]],
      },
      {
        id: 'pad', name: 'Strings', instrument: 'strings', volume: 0.7, params: { pump: 0.5 }, note: 'Enters so softly that you only notice when it stops.',
        parts: { main: chordBars(chords, [[0, 16]], 0.75) }, places: [['main', 24, 56]],
      },
      {
        id: 'lead', name: 'Lead', instrument: 'supersaw', volume: 0.7, params: { attack: 0.68, filter: 0.5, reverb: 0.55, echo: 0.35 }, note: 'One long note at a time. Leaving space is what makes it sound wide.',
        parts: { main: tune }, places: [['main', 40, 40]],
      },
      {
        id: 'moves', name: 'Transitions', instrument: 'transitions', volume: 0.6, note: 'Quiet on purpose. In this style you should feel a change coming, not hear it announced.',
        parts: { rise: [note(0, 0, 128, RISER, 0.7)], land: [note(0, 0, 16, IMPACT, 0.7), note(0, 0, 64, FALL, 0.6)] },
        places: [['land', 40, 4], ['rise', 48, 8], ['land', 56, 4]],
      },
    ],
    curves: [
      ['arp', 'filter', [[8, 0.15], [40, 0.5], [48, 0.35], [56, 0.6], [80, 0.5], [88, 0.15]]],
      ['pad', 'volume', [[24, 0.15], [32, 1], [72, 1], [80, 0.3]]],
    ],
    sections: [['Intro', 0], ['Groove', 16], ['Breakdown', 40], ['Drop', 56], ['Outro', 80]],
  });
}

/* ---------- house: piano chords off the beat ---------- */

export function cornerLights() {
  const chords = [[60, 63, 67, 70], [56, 60, 63, 67], [58, 62, 65, 68], [55, 58, 62, 65]]; // Cm7 Abmaj7 Bb7 Gm7
  const beat = (bar) => [...every(bar, FOUR, KICK, 1), ...every(bar, [4, 12], CLAP, 0.85), ...every(bar, OFFS, OPEN, 0.8), ...every(bar, [0, 3, 4, 7, 8, 11, 12, 15], HAT, 0.45)];
  const stab = [[0, 1.6], [3, 1.6, 0.85], [6, 2.4], [10, 1.6, 0.85], [13, 1.4, 0.9]];
  const bass = [24, 32, 34, 31].flatMap((r, bar) => [[0, 1.5, 0], [3, 1, 0], [6, 1.5, 12], [8, 1, 0], [11, 1, 0], [14, 1.5, 7]].map(([s, l, up]) => note(bar, s, l, r + up, s ? 0.8 : 0.95)));
  const organ = [[0, 6, 2, 79], [0, 10, 2, 77], [0, 14, 2, 75], [1, 2, 6, 72], [2, 6, 2, 74], [2, 10, 2, 77], [2, 14, 2, 79], [3, 2, 6, 77]].map(([b, s, l, p]) => note(b, s, l, p, 0.8));
  return buildSong({
    title: 'Corner Lights', bpm: 122, swing: 0.25, key: { root: 'C', scale: 'minor' }, loop: [40, 8],
    tracks: [
      {
        id: 'drums', name: 'Drums', instrument: 'house-kit', volume: 0.82, note: 'The same four kicks as trance, but slower and with a little swing. That is what makes it house.',
        parts: { kick: bars(4).flatMap((b) => [...every(b, FOUR, KICK, 1), ...every(b, OFFS, OPEN, 0.6)]), beat: [...bars(4).flatMap(beat), ...every(3, [13, 15], SNARE, 0.55)], clap: bars(4).flatMap((b) => every(b, [4, 12], CLAP, 0.6)) },
        places: [['kick', 0, 8], ['beat', 8, 24], ['clap', 32, 8], ['beat', 40, 24], ['kick', 64, 8]],
      },
      {
        id: 'bass', name: 'Bass', instrument: 'offbeat-bass', volume: 0.74, params: { filter: 0.42, release: 0.6 }, note: 'It lands on the kick and then dances around it. Jumping up an octave keeps it lively.',
        parts: { main: bass }, places: [['main', 8, 24], ['main', 40, 28]],
      },
      {
        id: 'piano', name: 'Piano', instrument: 'piano', volume: 0.7, params: { filter: 0.62, pump: 0.35 }, note: 'Short chords between the beats. The gaps matter as much as the hits.',
        parts: { main: chordBars(chords, stab, 0.85) }, places: [['main', 16, 48]],
      },
      {
        id: 'bells', name: 'Bells', instrument: 'bells', volume: 0.62, pan: 0.3, note: 'A small answer to the piano. It only plays where the piano rests.',
        parts: { main: organ }, places: [['main', 24, 16], ['main', 48, 16]],
      },
      {
        id: 'strings', name: 'Strings', instrument: 'strings', volume: 0.66, params: { pump: 0.55 }, note: 'One high note held over the chords. Old disco records did this, and house grew out of disco.',
        parts: { main: bars(4).map((b) => note(b, 0, 16, [79, 79, 77, 77][b], 0.7)) }, places: [['main', 32, 32]],
      },
    ],
    curves: [['piano', 'filter', [[32, 0.6], [33, 0.25], [40, 0.65]]]],
    sections: [['Intro', 0], ['Groove', 8], ['Breakdown', 32], ['Drop', 40], ['Outro', 64]],
  });
}

/* ---------- lo-fi: slow, swung and soft ---------- */

export function rainOnGlass() {
  const chords = [[53, 57, 60, 64], [52, 55, 59, 62], [50, 53, 57, 60], [48, 52, 55, 59]]; // Fmaj7 Em7 Dm7 Cmaj7
  const beat = (bar) => [note(bar, 0, 1, KICK, 0.95), note(bar, 7, 1, KICK, 0.6), note(bar, 10, 1, KICK, 0.85), ...every(bar, [4, 12], SNARE, 0.75), ...every(bar, [0, 2, 4, 6, 8, 10, 12, 14], HAT, 0.5), ...every(bar, [3, 11], HAT, 0.3)];
  const tune = [[0, 2, 3, 76], [0, 6, 2, 72], [0, 10, 5, 74], [1, 4, 3, 71], [1, 8, 6, 67], [2, 2, 3, 72], [2, 6, 2, 69], [2, 10, 5, 72], [3, 4, 8, 67]].map(([b, s, l, p]) => note(b, s, l, p, 0.7));
  return buildSong({
    title: 'Rain on Glass', bpm: 76, swing: 0.62, key: { root: 'C', scale: 'major' }, loop: [8, 8],
    tracks: [
      {
        id: 'drums', name: 'Drums', instrument: 'lofi-kit', volume: 0.78, note: 'Half the speed of trance, and swung: every second hat comes late. Soft hits make it feel lazy, in a good way.',
        parts: { main: [...bars(4).flatMap(beat), note(3, 15, 1, SNARE, 0.4)], hats: bars(2).flatMap((b) => every(b, [0, 4, 8, 12], HAT, 0.45)) },
        places: [['hats', 0, 4], ['main', 4, 16], ['hats', 20, 4], ['main', 24, 12]],
      },
      {
        id: 'keys', name: 'Electric piano', instrument: 'electric-piano', volume: 0.72, params: { filter: 0.46, detune: 0.8 }, note: 'Chords with four notes instead of three. That extra note is what sounds jazzy.',
        parts: { main: chordBars(chords, [[0, 7], [7, 3, 0.7], [11, 4.5, 0.8]], 0.75) }, places: [['main', 0, 40]],
      },
      {
        id: 'bass', name: 'Bass', instrument: 'sub-bass', volume: 0.72, note: 'Only the root of each chord, with the kick. Simple bass leaves room to relax.',
        parts: { main: [29, 28, 26, 36].flatMap((r, b) => [note(b, 0, 6, r, 0.9), note(b, 10, 4, r, 0.75)]) }, places: [['main', 4, 16], ['main', 24, 12]],
      },
      {
        id: 'guitar', name: 'Guitar', instrument: 'guitar', volume: 0.72, pan: 0.25, params: { echo: 0.25 }, note: 'Plays a little, then waits. Half of this tune is silence.',
        parts: { main: tune }, places: [['main', 8, 12], ['main', 24, 12]],
      },
      {
        id: 'air', name: 'Strings', instrument: 'strings', volume: 0.5, params: { filter: 0.34, reverb: 0.7 }, note: 'Barely there. Mute it, and the room suddenly feels empty.',
        parts: { main: chordBars(chords, [[0, 16]], 0.5) }, places: [['main', 16, 20]],
      },
    ],
    sections: [['Intro', 0], ['Verse', 4], ['Break', 20], ['Verse', 24], ['Outro', 36]],
  });
}

/* ---------- hip-hop: a hard beat and a short loop ---------- */

export function longShadows() {
  const chords = [[64, 67, 71], [60, 64, 67], [57, 60, 64], [59, 62, 66]]; // Em C Am Bm
  const beat = (bar) => [note(bar, 0, 1, KICK, 1), note(bar, 6, 1, KICK, 0.8), note(bar, 10, 1, KICK, 0.95), ...every(bar, [4, 12], SNARE, 1), ...every(bar, [4, 12], CLAP, 0.55), ...every(bar, [0, 2, 4, 6, 8, 10, 12], HAT, 0.6), note(bar, 14, 1, OPEN, 0.5)];
  const rolls = [14, 14.5, 15, 15.5].map((s, i) => note(3, s, 0.5, HAT, 0.4 + i * 0.1));
  const riff = chords.flatMap((c, b) => [[0, 3, c[0]], [3, 3, c[1]], [6, 4, c[2]], [11, 2, c[1]], [13, 3, c[0]]].map(([s, l, p]) => note(b, s, l, p, s ? 0.7 : 0.85)));
  return buildSong({
    title: 'Long Shadows', bpm: 88, swing: 0.2, key: { root: 'E', scale: 'minor' }, loop: [8, 8],
    tracks: [
      {
        id: 'drums', name: 'Drums', instrument: 'hiphop-kit', volume: 0.85, note: 'The snare on 2 and 4 is the boss here. The kick skips beats, so your head nods instead of your feet.',
        parts: { main: [...bars(4).flatMap(beat).filter((n) => !(n.pitch === OPEN && n.start > 3 * 384)), ...rolls], thin: bars(4).flatMap((b) => [...every(b, [4, 12], SNARE, 0.9), ...every(b, [0, 4, 8, 12], RIDE, 0.4)]) },
        places: [['main', 4, 20], ['thin', 24, 4], ['main', 28, 16]],
      },
      {
        id: 'bass', name: 'Bass', instrument: 'sub-bass', volume: 0.85, params: { filter: 0.6 }, note: 'Long notes that follow the kick. On small speakers you feel this more than you hear it.',
        parts: { main: [28, 36, 33, 35].flatMap((r, b) => [note(b, 0, 5, r, 0.95), note(b, 6, 3, r, 0.8), note(b, 10, 5, r, 0.9)]) }, places: [['main', 8, 16], ['main', 28, 16]],
      },
      {
        id: 'piano', name: 'Piano', instrument: 'piano', volume: 0.66, params: { filter: 0.44, reverb: 0.4 }, note: 'Four bars, over and over. Hip-hop began with loops like this, taken from old records.',
        parts: { main: riff }, places: [['main', 0, 48]],
      },
      {
        id: 'strings', name: 'Strings', instrument: 'strings', volume: 0.56, params: { attack: 0.35 }, note: 'Join for the second half, so the loop grows without changing.',
        parts: { main: chordBars(chords, [[0, 14]], 0.7) }, places: [['main', 16, 8], ['main', 28, 16]],
      },
      {
        id: 'moves', name: 'Transitions', instrument: 'transitions', volume: 0.6, note: 'A reversed crash pulls you into each new part.',
        parts: { back: [note(0, 0, 16, REVERSE, 0.8)] }, places: [['back', 7, 1], ['back', 27, 1]],
      },
    ],
    sections: [['Intro', 0], ['Verse', 8], ['Break', 24], ['Verse', 28], ['Outro', 44]],
  });
}
