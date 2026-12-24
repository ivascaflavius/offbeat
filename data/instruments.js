// Every built-in sound. Times are in seconds, cutoffs in Hz, detune in cents.
// `params` are the settings a new track starts with, from 0 to 1. For filter, resonance,
// attack, release and detune, 0.5 is the sound as designed here.

export const KIT = [
  { pitch: 36, id: 'kick', name: 'Kick', gain: 0.8 },
  { pitch: 39, id: 'clap', name: 'Clap', gain: 0.55 },
  { pitch: 38, id: 'snare', name: 'Snare', gain: 0.5 },
  { pitch: 42, id: 'hat', name: 'Closed hat', gain: 0.32 },
  { pitch: 46, id: 'openhat', name: 'Open hat', gain: 0.42 },
  { pitch: 70, id: 'shaker', name: 'Shaker', gain: 0.22 },
  { pitch: 51, id: 'ride', name: 'Ride', gain: 0.2 },
  { pitch: 49, id: 'crash', name: 'Crash', gain: 0.3 },
];
export const KICK_PITCH = 36;
export const SNARE_PITCH = 38;
export const HAT_PITCH = 42;
export const OPEN_HAT_PITCH = 46;

// Transition sounds. Stretching the note stretches the sound, except for the impact.
export const TRANSITIONS = [
  { pitch: 64, id: 'riser', name: 'Riser' },
  { pitch: 63, id: 'roll', name: 'Snare roll' },
  { pitch: 62, id: 'reverse', name: 'Reverse crash' },
  { pitch: 61, id: 'impact', name: 'Impact' },
  { pitch: 60, id: 'fall', name: 'Downlifter' },
];

const shape = { filter: 0.5, resonance: 0.5, attack: 0.5, release: 0.5, detune: 0.5 };

