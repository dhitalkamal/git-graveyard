import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fc from 'fast-check';
import { baseName, candidates } from '../src/branch-name.js';

const KINDS = ['lost-commits', 'deleted-branch', 'dropped-stash', 'ghost-file', 'ward-snapshot'];
const hex = fc.stringMatching(/^[0-9a-f]{40}$/);

function validRef(ref) {
  try {
    execFileSync('git', ['check-ref-format', ref], { stdio: 'pipe' });
    return true;
  } catch {
    return false;
  }
}

test('[R4.1] property: the base name passes git check-ref-format for every kind and sha', () => {
  fc.assert(fc.property(fc.constantFrom(...KINDS), hex, (kind, key) => {
    const name = baseName(kind, key);
    assert.equal(name, `graveyard/${kind}-${key.slice(0, 7)}`);
    assert.ok(validRef(`refs/heads/${name}`), name);
  }), { numRuns: 40 });
});

test('[R4.2] candidates are base, base-2, base-3 in order and never repeat', () => {
  assert.deepEqual(candidates('graveyard/x-1234567', 4), ['graveyard/x-1234567', 'graveyard/x-1234567-2', 'graveyard/x-1234567-3', 'graveyard/x-1234567-4']);
  fc.assert(fc.property(fc.integer({ min: 1, max: 1000 }), (n) => {
    const list = candidates('graveyard/ghost-file-abcdef0', n);
    assert.equal(list.length, n);
    assert.equal(new Set(list).size, n);
    assert.equal(list[0], 'graveyard/ghost-file-abcdef0');
    list.slice(1).forEach((name, i) => assert.equal(name, `graveyard/ghost-file-abcdef0-${i + 2}`));
  }));
});
