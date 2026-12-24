// "Why does this work?": reads a loop and says, in plain words, what each part is doing.
import { BAR, BEAT, songEnd, songNotes } from '../state/project.js';
import { INSTRUMENTS, KICK_PITCH } from '../../data/instruments.js';
import { chordName, findTriad, notesInBar } from './chords.js';
import { isInKey } from './scales.js';

const share = (list, test) => (list.length ? list.filter(test).length / list.length : 0);
const inBeat = (n) => n.start % BEAT;

/** What there is to say about the music between two ticks: [{ about, text }], most important first. */
export function explain(project, from = 0, to = songEnd(project)) {
  const bars = Math.max(1, Math.round((to - from) / BAR));
  const heard = (track) => songNotes(project, track.id).filter((n) => n.start >= from && n.start < to);
  const live = project.tracks.filter((t) => !t.mute && heard(t).length);
  const drums = live.filter((t) => INSTRUMENTS[t.instrument].kind === 'drums').flatMap(heard);
  const synths = live.filter((t) => INSTRUMENTS[t.instrument].kind === 'synth');
  const out = [];
  const say = (about, text) => out.push({ about, text });

  const kicks = drums.filter((n) => n.pitch === KICK_PITCH);
  // Only bars that have a kick count, since sections without drums are a choice, not a gap.
  const kickBars = new Set(kicks.map((n) => Math.floor(n.start / BAR))).size;
  if (kicks.length >= kickBars * 4 * 0.95 && share(kicks, (n) => inBeat(n) === 0) > 0.8) {
    say('Kick', 'There is a kick on every beat. That steady pulse is what people dance to, and everything else is heard against it.');
  } else if (kicks.length) {
    say('Kick', 'The kick skips some beats. That makes the groove feel looser, and leaves gaps for other sounds.');
  }
  const claps = drums.filter((n) => n.pitch === 39 || n.pitch === 38);
  if (claps.length && share(claps, (n) => [BEAT, 3 * BEAT].includes(n.start % BAR)) > 0.7) {
    say('Clap', 'The clap lands on beats 2 and 4. This is called the backbeat, and it is why you know where to clap along.');
  }
  const hats = drums.filter((n) => n.pitch === 46);
  if (hats.length && share(hats, (n) => inBeat(n) === BEAT / 2) > 0.7) {
    say('Open hat', 'The open hat sits halfway between the kicks. It answers each kick, which keeps the beat bouncing.');
  }

  const basses = synths.filter((t) => t.instrument === 'offbeat-bass');
  for (const track of basses) {
    const notes = heard(track);
    const clear = share(notes, (n) => inBeat(n) !== 0);
    if (clear > 0.9 && share(notes, (n) => inBeat(n) === BEAT / 2) > 0.8) {
      say(track.name, 'The bass plays between the kicks, never on them. Both are low sounds, so taking turns keeps each one clear.');
    } else if (clear > 0.9) {
      say(track.name, 'The bass fills the three steps after every kick. That is the rolling bass of a trance drop.');
    } else if (kicks.length) {
      say(track.name, 'Some bass notes land on the kick. That can sound heavy, or muddy. Try moving them off the beat and compare.');
    }
  }

  const chords = [];
  for (const track of synths) {
    const names = [];
    let started = -1;
    for (let bar = 0; bar < bars && (started < 0 || bar < started + 8); bar++) {
      const triad = findTriad(notesInBar(project, track.id, from / BAR + bar)
        .filter((n) => n.length >= BEAT * 2).map((n) => n.pitch));
      if (triad && started < 0) started = bar;
      if (triad && names.at(-1) !== chordName(triad)) names.push(chordName(triad));
    }
    if (names.length > chords.length) chords.splice(0, chords.length, ...names);
  }
  if (chords.length > 1) {
    const minor = chords.filter((c) => c.endsWith('minor')).length;
    const mood = minor === chords.length ? 'All of them are minor, so the mood stays dark.'
      : minor ? 'Minor chords sound sad and major ones hopeful. Moving between them is what feels emotional.'
        : 'All of them are major, so the mood stays bright.';
    say('Chords', `The chords go ${chords.join(', ')}. ${mood}`);
  }

  const all = synths.flatMap(heard);
  if (all.length > 7 && share(all, (n) => isInKey(n.pitch, project.key)) === 1) {
    say('Key', `Every note belongs to ${project.key.root} ${project.key.scale}. That is why the parts agree with each other.`);
  }
  for (const track of synths.filter((t) => t.instrument === 'supersaw')) {
    const notes = heard(track);
    const held = notes.reduce((sum, n) => sum + n.length, 0);
    const busy = new Set(notes.map((n) => Math.floor(n.start / BAR))).size;
    if (notes.length <= busy * 6 && notes.length >= busy * 2 && held > busy * BEAT) {
      say(track.name, 'The melody uses few notes and gives them time. That makes it easier to remember and to sing.');
    }
  }
  const pumping = synths.filter((t) => t.params.pump >= 0.5);
  if (pumping.length && kicks.length) {
    say('Pump', `${pumping.map((t) => t.name).join(' and ')} ${pumping.length > 1 ? 'dip' : 'dips'} in volume under every kick. That makes room for the kick and gives the pumping feel.`);
  }
  if (project.bpm >= 128 && project.bpm <= 145) {
    say('Tempo', `${project.bpm} beats per minute is trance speed. It is fast enough for energy, and slow enough for long melodies.`);
  }
  const rising = project.automation.filter((c) => c.param === 'filter' && c.points.some((p, i) =>
    i && p.tick > from && c.points[i - 1].tick < to && p.value - c.points[i - 1].value > 0.15));
  if (rising.length) {
    const names = rising.map((c) => project.tracks.find((t) => t.id === c.track).name);
    say('Curves', `The filter opens on ${names.join(' and ')}. The sound gets brighter bit by bit, so you feel something coming.`);
  }
  if (synths.length + (drums.length ? 1 : 0) >= 4) {
    say('Layers', 'Each part has its own job and its own height: low bass, middle chords, high melody. That is how many parts fit together.');
  }
  return out;
}
