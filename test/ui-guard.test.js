import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import fc from 'fast-check';
import { checkHost, checkRequest } from '../src/ui-guard.js';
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

const TOKEN = 'a'.repeat(64);
const REVIVE = '/api/graves/c:abc1234/revive';
const ask = (over = {}) => checkRequest({
  method: 'POST', path: REVIVE, host: '127.0.0.1:4747', origin: 'http://127.0.0.1:4747', token: TOKEN, ...over,
}, { port: 4747, token: TOKEN });

test('[R2.3] POST with the right token and origin passes', () => {
  assert.equal(ask(), null);
  assert.equal(ask({ origin: undefined }), null);
});

test('[R2.3] POST with no token, a wrong token or a wrong length token is 403', () => {
  for (const token of [undefined, '', 'b'.repeat(64), 'a'.repeat(63), `${TOKEN}x`]) {
    assert.equal(ask({ token })?.status, 403, String(token));
  }
});

test('[R2.4] POST with another origin is 403, even with the right token', () => {
  for (const origin of ['http://evil.com', 'null', 'http://127.0.0.1:4748', 'https://127.0.0.1:4747']) {
    assert.equal(ask({ origin })?.status, 403, origin);
  }
});

test('[R2.6] other methods are 405 with Allow, and POST to another route is 404', () => {
  for (const method of ['PUT', 'DELETE', 'PATCH', 'OPTIONS']) {
    const r = checkRequest({ method, path: '/api/graves', host: '127.0.0.1:4747' }, { port: 4747, token: TOKEN });
    assert.equal(r.status, 405);
    assert.equal(r.headers.Allow, 'GET, HEAD, POST');
  }
  assert.equal(ask({ path: '/api/graves' })?.status, 404);
  assert.equal(ask({ path: '/api/wards/w:abc1234/delete' })?.status, 404);
  assert.equal(checkRequest({ method: 'GET', path: '/api/graves', host: '127.0.0.1:4747' }, { port: 4747, token: TOKEN }), null);
});

test('[R2.3] property: only the exact token passes', () => {
  fc.assert(fc.property(fc.string({ maxLength: 80 }), (t) => {
    assert.equal(ask({ token: t }) === null, t === TOKEN);
  }));
});

test('[R2.3] the token is compared with timingSafeEqual and never with ===', () => {
  const text = readFileSync(new URL('../src/ui-guard.js', import.meta.url), 'utf8');
  assert.match(text, /timingSafeEqual/);
  assert.doesNotMatch(text, /token\s*[!=]==/);
});

test('[R2.3] the server refuses a POST without its token and says why', async () => {
  const headers = { Host: `127.0.0.1:${ui.port}` };
  const none = await get(ui.port, REVIVE, { method: 'POST', headers });
  assert.equal(none.status, 403);
  assert.deepEqual(none.json, { error: 'bad token. Reload the page.' });
  const bad = await get(ui.port, REVIVE, { method: 'POST', headers: { ...headers, 'X-Graveyard-Token': 'x' } });
  assert.equal(bad.status, 403);
  const del = await get(ui.port, '/api/graves', { method: 'DELETE', headers });
  assert.equal(del.status, 405);
  assert.equal(del.headers.allow, 'GET, HEAD, POST');
  const good = await get(ui.port, REVIVE, { method: 'POST', headers: { ...headers, 'X-Graveyard-Token': ui.token } });
  assert.notEqual(good.status, 403);
});
