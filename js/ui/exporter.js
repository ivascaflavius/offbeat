// The Export dialog.
import { BAR, secondsPerTick, songEnd } from '../state/project.js';
import { renderLoop, renderSong } from '../audio/render.js';
import { makePack, stemTracks } from '../export/pack.js';
import { samples } from '../audio/samples.js';
import { download, encodeWav, fileName } from '../export/wav.js';
import { $, segments, toast } from './dom.js';

const RATE = 44100;
const TAIL = 4.5;
const clock = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.round(seconds % 60)).padStart(2, '0')}`;

/** onExport is told 'export' or 'pack'. onGuide opens the guide for moving to another app. */
export function setUpExporter({ store, engine, onExport, onGuide }) {
  let what = 'song';
  let repeats = 4;
  let wet = true;
  let stop = null;
  const markWhat = segments($('export-what'), [['song', 'Whole song'], ['loop', 'Loop'], ['pack', 'Move pack']], (v) => { what = v; describe(); });
  const markRepeats = segments($('repeats'), [1, 2, 4, 8].map((n) => [n, String(n)]), (n) => { repeats = n; describe(); });
  const markWet = segments($('stem-effects'), [[true, 'With effects'], [false, 'Without']], (v) => { wet = v; describe(); });
  const action = () => (what === 'pack' ? 'Export pack' : 'Export WAV');

  function describe() {
    const { loop, bpm } = store.project;
    const perTick = secondsPerTick(bpm);
    const seconds = songEnd(store.project) * perTick + TAIL;
    markWhat(what);
    markRepeats(repeats);
    markWet(wet);
    $('repeats-field').hidden = what !== 'loop';
    $('stems-field').hidden = what !== 'pack';
    $('export-go').textContent = action();
    const stems = stemTracks(store.project).length;
    $('export-note').textContent = {
      song: `One stereo file, about ${clock(seconds)} long, with room for the last echo to fade.`,
      loop: `Bars ${loop.start / BAR + 1} to ${Math.ceil((loop.start + loop.length) / BAR)}, about ${clock(loop.length * perTick * repeats)} long. It repeats without a gap.`,
      pack: `For GarageBand, FL Studio and other apps: ${stems} separate tracks, the notes as MIDI, and a sheet with tempo, key and chords. About ${Math.max(1, Math.round((stems * seconds * RATE * 4) / 1e6))} MB. MIDI holds notes, not sounds, so the tracks will sound different there until you choose instruments.`,
    }[what];
  }

  $('export-open').addEventListener('click', () => {
    const { loop } = store.project;
    if (what !== 'pack') what = loop.on ? 'loop' : 'song';
    describe();
    $('exporter').showModal();
  });
  $('export-cancel').addEventListener('click', () => stop?.abort());
  // Closing the dialog another way, such as with Escape or Back, also stops the work.
  $('exporter').addEventListener('close', () => stop?.abort());

  $('export-go').addEventListener('click', async () => {
    const { project } = store;
    if (!stemTracks(project).length) {
      toast('There is nothing to hear yet. Add some notes first.');
      return;
    }
    const button = $('export-go');
    const bar = $('export-progress');
    const kind = what;
    engine.stop();
    const job = new AbortController();
    stop = job;
    button.disabled = true;
    button.textContent = 'Exporting…';
    bar.hidden = false;
    bar.value = 0;
    const onProgress = (done) => { if (stop === job) bar.value = done; };
    try {
      await samples.load(project);
      let blob;
      if (kind === 'pack') blob = await makePack(project, { wet, onProgress, signal: job.signal });
      else {
        const audio = await (kind === 'song' ? renderSong : renderLoop)(project, RATE, onProgress);
        blob = encodeWav(audio, RATE, kind === 'song' ? 1 : repeats);
      }
      job.signal.throwIfAborted();
      stop = null;
      download(blob, kind === 'pack' ? fileName(`${project.title} - Offbeat pack`, 'zip') : fileName(project.title, 'wav'));
      $('exporter').close();
      if (kind === 'pack') toast('Pack exported.', { label: 'Open the guide', run: onGuide });
      else toast('WAV exported.');
      onExport(kind === 'pack' ? 'pack' : 'export');
    } catch {
      if (!job.signal.aborted) toast('The export did not finish. Close other tabs and try again.');
    } finally {
      if (stop === job) stop = null;
      button.disabled = false;
      button.textContent = action();
      bar.hidden = true;
    }
  });
}
