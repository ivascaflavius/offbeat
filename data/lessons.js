// The sixteen lessons of the trance path. Together they build one track.
//
// A step is { say, track?, tab?, check, show, targets?, hint? }:
//   say      at most two short sentences
//   check    (project) => true, or a sentence that says what is still missing
//   show     (project) => the project with this step done, for "Show me" and for skipping
//   targets  (project) => notes to outline: [{ pitch, start, length? }]
//   event    the step is done by an action in the app, not by a change to the project
// `setup` prepares the track for a lesson. `rows`, `tools`, `controls` and `params` name the only
// things a lesson leaves on the screen.
import {
  BAR, BEAT, STEP, curveValue, getCurve, getPattern, getTrack, songEnd, trackBlocks, withCurve, withNotes, withTrack,
} from '../js/state/project.js';
import { deleteBlocks, withPatternBars } from '../js/state/arrange.js';
import { findTriad, notesInBar } from '../js/music/chords.js';
import { INSTRUMENTS } from './instruments.js';

const [KICK, CLAP, SNARE, HAT, OPEN] = [36, 39, 38, 42, 46];
const [RISER, ROLL, REVERSE, IMPACT, FALL] = [64, 63, 62, 61, 60];
const FOUR = [0, 4, 8, 12];
const OFFS = [2, 6, 10, 14];

/* ---------- small helpers ---------- */

const hit = (pitch, step, bar = 0, velocity = 1) => ({ pitch, start: bar * BAR + step * STEP, length: STEP, velocity });
const note = (bar, step, length, pitch, velocity = 0.85) => ({
  pitch, start: bar * BAR + step * STEP, length: Math.round(length * STEP), velocity,
});
const main = (track) => `${track}-1`;
const notes = (project, track, pattern = main(track)) => getPattern(project, pattern)?.notes ?? [];
const setNotes = (project, track, next, pattern = main(track)) => withNotes(project, pattern, next);
/** Add notes that are not there yet. */
const add = (project, track, extra, pattern) => {
  const now = notes(project, track, pattern);
  return setNotes(project, track, [...now, ...extra.filter((n) => !now.some((m) => m.pitch === n.pitch && m.start === n.start))], pattern);
};
const setParam = (project, track, params) =>
  withTrack(project, track, { params: { ...getTrack(project, track).params, ...params } });
const param = (project, track, name) => getTrack(project, track).params[name];

