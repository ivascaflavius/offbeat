// Moving a song into another music app, as a checklist with the song's own details filled in.
// Menu names were checked against each app's manual in December 2026.

const and = (names) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

const listen = { title: 'Press play', text: () => 'It should sound just like Offbeat. If a part comes in late, move it back to the very start of bar 1.' };
const own = {
  title: 'Add something of your own',
  text: () => 'Record your voice, play a real instrument, or try a sound Offbeat doesn’t have. This is why you moved.',
};
const swap = (how) => ({
  title: 'Replace one stem at a time',
  text: ({ firstSynth }) => `Mute the ${firstSynth} stem, and listen to its MIDI track instead. ${how} When you like it more than the stem, go on to the next track.`,
});

export const GUIDES = [
  {
    id: 'garageband-mac', name: 'GarageBand on Mac',
    help: 'https://support.apple.com/guide/garageband/gbndd01649ed/mac',
    steps: [
      { title: 'Start an empty project', text: ({ bpm, key }) => `Open GarageBand, choose Empty Project, and add an audio track. Then set the tempo to ${bpm} and the key to ${key} in the display at the top.` },
      { title: 'Bring in the stems', text: ({ stems }) => `Drag the ${stems} files from the Stems folder to the empty area below the track. Line every one up with bar 1.` },
      listen,
      { title: 'Bring in the MIDI file', text: ({ midi }) => `Drag ${midi} to the empty area below the tracks. It becomes software instrument tracks, one for each part.` },
      swap('Select the MIDI track and choose a sound in the Library on the left.'),
      { title: 'Bring back the movement', text: () => 'Choose Mix > Show Automation, or press A. Pick Volume or a filter control in the track header, then click on the line to add points, like a curve in Offbeat.' },
      { title: 'Make it pump', text: ({ pumped }) => `Draw a short volume dip under each kick on ${pumped}, for one bar. Then copy that bar along the track.` },
      own,
    ],
  },
  {
    id: 'garageband-ios', name: 'GarageBand on iPhone or iPad',
    help: 'https://support.apple.com/guide/garageband-ipad/chsab9d208e/ipados',
    steps: [
      { title: 'Unpack the files', text: () => 'Open the Files app, find the pack, and tap it. A folder with the same name appears beside it.' },
      { title: 'Start a new song', text: ({ bpm, key }) => `Create a song with the Audio Recorder. In the song settings, set the tempo to ${bpm} and the key to ${key}. Do this first, because imported audio doesn’t follow later tempo changes.` },
      { title: 'Make room for the whole song', text: ({ bars }) => `Open the song sections and set the section length to Automatic. Otherwise GarageBand cuts your ${bars} bars to the length of the section.` },
      { title: 'Bring in the stems', text: ({ stems }) => `In Tracks view, open the Loop Browser, tap Files, then “Browse items from the Files app”. Add the ${stems} stems, and drag each one to the very start.` },
      listen,
      { title: 'Bring in the MIDI file', text: ({ midi, midiCount }) => `Import ${midi} the same way. GarageBand makes ${midiCount} new Keyboard tracks, one for each part.` },
      swap('Open the track and choose another instrument or sound for it.'),
      own,
    ],
  },
  {
    id: 'fl-studio', name: 'FL Studio',
    help: 'https://www.image-line.com/fl-studio-learning/fl-studio-online-manual/html/automation_midiimport.htm',
    steps: [
      { title: 'Set the tempo', text: ({ bpm }) => `Start a new project and set the tempo in the top bar to ${bpm}.` },
      { title: 'Bring in the stems', text: ({ stems }) => `Drag the ${stems} files from the Stems folder onto the Playlist, one per track. Each becomes an audio clip. Line them all up with bar 1.` },
      listen,
      { title: 'Bring in the MIDI file', text: ({ midi }) => `Import ${midi} from the File menu. In the dialog, turn on “Create one channel per track”, turn off “Start new project”, and press Accept.` },
      swap('Replace its channel in the Channel Rack with a synth, and open the notes in the Piano roll.'),
      { title: 'Give each part a mixer track', text: () => 'Send every channel to its own mixer track. Then you can set levels and add effects to one part at a time.' },
      { title: 'Make it pump', text: ({ pumped }) => `Put Fruity Limiter on the mixer track of ${pumped}. Select the kick’s track, right-click the arrow under the other track, and choose “Sidechain to this track”. In Fruity Limiter, open COMP, set SIDECHAIN to 1, and lower the threshold.` },
      { title: 'Bring back the movement', text: () => 'Right-click a filter knob and choose “Create automation clip”. It appears in the Playlist, and works like a curve in Offbeat.' },
      own,
    ],
  },
  {
    id: 'other', name: 'Another app',
    help: null,
    steps: [
      { title: 'Set the tempo and key', text: ({ bpm, key }) => `Start an empty project at ${bpm} BPM in ${key}. Do this before importing anything.` },
      { title: 'Bring in the stems', text: ({ stems }) => `Import the ${stems} files from the Stems folder, one per audio track, all starting at bar 1. If the app asks, don’t let it change their tempo.` },
      listen,
      { title: 'Bring in the MIDI file', text: ({ midi }) => `Import ${midi}. You get one track of notes for each part, with no sound yet, so choose an instrument for each.` },
      swap('Try a few instruments before you decide.'),
      { title: 'Bring back the movement', text: () => 'Look for “automation”. It does what curves do in Offbeat: it moves a control for you over time.' },
      { title: 'Make it pump', text: ({ pumped }) => `Look for “sidechain” on a compressor. Put it on ${pumped}, and let the kick control it.` },
      own,
    ],
  },
];

/** What the guides say about a song. */
export function guideFacts(project, { stems, midi, synths, bars, file }) {
  const pumped = synths.filter((t) => (t.params.pump ?? 0) >= 0.5).map((t) => t.name);
  return {
    bpm: project.bpm, key: `${project.key.root} ${project.key.scale}`, bars,
    stems: `${stems.length}`, midi: `${file}.mid`, midiCount: midi.length,
    firstSynth: synths[0]?.name ?? 'first',
    pumped: pumped.length ? and(pumped) : synths[0]?.name ?? 'the chords',
  };
}
