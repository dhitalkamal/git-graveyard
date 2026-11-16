import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import fc from 'fast-check';
import { checkText } from '../scripts/check-style.js';
import { written } from './fixtures/hook-payloads.js';
import { makeDir, removeDir, runHook } from './fixtures/repo.js';

const cli = fileURLToPath(new URL('../scripts/check-style.js', import.meta.url));
const hook = fileURLToPath(new URL('../scripts/hooks/style-check.js', import.meta.url));
const lines = (n) => 'x\n'.repeat(n);

test('reports non-ASCII characters with line numbers', () => {
  const r = checkText('ok\nbad \u2014 dash\nfine\n\u201cquote\u201d\n');
  assert.deepEqual(r.nonAscii.map((f) => [f.line, f.code]), [
    [2, 'U+2014'],
    [4, 'U+201C'],
    [4, 'U+201D'],
  ]);
});

test('counts an emoji as one character', () => {
  const r = checkText('a \u{1F600} b\n');
  assert.deepEqual(r.nonAscii.map((f) => f.code), ['U+1F600']);
});

test('line limits: 300 passes, 301 warns, 500 warns, 501 fails', () => {
  assert.equal(checkText(lines(300)).level, 'ok');
  assert.equal(checkText(lines(301)).level, 'warn');
  assert.equal(checkText(lines(500)).level, 'warn');
  assert.equal(checkText(lines(501)).level, 'error');
  assert.equal(checkText('x').lines, 1);
});

test('property: ASCII text has no findings', () => {
  fc.assert(
    fc.property(fc.string({ unit: 'binary-ascii' }), (text) => {
      assert.deepEqual(checkText(text).nonAscii, []);
    }),
  );
});

test('property: one non-ASCII character is found on the right line', () => {
  fc.assert(
    fc.property(
      fc.array(fc.stringMatching(/^[a-z ]{0,10}$/), { minLength: 1, maxLength: 20 }),
      fc.nat(),
      (rows, pick) => {
        const at = pick % rows.length;
        const withBad = rows.map((r, i) => (i === at ? `${r}\u00e9` : r));
        const found = checkText(withBad.join('\n')).nonAscii;
        assert.equal(found.length, 1);
        assert.equal(found[0].line, at + 1);
      },
    ),
  );
});

test('cli: clean file exits 0 and prints nothing', () => {
  const dir = makeDir();
  try {
    const file = join(dir, 'a.js');
    writeFileSync(file, 'const a = 1;\n');
    const r = spawnSync(process.execPath, [cli, file], { encoding: 'utf8' });
    assert.equal(r.status, 0);
    assert.equal(r.stdout + r.stderr, '');
  } finally {
    removeDir(dir);
  }
});

test('cli: non-ASCII file exits 1 and names file, line and code in ASCII', () => {
  const dir = makeDir();
  try {
    const file = join(dir, 'a.md');
    writeFileSync(file, 'one\ntwo \u2014 three\n');
    const r = spawnSync(process.execPath, [cli, file], { encoding: 'utf8' });
    assert.equal(r.status, 1);
    assert.match(r.stderr, /a\.md:2: non-ASCII U\+2014/);
    assert.doesNotMatch(r.stderr, /[^\x20-\x7e\n]/);
  } finally {
    removeDir(dir);
  }
});

test('cli: warns at 301 lines but exits 0, fails at 501', () => {
  const dir = makeDir();
  try {
    const file = join(dir, 'big.js');
    writeFileSync(file, lines(301));
    const warn = spawnSync(process.execPath, [cli, file], { encoding: 'utf8' });
    assert.equal(warn.status, 0);
    assert.match(warn.stdout, /warn: .*301 lines.*soft limit 300/);
    writeFileSync(file, lines(501));
    const fail = spawnSync(process.execPath, [cli, file], { encoding: 'utf8' });
    assert.equal(fail.status, 1);
    assert.match(fail.stderr, /501 lines.*hard limit 500.*split/i);
  } finally {
    removeDir(dir);
  }
});

test('cli: skips package-lock.json and missing files', () => {
  const dir = makeDir();
  try {
    const lock = join(dir, 'package-lock.json');
    writeFileSync(lock, lines(900));
    assert.equal(spawnSync(process.execPath, [cli, lock]).status, 0);
    assert.equal(spawnSync(process.execPath, [cli, join(dir, 'nope.js')]).status, 0);
  } finally {
    removeDir(dir);
  }
});

test('hook: checks the file named in the payload, relative to its cwd', () => {
  const dir = makeDir();
  try {
    writeFileSync(join(dir, 'bad.md'), 'caf\u00e9\n');
    writeFileSync(join(dir, 'good.md'), 'cafe\n');
    const bad = runHook(hook, written('bad.md', dir), { GRAVEYARD_ROOT: dir });
    assert.equal(bad.status, 1);
    assert.match(bad.stderr, /bad\.md:1: non-ASCII U\+00E9/);
    assert.equal(runHook(hook, written('good.md', dir), { GRAVEYARD_ROOT: dir }).status, 0);
  } finally {
    removeDir(dir);
  }
});

test('hook: dashboard PostToolUse with no tool_input finds the path in the result', () => {
  const dir = makeDir();
  try {
    const bad = join(dir, 'bad.md');
    writeFileSync(bad, 'caf\u00e9\n');
    const env = { GRAVEYARD_ROOT: dir };
    const post = (output) => ({
      hook_event_name: 'PostToolUse',
      tool_name: 'Creating bad.md',
      tool_response: { output },
      cwd: '/',
    });
    for (const output of [
      `Created the ${bad} file.`,
      `Replaced text in ${bad}`,
      `Appended the text to the ${bad} file.`,
    ]) {
      const r = runHook(hook, post(output), env);
      assert.equal(r.status, 1, output);
      assert.match(r.stderr, /bad\.md:1: non-ASCII U\+00E9/);
    }
    assert.equal(runHook(hook, post(`Read ${bad}: 1 line`), env).status, 0);
    assert.equal(runHook(hook, post('Created the /elsewhere/bad.md file.'), env).status, 0);
  } finally {
    removeDir(dir);
  }
});

test('hook: ignores other tools, empty stdin and missing paths', () => {
  assert.equal(runHook(hook, { tool_name: 'shell', tool_input: { command: 'ls' } }).status, 0);
  assert.equal(runHook(hook, '').status, 0);
  assert.equal(runHook(hook, written('/no/such/file.js')).status, 0);
});
