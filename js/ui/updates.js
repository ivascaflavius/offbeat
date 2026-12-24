// Installing the app, and moving to a newer version without interrupting anyone.
let registration = null;
let switching = false;
let installEvent = null;
let changed = () => {};

// Local copies, which have a port, skip the service worker, so an edited file is always what
// you see. Add ?sw to the address to try it anyway.
const isPublished = () => location.port === '' || new URLSearchParams(location.search).has('sw');

export const isInstalled = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
/** On an iPhone or iPad, apps are added to the home screen by hand, whatever the browser. */
export const isApple = () => /iPhone|iPad|iPod/.test(navigator.userAgent)
  || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
export const canInstall = () => !isInstalled() && (Boolean(installEvent) || isApple());

/** onChange runs when an update is ready, or when installing becomes possible. */
export async function startUpdates(onChange) {
  changed = onChange;
  addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    installEvent = event;
    changed();
  });
  addEventListener('appinstalled', () => {
    installEvent = null;
    navigator.storage?.persist?.().catch(() => {});
    changed();
  });
  changed();
  if (!('serviceWorker' in navigator) || !isPublished()) return;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (switching) location.reload(); });
  try {
    registration = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
  } catch {
    return; // private windows may refuse. Everything still works online.
  }
  registration.addEventListener('updatefound', () => {
    registration.installing?.addEventListener('statechange', () => changed());
  });
  changed();
}

/** The first visit has nothing to update from. */
export const updateReady = () => Boolean(registration?.waiting && navigator.serviceWorker.controller);

export const lookForUpdate = () => registration?.update().catch(() => {});

/** Reloads into the new version. False if another tab is still using the old one. */
export async function switchToUpdate() {
  const channel = new MessageChannel();
  const answer = new Promise((resolve) => {
    channel.port1.onmessage = (event) => resolve(event.data);
    setTimeout(() => resolve(false), 2000);
  });
  switching = true;
  registration.waiting.postMessage('switch', [channel.port2]);
  switching = await answer;
  return switching;
}

export async function install() {
  const event = installEvent;
  if (!event) return;
  installEvent = null; // it can only be used once
  event.prompt();
  await event.userChoice;
  changed();
}
