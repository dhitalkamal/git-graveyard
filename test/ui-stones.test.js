import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import fc from 'fast-check';
import { instanceData, sideOf, RISE } from '../src/ui/stones.js';
import { visualFor, SHAPES } from '../src/ui/visual.js';
import { SCENE } from '../src/ui/palette.js';

const DAY = 86400000;
const grave = (id, kind, over = {}) => ({
  id, kind, totals: { files: 1, added: 10, removed: 0 }, timeLeft: { ms: null }, state: 'safe', ...over,
});
const entry = (g, x = 0, z = 0) => ({ id: g.id, look: visualFor(g), place: { x, z, row: 0 } });

test('instanceData(looks) groups by shape and gives one matrix and one color per grave', () => {
  const gs = [grave('c:1', 'lost-commits'), grave('w:a', 'ward-snapshot'), grave('c:2', 'lost-commits', { timeLeft: { ms: DAY } })];
  const data = instanceData(gs.map((g, i) => entry(g, i * 2, 3)));
  assert.deepEqual(Object.keys(data).sort(), [...SHAPES].sort());
  assert.deepEqual(data.slab.map((s) => s.id), ['c:1', 'c:2']);
  assert.deepEqual(data.shield.map((s) => s.id), ['w:a']);
  assert.deepEqual([data.cross.length, data.urn.length, data.obelisk.length], [0, 0, 0]);
  const [a, b] = data.slab;
  assert.deepEqual([a.x, a.y, a.z], [0, 0, 3]);
  assert.equal(a.scaleY, visualFor(gs[0]).height);
  assert.equal(a.tilt, 0);
  assert.equal(a.color, SCENE.stone);
  assert.equal(b.color, SCENE.danger);
  assert.equal(b.pulse, 1);
  assert.ok(Math.abs(b.tilt) > 0);
  assert.equal(data.shield[0].color, SCENE.ward);
  assert.equal(data.shield[0].glow, 0.35);
});

test('a raised stone stands higher, straight and lit', () => {
  const data = instanceData([entry(grave('c:1', 'dropped-stash', { raisedOn: 'graveyard/x', timeLeft: { ms: 0 } }))]);
  const s = data.urn[0];
  assert.deepEqual([s.y, s.tilt, s.crack, s.pulse, s.glow, s.color], [RISE, 0, 0, 0, 0.9, SCENE.raised]);
});

test('property: one instance per entry; tilt is the lean on a side picked by the id', () => {
  const kinds = fc.constantFrom('lost-commits', 'deleted-branch', 'dropped-stash', 'ghost-file', 'ward-snapshot');
  const g = fc.tuple(kinds, fc.oneof(fc.constant(null), fc.integer({ min: 0, max: 40 * DAY })));
  fc.assert(fc.property(fc.array(g, { maxLength: 40 }), (xs) => {
    const es = xs.map(([kind, ms], i) => entry(grave(`c:${i}`, kind, { timeLeft: { ms } }), i, 0));
    const data = instanceData(es);
    assert.equal(Object.values(data).flat().length, es.length);
    for (const s of Object.values(data).flat()) {
      const e = es.find((x) => x.id === s.id);
      assert.ok(Math.abs(s.tilt - e.look.lean * sideOf(s.id)) < 1e-12);
      assert.ok([1, -1].includes(sideOf(s.id)));
    }
  }));
});

test('[R9.1] [R9.7] stones.js and scene.js read only the look, the place and the id', () => {
  for (const f of ['stones.js', 'scene.js']) {
    const text = readFileSync(new URL(`../src/ui/${f}`, import.meta.url), 'utf8');
    const reads = [...text.matchAll(/\bgraves?\.([a-zA-Z]+)/g)].map((m) => m[1]);
    assert.deepEqual(reads.filter((k) => k !== 'id'), [], `${f} reads grave fields`);
    assert.doesNotMatch(text, /timeLeft|totals|raisedOn|\.kind\b|isDying/, f);
  }
});
