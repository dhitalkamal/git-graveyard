import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer } from '../src/ui-server.js';
import { scan } from '../src/scan.js';
import { toJson } from '../src/format.js';
import { buildDisasters } from './fixtures/disasters.js';
import { removeDir } from './fixtures/repo.js';
import { get } from './fixtures/ui-http.js';
import { snapshot } from './fixtures/read-only-state.js';

const NOW = Date.UTC(2026, 10, 16, 12);
let fx;
let ui;
before(async () => {
  fx = buildDisasters({ now: NOW });
  ui = await startServer({ dir: fx.dir, port: 0, now: () => NOW });
});
after(async () => {
  await ui.close();
  removeDir(fx.dir);
});

test('GET /api/graves equals scan --json --all plus branchBase, with generatedAt', async () => {
  const r = await get(ui.port, '/api/graves');
  assert.equal(r.status, 200);
  assert.match(r.headers['content-type'], /^application\/json/);
  const want = toJson(await scan(fx.dir, { now: NOW, warn() {} }));
  assert.equal(r.json.generatedAt, NOW);
  const plain = r.json.graves.map(({ branchBase, ...g }) => g);
  assert.deepEqual(plain, JSON.parse(JSON.stringify(want)));
  for (const g of r.json.graves) assert.equal(g.branchBase, `graveyard/${g.kind}-${g.key.slice(0, 7)}`);
  assert.ok(r.json.graves.length >= 5);
});

test('[R3.6] refs, HEAD, reflogs, config, index, status and every .git file are the same after every GET route', async () => {
  const graves = (await get(ui.port, '/api/graves')).json.graves;
  const before = snapshot(fx.dir);
  const paths = ['/', '/app.js', '/api/graves', ...graves.map((g) => `/api/graves/${encodeURIComponent(g.id)}`),
    '/api/graves/c:0000000', '/vendor/three/three.core.js'];
  for (const p of paths) {
    const r = await get(ui.port, p);
    assert.ok(r.status === 200 || r.status === 404, `${p} ${r.status}`);
  }
  assert.deepEqual(snapshot(fx.dir), before);
});
