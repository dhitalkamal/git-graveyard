import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer } from '../src/ui-server.js';
import { scan } from '../src/scan.js';
import { buildDisasters } from './fixtures/disasters.js';
import { removeDir } from './fixtures/repo.js';
import { get } from './fixtures/ui-http.js';

const NOW = Date.UTC(2026, 10, 16, 12);
let fx;
let ui;
let graves;
const host = () => ({ headers: { Host: `127.0.0.1:${ui.port}` } });
const idOf = (key) => graves.find((g) => g.key === key).id;

before(async () => {
  fx = buildDisasters({ now: NOW });
  graves = await scan(fx.dir, { now: NOW, warn() {} });
  ui = await startServer({ dir: fx.dir, port: 0, now: () => NOW });
});
after(async () => {
  await ui.close();
  removeDir(fx.dir);
});

test('returns files with unified diffs for a lost commits grave', async () => {
  const id = idOf(fx.reset3.tip);
  const r = await get(ui.port, `/api/graves/${encodeURIComponent(id)}`, host());
  assert.equal(r.status, 200);
  assert.equal(r.json.grave.id, id);
  assert.equal(r.json.grave.kind, 'lost-commits');
  assert.ok(r.json.grave.commits.length >= 3);
  const log = r.json.files.find((f) => f.path === 'src/log.js');
  assert.ok(log, 'src/log.js is listed');
  assert.match(log.diff, /^@@ /m);
  assert.equal(log.binary, false);
  assert.equal(r.json.truncated, false);
  assert.equal(r.json.omittedLines, 0);
});

test('[R3.3] no match is 404 and says what to do', async () => {
  const r = await get(ui.port, '/api/graves/c:0000000', host());
  assert.equal(r.status, 404);
  assert.deepEqual(r.json, { error: 'no grave matches c:0000000. Reload the page to see the graves.' });
});

test('[R3.3] an ambiguous id is 409 and names the matching ids', async () => {
  const fake = [{ id: 'c:aaaa111', key: 'aaaa111'.padEnd(40, '1'), kind: 'lost-commits' },
    { id: 'c:aaaa222', key: 'aaaa222'.padEnd(40, '2'), kind: 'lost-commits' }];
  const other = await startServer({ dir: fx.dir, port: 0, scan: async () => fake });
  try {
    const r = await get(other.port, '/api/graves/aaaa', { headers: { Host: `127.0.0.1:${other.port}` } });
    assert.equal(r.status, 409);
    assert.deepEqual(r.json, { error: 'aaaa matches: c:aaaa111, c:aaaa222. Pick one.', matches: ['c:aaaa111', 'c:aaaa222'] });
  } finally {
    await other.close();
  }
});

test('[R3.7] a scan that throws gives 500 with a short message and no stack', async () => {
  const other = await startServer({ dir: fx.dir, port: 0, scan: async () => { throw new Error('secret /path at line 9'); } });
  try {
    for (const path of ['/api/graves', '/api/graves/c:abc1234']) {
      const r = await get(other.port, path, { headers: { Host: `127.0.0.1:${other.port}` } });
      assert.equal(r.status, 500, path);
      assert.deepEqual(r.json, { error: 'server error. Run graveyard ui again.' });
    }
  } finally {
    await other.close();
  }
});

test('a bad id text is 404 and never reaches the scan', async () => {
  let scans = 0;
  const other = await startServer({ dir: fx.dir, port: 0, scan: async () => { scans += 1; return []; } });
  try {
    for (const bad of ['%zz', '..', 'c:xyz', '-rf', 'a%2Fb', 'c:abc%00']) {
      const r = await get(other.port, `/api/graves/${bad}`, { headers: { Host: `127.0.0.1:${other.port}` } });
      assert.equal(r.status, 404, bad);
    }
    assert.equal(scans, 0);
  } finally {
    await other.close();
  }
});
