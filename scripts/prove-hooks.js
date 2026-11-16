#!/usr/bin/env node
import { fileURLToPath } from 'node:url';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { shell, write, written, stop } from '../test/fixtures/hook-payloads.js';
import { makeDir, makeRepo, removeDir, runHook } from '../test/fixtures/repo.js';

const hooks = (name) => fileURLToPath(new URL(`./hooks/${name}.js`, import.meta.url));
const show = (label, r) => {
  const out = [`stdout=${JSON.stringify(r.stdout)}`, `stderr=${JSON.stringify(r.stderr)}`];
  console.log(`[${label}] exit=${r.status} ${out.join(' ')}`);
};

const repo = makeRepo('feat/demo');
const bad = makeDir('graveyard-style-');
const proj = makeDir('graveyard-proj-');
try {
  const guard = hooks('guard-git');
  show('guard-git pass  : git push -u origin feat/demo', runHook(guard, shell('git push -u origin feat/demo', repo)));
  show('guard-git block : git push --force origin feat/demo', runHook(guard, shell('git push --force origin feat/demo', repo)));
  show('guard-git block : git push origin main', runHook(guard, shell('git push origin main', repo)));
  show('guard-git block : .gitignore adds .kiro', runHook(guard, write('.gitignore', 'node_modules\n.kiro\n', repo)));
  const mainRepo = makeRepo('main');
  show('guard-git block : git commit on main', runHook(guard, shell('git commit -m x', mainRepo)));
  show('guard-git pass  : git merge on main', runHook(guard, shell('git merge --no-ff x', mainRepo)));
  removeDir(mainRepo);

  writeFileSync(join(bad, 'ok.md'), 'plain ascii\n');
  writeFileSync(join(bad, 'bad.md'), 'one\ncaf\u00e9 \u2014 two\n');
  const style = hooks('style-check');
  show('style-check pass: ok.md', runHook(style, written('ok.md', bad)));
  show('style-check flag: bad.md', runHook(style, written('bad.md', bad)));

  writeFileSync(join(proj, 'package.json'), '{"type":"module","scripts":{"test":"node --test"}}');
  const t = "import { test } from 'node:test';\nimport assert from 'node:assert';\n";
  writeFileSync(join(proj, 'a.test.js'), `${t}test('adds numbers', () => assert.equal(1 + 1, 2));\n`);
  const onStop = hooks('tests-on-stop');
  show('tests-on-stop pass : green project', runHook(onStop, stop(proj), { GRAVEYARD_ROOT: proj }));
  writeFileSync(join(proj, 'a.test.js'), `${t}test('adds numbers', () => assert.equal(1 + 1, 3));\n`);
  show('tests-on-stop block: red project', runHook(onStop, stop(proj), { GRAVEYARD_ROOT: proj }));
} finally {
  removeDir(repo);
  removeDir(bad);
  removeDir(proj);
}
