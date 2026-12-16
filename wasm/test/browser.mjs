import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { build, createServer, preview } from 'vite';

const chrome = '/opt/chrome-headless-shell-linux64/chrome-headless-shell';
const expected = 'one\n<program-status data-state="error" data-id="test/42"></program-status>failed';
const options = { root: process.cwd(), configFile: false, envDir: false, cacheDir: '/tmp/cache' };
const server = { host: '127.0.0.1', port: 5173, strictPort: true };
const dev = await createServer({ ...options, server, plugins: [{
  name: 'browser-test',
  configureServer({ middlewares }) {
    middlewares.use('/production', (_req, res) => {
      res.setHeader('Content-Type', 'text/html');
      res.end(readFileSync('dist/index.html'));
    });
    middlewares.use('/result', async (req, res) => {
      let html = '';
      req.setEncoding('utf8');
      for await (const chunk of req) html += chunk;
      res.end();
      receive(html);
    });
  },
}] });

async function check(path) {
  const { promise, resolve, reject } = Promise.withResolvers();
  receive = resolve;
  // Only run in the offline, unprivileged test container. Do not load external pages.
  const child = spawn(chrome, ['--no-sandbox', '--disable-gpu', `http://127.0.0.1:5173/${path}`]);
  child.stderr.pipe(process.stderr);
  child.on('error', reject);
  child.on('exit', code => reject(new Error(`Chrome exited before reporting: ${code}`)));
  const timer = setTimeout(() => reject(new Error('Chrome timed out')), 15000);
  try {
    assert.equal(await promise, expected);
    console.log(`Verified ${path || 'development'} worker`);
  } finally {
    clearTimeout(timer);
    child.kill();
  }
}

let receive;
let assets;
try {
  await dev.listen();
  await check('');
  // Serve the built entry and worker on a second origin, like a CDN.
  const base = 'http://127.0.0.1:4173/';
  await build({ ...options, base });
  assets = await preview({ ...options, preview: { ...server, port: 4173, cors: true } });
  await check('production');
} finally {
  await assets?.close();
  await dev.close();
}
