import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import fc from 'fast-check';
import { evaluateCommand, gitignoreAddsKiro } from '../scripts/hooks/git-rules.js';
import { shell, write, replace } from './fixtures/hook-payloads.js';
import { makeRepo, removeDir, runHook } from './fixtures/repo.js';

const script = fileURLToPath(new URL('../scripts/hooks/guard-git.js', import.meta.url));
const on = (branch) => ({ cwd: '/work', branchOf: () => branch });
const blocked = (cmd, branch = 'feat/x') => evaluateCommand(cmd, on(branch));

test('blocks force pushes in every spelling', () => {
  for (const cmd of [
    'git push --force',
    'git push -f origin feat/x',
    'git push origin feat/x --force',
    'git push --force-with-lease origin feat/x',
    'git push -uf origin feat/x',
    'git push origin +feat/x',
    'git push origin +HEAD:feat/x',
    'git -C /tmp/r push -f',
    'cd /tmp && git push --force',
    'sh -c "git push -f"',
  ]) {
    assert.match(blocked(cmd) ?? '', /force/, cmd);
  }
});

test('blocks pushes to main and develop', () => {
  for (const cmd of [
    'git push origin main',
    'git push origin develop',
    'git push origin HEAD:main',
    'git push origin feat/x:develop',
    'git push origin refs/heads/main',
    'git push origin :main',
    'git push --all origin',
    'git push --mirror',
  ]) {
    assert.match(blocked(cmd) ?? '', /main or develop/, cmd);
  }
  assert.match(blocked('git push', 'main') ?? '', /main or develop/);
  assert.match(blocked('git push origin HEAD', 'develop') ?? '', /main or develop/);
});

test('blocks git commit on main and develop, with a next step', () => {
  for (const b of ['main', 'develop']) {
    const msg = blocked('git commit -m "x"', b);
    assert.match(msg ?? '', /git switch -c/);
  }
  assert.match(blocked('git add . && git commit -am x', 'main') ?? '', /commit/);
});

test('allows everything else', () => {
  for (const [cmd, b] of [
    ['git push origin feat/x', 'feat/x'],
    ['git push -u origin chore/foundation', 'chore/foundation'],
    ['git push', 'fix/y'],
    ['git status', 'main'],
    ['git merge --no-ff feat/x', 'develop'],
    ['git commit -m "x"', 'feat/x'],
    ['git commit -m "never run git push --force; git push origin main"', 'feat/x'],
    ['git log --oneline --all', 'main'],
    ['npm test', 'main'],
    ['ls -la', 'develop'],
  ]) {
    assert.equal(blocked(cmd, b), null, cmd);
  }
});

test('property: a command without git is never blocked', () => {
  fc.assert(
    fc.property(fc.string().filter((s) => !s.toLowerCase().includes('git')), (cmd) => {
      assert.equal(blocked(cmd, 'main'), null);
    }),
  );
});

test('property: feature branch push passes, the same push with --force is blocked', () => {
  fc.assert(
    fc.property(fc.stringMatching(/^[a-z0-9-]{1,12}$/), (slug) => {
      assert.equal(blocked(`git push origin feat/${slug}`), null);
      assert.match(blocked(`git push --force origin feat/${slug}`) ?? '', /force/);
    }),
  );
});

test('detects .kiro added to gitignore content', () => {
  for (const text of ['.kiro', '.kiro/', '/.kiro', '.kiro/*', 'a\n.kiro\nb\n', '  .kiro  ']) {
    assert.equal(gitignoreAddsKiro(text), true, text);
  }
  for (const text of ['node_modules\n', '.kiroignore', 'my.kiro', '# .kiro', '!.kiro', '']) {
    assert.equal(gitignoreAddsKiro(text), false, text);
  }
});

test('hook: blocks with exit 2 and one stderr line', () => {
  const r = runHook(script, shell('git push --force origin feat/x'));
  assert.equal(r.status, 2);
  assert.equal(r.stderr.trim().split('\n').length, 1);
  assert.equal(r.stdout, '');
});

test('hook: reads the branch of the repo it runs in', () => {
  const repo = makeRepo('main');
  try {
    const r = runHook(script, shell('git commit -m x', repo), { GRAVEYARD_ROOT: repo });
    assert.equal(r.status, 2);
    assert.match(r.stderr, /main/);
    assert.equal(runHook(script, shell('git merge --no-ff x', repo), { GRAVEYARD_ROOT: repo }).status, 0);
  } finally {
    removeDir(repo);
  }
});

test('hook: allows a commit on a feature branch', () => {
  const repo = makeRepo('feat/x');
  try {
    assert.equal(runHook(script, shell('git commit -m x', repo), { GRAVEYARD_ROOT: repo }).status, 0);
  } finally {
    removeDir(repo);
  }
});

test('hook: blocks edits that add .kiro to .gitignore', () => {
  assert.equal(runHook(script, write('/p/.gitignore', 'node_modules\n.kiro\n')).status, 2);
  assert.equal(runHook(script, replace('.gitignore', 'node_modules\n.kiro/')).status, 2);
  assert.equal(runHook(script, shell('echo .kiro >> .gitignore')).status, 2);
  assert.equal(runHook(script, write('/p/.gitignore', 'node_modules\n')).status, 0);
  assert.equal(runHook(script, write('/p/notes.md', '.kiro\n')).status, 0);
  assert.equal(runHook(script, shell('git check-ignore .kiro')).status, 0);
});

test('hook: empty or broken stdin and unknown tools exit 0', () => {
  assert.equal(runHook(script, '').status, 0);
  assert.equal(runHook(script, 'not json').status, 0);
  assert.equal(runHook(script, { tool_name: 'read', tool_input: { path: 'x' } }).status, 0);
});

test('hook: classifies by shape when the tool name is a title', () => {
  const titled = { tool_name: 'Running: git push', tool_input: { command: 'git push --force' }, cwd: process.cwd() };
  assert.equal(runHook(script, titled).status, 2);
  const file = { tool_name: 'Edit file', tool_input: { path: '/p/.gitignore', content: '.kiro\n' }, cwd: process.cwd() };
  assert.equal(runHook(script, file).status, 2);
  assert.equal(runHook(script, { tool_name: 'Read file', tool_input: { path: '/p/.gitignore' } }).status, 0);
});
