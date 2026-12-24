// The Move screen: a checklist for taking this song into another music app.
import { GUIDES, guideFacts } from '../../data/guides.js';
import { INSTRUMENTS } from '../../data/instruments.js';
import { BAR, songEnd } from '../state/project.js';
import { midiTracks } from '../export/midi.js';
import { stemTracks } from '../export/pack.js';
import { fileName } from '../export/wav.js';
import { $, make, segments } from './dom.js';

const TICKS = 'offbeat-guide-v1';
const read = () => { try { return JSON.parse(localStorage.getItem(TICKS)) ?? {}; } catch { return {}; } };
const write = (value) => { try { localStorage.setItem(TICKS, JSON.stringify(value)); } catch { /* not remembered */ } };

export class MoveScreen {
  #guide = GUIDES[0];
  #mark;

  constructor() {
    const saved = GUIDES.find((g) => g.id === read().guide);
    const apple = /iPhone|iPad/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
    this.#guide = saved ?? GUIDES.find((g) => g.id === (apple ? 'garageband-ios' : /Mac/.test(navigator.userAgent) ? 'garageband-mac' : 'fl-studio'));
    this.#mark = segments($('move-apps'), GUIDES.map((g) => [g.id, g.name]), (id) => {
      this.#guide = GUIDES.find((g) => g.id === id);
      write({ ...read(), guide: id });
      this.draw();
    });
  }

  show(project) {
    this.project = project;
    this.draw();
  }

  draw() {
    const { project } = this;
    const guide = this.#guide;
    const stems = stemTracks(project);
    const facts = guideFacts(project, {
      stems, midi: midiTracks(project), synths: stems.filter((t) => INSTRUMENTS[t.instrument].kind === 'synth'),
      bars: Math.ceil(songEnd(project) / BAR), file: fileName(project.title, '').slice(0, -1),
    });
    this.#mark(guide.id);
    const ticked = new Set(read()[guide.id]);
    $('move-steps').replaceChildren(...guide.steps.map((step, i) => {
      const box = make('input', { type: 'checkbox', checked: ticked.has(i) });
      box.addEventListener('change', () => {
        if (box.checked) ticked.add(i);
        else ticked.delete(i);
        write({ ...read(), [guide.id]: [...ticked] });
      });
      return make('li', {}, make('label', {}, box,
        make('span', {}, make('b', { textContent: step.title }), make('span', { textContent: step.text(facts) }))));
    }));
    $('move-help').hidden = !guide.help;
    if (guide.help) $('move-help').href = guide.help;
  }
}
