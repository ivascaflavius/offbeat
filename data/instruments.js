// Every built-in sound. Times are in seconds, cutoffs in Hz, detune in cents.
// `params` are the defaults a new track starts with (0 to 1).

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
export const HAT_PITCH = 42;
export const OPEN_HAT_PITCH = 46;

export const INSTRUMENTS = {
  'trance-kit': {
    kind: 'drums', color: '#ffb454',
    params: { pump: 0, reverb: 0.03, echo: 0 },
  },
  'offbeat-bass': {
    kind: 'synth', color: '#ff5f6d', range: [24, 60], home: 33,
    saws: 2, detune: 7, width: 0, sub: 0.75,
    cutoff: 330, sweep: 2400, sweepTime: 0.075, resonance: 3,
    attack: 0.003, decay: 0.18, sustain: 0.7, release: 0.022, gain: 0.62,
    params: { filter: 0.5, pump: 0.3, reverb: 0, echo: 0 },
  },
  pluck: {
    kind: 'synth', color: '#4fd8e8', range: [48, 96], home: 72,
    saws: 3, detune: 11, width: 0.8, sub: 0,
    cutoff: 420, sweep: 5200, sweepTime: 0.055, resonance: 2,
    attack: 0.002, decay: 0.11, sustain: 0.12, release: 0.07, gain: 0.62,
    params: { filter: 0.5, pump: 0.35, reverb: 0.28, echo: 0.42 },
  },
  pad: {
    kind: 'synth', color: '#9a86ff', range: [40, 84], home: 57,
    saws: 5, detune: 17, width: 1, sub: 0,
    cutoff: 1500, sweep: 0, sweepTime: 0.1, resonance: 0.5,
    attack: 0.16, decay: 0.6, sustain: 0.85, release: 0.28, gain: 0.27,
    params: { filter: 0.5, pump: 0.8, reverb: 0.42, echo: 0 },
  },
  supersaw: {
    kind: 'synth', color: '#ff86d5', range: [48, 96], home: 72,
    saws: 7, detune: 25, width: 1, sub: 0.35, subOctave: -1,
    cutoff: 5200, sweep: 3800, sweepTime: 0.18, resonance: 0.4,
    attack: 0.005, decay: 0.4, sustain: 0.8, release: 0.13, gain: 0.5,
    params: { filter: 0.5, pump: 0.6, reverb: 0.36, echo: 0.24 },
  },
};