export const INSTRUMENTS = {
  'trance-kit': {
    kind: 'drums', name: 'Drums', about: 'Kick, clap, hats and cymbals', color: '#ffb454',
    params: { filter: 0.5, pump: 0, reverb: 0.03, echo: 0 },
  },
  'house-kit': {
    kind: 'drums', name: 'House drums', about: 'Round kick, crisp hats', color: '#ffb454',
    params: { filter: 0.5, pump: 0, reverb: 0.03, echo: 0 },
  },
  'hiphop-kit': {
    kind: 'drums', name: 'Hip-hop drums', about: 'Long, deep kick and a hard snare', color: '#ffb454',
    params: { filter: 0.5, pump: 0, reverb: 0.02, echo: 0 },
  },
  'lofi-kit': {
    kind: 'drums', name: 'Lo-fi drums', about: 'Soft and dusty, like an old record', color: '#ffb454',
    params: { filter: 0.42, pump: 0, reverb: 0.05, echo: 0 },
  },
  'offbeat-bass': {
    kind: 'synth', name: 'Bass', about: 'Short and deep', color: '#ff5f6d', range: [24, 60], home: 33,
    saws: 2, detune: 7, width: 0, sub: 0.75,
    cutoff: 330, sweep: 2400, sweepTime: 0.075, resonance: 3,
    attack: 0.003, decay: 0.18, sustain: 0.7, release: 0.022, gain: 0.62,
    params: { ...shape, pump: 0.3, reverb: 0, echo: 0 },
  },
  pluck: {
    kind: 'synth', name: 'Pluck', about: 'Quick, bright notes with echo', color: '#4fd8e8', range: [48, 96], home: 72,
    saws: 3, detune: 11, width: 0.8, sub: 0,
    cutoff: 420, sweep: 5200, sweepTime: 0.055, resonance: 2,
    attack: 0.002, decay: 0.11, sustain: 0.12, release: 0.07, gain: 0.62,
    params: { ...shape, pump: 0.35, reverb: 0.28, echo: 0.42 },
  },
  pad: {
    kind: 'synth', name: 'Pad', about: 'Soft chords that fill the space', color: '#9a86ff', range: [40, 84], home: 57,
    saws: 5, detune: 17, width: 1, sub: 0,
    cutoff: 1500, sweep: 0, sweepTime: 0.1, resonance: 0.5,
    attack: 0.16, decay: 0.6, sustain: 0.85, release: 0.28, gain: 0.27,
    params: { ...shape, pump: 0.8, reverb: 0.42, echo: 0 },
  },
  supersaw: {
    kind: 'synth', name: 'Lead', about: 'Seven saws at once, the big trance melody', color: '#ff86d5', range: [48, 96], home: 72,
    saws: 7, detune: 25, width: 1, sub: 0.35, subOctave: -1,
    cutoff: 5200, sweep: 3800, sweepTime: 0.18, resonance: 0.4,
    attack: 0.005, decay: 0.4, sustain: 0.8, release: 0.13, gain: 0.5,
    params: { ...shape, saws: 1, width: 1, pump: 0.6, reverb: 0.36, echo: 0.24 },
  },
  'sub-bass': {
    kind: 'synth', name: 'Sub bass', about: 'Smooth and very low', color: '#ff5f6d', range: [24, 60], home: 33,
    saws: 1, detune: 0, width: 0, sub: 1.5,
    cutoff: 170, sweep: 260, sweepTime: 0.12, resonance: 0.5,
    attack: 0.008, decay: 0.5, sustain: 0.85, release: 0.06, gain: 0.29,
    params: { ...shape, pump: 0.3, reverb: 0, echo: 0 },
  },
  'acid-bass': {
    kind: 'synth', name: 'Acid bass', about: 'Squelchy, and it bites', color: '#ff5f6d', range: [24, 72], home: 45,
    saws: 1, detune: 0, width: 0, sub: 0,
    cutoff: 240, sweep: 2600, sweepTime: 0.09, resonance: 15,
    attack: 0.002, decay: 0.2, sustain: 0.55, release: 0.03, gain: 0.5,
    params: { ...shape, pump: 0.2, reverb: 0.05, echo: 0.15 },
  },
  strings: {
    kind: 'synth', name: 'Strings', about: 'A slow, warm string section', color: '#9a86ff', range: [36, 90], home: 60,
    saws: 5, detune: 12, width: 0.9, sub: 0,
    cutoff: 2400, sweep: 0, sweepTime: 0.1, resonance: 0.3,
    attack: 0.11, decay: 0.8, sustain: 0.9, release: 0.2, gain: 0.42,
    params: { ...shape, pump: 0.2, reverb: 0.5, echo: 0 },
  },
  piano: {
    kind: 'synth', engine: 'piano', name: 'Piano', about: 'Bright, with a touch of electric', color: '#ffd9a0', range: [36, 96], home: 60,
    detune: 3, width: 0.5, cutoff: 1500, sweep: 3600, sweepTime: 0.25, resonance: 0.3,
    attack: 0.002, decay: 0.7, sustain: 0.08, release: 0.11, gain: 0.72,
    params: { ...shape, pump: 0.1, reverb: 0.22, echo: 0 },
  },
  'electric-piano': {
    kind: 'synth', engine: 'fm', name: 'Electric piano', about: 'Mellow and bell-like', color: '#ffd9a0', range: [36, 90], home: 60,
    ratio: 1, index: 1.5, indexTime: 0.35, tine: 0.16, detune: 4, width: 0.4,
    cutoff: 2600, sweep: 800, sweepTime: 0.3, resonance: 0.3,
    attack: 0.003, decay: 0.8, sustain: 0.15, release: 0.13, gain: 0.5,
    params: { ...shape, pump: 0.1, reverb: 0.25, echo: 0.1 },
  },
  bells: {
    kind: 'synth', engine: 'fm', name: 'Bells', about: 'Clear and glassy', color: '#4fd8e8', range: [48, 100], home: 72,
    ratio: 3.51, index: 2.4, indexTime: 0.3, tine: 0, detune: 3, width: 0.7,
    cutoff: 7000, sweep: 0, sweepTime: 0.1, resonance: 0.2,
    attack: 0.002, decay: 0.55, sustain: 0.02, release: 0.35, gain: 0.52,
    params: { ...shape, pump: 0.1, reverb: 0.45, echo: 0.3 },
  },
  guitar: {
    kind: 'synth', engine: 'string', name: 'Guitar', about: 'A plucked string', color: '#d8b27a', range: [40, 88], home: 57,
    detune: 0, width: 0, cutoff: 3400, sweep: 1200, sweepTime: 0.1, resonance: 0.3,
    attack: 0.001, decay: 2, sustain: 0.7, release: 0.05, gain: 1.35,
    params: { ...shape, pump: 0.1, reverb: 0.25, echo: 0.1 },
  },
  transitions: {
    kind: 'fx', name: 'Transitions', about: 'Risers, rolls and impacts between sections', color: '#9fe07a',
    params: { filter: 0.5, pump: 0, reverb: 0.3, echo: 0 },
  },
};

