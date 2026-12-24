// Small things that make a web page behave on a phone.
const MINUTES = 15; // without a touch, the screen may sleep as usual

let lock = null;
let wanted = false;
let resting = false; // nobody has touched the device for that long
let timer = 0;

async function request() {
  if (!wanted || resting || lock || document.hidden || !navigator.wakeLock) return;
  try {
    const got = await navigator.wakeLock.request('screen');
    if (!wanted || resting || lock) {
      got.release();
      return;
    }
    lock = got;
    got.addEventListener('release', () => { if (lock === got) lock = null; });
  } catch { /* low battery, or not allowed: the screen dims as usual */ }
}
function release() {
  lock?.release();
  lock = null;
}
function stir() {
  clearTimeout(timer);
  resting = false;
  if (!wanted) return;
  timer = setTimeout(() => {
    resting = true;
    release();
  }, MINUTES * 60000);
  request();
}

/** Keep the screen lit, for as long as somebody is there. */
export function keepAwake(on) {
  if (on === wanted) return;
  wanted = on;
  stir();
  if (!on) release();
}

export function setUpDevice() {
  for (const type of ['pointerdown', 'keydown']) addEventListener(type, stir, { capture: true, passive: true });
  // The browser drops the lock when the page is hidden, so ask again on return.
  document.addEventListener('visibilitychange', () => { if (!document.hidden) stir(); });
  // Holding a button should not open a menu, and Safari should not zoom a page of its own accord.
  document.addEventListener('contextmenu', (e) => { if (!e.target.closest('input, a')) e.preventDefault(); });
  document.addEventListener('gesturestart', (e) => e.preventDefault());
}
