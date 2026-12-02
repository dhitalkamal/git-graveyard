import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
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

// statement-level imports only; a doc comment that shows an import is not code
const bareImports = (text) => [...text.matchAll(/^(?:import|export|\}).*?from\s*['"]([^'"]+)['"];?\s*$/gm)].map((m) => m[1])
  .filter((s) => !s.startsWith('/') && !s.startsWith('./') && !s.startsWith('../'));

test('[R2.7] three.module.js, three.core.js and OrbitControls.js come from node_modules as javascript', async () => {
  for (const name of ['three.module.js', 'three.core.js', 'OrbitControls.js']) {
    const r = await get(ui.port, `/vendor/three/${name}`);
    assert.equal(r.status, 200, name);
    assert.match(r.headers['content-type'], /^text\/javascript/, name);
    assert.ok(r.text.length > 1000, name);
  }
});

test('[R2.7] OrbitControls.js has no bare import of three after the rewrite', async () => {
  const r = await get(ui.port, '/vendor/three/OrbitControls.js');
  assert.deepEqual(bareImports(r.text), []);
  assert.match(r.text, /from '\/vendor\/three\/three\.module\.js'/);
  for (const name of ['three.module.js', 'three.core.js']) {
    assert.deepEqual(bareImports((await get(ui.port, `/vendor/three/${name}`)).text), [], name);
  }
});

test('every page script parses as a module', async () => {
  const { execFileSync } = await import('node:child_process');
  const dir = new URL('../src/ui/', import.meta.url);
  for (const f of readdirSync(dir).filter((n) => n.endsWith('.js'))) {
    const file = new URL(f, dir).pathname;
    try {
      execFileSync(process.execPath, ['--input-type=module', '--check'], { input: readFileSync(file, 'utf8'), stdio: 'pipe' });
    } catch (e) {
      assert.fail(`${f} does not parse: ${String(e.stderr).split('\n').find((l) => /Error/.test(l))}`);
    }
  }
});