INSTRUMENTS.samples = {
  kind: 'samples', name: 'My samples', about: 'Sounds from your own files', color: '#b8c4ff',
  params: { filter: 0.5, pump: 0, reverb: 0, echo: 0 },
};

/** Starting points for a sound: only the settings that differ from the instrument's own. */
export const PRESETS = {
  'offbeat-bass': { Classic: {}, Round: { filter: 0.36, release: 0.6 }, Growl: { filter: 0.62, resonance: 0.68, detune: 0.8 }, Long: { release: 0.82, attack: 0.6 } },
  'sub-bass': { Classic: {}, Soft: { attack: 0.75, filter: 0.42 }, Buzzy: { filter: 0.72 } },
  'acid-bass': { Classic: {}, Mellow: { resonance: 0.38, filter: 0.44 }, Screaming: { resonance: 0.7, filter: 0.66, echo: 0.3 } },
  pluck: { Classic: {}, Soft: { filter: 0.4, attack: 0.72, reverb: 0.4 }, Glassy: { filter: 0.66, detune: 0.25, reverb: 0.45 }, Long: { release: 0.82, echo: 0.3 } },
  pad: { Classic: {}, Dark: { filter: 0.3, reverb: 0.55 }, Bright: { filter: 0.7, detune: 0.65 }, Slow: { attack: 0.72, release: 0.75, reverb: 0.6 } },
  strings: { Classic: {}, Short: { attack: 0.25, release: 0.35 }, Distant: { filter: 0.38, reverb: 0.75 } },
  supersaw: { Classic: {}, Thin: { saws: 0.34, detune: 0.35, width: 0.5 }, Huge: { detune: 0.75, reverb: 0.5, width: 1 }, Soft: { attack: 0.68, filter: 0.36, release: 0.65 } },
  piano: { Classic: {}, House: { filter: 0.66, pump: 0.35 }, Felt: { filter: 0.28, reverb: 0.35 } },
  'electric-piano': { Classic: {}, Warm: { filter: 0.36 }, Wobbly: { detune: 0.9, echo: 0.2 } },
  bells: { Classic: {}, Tiny: { release: 0.25, reverb: 0.2 }, Cathedral: { release: 0.68, reverb: 0.75 } },
  guitar: { Classic: {}, Muted: { release: 0.2, filter: 0.36 }, Echoing: { echo: 0.45, reverb: 0.35 } },
};

/** The rows of a track that plays named sounds rather than notes: [{ pitch, name }], or null. */
export function namedRows(project, track) {
  const { kind } = INSTRUMENTS[track.instrument];
  if (kind === 'fx') return TRANSITIONS;
  if (kind === 'samples') return project.samples ?? [];
  return null;
}

// The sliders in the Sound panel, in order. A track shows the ones its instrument has.
export const CONTROLS = [
  { param: 'filter', name: 'Filter', about: 'From dark to bright' },
  { param: 'resonance', name: 'Resonance', about: 'Makes the filter whistle' },
  { param: 'attack', name: 'Attack', about: 'How gently a note starts' },
  { param: 'release', name: 'Release', about: 'How long a note rings on' },
  { param: 'saws', name: 'Saws', about: 'From one wave to seven' },
  { param: 'detune', name: 'Detune', about: 'From thin to thick' },
  { param: 'width', name: 'Width', about: 'From the middle to both sides' },
  { param: 'reverb', name: 'Reverb', about: 'How big the room sounds' },
  { param: 'echo', name: 'Echo', about: 'Repeats that fade away' },
  { param: 'pump', name: 'Pump', about: 'Ducks under every kick' },
];
