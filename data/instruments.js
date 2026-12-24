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
  transitions: {
    kind: 'fx', name: 'Transitions', about: 'Risers, rolls and impacts between sections', color: '#9fe07a',
    params: { filter: 0.5, pump: 0, reverb: 0.3, echo: 0 },
  },
};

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
