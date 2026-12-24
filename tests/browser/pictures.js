// Draws the icons and the cover again, after a change to art/cover.html or icons/icon.svg:
// node tests/browser/pictures.js
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { launchOptions, serve } from './server.js';

const { address, close } = await serve();
const browser = await chromium.launch(launchOptions);
const page = await browser.newPage({ viewport: { width: 1280, height: 640 } });
await page.goto(`${address}art/cover.html`);
await page.waitForSelector('html[data-ready]');
await page.screenshot({ path: 'art/cover.png' });

const svg = readFileSync('icons/icon.svg', 'utf8').replace(' rx="14"', ''); // devices round the corners themselves
for (const size of [180, 192, 512]) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<style>body{margin:0}svg{display:block;width:100vw}</style>${svg}`);
  await page.screenshot({ path: `icons/icon-${size}.png` });
}
await browser.close();
close();
