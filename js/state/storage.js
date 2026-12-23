// Autosave in IndexedDB. Saving never blocks or breaks editing: failures are reported, not thrown.

const DB = 'offbeat';
const STORE = 'projects';
const CURRENT = 'current';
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

export const loadCurrent = () => run('readonly', (s) => s.get(CURRENT));

export function autosave(store, onStatus) {
  let timer = 0;
  let askedToPersist = false;

  const save = async () => {
    clearTimeout(timer);
    timer = 0;
    try {
      await run('readwrite', (s) => s.put(store.project, CURRENT));
      onStatus(true);
      if (!askedToPersist) {
        askedToPersist = true;
        navigator.storage?.persist?.().catch(() => {});
      }
    } catch {
      onStatus(false);
    }
  };

  store.addEventListener('change', () => {
    clearTimeout(timer);
    timer = setTimeout(save, SAVE_DELAY);
  });
  // Leaving the page must not lose the last second of work.
  const flush = () => { if (timer) save(); };
  addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
}
