import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { parseWard, wardGraves } from '../src/wards.js';
import { scan, commitSummary } from '../src/scan.js';
import { makeRepo, removeDir, git } from './fixtures/repo.js';

const SHA = 'a'.repeat(40);
const PARENT = 'b'.repeat(40);

function commit(message, time = 1790000000000) {
  const { subject, body } = { subject: message.split('\n')[0], body: message.split('\n').slice(2).join('\n') };
  return { tree: 'c'.repeat(40), parents: [PARENT], author: null, committer: { name: 'w', email: '', time }, subject, body };
}

test('a ward ref is a grave with id w:<segment> and time left never', () => {
  const ref = { name: 'refs/graveyard/ward/1790000000-reset', sha: SHA };
  const c = commit('ward: git reset --hard HEAD~2\n\non branch feature/x\n');
  const [g] = wardGraves([ref], new Map([[SHA, c]]), commitSummary);
  assert.equal(g.id, 'w:1790000000-reset');
  assert.equal(g.kind, 'ward-snapshot');
  assert.equal(g.key, SHA);
  assert.equal(g.killer, 'git reset --hard HEAD~2');
  assert.equal(g.origin, 'feature/x');
  assert.equal(g.diedAt, 1790000000000);
  assert.deepEqual(g.source.pairs, [[PARENT, SHA, 'tracked']]);
  assert.deepEqual(g.timeLeft, { ms: null, clock: 'never', rough: false, estimate: true });
  assert.equal(g.state, 'fresh');
  assert.equal(g.commits.length, 1);
});

test('a ward message without a command or branch falls back', () => {
  assert.deepEqual(parseWard('save work', ''), { command: null, reason: null, branch: null });
  assert.deepEqual(parseWard('ward:', 'on branch'), { command: null, reason: null, branch: null });
});

test('a ward with no parent diffs from the empty tree', () => {
  const c = { ...commit('ward: git stash clear'), parents: [] };
  const [g] = wardGraves([{ name: 'refs/graveyard/ward/x', sha: SHA }], new Map([[SHA, c]]), commitSummary);
  assert.deepEqual(g.source.pairs, [[null, SHA, 'tracked']]);
});

test('a ward whose commit is missing is skipped', () => {
  assert.deepEqual(wardGraves([{ name: 'refs/graveyard/ward/x', sha: SHA }], new Map(), commitSummary), []);
});

test('property: the command and branch written come back, other text never throws', () => {
  const word = fc.stringMatching(/^[A-Za-z0-9._\/-]{1,20}$/);
  const cmd = fc.array(word, { minLength: 1, maxLength: 4 }).map((w) => w.join(' '));
  fc.assert(fc.property(cmd, word, (command, branch) => {
    assert.deepEqual(parseWard(`ward: ${command}`, `on branch ${branch}\n`), { command, reason: null, branch });
  }));
  fc.assert(fc.property(fc.string(), fc.string(), (s, b) => {
    const r = parseWard(s, b);
    assert.ok(r.command === null || typeof r.command === 'string');
  }));
});

test('scan reports a real ward ref as a ward grave', async () => {
  const dir = makeRepo();
  try {
    const tree = git(dir, 'rev-parse', 'HEAD^{tree}').trim();
    const head = git(dir, 'rev-parse', 'HEAD').trim();
    const sha = git(dir, 'commit-tree', tree, '-p', head, '-m', 'ward: git clean -fd\n\non branch main\n').trim();
    git(dir, 'update-ref', 'refs/graveyard/ward/20261117-1', sha);
    const graves = await scan(dir);
    const g = graves.find((x) => x.kind === 'ward-snapshot');
    assert.ok(g, 'the ward is a grave');
    assert.equal(g.id, 'w:20261117-1');
    assert.equal(g.origin, 'main');
    assert.equal(g.killer, 'git clean -fd');
    assert.equal(graves.filter((x) => x.key === sha).length, 1, 'no other grave claims the ward commit');
  } finally {
    removeDir(dir);
  }
});

test("'ward snapshot: before the demo' gives headline 'Ward snapshot: before the demo' and killer 'ward snapshot'", () => {
  const ref = { name: 'refs/graveyard/ward/20261121T071500', sha: SHA };
  const [g] = wardGraves([ref], new Map([[SHA, commit('ward snapshot: before the demo\n\non branch main\n')]]), commitSummary);
  assert.equal(g.headline, 'Ward snapshot: before the demo');
  assert.equal(g.killer, 'ward snapshot');
  assert.equal(g.origin, 'main');
  const [bare] = wardGraves([ref], new Map([[SHA, commit('ward snapshot\n\non branch main\n')]]), commitSummary);
  assert.equal(bare.headline, 'Ward snapshot');
  assert.deepEqual(parseWard('ward: ward snapshot: x', ''), { command: 'ward snapshot: x', reason: null, branch: null });
  assert.deepEqual(parseWard('ward snapshot: ward: x', ''), { command: null, reason: 'ward: x', branch: null });
  assert.deepEqual(parseWard('ward snapshot:', ''), { command: null, reason: null, branch: null });
});

test("'ward: git reset --hard' still gives 'Saved before git reset --hard'; a 'detached at' body gives origin null; an epoch named ref still lists", () => {
  const [g] = wardGraves([{ name: 'refs/graveyard/ward/1790000000', sha: SHA }], new Map([[SHA, commit('ward: git reset --hard\n\ndetached at abcdef0\n')]]), commitSummary);
  assert.equal(g.headline, 'Saved before git reset --hard');
  assert.equal(g.killer, 'git reset --hard');
  assert.equal(g.origin, null);
  assert.equal(g.id, 'w:1790000000');
});

test('parseWard of buildMessage returns the command or reason that went in', async () => {
  const { buildMessage, line } = await import('../src/ward-message.js');
  const text = fc.string({ maxLength: 120 }).filter((s) => !/[\r\n]/.test(s));
  fc.assert(fc.property(text, fc.constantFrom('main', 'feat/x'), (t, branch) => {
    const one = line(t);
    const [subject, , body] = buildMessage({ guarded: t, branch }).split('\n');
    const cmd = parseWard(subject, body);
    if (one) assert.deepEqual(cmd, { command: one, reason: null, branch });
    const [rsub, , rbody] = buildMessage({ reason: t, branch }).split('\n');
    const rs = parseWard(rsub, rbody);
    assert.deepEqual(rs, { command: null, reason: one || null, branch });
  }));
});
