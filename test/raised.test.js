import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { formatTips, markRaised, parseTips } from '../src/raised.js';

const sha = fc.stringMatching(/^[0-9a-f]{40}$/);
const tip = fc.record({
  ref: fc.stringMatching(/^refs\/heads\/graveyard\/[a-z0-9-]{1,20}$/),
  sha,
  revived: fc.array(sha, { maxLength: 3 }),
});

test('property: format then parse returns the same refs, shas and trailer values', () => {
  fc.assert(fc.property(fc.array(tip, { maxLength: 8 }), (tips) => {
    assert.deepEqual(parseTips(formatTips(tips)), JSON.parse(JSON.stringify(tips)));
  }));
});

test('parses real for-each-ref output with no trailer and with two trailers', () => {
  const out = `refs/heads/graveyard/a\x1f${'1'.repeat(40)}\x1f\x1e\nrefs/heads/graveyard/b\x1f${'2'.repeat(40)}\x1f${'3'.repeat(40)}\n${'4'.repeat(40)}\n\x1e\n`;
  assert.deepEqual(parseTips(out), [
    { ref: 'refs/heads/graveyard/a', sha: '1'.repeat(40), revived: [] },
    { ref: 'refs/heads/graveyard/b', sha: '2'.repeat(40), revived: ['3'.repeat(40), '4'.repeat(40)] },
  ]);
});


const g = (kind, key) => ({ kind, key, headline: 'h', id: `x:${key.slice(0, 7)}`, totals: { files: 1, added: 2, removed: 3 } });
const B = 'refs/heads/graveyard/';

test('a grave whose key is in a trailer gets raisedOn the first branch in refname order', () => {
  const stash = g('dropped-stash', 'a'.repeat(40));
  const tips = [
    { ref: `${B}dropped-stash-aaaaaaa-2`, sha: 'f'.repeat(40), revived: [stash.key] },
    { ref: `${B}dropped-stash-aaaaaaa`, sha: 'e'.repeat(40), revived: [stash.key] },
  ];
  const [out] = markRaised([stash], tips);
  assert.equal(out.raisedOn, 'graveyard/dropped-stash-aaaaaaa');
});

test('a ward is raised by tip, a trailer outside refs/heads/graveyard/ is ignored, unmatched graves get null', () => {
  const ward = g('ward-snapshot', 'b'.repeat(40));
  const stash = g('dropped-stash', 'c'.repeat(40));
  const ghost = g('ghost-file', 'd'.repeat(40));
  const tips = [
    { ref: `${B}ward-snapshot-bbbbbbb`, sha: ward.key, revived: [] },
    { ref: 'refs/heads/main', sha: 'e'.repeat(40), revived: [stash.key] },
    { ref: 'refs/heads/graveyard', sha: 'e'.repeat(40), revived: [ghost.key] },
  ];
  const out = markRaised([ward, stash, ghost], tips);
  assert.deepEqual(out.map((x) => x.raisedOn), ['graveyard/ward-snapshot-bbbbbbb', null, null]);
});

test('a non-ward grave is not raised by a branch tip alone', () => {
  const stash = g('dropped-stash', 'a'.repeat(40));
  assert.equal(markRaised([stash], [{ ref: `${B}x`, sha: stash.key, revived: [] }])[0].raisedOn, null);
});

test('property: marking changes no other field and keeps the order', () => {
  const kind = fc.constantFrom('lost-commits', 'dropped-stash', 'ghost-file', 'ward-snapshot', 'deleted-branch');
  fc.assert(fc.property(fc.array(fc.tuple(kind, sha), { maxLength: 6 }), fc.array(tip, { maxLength: 4 }), (specs, tips) => {
    const graves = specs.map(([k, s]) => g(k, s));
    const before = JSON.stringify(graves);
    const out = markRaised(graves, tips);
    assert.equal(JSON.stringify(graves), before, 'input is not mutated');
    assert.equal(out.length, graves.length);
    out.forEach(({ raisedOn, ...rest }, i) => assert.deepEqual(rest, graves[i]));
  }));
});
