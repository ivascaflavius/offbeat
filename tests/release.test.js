// What a release depends on. A file missing from a hand-written list would otherwise only show
// up as a blank page for somebody who is offline.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { APP_VERSION } from '../js/version.js';
import { backAction } from '../js/ui/screens.js';

const url = (path) => new URL(`../${path}`, import.meta.url);
const read = (path) => readFileSync(url(path), 'utf8');
const sw = read('sw.js');
const listed = [...sw.match(/FILES = \[([^\]]*)\]/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
const workflow = read('.github/workflows/pages.yml');
const copied = workflow.match(/cp -r (.*?) _site/)[1].split(' ');

test('the version is the same everywhere', () => {
  assert.match(APP_VERSION, /^\d+\.\d+\.\d+$/);
  assert.equal(JSON.parse(read('package.json')).version, APP_VERSION);
  assert.equal(JSON.parse(read('package-lock.json')).version, APP_VERSION);
});

test('the offline copy holds every file, and nothing that is not there', () => {
  const files = ['css', 'data', 'fonts', 'icons', 'js'].flatMap((folder) => readdirSync(url(folder), { recursive: true })
    .map((f) => `${folder}/${String(f).replaceAll('\\', '/')}`).filter((f) => /\.\w+$/.test(f)));
  assert.deepEqual(files.filter((f) => !listed.includes(f)), [], 'missing from sw.js');
  assert.deepEqual(listed.filter((f) => f !== './' && !existsSync(url(f))), [], 'listed but not there');
  for (const { src } of JSON.parse(read('manifest.webmanifest')).icons) assert.ok(listed.includes(src), src);
});

test('publishing copies everything, and stamps the build', () => {
  assert.deepEqual([...listed, 'sw.js'].map((f) => f.split('/')[0]).filter((f) => f !== '.' && !copied.includes(f)), []);
  assert.match(sw, /const BUILD = 'dev';/);
  assert.ok(workflow.includes("s/const BUILD = 'dev'/"));
});

test('the picture shown when the link is shared exists and gets published', () => {
  const image = read('index.html').match(/og:image" content="https:\/\/[^/]+\/[^/]+\/([^"]+)"/)[1];
  assert.ok(existsSync(url(image)), image);
  assert.ok(workflow.includes(`cp ${image} _site/`), image);
});

test('no address starts at the root, which is another site on GitHub Pages', () => {
  assert.doesNotMatch(read('index.html'), /(?:src|href)="\/(?!\/)/);
  assert.doesNotMatch(read('css/tokens.css') + read('css/app.css'), /url\(['"]?\//);
});

test('Back closes a dialog first, then returns, and only leaves from Home', () => {
  assert.equal(backAction({ screen: 'studio', dialog: true }), 'close-dialog');
  assert.equal(backAction({ screen: 'home', dialog: true }), 'close-dialog');
  for (const screen of ['studio', 'learn', 'rhythm', 'move']) assert.equal(backAction({ screen, dialog: false }), 'go-back');
  assert.equal(backAction({ screen: 'home', dialog: false }), 'leave');
});
