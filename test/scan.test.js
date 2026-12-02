import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { scan } from '../src/scan.js';
import { buildDisasters } from './fixtures/disasters.js';
import { removeDir } from './fixtures/repo.js';

const NOW = Date.UTC(2026, 10, 16, 12);
let fx;
let graves;

before(async () => {
  fx = buildDisasters({ now: NOW });
  graves = await scan(fx.dir, { now: NOW });
});
after(() => removeDir(fx.dir));

const FIELDS = [
  'id', 'key', 'kind', 'headline', 'origin', 'killer', 'diedAt', 'diedAtLabel', 'seenAt',
  'commits', 'files', 'totals', 'timeLeft', 'state', 'guess', 'source',
];

test('every grave has every field of the record', () => {
  const kinds = new Set(graves.map((g) => g.kind));
  assert.deepEqual([...kinds].sort(), ['deleted-branch', 'dropped-stash', 'ghost-file', 'lost-commits', 'ward-snapshot']);
  for (const g of graves) {
    for (const f of FIELDS) assert.ok(f in g, `${g.kind} ${g.key} lacks ${f}`);
    assert.match(g.id, /^[csgw]:/);
    assert.equal(typeof g.headline, 'string');
    assert.ok(Array.isArray(g.commits) && Array.isArray(g.files));
    assert.deepEqual(Object.keys(g.totals), ['files', 'added', 'removed']);
    assert.ok(['fresh', 'fading', 'dying'].includes(g.state), g.state);
    assert.equal(g.timeLeft.estimate, true);
  }
});

test('ids are unique and the ward id is w:<ref segment>', () => {
  assert.equal(new Set(graves.map((g) => g.id)).size, graves.length);
  const ward = graves.find((g) => g.kind === 'ward-snapshot');
  assert.equal(ward.id, `w:${fx.ward.name}`);
  assert.equal(ward.killer, fx.ward.command);
  assert.equal(ward.origin, 'main');
  assert.equal(ward.diedAt, fx.ward.at);
  assert.equal(ward.totals.files, 1);
  assert.equal(ward.timeLeft.ms, null);
});

test('a scan builds no diffs', () => {
  for (const g of graves) {
    assert.ok(!('diff' in g) && !('patch' in g), g.id);
    for (const f of g.files) assert.deepEqual(Object.keys(f).sort(), ['added', 'binary', 'path', 'removed', 'status']);
  }
});

test('graves come newest first', () => {
  const at = (g) => g.diedAt ?? g.seenAt?.at ?? 0;
  for (let i = 1; i < graves.length; i++) assert.ok(at(graves[i - 1]) >= at(graves[i]));
});

test('a scan at the fixture now shows at least one fresh, one fading and one dying grave', () => {
  const states = new Set(graves.map((g) => g.state));
  for (const s of ['fresh', 'fading', 'dying']) assert.ok(states.has(s), `no ${s} grave`);
  const byKey = (k) => graves.find((g) => g.key === k);
  assert.equal(byKey(fx.reset3.tip).state, 'dying');
  assert.equal(byKey(fx.refactor.tip).state, 'fading');
  assert.equal(byKey(fx.deleted.tip).state, 'fresh');
});
