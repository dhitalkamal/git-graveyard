import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { startServer } from '../src/ui-server.js';
import { capFiles, CAP } from '../src/ui-detail.js';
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

const fileOf = (path, lines, { binary = false } = {}) => ({
  path, binary, added: lines, removed: 0,
  diff: binary ? `diff --git a/${path} b/${path}\nBinary files differ\n` : `diff --git a/${path} b/${path}\n@@ -0,0 +1,${lines} @@\n${'+x'.repeat(1).concat('\n').repeat(lines)}`,
});

test('[R3.4] a 300 KiB diff is cut near 200 KiB with truncated and omittedLines', () => {
  const big = fileOf('big.txt', 100000);
  const out = capFiles([fileOf('a.txt', 3), big, fileOf('c.txt', 5)], CAP);
  const size = out.files.reduce((n, f) => n + Buffer.byteLength(f.diff ?? ''), 0);
  assert.ok(size <= CAP && size > CAP - 1000, String(size));
  assert.equal(out.truncated, true);
  assert.equal(out.files[0].diff, fileOf('a.txt', 3).diff);
  assert.ok(out.files[1].diff.endsWith('\n'), 'cut at a line break');
  assert.equal(out.files[1].cut, true);
  assert.deepEqual([out.files[2].diff, out.files[2].omitted], [null, true]);
  const kept = out.files[1].diff.split('\n').length - 1;
  assert.equal(out.omittedLines, 100000 + 2 - kept + 7);
});

test('[R3.5] a binary file gives binary true and diff null', () => {
  const out = capFiles([fileOf('x.png', 0, { binary: true })], CAP);
  assert.deepEqual([out.files[0].binary, out.files[0].diff, out.truncated], [true, null, false]);
});

test('[R3.4] property: the diff text in the answer never exceeds the cap', () => {
  const f = fc.tuple(fc.stringMatching(/^[a-z]{1,5}$/), fc.nat(400), fc.boolean())
    .map(([p, n, b]) => fileOf(p, n, { binary: b }));
  fc.assert(fc.property(fc.array(f, { maxLength: 8 }), fc.integer({ min: 10, max: 3000 }), (files, cap) => {
    const out = capFiles(files, cap);
    const size = out.files.reduce((n, x) => n + Buffer.byteLength(x.diff ?? ''), 0);
    assert.ok(size <= cap);
    assert.equal(out.files.length, files.length);
    assert.equal(out.truncated, out.omittedLines > 0);
    const cutAt = out.files.findIndex((x) => x.cut);
    if (cutAt !== -1) for (const x of out.files.slice(cutAt + 1)) assert.equal(x.diff, null);
  }));
});
