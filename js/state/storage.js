// Autosave in IndexedDB. Saving never blocks or breaks editing: failures are reported, not thrown.

const DB = 'offbeat';
const STORE = 'projects';
const LAST = 'offbeat-last-song';
const SAVE_DELAY = 1000;

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error('Storage is blocked'));
  });
}

async function run(mode, action) {
  const db = await openDb();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = action(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

// The first version kept a bare project under the key "current". It still opens.
const unwrap = (id, value) => (value ? { id, project: value.project ?? value, savedAt: value.savedAt ?? 0 } : null);

export const loadSong = async (id) => unwrap(id, await run('readonly', (s) => s.get(id)));
export const deleteSong = (id) => run('readwrite', (s) => s.delete(id));

/** Every saved song, newest first. */
export async function listSongs() {
  const [ids, values] = await Promise.all([
    run('readonly', (s) => s.getAllKeys()), run('readonly', (s) => s.getAll()),
  ]);
  return ids.map((id, i) => unwrap(id, values[i])).sort((a, b) => b.savedAt - a.savedAt);
}

export async function loadLastSong() {
  let id = null;
  try { id = localStorage.getItem(LAST); } catch { /* storage is off */ }
  return (id && await loadSong(id)) || (await listSongs())[0] || null;
}

export class Autosave {
  #timer = 0;
  #asked = false;
  id = crypto.randomUUID?.() ?? String(Date.now());

  constructor(store, onStatus) {
    this.store = store;
    this.onStatus = onStatus;
    store.addEventListener('edit', () => {
      clearTimeout(this.#timer);
      this.#timer = setTimeout(() => this.save(), SAVE_DELAY);
    });
    // Leaving the page must not lose the last second of work.
    addEventListener('pagehide', () => this.flush());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.flush(); });
  }

  /** Open a project. Without an id it is a new song, saved at its first edit. */
  async open(project, id = crypto.randomUUID?.() ?? String(Date.now())) {
    await this.flush();
    this.id = id;
    this.#remember();
    this.store.open(project);
  }

  flush() { return this.#timer ? this.save() : Promise.resolve(); }

  #remember() { try { localStorage.setItem(LAST, this.id); } catch { /* not remembered */ } }

  async save() {
    clearTimeout(this.#timer);
    this.#timer = 0;
    const { id } = this;
    try {
      const value = { project: this.store.project, savedAt: Date.now() };
      await run('readwrite', (s) => s.put(value, id));
      this.#remember();
      this.onStatus(true);
      if (!this.#asked) {
        this.#asked = true;
        navigator.storage?.persist?.().catch(() => {});
      }
    } catch {
      this.onStatus(false);
    }
  }
}
