#!/usr/bin/env node
import { fileURLToPath } from 'node:url';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { shell, write, written, stop } from '../test/fixtures/hook-payloads.js';
import { makeDir, makeRepo, removeDir, runHook } from '../test/fixtures/repo.js';

const hooks = (name) => fileURLToPath(new URL(`./hooks/${name}.js`, import.meta.url));
const show = (label, r) => {
  const out = `stdout=${JSON.stringify(r.stdout)} stderr=${JSON.stringify(r.stderr)}`;
  console.log(`[${label}] exit=${r.status} ${out}`);
};

const repo = makeRepo('feat/demo');
const mainRepo = makeRepo('main');
const bad = makeDir('graveyard-style-');
const proj = makeDir('graveyard-proj-');
const elsewhere = makeRepo('main');
const here = (dir) => ({ GRAVEYARD_ROOT: dir });
try {
  const guard = hooks('guard-git');
  show('guard-git pass  : push to feature branch', runHook(guard, shell('git push -u origin feat/demo', repo), here(repo)));
  show('guard-git block : --force', runHook(guard, shell('git push --force origin feat/demo', repo), here(repo)));
  show('guard-git block : push to main', runHook(guard, shell('git push origin main', repo), here(repo)));
  show('guard-git block : .kiro in .gitignore', runHook(guard, write('.gitignore', 'node_modules\n.kiro\n', repo), here(repo)));
  show('guard-git block : commit on main', runHook(guard, shell('git commit -m x', mainRepo), here(mainRepo)));
  show('guard-git pass  : merge on main', runHook(guard, shell('git merge --no-ff x', mainRepo), here(mainRepo)));
  show('guard-git OTHER : commit on main in another project', runHook(guard, shell('git commit -m first', elsewhere), here(repo)));
  show('guard-git OTHER : --force in another project', runHook(guard, shell('git push --force', elsewhere), here(repo)));

  writeFileSync(join(bad, 'ok.md'), 'plain ascii\n');
  writeFileSync(join(bad, 'bad.md'), 'one\ncaf\u00e9 \u2014 two\n');
  const style = hooks('style-check');
  show('style-check pass : ok.md', runHook(style, written('ok.md', bad), here(bad)));
  show('style-check flag : bad.md', runHook(style, written('bad.md', bad), here(bad)));
  show('style-check OTHER: bad.md in another project', runHook(style, written('bad.md', bad), here(repo)));

  writeFileSync(join(proj, 'package.json'), '{"type":"module","scripts":{"test":"node --test"}}');
  const t = "import { test } from 'node:test';\nimport assert from 'node:assert';\n";
  writeFileSync(join(proj, 'a.test.js'), `${t}test('adds numbers', () => assert.equal(1 + 1, 2));\n`);
  const onStop = hooks('tests-on-stop');
  show('tests-on-stop pass : green project', runHook(onStop, stop(proj), here(proj)));
  writeFileSync(join(proj, 'a.test.js'), `${t}test('adds numbers', () => assert.equal(1 + 1, 3));\n`);
  show('tests-on-stop block: red project', runHook(onStop, stop(proj), here(proj)));
  show('tests-on-stop OTHER: red project, stop from another project', runHook(onStop, stop(elsewhere), here(proj)));
} finally {
  for (const dir of [repo, mainRepo, bad, proj, elsewhere]) removeDir(dir);
}
