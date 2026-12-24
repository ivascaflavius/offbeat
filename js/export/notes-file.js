// A plain text sheet about the song: everything needed to rebuild it somewhere else.
import { CONTROLS, INSTRUMENTS } from '../../data/instruments.js';
import { BAR, getCurve, secondsPerTick, songEnd, songNotes } from '../state/project.js';
import { sectionRanges } from '../state/arrange.js';
import { chordName, findTriad, notesInBar } from '../music/chords.js';

const clock = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
const percent = (v) => `${Math.round(v * 100)}%`;

/** The chord of each bar, from whichever track spells it out: ['A minor', null, ...]. */
export function chordsByBar(project) {
  const synths = project.tracks.filter((t) => INSTRUMENTS[t.instrument].kind === 'synth');
  return Array.from({ length: Math.ceil(songEnd(project) / BAR) }, (_, bar) => {
    for (const track of synths) {
      const triad = findTriad(notesInBar(project, track.id, bar).filter((n) => n.length >= BAR / 2).map((n) => n.pitch));
      if (triad) return chordName(triad);
    }
    return null;
  });
}

/** The shortest run of chords that repeats, as written above a lead sheet. */
export function progression(project) {
  const chords = chordsByBar(project);
  const from = chords.findIndex(Boolean);
  if (from < 0) return [];
  const played = chords.slice(from, from + 16);
  for (const length of [1, 2, 4, 8]) {
    if (played.length >= length && played.every((c, i) => c === played[i % length])) return played.slice(0, length);
  }
  return played.slice(0, 8);
}

export function writeNotes(project, { stems = [], wet = true } = {}) {
  const seconds = (tick) => tick * secondsPerTick(project.bpm);
  const lines = [
    project.title,
    '',
    `Tempo      ${project.bpm} BPM, 4/4`,
    ...(project.swing ? [`Swing      ${percent(project.swing)}`] : []),
    `Key        ${project.key.root} ${project.key.scale}`,
    `Length     ${Math.ceil(songEnd(project) / BAR)} bars, ${clock(seconds(songEnd(project)))}`,
  ];
  const chords = progression(project);
  if (chords.length) lines.push(`Chords     ${chords.map((c) => c ?? '(open)').join(' | ')}`);

  if (project.sections.length) {
    lines.push('', 'SECTIONS', '');
    for (const { name, from, to } of sectionRanges(project)) {
      lines.push(`Bar ${String(from / BAR + 1).padEnd(4)} ${clock(seconds(from))}   ${name ?? 'Start'} (${(to - from) / BAR} bars)`);
    }
  }

  lines.push('', 'TRACKS', '');
  for (const track of project.tracks) {
    if (!songNotes(project, track.id).length) continue;
    const preset = INSTRUMENTS[track.instrument];
    lines.push(`${track.name}${track.name === preset.name ? '' : ` (${preset.name})`}: ${preset.about.toLowerCase()}`);
    const pan = track.pan ? `, ${percent(Math.abs(track.pan))} ${track.pan < 0 ? 'left' : 'right'}` : '';
    lines.push(`  Volume ${percent(track.volume)}${pan}`);
    const settings = CONTROLS.filter((c) => c.param in track.params).map((c) =>
      `${c.name} ${getCurve(project, track.id, c.param) ? 'follows a curve' : percent(track.params[c.param])}`);
    lines.push(`  ${settings.join(', ')}`);
    for (const param of ['volume', 'filter', 'reverb', 'echo']) {
      const curve = getCurve(project, track.id, param);
      if (curve) lines.push(`  ${param[0].toUpperCase()}${param.slice(1)} curve: ${curve.points.map((p) => `${percent(p.value)} at bar ${Math.floor(p.tick / BAR) + 1}`).join(', ')}`);
    }
  }

  if (stems.length) {
    lines.push('', 'FILES', '',
      'Every stem starts at bar 1 and has the same length, so line them all up at the very beginning.',
      wet ? 'The stems include reverb, echo and pump.' : 'The stems are dry: no reverb, echo or pump. Add your own.',
      'The MIDI file holds the notes, not the sounds. Choose an instrument for each track.',
      'Transitions are sound effects, so they come as a stem only.');
  }
  lines.push('', 'Made with Offbeat: https://ivascaflavius.github.io/offbeat/', '');
  return lines.join('\r\n');
}
