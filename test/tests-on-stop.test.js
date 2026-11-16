import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { writeFileSync } from 'node:fs';
import fc from 'fast-check';
import { firstFailure, blockReason } from '../scripts/hooks/tests-on-stop.js';
import { stop } from './fixtures/hook-payloads.js';
import { makeDir, removeDir, runHook } from './fixtures/repo.js';

const hook = fileURLToPath(new URL('../scripts/hooks/tests-on-stop.js', import.meta.url));

const project = (body) => {
  const dir = makeDir('graveyard-proj-');
  writeFileSync(
    join(dir, 'package.json'),
    JSON.stringify({ type: 'module', scripts: { test: 'node --test' } }),
  );
  writeFileSync(join(dir, 'a.test.js'), body);
  return dir;
};

const passing = "import { test } from 'node:test';\ntest('adds', () => {});\n";
const failing =
  "import { test } from 'node:test';\nimport assert from 'node:assert';\n" +
  "test('adds numbers', () => assert.equal(1 + 1, 3));\n";

test('firstFailure reads spec output', () => {
  const out = '\u2714 fine (1ms)\n\u2716 adds numbers (2.1ms)\n\u2716 later one (1ms)\n';
  assert.equal(firstFailure(out), 'adds numbers');
});

test('firstFailure reads tap output', () => {
  assert.equal(firstFailure('ok 1 - a\nnot ok 2 - broken thing\nnot ok 3 - x\n'), 'broken thing');
});

test('firstFailure falls back to the first error line', () => {
  assert.match(firstFailure('boom\nSyntaxError: bad token\n'), /SyntaxError: bad token/);
  assert.equal(firstFailure(''), 'npm test exited with an error');
});

test('property: firstFailure returns the failing test name', () => {
  fc.assert(
    fc.property(fc.stringMatching(/^[a-z][a-z0-9 ]{0,30}[a-z0-9]$/), (name) => {
      assert.equal(firstFailure(`\u2714 ok (1ms)\n\u2716 ${name} (3ms)\n`), name);
    }),
  );
});

test('blockReason has the exact wording', () => {
  assert.equal(blockReason('x'), 'tests fail: x. fix it before ending the turn');
});

test('hook: passing tests print nothing and exit 0', () => {
  const dir = project(passing);
  try {
    const r = runHook(hook, stop(dir), { GRAVEYARD_ROOT: dir });
    assert.equal(r.status, 0);
    assert.equal(r.stdout, '');
  } finally {
    removeDir(dir);
  }
});

test('hook: failing tests print a block decision with the test name', () => {
  const dir = project(failing);
  try {
    const r = runHook(hook, stop(dir), { GRAVEYARD_ROOT: dir });
    assert.equal(r.status, 0);
    assert.deepEqual(JSON.parse(r.stdout), {
      decision: 'block',
      reason: 'tests fail: adds numbers. fix it before ending the turn',
    });
  } finally {
    removeDir(dir);
  }
});

test('hook: a test file that cannot load still blocks', () => {
  const dir = project('this is not javascript(\n');
  try {
    const r = runHook(hook, stop(dir), { GRAVEYARD_ROOT: dir });
    const out = JSON.parse(r.stdout);
    assert.equal(out.decision, 'block');
    assert.match(out.reason, /^tests fail: .+\. fix it before ending the turn$/);
  } finally {
    removeDir(dir);
  }
});
