// The Export dialog.
import { BAR, secondsPerTick, songEnd } from '../state/project.js';
import { isAudible } from '../audio/mixer.js';
import { renderLoop, renderSong } from '../audio/render.js';
import { download, encodeWav, fileName } from '../export/wav.js';
import { $, segments, toast } from './dom.js';

const RATE = 44100;
const clock = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.round(seconds % 60)).padStart(2, '0')}`;

export function setUpExporter({ store, engine, onExport }) {
  let what = 'song';
  let repeats = 4;
  const markWhat = segments($('export-what'), [['song', 'Whole song'], ['loop', 'Loop']], (v) => { what = v; describe(); });
  const markRepeats = segments($('repeats'), [1, 2, 4, 8].map((n) => [n, String(n)]), (n) => { repeats = n; describe(); });

  function describe() {
    const { loop, bpm } = store.project;
    const perTick = secondsPerTick(bpm);
    markWhat(what);
    markRepeats(repeats);
    $('repeats-field').hidden = what === 'song';
    $('export-note').textContent = what === 'song'
      ? `About ${clock(songEnd(store.project) * perTick + 4.5)} long, with room for the last echo to fade.`
      : `Bars ${loop.start / BAR + 1} to ${Math.ceil((loop.start + loop.length) / BAR)}, about ${clock(loop.length * perTick * repeats)} long. It repeats without a gap.`;
  }

  $('export-open').addEventListener('click', () => {
    const { loop } = store.project;
    what = loop.on ? 'loop' : 'song';
    describe();
    $('exporter').showModal();
  });

  $('export-go').addEventListener('click', async () => {
    const { project } = store;
    const heard = project.tracks.filter((t) => isAudible(project, t));
    if (!heard.some((t) => project.patterns.some((p) => p.track === t.id && p.notes.length))) {
      toast('There is nothing to hear yet. Add some notes first.');
      return;
    }
    const button = $('export-go');
    const bar = $('export-progress');
    engine.stop();
    button.disabled = $('export-cancel').disabled = true;
    button.textContent = 'Exporting…';
    bar.hidden = false;
    bar.value = 0;
    try {
      const render = what === 'song' ? renderSong : renderLoop;
      const audio = await render(project, RATE, (done) => { bar.value = done; });
      download(encodeWav(audio, RATE, what === 'song' ? 1 : repeats), fileName(project.title, 'wav'));
      $('exporter').close();
      toast('WAV exported.');
      onExport('export');
    } catch {
      toast('The export did not finish. Close other tabs and try again.');
    } finally {
      button.disabled = $('export-cancel').disabled = false;
      button.textContent = 'Export WAV';
      bar.hidden = true;
    }
  });
}
