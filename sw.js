// Makes the app installable and usable offline. One build is saved as a whole and used as a
// whole, so files of two versions never mix. A new build is saved in the background and waits;
// the page says when to switch (js/ui/updates.js), which it only does from Home.
//
// Publishing replaces BUILD, which is what makes the browser see an update.
// tests/release.test.js checks that FILES is complete.

const BUILD = 'dev';
const PREFIX = 'offbeat-'; // other apps share this github.io address, and so the same cache storage
const CACHE = PREFIX + BUILD;

const FILES = [
  './',
  'index.html',
  'LICENSE',
  'manifest.webmanifest',
  'css/app.css',
  'css/tokens.css',
  'data/demo.js',
  'data/guides.js',
  'data/instruments.js',
  'data/lessons.js',
  'data/long-way-up.js',
  'data/more-songs.js',
  'data/song-kit.js',
  'fonts/LEXEND-LICENSE.txt',
  'fonts/lexend-latin-ext.woff2',
  'fonts/lexend-latin.woff2',
  'icons/icon-180.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon.svg',
  'js/app.js',
  'js/audio/click.js',
  'js/audio/clock-worker.js',
  'js/audio/drums.js',
  'js/audio/engine.js',
  'js/audio/freeze.js',
  'js/audio/mixer.js',
  'js/audio/performer.js',
  'js/audio/render.js',
  'js/audio/samples.js',
  'js/audio/synth.js',
  'js/audio/transitions.js',
  'js/editor/beat-grid.js',
  'js/editor/curves.js',
  'js/editor/grid-view.js',
  'js/editor/pattern-view.js',
  'js/editor/piano-roll.js',
  'js/editor/ring.js',
  'js/editor/timeline.js',
  'js/export/midi.js',
  'js/export/notes-file.js',
  'js/export/pack.js',
  'js/export/wav.js',
  'js/export/zip.js',
  'js/learn/coach.js',
  'js/learn/course.js',
  'js/learn/rhythm.js',
  'js/learn/trainer.js',
  'js/music/chords.js',
  'js/music/explain.js',
  'js/music/ideas.js',
  'js/music/random.js',
  'js/music/scales.js',
  'js/state/arrange.js',
  'js/state/project.js',
  'js/state/share.js',
  'js/state/storage.js',
  'js/state/store.js',
  'js/ui/device.js',
  'js/ui/dom.js',
  'js/ui/exporter.js',
  'js/ui/ideas-dialog.js',
  'js/ui/keyboard.js',
  'js/ui/learn-screen.js',
  'js/ui/midi-in.js',
  'js/ui/mixer-panel.js',
  'js/ui/move-screen.js',
  'js/ui/my-samples.js',
  'js/ui/pads.js',
  'js/ui/screens.js',
  'js/ui/share-dialog.js',
  'js/ui/songs.js',
  'js/ui/sound-panel.js',
  'js/ui/updates.js',
  'js/version.js',
];

self.addEventListener('install', (event) => {
  // 'reload' goes past the browser's own cache, which may hold older files.
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES.map((file) => new Request(file, { cache: 'reload' })))));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys()
    .then((names) => Promise.all(names.filter((name) => name.startsWith(PREFIX) && name !== CACHE).map((name) => caches.delete(name))))
    .then(() => self.clients.claim()));
});

// Another open tab may be in the middle of something, still using the old files.
self.addEventListener('message', (event) => {
  if (event.data !== 'switch') return;
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((tabs) => {
    const alone = tabs.filter((tab) => tab.url.startsWith(self.registration.scope)).length <= 1;
    event.ports[0]?.postMessage(alone);
    return alone && self.skipWaiting();
  }));
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return; // other sites are never saved
  event.respondWith(caches.open(CACHE)
    .then((cache) => cache.match(request.mode === 'navigate' ? './' : request, { ignoreSearch: true }))
    .then((saved) => saved || fetch(request)));
});
