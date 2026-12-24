// The Move pack: every track as its own audio file, plus MIDI, notes and the project itself.
import { songNotes } from '../state/project.js';
import { isAudible } from '../audio/mixer.js';
import { samples } from '../audio/samples.js';
import { renderSong } from '../audio/render.js';
import { encodeMidi } from './midi.js';
import { writeNotes } from './notes-file.js';
import { encodeWav, fileName } from './wav.js';
import { makeZip } from './zip.js';

const RATE = 44100;

export const stemTracks = (project) =>
  project.tracks.filter((t) => isAudible(project, t) && songNotes(project, t.id).length);

/** One track alone. Dry stems leave out the effects a person would add again in their own app. */
export function soloed(project, trackId, wet) {
  return {
    ...project,
    tracks: project.tracks.map((t) => ({
      ...t, solo: t.id === trackId, mute: false,
      params: wet ? t.params : { ...t.params, reverb: 0, echo: 0, pump: 0 },
    })),
    automation: wet ? project.automation : project.automation.filter((c) => c.param !== 'reverb' && c.param !== 'echo'),
  };
}

/** onProgress gets 0 to 1. Rejects with an AbortError when the signal says stop. */
export async function makePack(project, { wet = true, onProgress = () => {}, signal } = {}) {
  const tracks = stemTracks(project);
  const files = [];
  const base = fileName(project.title, '').slice(0, -1);
  for (const [i, track] of tracks.entries()) {
    signal?.throwIfAborted();
    const audio = await renderSong(soloed(project, track.id, wet), RATE, (done) => onProgress((i + done) / tracks.length));
    const name = `${String(i + 1).padStart(2, '0')} ${fileName(track.name, 'wav')}`;
    files.push({ name: `${base}/Stems/${name}`, blob: encodeWav(audio, RATE) });
  }
  signal?.throwIfAborted();
  files.push(
    { name: `${base}/${base}.mid`, blob: new Blob([encodeMidi(project)], { type: 'audio/midi' }) },
    { name: `${base}/Notes.txt`, blob: new Blob(['\ufeff', writeNotes(project, { stems: tracks, wet })], { type: 'text/plain' }) },
    { name: `${base}/${base}.offbeat.json`, blob: new Blob([JSON.stringify(project.samples.length ? { ...project, sounds: await samples.pack(project) } : project)], { type: 'application/json' }) },
  );
  return makeZip(files);
}
