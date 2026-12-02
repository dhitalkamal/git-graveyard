import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { startServer } from '../src/ui-server.js';
import { staticFor, UI_FILES } from '../src/ui-static.js';
import { makeRepo, removeDir } from './fixtures/repo.js';
import { get } from './fixtures/ui-http.js';

let dir;
let ui;
before(async () => {
  dir = makeRepo();
  ui = await startServer({ dir, port: 0 });
});
after(async () => {
  await ui.close();
  removeDir(dir);
});

test('GET /app.js and the files it imports answer javascript', async () => {
  for (const name of ['/app.js', '/list-rows.js', '/duration.js']) {
    const r = await get(ui.port, name);
    assert.equal(r.status, 200, name);
    assert.match(r.headers['content-type'], /^text\/javascript/, name);
  }
});

test('GET /style.css answers css and an unknown name is 404', async () => {
  assert.match((await get(ui.port, '/style.css')).headers['content-type'], /^text\/css/);
  assert.equal((await get(ui.port, '/nope.js')).status, 404);
});

const BAD = [
  '/vendor/three/../../package.json', '/vendor/three/%2e%2e/%2e%2e/package.json', '/vendor/three/%2E%2E/package.json',
  '/vendor/three/..%2fpackage.json', '/%2e%2e/package.json', '/app.js%00.png', '/vendor\\three\\x.js', '/vendor/three/%5Cx.js',
  '//app.js', '/./app.js', '/app.js/', '/ui/app.js', '/src/ui-static.js', '/vendor/three/', '/vendor/three', '/vendor/three/nope.js',
  '/package.json', '/node_modules/three/package.json', '/APP.JS',
];

test('[R2.5] no traversal, encoded or odd path reads a file', () => {
  for (const p of BAD) assert.equal(staticFor(p), null, p);
});

test('[R2.5] the server answers 404 for each of them', async () => {
  for (const p of BAD) {
    const r = await get(ui.port, p);
    assert.equal(r.status, 404, p);
    assert.doesNotMatch(r.text, /"name":|import /, p);
  }
});

test('the static list equals the files in src/ui', () => {
  const served = Object.keys(UI_FILES).sort();
  const onDisk = readdirSync(new URL('../src/ui/', import.meta.url)).filter((f) => f !== 'index.html').sort();
  assert.deepEqual(served, onDisk);
});
