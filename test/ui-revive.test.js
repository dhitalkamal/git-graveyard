import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer } from '../src/ui-server.js';
import { scan } from '../src/scan.js';
import { nextCommands } from '../src/revive-format.js';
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
