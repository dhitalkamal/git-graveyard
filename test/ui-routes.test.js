import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer } from '../src/ui-server.js';
import { scan } from '../src/scan.js';
import { toJson } from '../src/format.js';
import { buildDisasters } from './fixtures/disasters.js';
import { removeDir } from './fixtures/repo.js';
import { get } from './fixtures/ui-http.js';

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

test('GET /api/graves equals scan --json --all, with generatedAt', async () => {
  const r = await get(ui.port, '/api/graves');
  assert.equal(r.status, 200);
  assert.match(r.headers['content-type'], /^application\/json/);
  const want = toJson(await scan(fx.dir, { now: NOW, warn() {} }));
  assert.equal(r.json.generatedAt, NOW);
  assert.deepEqual(r.json.graves, JSON.parse(JSON.stringify(want)));
  assert.ok(r.json.graves.length >= 5);
});
