// Serves the project folder for the browser tests. Paths work as they do on GitHub Pages, where
// the app lives in a subfolder. `builds.current` plays the part of publishing a new version.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const TYPES = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain',
};

export async function serve() {
  const builds = { current: 'dev' };
  const server = createServer(async (request, response) => {
    let path = decodeURIComponent(new URL(request.url, 'http://x').pathname);
    if (!path.startsWith('/offbeat/')) {
      response.writeHead(404).end();
      return;
    }
    path = path.slice('/offbeat/'.length) || 'index.html';
    if (path.endsWith('/')) path += 'index.html';
    try {
      let body = await readFile(join(ROOT, normalize(path)));
      if (path === 'sw.js') body = String(body).replace("BUILD = 'dev'", `BUILD = '${builds.current}'`);
      response.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
      response.end(body);
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise((done) => { server.listen(0, '127.0.0.1', done); });
  return {
    address: `http://localhost:${server.address().port}/offbeat/`,
    builds,
    close() {
      server.closeAllConnections();
      server.close();
    },
  };
}

/** Settings for the test browser. CHROMIUM points at one that is already installed. */
export const launchOptions = {
  executablePath: process.env.CHROMIUM || undefined,
  args: ['--autoplay-policy=no-user-gesture-required'],
};
