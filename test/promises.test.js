import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const dir = join(import.meta.dirname);
const files = readdirSync(dir).filter((f) => f.endsWith('.test.js'));
const titles = files.flatMap((f) => [...readFileSync(join(dir, f), 'utf8').matchAll(/^test\((['`])(.*?)\1/gm)].map((m) => m[2]));

test('test titles with [R4.3], [R5.1], [R5.6], [R6.5], [R7.3], [R9.3] and [R11.1] exist', () => {
  for (const tag of ['R4.3', 'R5.1', 'R5.6', 'R6.5', 'R7.3', 'R9.3', 'R11.1']) {
    assert.ok(titles.some((t) => t.startsWith(`[${tag}]`)), `no test title starts with [${tag}]`);
  }
});

test('no test file named revive* uses the cwd as a repo', () => {
  const revive = files.filter((f) => f.startsWith('revive'));
  assert.ok(revive.length >= 4);
  for (const f of revive) {
    assert.doesNotMatch(readFileSync(join(dir, f), 'utf8'), /process\.cwd\(\)|import\.meta\.dirname\)?,?\s*'\.\.'\s*\)\s*\)?\s*,?\s*\{\s*cwd/, f);
  }
});
