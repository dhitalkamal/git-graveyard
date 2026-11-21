import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fc from 'fast-check';
import { baseName } from '../src/branch-name.js';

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
