import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer } from '../src/ui-server.js';
import { scan } from '../src/scan.js';
import { nextCommands } from '../src/revive-format.js';
import { Pruned } from '../src/revive-errors.js';
import { buildDisasters } from './fixtures/disasters.js';
import { removeDir, git } from './fixtures/repo.js';
import { get } from './fixtures/ui-http.js';
import { snapshotState, compareState } from './fixtures/protected-state.js';

const NOW = Date.UTC(2026, 10, 16, 12);
let fx;
let ui;
let graves;
const idOf = (key) => graves.find((g) => g.key === key).id;
const post = (id, srv = ui) => get(srv.port, `/api/graves/${encodeURIComponent(id)}/revive`, {
  method: 'POST', headers: { 'X-Graveyard-Token': srv.token, Origin: `http://127.0.0.1:${srv.port}`, Host: `127.0.0.1:${srv.port}` },
});

before(async () => {
  fx = buildDisasters({ now: NOW });
  graves = await scan(fx.dir, { now: NOW, warn() {} });
  ui = await startServer({ dir: fx.dir, port: 0, now: () => NOW });
});
after(async () => {
  await ui.close();
  removeDir(fx.dir);
});

test('[R4.1] POST with the token answers branch, id, kind, target and next equal to nextCommands', async () => {
  const id = idOf(fx.reset3.tip);
  const r = await post(id);
  assert.equal(r.status, 200, r.text);
  assert.equal(r.json.id, id);
  assert.equal(r.json.kind, 'lost-commits');
  assert.match(r.json.branch, /^graveyard\/lost-commits-[0-9a-f]{7}$/);
  assert.equal(r.json.target, fx.reset3.tip);
  assert.equal(git(fx.dir, 'rev-parse', `refs/heads/${r.json.branch}`).trim(), fx.reset3.tip);
  assert.ok(r.json.next.length >= 3);
  assert.deepEqual(r.json.next.slice(0, 1), [`git switch ${r.json.branch}`]);
  assert.deepEqual(Object.keys(r.json).sort(), ['branch', 'id', 'kind', 'next', 'target']);
});

test('[R4.8] HEAD, index bytes and git status are the same after the POST', async () => {
  const before = snapshotState(fx.dir);
  const r = await post(idOf(fx.stash.sha));
  assert.equal(r.status, 200, r.text);
  assert.deepEqual(compareState(before, snapshotState(fx.dir), { newRefs: [`refs/heads/${r.json.branch}`] }), []);
});

test('the grave JSON carries branchBase, the name revive starts from', async () => {
  const list = (await get(ui.port, '/api/graves')).json.graves;
  const g = list.find((x) => x.key === fx.deleted.tip);
  assert.equal(g.branchBase, `graveyard/deleted-branch-${fx.deleted.tip.slice(0, 7)}`);
});

test('next equals nextCommands for the same result', async () => {
  const id = idOf(fx.ward.sha);
  const r = await post(id);
  assert.equal(r.status, 200, r.text);
  assert.deepEqual(r.json.next, nextCommands({ ...r.json, unborn: false, commitCount: 1, base: null }));
});

async function withServer(revive, fn, scan = async () => [{ id: 'c:abc1234', key: 'abc1234'.padEnd(40, '0'), kind: 'lost-commits' }]) {
  const srv = await startServer({ dir: fx.dir, port: 0, revive, scan });
  try {
    await fn(srv);
  } finally {
    await srv.close();
  }
}

test('[R4.6] a pruned grave answers 409 with the revive message and creates nothing', async () => {
  const refs = git(fx.dir, 'for-each-ref');
  await withServer(async (dir, id) => { throw new Pruned(id, 'abc1234'.padEnd(40, '0')); }, async (srv) => {
    const r = await post('c:abc1234', srv);
    assert.equal(r.status, 409);
    assert.deepEqual(r.json, { error: 'cannot revive c:abc1234: object abc1234 was pruned by git. Nothing was created.' });
  });
  assert.equal(git(fx.dir, 'for-each-ref'), refs);
});

test('[R4.6] no match is 404 and an ambiguous id is 409, before revive runs', async () => {
  let calls = 0;
  const two = async () => [{ id: 'c:abcd111', key: 'abcd111'.padEnd(40, '1'), kind: 'lost-commits' },
    { id: 'c:abcd222', key: 'abcd222'.padEnd(40, '2'), kind: 'lost-commits' }];
  await withServer(async () => { calls += 1; }, async (srv) => {
    assert.equal((await post('c:0000000', srv)).status, 404);
    const amb = await post('abcd', srv);
    assert.equal(amb.status, 409);
    assert.match(amb.json.error, /^abcd matches: c:abcd111, c:abcd222\. Pick one\.$/);
  }, two);
  assert.equal(calls, 0);
});

test('[R4.7] a second POST during a slow revive gets 409 already running', async () => {
  let release;
  const gate = new Promise((r) => { release = r; });
  let calls = 0;
  const slow = async (dir, id) => { calls += 1; await gate; return { branch: 'graveyard/x', id, kind: 'lost-commits', target: 'abc1234'.padEnd(40, '0'), unborn: true }; };
  await withServer(slow, async (srv) => {
    const first = post('c:abc1234', srv);
    await new Promise((r) => setTimeout(r, 50));
    const second = await post('c:abc1234', srv);
    assert.equal(second.status, 409);
    assert.deepEqual(second.json, { error: 'a revive is already running. Wait and try again.' });
    release();
    assert.equal((await first).status, 200);
    assert.equal(calls, 1);
    assert.equal((await post('c:abc1234', srv)).status, 200, 'the lock is let go after the first one ends');
  });
});

test('[R3.7] an unknown revive error gives the short message and no stack; the lock is let go', async () => {
  await withServer(async () => { throw new Error('boom at /secret/path.js:9'); }, async (srv) => {
    for (let i = 0; i < 2; i += 1) {
      const r = await post('c:abc1234', srv);
      assert.equal(r.status, 500);
      assert.deepEqual(r.json, { error: 'revive failed. Run graveyard revive c:abc1234 in a terminal.' });
    }
  });
});
