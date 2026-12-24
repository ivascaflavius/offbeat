// "Give me an idea": hear three variations of the open pattern, then keep one or none.
import { ideas } from '../music/ideas.js';
import { BAR, withNotes } from '../state/project.js';
import { $, make, press, toast } from './dom.js';

export function setUpIdeas({ store, engine, editorOf }) {
  let seed = 1;
  let options = [];
  let chosen = -1;
  let target = null; // { patternId, trackId, block }

  const variant = (i) => (i < 0 ? store.project : withNotes(store.project, target.patternId, options[i].notes));

  function choose(i) {
    chosen = i;
    [...$('ideas-list').children].forEach((b, k) => press(b, k === i + 1));
    engine.hear(variant(i));
    if (!engine.playing) engine.play(target.block?.start ?? 0);
    $('ideas-keep').disabled = i < 0;
  }

  function draw() {
    const { project } = store;
    const track = project.tracks.find((t) => t.id === target.trackId);
    const pattern = project.patterns.find((p) => p.id === target.patternId);
    options = ideas(project, track, pattern, seed, (target.block?.start ?? 0) / BAR);
    $('ideas-list').replaceChildren(
      make('button', { textContent: 'As it is', onclick: () => choose(-1) }),
      ...options.map((_, i) => make('button', { textContent: `Idea ${i + 1}`, onclick: () => choose(i) })),
    );
    choose(-1);
  }

  $('tool-idea').addEventListener('click', () => {
    const editor = editorOf();
    target = { patternId: editor.patternId, trackId: editor.trackId, block: editor.block };
    // Starting from the pattern's own notes gives the same first ideas for the same music.
    seed = editor.notes.reduce((h, n) => (Math.imul(h, 31) + n.pitch * 7 + n.start) >>> 0, 7) % 1e6;
    draw();
    $('ideas').showModal();
  });
  $('ideas-more').addEventListener('click', () => {
    seed = (options.at(-1)?.seed ?? seed) + 1;
    draw();
  });
  $('ideas-keep').addEventListener('click', () => {
    store.commit(variant(chosen));
    $('ideas').close();
    toast('Idea added. Undo brings the old notes back.');
  });
  $('ideas').addEventListener('close', () => engine.hear(store.project));
}
