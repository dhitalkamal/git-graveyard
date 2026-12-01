import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SRC = fileURLToPath(new URL('../src/', import.meta.url));
const src = (name) => join(SRC, name);

function importsOf(file) {
  const text = readFileSync(file, 'utf8');
  const specs = [...text.matchAll(/(?:from|import\()\s*'([^']+)'/g)].map((m) => m[1]);
  return { local: specs.filter((s) => s.startsWith('.')).map((s) => resolve(dirname(file), s)), builtin: specs.filter((s) => s.startsWith('node:')) };
}

// every module reachable from the start files, through static imports and import()
function reach(starts) {
  const seen = new Set();
  const todo = starts.filter(existsSync);
  while (todo.length) {
    const f = todo.pop();
    if (seen.has(f)) continue;
    seen.add(f);
    todo.push(...importsOf(f).local);
  }
  return seen;
}

const wardFiles = () => readdirSync(SRC).filter((n) => /^ward-.*\.js$/.test(n));

test('the import graph from scan.js, show.js, ward-list.js, destructive.js and shell-split.js never reaches ward-write.js, gitw.js or revive.js', () => {
  for (const start of ['scan.js', 'show.js', 'ward-list.js', 'destructive.js', 'shell-split.js']) {
    const seen = reach([src(start)]);
    for (const banned of ['ward-write.js', 'gitw.js', 'revive.js']) assert.equal(seen.has(src(banned)), false, `${start} reaches ${banned}`);
  }
});

test('every git write in src/ward-*.js goes through ward-write.js: only the two runners import the git starter and only ward-exec.js and ward-run.js start processes', () => {
  const importing = (name) => wardFiles().filter((f) => importsOf(src(f)).local.includes(src(name)));
  assert.deepEqual(importing('ward-exec.js').sort(), ['ward-read.js', 'ward-write.js']);
  const starters = [...readdirSync(SRC)].filter((f) => importsOf(src(f)).builtin.includes('node:child_process'));
  assert.deepEqual(starters.filter((f) => f.startsWith('ward-')).sort(), ['ward-exec.js', 'ward-run.js']);
});

test('the network promise: no src/ward-*.js, destructive.js, shell-split.js or git-*.js imports node:http, node:https, node:net or node:dns', () => {
  const files = readdirSync(SRC).filter((f) => /^(ward-.*|git-.*|destructive|shell-split)\.js$/.test(f));
  assert.ok(files.length > 10);
  for (const f of files) {
    const bad = importsOf(src(f)).builtin.filter((b) => ['node:http', 'node:https', 'node:net', 'node:dns'].includes(b));
    assert.deepEqual(bad, [], `${f} imports ${bad}`);
  }
});

const TESTS = fileURLToPath(new URL('./', import.meta.url));

// a tag may lack a test only while the module it guards is not built; building the module makes the tag required
const TAGS = {
  'R5.1': null, 'R5.5': null, 'R7.5': null, 'R7.9': null, 'R8.6': null, 'R12.1': null, 'R13.3': null,
  'R10.8': 'ward-shim.js', 'R10.11': 'ward-shim.js', 'R10.12': 'ward-shim.js', 'R11.6': 'ward-list.js',
};

test('test titles with every promise tag exist for the modules that are built', () => {
  const titles = readdirSync(TESTS).filter((f) => /^ward-.*\.test\.js$/.test(f) && f !== 'ward-promises.test.js')
    .flatMap((f) => [...readFileSync(join(TESTS, f), 'utf8').matchAll(/^test\((['"`])(\[R[\d.]+\])/gm)].map((m) => m[2]));
  const missing = Object.entries(TAGS)
    .filter(([tag, module]) => (module === null || existsSync(src(module))) && !titles.includes(`[${tag}]`))
    .map(([tag]) => tag);
  assert.deepEqual(missing, []);
});
