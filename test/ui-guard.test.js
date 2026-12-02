import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { checkHost } from '../src/ui-guard.js';
import { startServer } from '../src/ui-server.js';
import { makeRepo, removeDir } from './fixtures/repo.js';
import { get } from './fixtures/ui-http.js';

test('[R2.2] Host evil.com:4747 is refused', () => {
  assert.equal(checkHost('evil.com:4747', 4747), false);
});

test('[R2.2] 127.0.0.1 and localhost with the real port pass', () => {
  assert.equal(checkHost('127.0.0.1:4747', 4747), true);
  assert.equal(checkHost('localhost:4747', 4747), true);
});

test('[R2.2] the wrong port, no host, a trailing dot and a suffix trick fail', () => {
  for (const h of ['127.0.0.1:4748', undefined, '', 'localhost.:4747', '127.0.0.1:4747.evil.com', '127.0.0.1', 'LOCALHOST:4747 ', 'x@127.0.0.1:4747']) {
    assert.equal(checkHost(h, 4747), false, String(h));
  }
});

let dir;
let ui;
let scans = 0;
before(async () => {
  dir = makeRepo();
  ui = await startServer({ dir, port: 0, scan: async () => { scans += 1; return []; } });
});
after(async () => {
  await ui.close();
  removeDir(dir);
});

test('[R2.2] a refused host gets 403 and runs no git', async () => {
  const r = await get(ui.port, '/api/graves', { headers: { Host: 'evil.com' } });
  assert.equal(r.status, 403);
  assert.deepEqual(r.json, { error: 'bad host. Open http://127.0.0.1:<port>/ in your own browser.' });
  assert.equal(scans, 0);
  const ok = await get(ui.port, '/api/graves', { headers: { Host: `localhost:${ui.port}` } });
  assert.equal(ok.status, 200);
  assert.equal(scans, 1);
});
