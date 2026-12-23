// The Songs dialog: saved songs, new ones, and project files.
import { INSTRUMENTS } from '../../data/instruments.js';
import { demoProject, emptyProject } from '../../data/demo.js';
import { longWayUp } from '../../data/long-way-up.js';
import { checkProject } from '../state/project.js';
import { deleteSong, listSongs } from '../state/storage.js';
import { download, fileName } from '../export/wav.js';
import { $, make, toast } from './dom.js';

const MAX_FILE = 5 * 1024 * 1024;
const check = (raw) => checkProject(raw, INSTRUMENTS);

export function setUpSongs({ store, saver, onOpen }) {
  const open = async (raw, id) => {
    await saver.open(check(raw), id);
    $('songs').close();
    onOpen();
  };

  async function refresh() {
    let songs = [];
    try { songs = await listSongs(); } catch { /* storage is off */ }
    const mine = $('songs-mine');
    if (!songs.length) {
      mine.replaceChildren(make('p', { className: 'note', textContent: 'Songs you change are saved here, on this device.' }));
      return;
    }
    mine.replaceChildren(make('div', { className: 'list' }, ...songs.map(({ id, project, savedAt }) => {
      const when = savedAt ? new Date(savedAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'Earlier';
      const button = make('button', {
        onclick: () => open(project, id).catch((e) => toast(e.message)),
      }, make('b', { textContent: project.title }), make('small', { textContent: id === saver.id ? `Open now. Saved ${when}` : when }));
      const remove = make('button', { textContent: 'Delete' });
      let sure = false;
      remove.onclick = async () => {
        if (!sure) {
          sure = true;
          remove.textContent = 'Sure?';
          setTimeout(() => { sure = false; remove.textContent = 'Delete'; }, 4000);
          return;
        }
        await deleteSong(id);
        if (id === saver.id) await saver.open(check(demoProject()));
        refresh();
      };
      remove.setAttribute('aria-label', `Delete ${project.title}`);
      return make('div', { className: 'row' }, button, remove);
    })));
  }

  async function show() {
    await saver.flush();
    await refresh();
    $('songs').showModal();
  }

  $('new-sample').addEventListener('click', () => open(longWayUp()));
  $('new-demo').addEventListener('click', () => open(demoProject()));
  $('new-empty').addEventListener('click', () => open(emptyProject()));
  $('open-file').addEventListener('click', () => $('file').click());
  $('file').addEventListener('change', async () => {
    const [file] = $('file').files;
    $('file').value = '';
    if (!file) return;
    try {
      if (file.size > MAX_FILE) throw new Error('This file is too big to be an Offbeat project.');
      let raw = null;
      try { raw = JSON.parse(await file.text()); } catch { /* checkProject explains */ }
      await open(raw);
    } catch (error) {
      toast(error.message);
    }
  });

  return {
    show,
    startEmpty: () => open(emptyProject()),
    saveFile() {
      const json = JSON.stringify(store.project);
      download(new Blob([json], { type: 'application/json' }), fileName(store.project.title, 'offbeat.json'));
      toast('Project file saved.');
    },
  };
}

/** The song to start with: the last one saved, or the starter loop. */
export async function firstSong(loadLast) {
  try {
    const last = await loadLast();
    if (last) return { id: last.id, project: check(last.project), saved: true };
  } catch { /* unreadable: start afresh */ }
  return { project: check(demoProject()), saved: false };
}