/** Which of these steps have a hit in every bar of the pattern. */
const missing = (project, pitch, steps) => {
  const { length } = getPattern(project, main('drums'));
  const at = new Set(notes(project, 'drums').filter((n) => n.pitch === pitch).map((n) => n.start));
  return steps.filter((s) => { for (let bar = 0; bar < length; bar += BAR) if (!at.has(bar + s * STEP)) return true; return false; });
};
const every = (project, pitch, steps, velocity) => {
  const bars = getPattern(project, main('drums')).length / BAR;
  return Array.from({ length: bars }, (_, bar) => steps.map((s) => hit(pitch, s, bar, velocity))).flat();
};
const list = (items) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`);

/** Add a track, with one pattern repeated along the four-bar loop. */
function withPart(project, id, name, instrument, { volume = 0.75, bars = 4, params = {} } = {}) {
  if (getTrack(project, id)) return project;
  return {
    ...project,
    tracks: [...project.tracks, {
      id, name, instrument, params: { ...INSTRUMENTS[instrument].params, ...params },
      volume, pan: 0, mute: false, solo: false, note: '', frozen: false,
    }],
    patterns: [...project.patterns, { id: main(id), track: id, length: bars * BAR, notes: [] }],
    blocks: [...project.blocks, { id: `${id}-b`, track: id, pattern: main(id), start: 0, length: 4 * BAR, offset: 0 }],
  };
}

const CHORDS = [[57, 60, 64], [57, 60, 65], [55, 60, 64], [55, 59, 62]]; // Am F C G
/** The pitch classes of the chord in each bar, as the learner wrote them. */
const chordTones = (project) => [0, 1, 2, 3].map((bar) =>
  new Set(notesInBar(project, 'pad', bar).map((n) => n.pitch % 12)));
const roots = (project) => [0, 1, 2, 3].map((bar) => {
  const pitches = notesInBar(project, 'pad', bar).map((n) => n.pitch);
  return findTriad(pitches)?.root ?? Math.min(...pitches, 57) % 12;
});
const bassPitch = (root) => (root >= 4 ? 24 + root : 36 + root); // from E1 up to D#2
const inBar = (list_, bar) => list_.filter((n) => n.start >= bar * BAR && n.start < (bar + 1) * BAR);

/** An arpeggio from the learner's own chord. */
const arpeggio = (project, bar) => {
  const tones = [...new Set(notesInBar(project, 'pad', bar).map((n) => 72 + (n.pitch % 12)))].sort((a, b) => a - b);
  const order = [0, 1, 2, 1, 0, 2, 1, 2];
  return OFFS.concat(FOUR).sort((a, b) => a - b).map((s, i) => note(bar, s, 1.6, tones[order[i] % tones.length], i % 2 ? 0.65 : 0.9));
};

/* ---------- the start, and the finished shape of a song ---------- */

export function newCourse() {
  return {
    format: 'offbeat', version: 1, title: 'My first trance track', bpm: 120, swing: 0,
    key: { root: 'A', scale: 'minor' },
    loop: { start: 0, length: 4 * BAR, on: true },
    tracks: [{
      id: 'drums', name: 'Drums', instrument: 'trance-kit', params: { ...INSTRUMENTS['trance-kit'].params },
      volume: 0.85, pan: 0, mute: false, solo: false, note: '', frozen: false,
    }],
    patterns: [{ id: main('drums'), track: 'drums', length: BAR, notes: [] }],
    blocks: [{ id: 'drums-b', track: 'drums', pattern: main('drums'), start: 0, length: 4 * BAR, offset: 0 }],
    automation: [], sections: [], samples: [],
  };
}

export const FORM = [['Intro', 0, 8], ['Groove', 8, 8], ['Breakdown', 16, 16], ['Build', 32, 8], ['Drop', 40, 16], ['Outro', 56, 8]];
const part = (name) => FORM.find(([n]) => n === name);
const playing = (project, name, track) => {
  const [, from, bars] = part(name);
  return trackBlocks(project, track).some((b) => b.start < (from + bars) * BAR && b.start + b.length > from * BAR);
};
const without = (project, name, tracks) => {
  const [, from] = part(name);
  return deleteBlocks(project, new Set(project.blocks
    .filter((b) => tracks.includes(b.track) && b.start === from * BAR).map((b) => b.id)));
};
const trackName = (project, id) => getTrack(project, id).name;
const tooMany = (project, name, tracks) => tracks.filter((t) => playing(project, name, t));

/* ---------- the lessons ---------- */

export const STAGES = [
  { name: 'First loop', about: 'Drums only' },
  { name: 'Groove', about: 'Bass, chords and melody' },
  { name: 'Sound', about: 'Shape what you hear' },
  { name: 'Full track', about: 'From a loop to a song' },
  { name: 'Move', about: 'On to a bigger music app' },
];

export const LESSONS = [
  {
    id: 'four-on-the-floor', stage: 0, title: 'Four on the floor', idea: 'Beat, bar and tempo', minutes: 2,
    tab: 'notes', track: 'drums', rows: [KICK], tools: [],
    hear: 'Four steady kicks: the heartbeat of trance. Listen, then build it yourself.',
    steps: [
      {
        say: 'One bar has 16 steps. Tap steps 1, 5, 9 and 13 to put a kick on every beat.',
        targets: () => FOUR.map((s) => hit(KICK, s)),
        hint: 'The outlined squares are the four beats. Tap each one.',
        check: (p) => {
          const left = missing(p, KICK, FOUR);
          return !left.length || `Beat ${list(left.map((s) => s / 4 + 1))} ${left.length > 1 ? 'have' : 'has'} no kick yet.`;
        },
        show: (p) => add(p, 'drums', every(p, KICK, FOUR)),
      },
      {
        say: 'Speed is counted in beats per minute, or BPM. Trance usually sits between 132 and 140, so speed it up.',
        controls: ['tempo'],
        hint: 'Tap the BPM number, type 136, and press Enter.',
        check: (p) => (p.bpm < 128 ? `${p.bpm} is still slow for trance. Try 136.` : p.bpm > 145 ? `${p.bpm} is very fast. Try 136.` : true),
        show: (p) => ({ ...p, bpm: 136 }),
      },
    ],
    free: 'Now add a kick somewhere else, or take one away. Listen to what it does to the beat.',
    why: 'Your body expects the next beat before it comes. Four even kicks make that easy, so people can dance without thinking.',
  },
  {
    id: 'clap-and-hats', stage: 0, title: 'Clap and hats', idea: 'Backbeat and off-beat', minutes: 3,
    tab: 'notes', track: 'drums', rows: [KICK, CLAP, OPEN], tools: [],
    hear: 'Two more sounds turn a pulse into a groove. Listen for the clap and the hat.',
    steps: [
      {
        say: 'Put a clap on steps 5 and 13. Those are beats 2 and 4, where a crowd claps along.',
        targets: () => [4, 12].map((s) => hit(CLAP, s)),
        hint: 'The Clap row is the second one. Tap the two outlined squares.',
        check: (p) => !missing(p, CLAP, [4, 12]).length || 'Beats 2 and 4 both need a clap.',
        show: (p) => add(p, 'drums', every(p, CLAP, [4, 12], 0.9)),
      },
      {
        say: 'Now put open hats on steps 3, 7, 11 and 15. They sit exactly between the kicks: that is the off-beat.',
        targets: () => OFFS.map((s) => hit(OPEN, s)),
        hint: 'Count two squares after each kick, in the Open hat row.',
        check: (p) => missing(p, OPEN, OFFS).length < 2 || 'Put an open hat between each pair of kicks.',
        show: (p) => add(p, 'drums', every(p, OPEN, OFFS, 0.9)),
      },
    ],
    free: 'Try moving a clap or a hat by one step. Which version makes you nod your head?',
    why: 'The kick pushes and the hat pulls back. Going between the two is what makes a beat bounce.',
  },
  {
    id: 'make-it-yours', stage: 0, title: 'Make it yours', idea: 'Variation', minutes: 4,
    tab: 'notes', track: 'drums', tools: ['tool-soft', 'pattern-bars', 'zoom-in', 'zoom-out'],
    hear: 'The same beat for ever gets dull. Listen for the small change at the end of bar 4.',
    steps: [
      {
        say: 'Your beat is one bar long. Set Length to 4 bars, so there is room for a change.',
        tools: ['pattern-bars'],
        hint: 'Length is on the right, above the grid.',
        check: (p) => getPattern(p, main('drums')).length >= 4 * BAR || 'The pattern is still shorter than 4 bars.',
        show: (p) => (getPattern(p, main('drums')).length < 4 * BAR ? withPatternBars(p, main('drums'), 4) : p),
      },
      {
        say: 'Change something at the end of bar 4. A few quick snares work well: this is called a fill.',
        bar: 3,
        targets: () => [12, 13, 14, 15].map((s) => hit(SNARE, s, 3)),
        hint: 'Drag the bar numbers sideways to reach bar 4. Then tap the outlined squares.',
        check: (p) => {
          const shape = (bar) => JSON.stringify(inBar(notes(p, 'drums'), bar).map((n) => [n.pitch, n.start % BAR]).sort());
          return shape(3) !== shape(0) || 'Bar 4 is still the same as bar 1.';
        },
        show: (p) => add(p, 'drums', [12, 13, 14, 15].map((s, i) => hit(SNARE, s, 3, 0.5 + i * 0.15))),
      },
    ],
    free: 'Add closed hats or a shaker if you like. Soft hits make them sit in the background.',
    why: 'Three bars teach the listener what to expect. The fourth breaks it, and says that something new is coming.',
  },
  {
    id: 'the-offbeat-bass', stage: 1, title: 'The offbeat bass', idea: 'Why trance rolls', minutes: 4,
    tab: 'notes', track: 'bass', tools: ['zoom-in', 'zoom-out'],
    setup: (p) => withPart(p, 'bass', 'Bass', 'offbeat-bass', { volume: 0.8, bars: 1 }),
    hear: 'Kick, bass, kick, bass. The bass answers every kick, and the music starts to roll.',
    steps: [
      {
        say: 'This is a piano roll: higher rows are higher notes. Tap the A1 row between the kicks, on the four outlined places.',
        targets: () => OFFS.map((s) => note(0, s, 2, 33)),
        hint: 'The kicks are marked in orange. Put the bass in the gaps, never on top of them.',
        check: (p) => {
          const mine = notes(p, 'bass');
          if (mine.some((n) => n.start % BEAT < STEP)) return 'One of the bass notes is on top of a kick. Move it into a gap.';
          return new Set(mine.map((n) => Math.floor(n.start / BEAT))).size >= 4 || 'Each kick needs a bass note after it.';
        },
        show: (p) => setNotes(p, 'bass', OFFS.map((s) => note(0, s, 1.6, 33, 0.9))),
      },
    ],
    free: 'Drag the right edge of a note to change its length. Short notes feel tight, long ones feel heavy.',
    why: 'Kick and bass both live in the low end. When they take turns, each stays clear and the pair feels like one machine.',
  },
  {
    id: 'four-chords', stage: 1, title: 'Four chords', idea: 'Key, minor and major', minutes: 4,
    tab: 'notes', track: 'pad', tools: ['tool-chord'], chord: true,
    setup: (p) => withPart(p, 'pad', 'Pad', 'pad', { volume: 0.75 }),
    hear: 'Four chords, one for each bar. Listen to how the mood changes when the chord does.',
    steps: [
      {
        say: 'A chord is a few notes at once. With Chord on, one tap builds it for you: tap the A3 row in bar 1.',
        targets: () => CHORDS[0].map((pitch) => note(0, 0, 16, pitch)),
        hint: 'Tap the lowest of the three outlined places. The other two notes come by themselves.',
        check: (p) => new Set(notesInBar(p, 'pad', 0).map((n) => n.pitch % 12)).size >= 3 || 'Bar 1 has no chord yet.',
        show: (p) => add(p, 'pad', CHORDS[0].map((pitch) => note(0, 0, 16, pitch, 0.8))),
      },
      {
        say: 'Fill bars 2, 3 and 4 with other chords. F, C and G are a famous choice, in any order.',
        targets: () => [1, 2, 3].flatMap((bar) => CHORDS[bar].map((pitch) => note(bar, 0, 16, pitch))),
        hint: 'Every row fits the key, so no choice is wrong. Tap once in each empty bar.',
        check: (p) => {
          const empty = [1, 2, 3].filter((bar) => new Set(notesInBar(p, 'pad', bar).map((n) => n.pitch % 12)).size < 3);
          if (empty.length) return `Bar ${list(empty.map((b) => b + 1))} still ${empty.length > 1 ? 'need' : 'needs'} a chord.`;
          return new Set(roots(p)).size >= 3 || 'Most bars use the same chord. Try a different row.';
        },
        show: (p) => add(p, 'pad', [1, 2, 3].filter((bar) => !inBar(notes(p, 'pad'), bar).length)
          .flatMap((bar) => CHORDS[bar].map((pitch) => note(bar, 0, 16, pitch, 0.8)))),
      },
    ],
    free: 'Drag a whole chord up or down to try another one. Keep the order that moves you most.',
    why: 'A minor sounds sad, while F, C and G are major and sound hopeful. Moving between the two is where trance gets its feeling.',
  },
  {
    id: 'bass-follows', stage: 1, title: 'Bass follows chords', idea: 'Root notes', minutes: 4,
    tab: 'notes', track: 'bass', tools: ['tool-select', 'zoom-in', 'zoom-out'], roots: true,
    setup: (p) => (getPattern(p, main('bass')).length < 4 * BAR ? withPatternBars(p, main('bass'), 4) : p),
    hear: 'Now the bass moves with the chords. The whole track seems to travel somewhere.',
    steps: [
      {
        say: 'Every chord is named after its root. Move the bass notes of bar 2 to the lit row, which is the root of that chord.',
        bar: 1,
        targets: (p) => OFFS.map((s) => note(1, s, 2, bassPitch(roots(p)[1]))),
        hint: 'Drag each note up or down to the lit row. Select lets you box all four and drag them together.',
        check: (p) => followsRoot(p, [1]),
        show: (p) => bassOnRoots(p, [1]),
      },
      {
        say: 'Do the same in bars 3 and 4. The lit row shows each chord’s root.',
        bar: 2,
        targets: (p) => [2, 3].flatMap((bar) => OFFS.map((s) => note(bar, s, 2, bassPitch(roots(p)[bar])))),
        hint: 'Drag the bar numbers sideways to reach bar 4.',
        check: (p) => followsRoot(p, [2, 3]),
        show: (p) => bassOnRoots(p, [2, 3]),
      },
    ],
    free: 'Try one bass note that is not the root, near the end of a bar. It can lead into the next chord.',
    why: 'We hear the lowest note as the ground under everything else. When it matches the chord’s root, the chord feels solid.',
  },
  {
    id: 'a-pluck-pattern', stage: 1, title: 'A pluck pattern', idea: 'Arpeggios', minutes: 5,
    tab: 'notes', track: 'pluck', tools: ['zoom-in', 'zoom-out'], tones: true,
    setup: (p) => withPart(p, 'pluck', 'Pluck', 'pluck', { volume: 0.7 }),
    hear: 'The same chord notes, played one after another. That is an arpeggio, and it makes trance sparkle.',
    steps: [
      {
        say: 'The lit rows are the notes of the chord in this bar. Tap at least six notes on them, in any pattern.',
        bar: 0,
        targets: (p) => arpeggio(p, 0),
        hint: 'Go up and down like stairs: low, middle, high, middle.',
        check: (p) => arpeggiates(p, [0], 6),
        show: (p) => add(p, 'pluck', arpeggio(p, 0)),
      },
      {
        say: 'Do the other three bars. The lit rows change with the chord, so follow them.',
        bar: 1,
        targets: (p) => [1, 2, 3].flatMap((bar) => arpeggio(p, bar)),
        hint: 'Repeat the same shape in each bar, and only change the rows.',
        check: (p) => arpeggiates(p, [1, 2, 3], 4),
        show: (p) => add(p, 'pluck', [1, 2, 3].filter((bar) => inBar(notes(p, 'pluck'), bar).length < 4).flatMap((bar) => arpeggio(p, bar))),
      },
    ],
    free: 'Leave a few gaps. The echo fills them, and the pattern starts to breathe.',
    why: 'An arpeggio gives you harmony and rhythm at once. Because it only uses chord notes, it can never clash with the pad.',
  },
  {
    id: 'a-tune-to-remember', stage: 1, title: 'A tune to remember', idea: 'Repetition and tension', minutes: 5,
    tab: 'notes', track: 'lead', tools: ['tool-select', 'zoom-in', 'zoom-out'], tones: true,
    setup: (p) => withPart(p, 'lead', 'Lead', 'supersaw', { volume: 0.68 }),
    hear: 'A good tune is a question and an answer. Listen for the pause between the two.',
    steps: [
      {
        say: 'Write a question in bars 1 and 2: three to eight notes are enough. Start on a lit row.',
        bar: 0,
        targets: () => QUESTION,
        hint: 'Mix long and short notes. Try the outlined ones, then change them.',
        check: (p) => {
          const count = notes(p, 'lead').filter((n) => n.start < 2 * BAR).length;
          return count < 3 ? 'Add a few more notes in bars 1 and 2.' : count > 14 ? 'That is a lot of notes. A tune is easier to remember with fewer.' : true;
        },
        show: (p) => add(p, 'lead', QUESTION),
      },
      {
        say: 'Now the answer, in bars 3 and 4. Begin like the question, and end on a lit row so that it feels finished.',
        bar: 2,
        targets: (p) => answer(p),
        hint: 'Copy the rhythm of bars 1 and 2, then change the last notes.',
        check: (p) => {
          const mine = notes(p, 'lead').filter((n) => n.start >= 2 * BAR);
          if (mine.length < 2) return 'Add a few notes in bars 3 and 4.';
          const last = mine.at(-1);
          return chordTones(p)[Math.floor(last.start / BAR)].has(last.pitch % 12) || 'The last note is not on a lit row, so it still sounds like a question.';
        },
        show: (p) => {
          const kept = notes(p, 'lead').filter((n) => n.start < 2 * BAR);
          return setNotes(p, 'lead', [...kept, ...answer(p)]);
        },
      },
    ],
    free: 'Hum it. If you can’t, take a note away and try again.',
    why: 'Repeating something makes it familiar, and changing the end keeps it interesting. The last note on the chord feels like coming home.',
  },
  {
    id: 'build-a-supersaw', stage: 2, title: 'Build a supersaw', idea: 'Oscillators and detune', minutes: 4,
    tab: 'sound', track: 'lead', controls: ['saws', 'detune', 'width'],
    setup: (p) => setParam(p, 'lead', { saws: 0, detune: 0, width: 0 }),
    hear: 'This is the famous trance lead: seven copies of one simple sound. You will build it from one.',
    steps: [
      {
        say: 'Your lead is one buzzing wave, called a saw. Slide Saws all the way up to stack seven of them.',
        controls: ['saws'],
        check: (p) => param(p, 'lead', 'saws') >= 0.84 || 'There is room for more saws. Slide it all the way up.',
        show: (p) => setParam(p, 'lead', { saws: 1 }),
      },
      {
        say: 'Seven identical waves are only louder. Raise Detune to pull them slightly out of tune, until it sounds thick.',
        controls: ['saws', 'detune'],
        hint: 'Around the middle is the classic sound. Near the top it goes sour.',
        check: (p) => (param(p, 'lead', 'detune') < 0.25 ? 'It still sounds thin. Give it more detune.'
          : param(p, 'lead', 'detune') > 0.85 ? 'That is so much that the tune sounds off. Bring it back a little.' : true),
        show: (p) => setParam(p, 'lead', { detune: 0.5 }),
      },
      {
        say: 'Now raise Width to spread the saws between left and right. Headphones make this easy to hear.',
        check: (p) => param(p, 'lead', 'width') >= 0.55 || 'Slide Width further up.',
        show: (p) => setParam(p, 'lead', { width: 1 }),
      },
    ],
    free: 'Move all three and find a lead you like. Before and After shows how far you have come.',
    why: 'Slightly different pitches drift in and out of step. Your ear hears that movement as one huge, living sound.',
  },
  {
    id: 'open-the-filter', stage: 2, title: 'Open the filter', idea: 'Low-pass filter', minutes: 3,
    tab: 'sound', track: 'lead', controls: ['filter'],
    hear: 'Dark, then bright. A filter hides the high part of a sound, and opening it lets the light in.',
    goal: (p) => withCurve(p, 'lead', 'filter', [{ tick: 0, value: 0.08 }, { tick: 3.5 * BAR, value: 0.62 }]),
    steps: [
      {
        say: 'Slide Filter down below 25%. The lead sounds far away, as if it were in the next room.',
        check: (p) => param(p, 'lead', 'filter') <= 0.25 || 'It is still quite bright. Go lower.',
        show: (p) => setParam(p, 'lead', { filter: 0.15 }),
      },
      {
        say: 'Now bring it up slowly while the loop plays. Stop where it sounds bright but not sharp.',
        hint: 'Somewhere between 45% and 70% suits most leads.',
        check: (p) => (param(p, 'lead', 'filter') < 0.4 ? 'It is still dark. Open it further.'
          : param(p, 'lead', 'filter') > 0.85 ? 'That is very sharp. Bring it down a little.' : true),
        show: (p) => setParam(p, 'lead', { filter: 0.55 }),
      },
    ],
    free: 'Move it up and down in time with the music. That sweep is one of the most used tricks in trance.',
    why: 'A saw contains many high tones above the note itself. The filter removes them from the top down, so the same note changes colour.',
  },
  {
    id: 'space-and-echo', stage: 2, title: 'Space and echo', idea: 'Reverb, delay and mud', minutes: 3,
    tab: 'sound', track: 'lead', controls: ['reverb', 'echo'],
    setup: (p) => setParam(p, 'lead', { reverb: 0, echo: 0 }),
    hear: 'Reverb is the sound of a room. Echo repeats what you play. Together they make a small sound feel huge.',
    steps: [
      {
        say: 'Turn Reverb above 70%, which is far too much. Notice how the notes smear into each other.',
        controls: ['reverb'],
        check: (p) => param(p, 'lead', 'reverb') >= 0.7 || 'Go further. This time, too much is the point.',
        show: (p) => setParam(p, 'lead', { reverb: 0.8 }),
      },
      {
        say: 'That blur is called mud. Bring Reverb down until every note is clear again, but the room is still there.',
        controls: ['reverb'],
        hint: 'Try between 25% and 45%.',
        check: (p) => (param(p, 'lead', 'reverb') > 0.55 ? 'The notes still blur. Take a little more away.'
          : param(p, 'lead', 'reverb') < 0.12 ? 'Now the room is gone. Add a little back.' : true),
        show: (p) => setParam(p, 'lead', { reverb: 0.36 }),
      },
      {
        say: 'Add some Echo. It should fill the gaps in the tune, not cover it.',
        check: (p) => (param(p, 'lead', 'echo') < 0.08 ? 'Add a little more echo.'
          : param(p, 'lead', 'echo') > 0.55 ? 'The echo is as loud as the tune. Turn it down.' : true),
        show: (p) => setParam(p, 'lead', { echo: 0.24 }),
      },
    ],
    free: 'Turn both all the way down for a moment, then back. That is how you hear what they really do.',
    why: 'We judge distance by reflections. A little reverb puts the lead in a big hall, and too much pushes it out of reach.',
  },
  {
    id: 'make-it-pump', stage: 2, title: 'Make it pump', idea: 'Sidechain', minutes: 3,
    tab: 'sound', track: 'pad', controls: ['pump'],
    setup: (p) => ['pad', 'bass'].reduce((q, t) => setParam(q, t, { pump: 0 }), p),
    hear: 'Listen to the pad: it ducks under every kick and swells back up. That breathing is the pump.',
    steps: [
      {
        say: 'Raise the pad’s Pump until you clearly hear it duck. It should feel like the kick pushes it away.',
        check: (p) => param(p, 'pad', 'pump') >= 0.5 || 'You should hear it move. Go above halfway.',
        show: (p) => setParam(p, 'pad', { pump: 0.8 }),
      },
      {
        say: 'The bass needs only a little. Give it some Pump, but keep it strong.',
        track: 'bass',
        hint: 'Between 20% and 50% is plenty.',
        check: (p) => (param(p, 'bass', 'pump') < 0.12 ? 'Add a little more.'
          : param(p, 'bass', 'pump') > 0.65 ? 'Now the bass gets lost. Use less.' : true),
        show: (p) => setParam(p, 'bass', { pump: 0.3 }),
      },
    ],
    free: 'Compare Before and After. The kick is no louder, but it seems to be.',
    why: 'Two loud sounds at the same moment fight each other. Ducking one for an instant lets the kick through, and the return adds movement.',
  },
  {
    id: 'lay-out-the-song', stage: 3, title: 'Lay out the song', idea: 'Arrangement', minutes: 5,
    tab: 'song', track: 'drums', tools: ['song-select', 'song-in', 'song-out', 'block-delete', 'block-done'],
    setup: (p) => {
      const blocks = p.tracks.flatMap((t) => FORM.map(([, from, bars], i) => ({
        id: `${t.id}-${i}`, track: t.id, pattern: main(t.id), start: from * BAR, length: bars * BAR, offset: 0,
      })));
      return {
        ...p, blocks, loop: { start: 0, length: 64 * BAR, on: false },
        sections: FORM.map(([name, from]) => ({ name, start: from * BAR })),
      };
    },
    hear: 'Your loop now fills 64 bars, almost two minutes. A song is made by choosing what to leave out.',
    hearFrom: 32 * BAR,
    steps: [
      {
        say: 'The Intro should start small. Tap each block you don’t need there and delete it, but keep the drums.',
        hint: 'The Intro is the first eight bars. Delete Bass, Pad, Pluck and Lead there.',
        check: (p) => {
          const extra = tooMany(p, 'Intro', ['bass', 'pad', 'pluck', 'lead']);
          if (!playing(p, 'Intro', 'drums')) return 'The drums are gone from the Intro. Undo brings them back.';
          return extra.length < 2 || `The Intro still has ${list(extra.map((t) => trackName(p, t)))}. Keep one of them at most.`;
        },
        show: (p) => without(p, 'Intro', ['bass', 'pad', 'pluck', 'lead']),
      },
      {
        say: 'The Breakdown is where people stop dancing and listen. Take the drums and the bass out of it.',
        hint: 'The Breakdown runs from bar 17 to bar 32.',
        check: (p) => {
          const extra = tooMany(p, 'Breakdown', ['drums', 'bass']);
          if (extra.length) return `${list(extra.map((t) => trackName(p, t)))} still ${extra.length > 1 ? 'play' : 'plays'} in the Breakdown.`;
          return tooMany(p, 'Breakdown', ['pad', 'pluck', 'lead']).length > 0 || 'Now it is silent. Undo one step to keep the pad or the lead.';
        },
        show: (p) => without(p, 'Breakdown', ['drums', 'bass']),
      },
      {
        say: 'Keep the Drop full, and make the Outro small again. Delete at least two tracks from the Outro.',
        hint: 'The Outro is the last eight bars. DJs like it to end with drums and bass.',
        check: (p) => {
          if (tooMany(p, 'Drop', ['drums', 'bass', 'pad', 'pluck', 'lead']).length < 4) return 'The Drop should be the fullest part. Undo brings its blocks back.';
          return tooMany(p, 'Outro', ['drums', 'bass', 'pad', 'pluck', 'lead']).length <= 3 || 'The Outro still has too much going on.';
        },
        show: (p) => without(p, 'Outro', ['pad', 'pluck', 'lead']),
      },
    ],
    free: 'Listen from the start. If a part feels too long or too full, take something else away.',
    why: 'The Drop only feels big because the Breakdown was small. Contrast does more than volume ever could.',
  },
  {
    id: 'breakdown-and-build', stage: 3, title: 'Breakdown and build', idea: 'Automation and energy', minutes: 5,
    tab: 'curves', track: 'lead', curveParams: ['filter'],
    setup: (p) => {
      if (getTrack(p, 'moves')) return p;
      const next = withPart(p, 'moves', 'Transitions', 'transitions', { volume: 0.72, bars: 8 });
      return {
        ...next,
        patterns: [...next.patterns, { id: 'moves-2', track: 'moves', length: 8 * BAR, notes: [] }],
        blocks: [...next.blocks.filter((b) => b.track !== 'moves'),
          { id: 'moves-b', track: 'moves', pattern: main('moves'), start: 32 * BAR, length: 8 * BAR, offset: 0 },
          { id: 'moves-c', track: 'moves', pattern: 'moves-2', start: 40 * BAR, length: 8 * BAR, offset: 0 }],
      };
    },
    hear: 'Something is coming: the sound opens up, the drums roll, and then it lands. You will build that wait.',
    hearFrom: 28 * BAR,
    steps: [
      {
        say: 'A curve moves a slider for you. Tap a low point at bar 17 and a high one near bar 40, so the lead opens slowly.',
        hint: 'One tap near the bottom under the Breakdown, one tap near the top just before the Drop.',
        check: (p) => {
          const curve = getCurve(p, 'lead', 'filter');
          if (!curve || curve.points.length < 2) return 'The curve needs at least two points.';
          const low = Math.min(curveValue(curve.points, 17 * BAR), curveValue(curve.points, 24 * BAR));
          return curveValue(curve.points, 39 * BAR) - low >= 0.2 || 'The curve should climb from the Breakdown to the end of the Build.';
        },
        show: (p) => withCurve(p, 'lead', 'filter', [{ tick: 16 * BAR, value: 0.1 }, { tick: 39 * BAR, value: 0.65 }, { tick: 40 * BAR, value: 0.55 }]),
      },
      {
        say: 'Now the Build itself. Add a Riser and a Snare roll from bar 1, so that they grow until the Drop.',
        tab: 'notes', track: 'moves', block: 'moves-b', bar: 0,
        targets: () => [note(0, 0, 128, RISER), note(0, 0, 128, ROLL)],
        hint: 'Tap the Riser row in bar 1, then the Snare roll row. Each one stretches to the end by itself.',
        check: (p) => {
          const mine = notes(p, 'moves');
          return mine.some((n) => n.pitch === RISER || n.pitch === ROLL || n.pitch === REVERSE) || 'The Build is still empty.';
        },
        show: (p) => add(p, 'moves', [note(0, 0, 128, RISER, 0.9), note(4, 0, 64, ROLL, 0.75)]),
      },
      {
        say: 'Finally the landing. Put an Impact on the very first step of the Drop.',
        tab: 'notes', track: 'moves', block: 'moves-c', bar: 0,
        targets: () => [note(0, 0, 16, IMPACT)],
        hint: 'You are now looking at the Drop. Tap the Impact row at the start of bar 1.',
        check: (p) => notes(p, 'moves', 'moves-2').some((n) => n.start < BEAT && (n.pitch === IMPACT || n.pitch === FALL)) || 'Nothing lands on the first beat yet.',
        show: (p) => add(p, 'moves', [note(0, 0, 16, IMPACT, 0.9), note(0, 0, 64, FALL, 0.8)], 'moves-2'),
      },
    ],
    free: 'Play from the Breakdown and feel the wait. Then try the last bar without drums: silence makes a drop bigger.',
    why: 'Rising pitch, faster hits and more brightness all say “soon”. The longer you make people wait, the better it feels when it lands.',
  },
  {
    id: 'balance-it', stage: 3, title: 'Balance it', idea: 'Mixing basics', minutes: 4,
    tab: 'mixer', track: 'drums',
    setup: (p) => ({
      ...p, tracks: p.tracks.map((t) => ({ ...t, volume: 0.6, pan: 0 })),
      loop: { start: 40 * BAR, length: 16 * BAR, on: true },
    }),
    hear: 'Every part can be heard, and nothing covers the kick. That is all a mix has to do.',
    hearFrom: 40 * BAR,
    steps: [
      {
        say: 'Everything is equally loud now, so nothing leads. Start with the drums, and bring them up to about 85%.',
        check: (p) => getTrack(p, 'drums').volume >= 0.75 || 'The drums lead a dance track. Bring them up more.',
        show: (p) => withTrack(p, 'drums', { volume: 0.85 }),
      },
      {
        say: 'Next, raise the bass until you feel it under the kick. The drums should stay on top.',
        check: (p) => (getTrack(p, 'bass').volume < 0.65 ? 'The bass is still hiding. Raise it a little.'
          : getTrack(p, 'bass').volume > getTrack(p, 'drums').volume + 0.05 ? 'The bass is louder than the drums. Bring it down a little.' : true),
        show: (p) => withTrack(p, 'bass', { volume: 0.8 }),
      },
      {
        say: 'Set the pad, pluck and lead so that you hear each one. Then move the pluck a little to one side with its Left / Right slider.',
        hint: 'Keep them below the drums. A pan of a quarter to one side is enough.',
        check: (p) => {
          const loud = ['pad', 'pluck', 'lead'].filter((t) => getTrack(p, t).volume > getTrack(p, 'drums').volume);
          const quiet = ['pad', 'pluck', 'lead'].filter((t) => getTrack(p, t).volume < 0.25 || getTrack(p, t).mute);
          if (loud.length) return `${list(loud.map((t) => trackName(p, t)))} ${loud.length > 1 ? 'are' : 'is'} louder than the drums.`;
          if (quiet.length) return `${list(quiet.map((t) => trackName(p, t)))} can hardly be heard.`;
          return Math.abs(getTrack(p, 'pluck').pan) >= 0.1 || 'The pluck is still in the middle. Move it to one side.';
        },
        show: (p) => [['pad', { volume: 0.72 }], ['pluck', { volume: 0.65, pan: 0.3 }], ['lead', { volume: 0.68 }]]
          .reduce((q, [t, changes]) => withTrack(q, t, changes), p),
      },
    ],
    free: 'Turn the master volume right down and listen again. In a good mix you still hear the kick and the tune.',
    why: 'Loudness is only ever compared to something. Starting with the kick gives every other part a level to sit under.',
  },
  {
    id: 'take-it-with-you', stage: 4, title: 'Take it with you', idea: 'Stems and MIDI', minutes: 5,
    tab: 'song', track: 'drums', tools: ['song-in', 'song-out'], controls: ['export'],
    setup: (p) => ({ ...p, loop: { start: 0, length: songEnd(p), on: false } }),
    hear: 'This is your track, from the first beat to the last. You made every part of it.',
    steps: [
      {
        say: 'Tap Export, choose Move pack, and save it. It holds each part as its own file, which is called a stem.',
        event: 'pack',
        hint: 'Export is in the corner at the top right.',
        check: () => 'The Move pack has not been exported yet.',
        show: (p) => p,
      },
      {
        say: 'Now open the guide and pick GarageBand, FL Studio or another app. It has your tempo and track names filled in.',
        event: 'guide', guide: true,
        check: () => 'Have a look at the guide first.',
        show: (p) => p,
      },
    ],
    free: 'Your track is now in Songs too. Tick off the guide whenever you are ready: you already know what every part does.',
    why: 'Every music app has the same parts: a beat grid, a piano roll, a timeline and a mixer. You have used all four.',
  },
];

/* ---------- checks used by more than one step ---------- */

function followsRoot(project, bars) {
  const want = roots(project);
  for (const bar of bars) {
    const mine = inBar(notes(project, 'bass'), bar);
    if (mine.length < 2) return `Bar ${bar + 1} needs a few bass notes.`;
    const right = mine.filter((n) => n.pitch % 12 === want[bar]).length;
    if (right / mine.length < 0.7) return `The bass in bar ${bar + 1} is not on the lit row yet.`;
  }
  return true;
}

function bassOnRoots(project, bars) {
  const want = roots(project);
  return setNotes(project, 'bass', notes(project, 'bass').map((n) => {
    const bar = Math.floor(n.start / BAR);
    return bars.includes(bar) ? { ...n, pitch: bassPitch(want[bar]) } : n;
  }));
}

function arpeggiates(project, bars, least) {
  const tones = chordTones(project);
  for (const bar of bars) {
    const mine = inBar(notes(project, 'pluck'), bar);
    if (mine.length < least) return `Bar ${bar + 1} needs at least ${least} notes.`;
    if (mine.filter((n) => tones[bar].has(n.pitch % 12)).length / mine.length < 0.75) {
      return `Some notes in bar ${bar + 1} are not on the lit rows.`;
    }
  }
  return true;
}

const QUESTION = [note(0, 0, 3, 76), note(0, 3, 3, 72), note(0, 6, 2, 74), note(0, 8, 6, 76), note(1, 0, 3, 77), note(1, 3, 3, 76), note(1, 6, 8, 72)];

/** The rhythm of the question again, ending on a note of the last chord. */
function answer(project) {
  const last = [...chordTones(project)[3]].map((c) => 72 + c).sort((a, b) => Math.abs(a - 76) - Math.abs(b - 76))[0] ?? 76;
  return [note(2, 0, 3, 76), note(2, 3, 3, 72), note(2, 6, 2, 74), note(2, 8, 6, 79), note(3, 0, 3, 77), note(3, 3, 3, 76), note(3, 6, 8, last)];
}

/* ---------- running a lesson without the screen ---------- */

/** The track as a lesson leaves it when every step is done the suggested way. */
export const finish = (lesson, project) =>
  lesson.steps.reduce((p, step) => step.show(p), prepare(lesson, project));
export const prepare = (lesson, project) => (lesson.setup ? lesson.setup(project) : project);
/** What "Hear it" plays. */
export const goalOf = (lesson, project) => {
  const done = finish(lesson, project);
  return lesson.goal ? lesson.goal(done) : done;
};
/** The track before lesson n, for someone who comes back to practise. */
export const trackBefore = (n) => LESSONS.slice(0, n).reduce((p, lesson) => finish(lesson, p), newCourse());

/** Rows to light up in each bar: chord notes, or only their roots. */
export const litRows = (project, lesson) => {
  if (lesson.roots) return roots(project).map((r) => new Set([r]));
  return lesson.tones ? chordTones(project) : null;
};

