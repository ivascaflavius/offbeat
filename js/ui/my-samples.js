// Adding sounds from files: with a button, or by dropping them on the page.
import { INSTRUMENTS } from '../../data/instruments.js';
import { samples } from '../audio/samples.js';
import { addTrack } from '../state/arrange.js';
import { LIMITS } from '../state/project.js';
import { $, toast } from './dom.js';

const FIRST_ROW = 72; // new sounds go downwards from here

export function setUpSamples({ store, engine, openTrack, isBusy }) {
  async function add(files) {
    let { project } = store;
    let opened = null;
    if (!project.tracks.some((t) => INSTRUMENTS[t.instrument].kind === 'samples')) {
      const made = addTrack(project, 'samples');
      if (!made) {
        toast(`A song can have up to ${LIMITS.tracks} tracks.`);
        return;
      }
      ({ project } = made);
      opened = made.id;
    }
    const list = [...project.samples];
    for (const file of files) {
      if (list.length >= LIMITS.samples) {
        toast(`A song can have up to ${LIMITS.samples} samples.`);
        break;
      }
      try {
        const added = await samples.add(file);
        if (list.some((s) => s.id === added.id)) continue;
        const used = new Set(list.map((s) => s.pitch));
        let pitch = FIRST_ROW;
        while (used.has(pitch)) pitch--;
        list.push({ ...added, pitch });
      } catch (error) { toast(error.message); }
    }
    if (list.length === project.samples.length) return;
    list.sort((a, b) => b.pitch - a.pitch);
    store.commit({ ...project, samples: list });
    const track = opened ?? project.tracks.find((t) => INSTRUMENTS[t.instrument].kind === 'samples').id;
    openTrack(track);
    toast('Sound added. Tap its name to hear it, and its row to place it.');
  }

  $('sample-file').addEventListener('change', () => {
    const files = [...$('sample-file').files];
    $('sample-file').value = '';
    engine.unlock();
    add(files);
  });
  $('tool-sample').addEventListener('click', () => $('sample-file').click());

  addEventListener('dragover', (e) => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault(); });
  addEventListener('drop', (e) => {
    const files = [...(e.dataTransfer?.files ?? [])].filter((f) => f.type.startsWith('audio/') || /\.(wav|mp3|m4a|ogg|flac|aif+)$/i.test(f.name));
    if (!e.dataTransfer?.files.length) return;
    e.preventDefault();
    if (isBusy()) return;
    if (files.length) add(files);
    else toast('Drop sound files here, such as WAV or MP3.');
  });

  /** Decode what a song needs, and say so if something isn't on this device. */
  async function ready() {
    if (!store.project.samples.length) return;
    const missing = await samples.load(store.project);
    if (missing.length) toast(`${missing.join(', ')} ${missing.length > 1 ? 'are' : 'is'} not on this device. Open the song’s project file to get ${missing.length > 1 ? 'them' : 'it'} back.`);
  }
  store.addEventListener('open', ready);
  ready();
}
