// Opens the real app in Chromium: npm run test:browser. Pictures of failures go to tests/out.
// A name after the command runs only the tests that contain it: npm run test:browser offline
import { mkdirSync, rmSync } from 'node:fs';
import { chromium } from 'playwright';
import { launchOptions, serve } from './server.js';
import { problems, SIZES } from './layout.js';

const OUT = 'tests/out';
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
const { address, builds, close } = await serve();
const browser = await chromium.launch(launchOptions);
const only = process.argv[2] ?? '';
let failed = 0;

const ok = (value, message) => { if (!value) throw new Error(message); };
const same = (a, b, message) => ok(JSON.stringify(a) === JSON.stringify(b), `${message}: ${JSON.stringify(a)} is not ${JSON.stringify(b)}`);

async function open({ width = 384, height = 780, touch = true, at = '', context: given } = {}) {
  const context = given ?? await browser.newContext({
    viewport: { width, height }, hasTouch: touch, isMobile: touch, acceptDownloads: true, reducedMotion: 'reduce',
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') page.errors.push(m.text()); });
  await page.goto(address + at);
  await page.waitForSelector('html[data-ready]');
  return page;
}
const savedSong = (page) => page.evaluate(async () => {
  const { loadLastSong } = await import(new URL('js/state/storage.js', document.baseURI));
  return (await loadLastSong())?.project ?? null;
});

async function test(name, run) {
  if (!name.toLowerCase().includes(only.toLowerCase())) return;
  const began = Date.now();
  const pages = [];
  const opener = async (options) => {
    const page = await open(options);
    pages.push(page);
    return page;
  };
  try {
    const note = await run(opener);
    const errors = pages.flatMap((p) => p.errors);
    ok(!errors.length, `errors on the page: ${errors.join('; ')}`);
    console.log(`pass  ${name}${note ? ` (${note})` : ''}, ${((Date.now() - began) / 1000).toFixed(1)} s`);
  } catch (error) {
    failed++;
    console.log(`FAIL  ${name}\n      ${error.message.split('\n').slice(0, 12).join('\n      ')}`);
    for (const [i, page] of pages.entries()) {
      await page.screenshot({ path: `${OUT}/${name.replace(/\W+/g, '-')}-${i}.png` }).catch(() => {});
    }
  }
  for (const page of pages) await page.context().close().catch(() => {});
}

await test('Sounds, timing and mixing', async () => {
  const page = await browser.newPage();
  await page.goto(`${address}tests/`);
  await page.waitForSelector('html[data-done]', { timeout: 300000 });
  const fails = await page.locator('.fail').allInnerTexts();
  ok(!fails.length, fails.join('\n'));
  const passed = await page.locator('.pass').count();
  await page.close();
  return `${passed} checks`;
});

await test('Every lesson can be finished', async (start) => {
  const page = await start();
  await page.tap('#home-learn');
  for (let lesson = 1; lesson <= 16; lesson++) {
    await page.tap('#learn-next');
    await page.waitForSelector('#studio.lesson.active');
    await page.waitForTimeout(150);
    await page.tap('#coach-next');
    for (let step = 0; (await page.innerText('#coach-next')) !== 'Keep it'; step++) {
      ok(step < 14, `lesson ${lesson} does not end: ${await page.innerText('#coach-say')}`);
      if ((await page.innerText('#coach-next')) === 'Next') await page.tap('#coach-next');
      else if (await page.locator('#coach-open').isVisible()) {
        await page.tap('#coach-open');
        await page.tap('#move-back');
      } else if (lesson === 16) {
        await page.tap('#export-open');
        await page.tap('#export-what [data-value=pack]');
        const [download] = await Promise.all([page.waitForEvent('download', { timeout: 280000 }), page.tap('#export-go')]);
        ok(download.suggestedFilename().endsWith('.zip'), 'the pack is not a ZIP file');
        await page.waitForTimeout(900);
      } else {
        // Two tries without doing anything bring the hint, then "Show me".
        await page.tap('#coach-next');
        await page.tap('#coach-next');
        if (await page.locator('#coach-hint').isVisible()) await page.tap('#coach-hint');
        await page.tap('#coach-show');
      }
      await page.waitForTimeout(120);
    }
    await page.tap('#coach-next');
    await page.waitForSelector('#learn.active');
  }
  ok((await page.innerText('#learn-say')).includes('finished'), 'the path is not finished');
});

await test('An edit is saved, undone and still there after a reload', async (start) => {
  const page = await start();
  await page.tap('#home-play');
  await page.tap('#play');
  const box = await page.locator('#grid').boundingBox();
  const before = (await page.evaluate(() => document.getElementById('undo').disabled));
  ok(before, 'Undo is on before any edit');
  await page.touchscreen.tap(box.x + 78 + 60, box.y + 34 + 20);
  await page.waitForTimeout(1300);
  const edited = await savedSong(page);
  ok(edited, 'nothing was saved');
  await page.tap('#undo');
  await page.tap('#redo');
  await page.waitForTimeout(1300);
  same(await savedSong(page), edited, 'redo changed the song');
  await page.reload();
  await page.waitForSelector('html[data-ready]');
  same(await savedSong(page), edited, 'a reload changed the song');
});

await test('A shared link opens the same song on another device', async (start) => {
  const page = await start();
  await page.tap('#home-play');
  await page.tap('#menu-open');
  await page.fill('#name', 'Travelling');
  await page.evaluate(() => document.activeElement.blur());
  await page.waitForTimeout(1300);
  await page.tap('#menu-share');
  await page.waitForSelector('#share[open]');
  const link = await page.inputValue('#share-link');
  const other = await start({ at: link.slice(address.length) });
  ok(!other.url().includes('song='), 'the song is still in the address');
  await other.waitForSelector('#studio.active');
  const sent = await savedSong(page);
  same(sent.title, 'Travelling', 'the title was not saved');
  same(await savedSong(other), sent, 'another song arrived');
});

await test('Back closes a dialog, then returns to Home', async (start) => {
  const page = await start();
  await page.tap('#home-play');
  await page.tap('#menu-open');
  await page.goBack();
  await page.waitForTimeout(200);
  ok(!await page.locator('#menu').isVisible(), 'the dialog is open');
  ok(await page.locator('#studio').isVisible(), 'the Studio closed too');
  await page.goBack();
  await page.waitForTimeout(200);
  ok(await page.locator('#home').isVisible(), 'not on Home');
});

await test('It opens and plays offline', async (start) => {
  const page = await start({ at: '?sw' });
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  await page.context().setOffline(true);
  await page.reload();
  await page.waitForSelector('html[data-ready]');
  await page.tap('#home-play');
  await page.waitForSelector('#studio.playing');
  await page.waitForTimeout(500);
  const missing = await page.evaluate(() => performance.getEntriesByType('resource').filter((r) => r.responseStatus >= 400).map((r) => r.name));
  same(missing, [], 'files missing offline');
});

await test('A new version waits for the Update button', async (start) => {
  const page = await start({ at: '?sw' });
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  ok(!await page.locator('#home-update').isVisible(), 'Update shows on the first visit');
  builds.current = 'second';
  await page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update());
  await page.waitForSelector('#home-update', { state: 'visible' });
  same(await page.evaluate(() => caches.keys()).then((k) => k.length), 2, 'builds kept');
  await page.tap('#home-play');
  ok(!await page.locator('#home-update').isVisible(), 'Update shows in the Studio');
  await page.goBack();
  await Promise.all([page.waitForEvent('load'), page.tap('#home-update')]);
  await page.waitForSelector('html[data-ready]');
  same(await page.evaluate(() => caches.keys()), ['offbeat-second'], 'the wrong build is in use');
  ok(!await page.locator('#home-update').isVisible(), 'Update is still there');
  builds.current = 'dev';
});

for (const size of SIZES) {
  await test(`Everything fits at ${size.width} x ${size.height}`, async (start) => {
    const page = await start(size);
    const found = [];
    const look = async (where) => {
      await page.waitForTimeout(120);
      const list = await page.evaluate(problems, { touch: size.touch });
      if (list.length) {
        found.push(...list.map((p) => `${where}: ${p}`));
        await page.screenshot({ path: `${OUT}/${size.width}x${size.height}-${where.replace(/\W+/g, '-')}.png` });
      }
    };
    const press = (id) => page.evaluate((x) => document.querySelector(x).click(), id);
    const dialogs = async (...names) => {
      for (const name of names) {
        await page.evaluate((x) => document.getElementById(x).showModal(), name);
        await look(`dialog ${name}`);
        await page.evaluate((x) => document.getElementById(x).close(), name);
      }
    };
    await page.evaluate(() => { document.getElementById('home-install').hidden = document.getElementById('home-update').hidden = false; });
    await look('home');
    await dialogs('about', 'install');
    await press('#home-learn');
    await look('learn');
    await press('#learn-rhythm');
    await look('rhythm');
    await press('#rhythm-back');
    await press('#learn-next');
    await look('lesson');
    await press('#coach-close');
    await press('#learn-back');
    await press('#home-play');
    await press('#play');
    await look('beat grid');
    await press('#menu-move');
    await look('move');
    await press('#move-back');
    await press('#home-songs');
    await look('songs');
    await press('#songs-samples button');
    await page.waitForTimeout(300);
    await look('song');
    await press('#more');
    for (const tab of ['notes', 'sound', 'curves', 'mixer']) {
      await press(`[data-tab=${tab}]`);
      await look(tab);
    }
    await press('[data-tab=notes]');
    await press('#tool-pads');
    await look('play live');
    await dialogs('menu', 'exporter', 'track-add', 'track-edit', 'ideas', 'share');
    ok(!found.length, found.join('\n'));
  });
}

await browser.close();
close();
console.log(failed ? `\n${failed} failed.` : '\nAll passed.');
process.exit(failed ? 1 : 0);
