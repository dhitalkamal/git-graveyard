import { test } from 'node:test';
import assert from 'node:assert/strict';
import { homedir } from 'node:os';
import { splitCommands, findGitCalls } from '../src/shell-split.js';

test('splits at ; && || | newline parentheses and backticks, and keeps quoted words whole', () => {
  assert.deepEqual(splitCommands('a b; c && d || e | f\ng (h) `i`'), [['a', 'b'], ['c'], ['d'], ['e'], ['f'], ['g'], ['h'], ['i']]);
  assert.deepEqual(splitCommands(`git commit -m "a; b" 'c && d' e\\ f`), [['git', 'commit', '-m', 'a; b', 'c && d', 'e f']]);
  assert.deepEqual(splitCommands('echo "" x'), [['echo', '', 'x']]);
});

test('an open quote still gives the words read so far and does not throw', () => {
  assert.deepEqual(splitCommands('git reset --hard "unclosed'), [['git', 'reset', '--hard', 'unclosed']]);
  assert.deepEqual(splitCommands("echo 'a; git reset --hard"), [['echo', 'a; git reset --hard']]);
  assert.deepEqual(splitCommands('trailing\\'), [['trailing\\']]);
  assert.deepEqual(splitCommands(''), []);
});

test('the same set of lines gives the same simple commands as scripts/hooks/git-rules.js', async () => {
  const { splitCommands: hook } = await import('../scripts/hooks/git-rules.js');
  const lines = ['git reset --hard', 'cd a && git clean -fd', 'echo "a b" | git commit -F -', "git checkout -- 'x y'", 'a;b\nc', '(git stash drop)',
    '`git branch -D x`', 'FOO=1 git push', 'git log "unclosed', 'x\\ y z', '', '   '];
  for (const l of lines) assert.deepEqual(splitCommands(l), hook(l), l);
});

test('git checkout main >out has the words git, checkout and main', () => {
  const words = (l) => findGitCalls(l, '/w')[0]?.words;
  assert.deepEqual(words('git checkout main >out'), ['git', 'checkout', 'main']);
  assert.deepEqual(words('git checkout main > out'), ['git', 'checkout', 'main']);
  assert.deepEqual(words('git checkout main 2>err'), ['git', 'checkout', 'main']);
  assert.deepEqual(words('git checkout main >> out 2> err'), ['git', 'checkout', 'main']);
  assert.deepEqual(words('git checkout main <in'), ['git', 'checkout', 'main']);
  assert.deepEqual(words('git reset --hard 2>&1'), ['git', 'reset', '--hard']);
});

test('FOO=1 sudo -u me env -i X=1 git reset --hard is found as a git call', () => {
  const found = findGitCalls('FOO=1 sudo -u me env -i X=1 git reset --hard', '/w');
  assert.equal(found.length, 1);
  assert.deepEqual(found[0].words, ['git', 'reset', '--hard']);
  assert.equal(found[0].call.sub, 'reset');
  for (const l of ['command git status', 'exec git status', 'nohup git status', 'time git status', '! git status', 'sudo git status']) {
    assert.equal(findGitCalls(l, '/w').length, 1, l);
  }
  assert.equal(findGitCalls('command -v git', '/w').length, 0);
});

test('/usr/bin/git and git.exe are git calls, gitk and mygit are not', () => {
  for (const l of ['/usr/bin/git status', 'git.exe status', './git status', 'GIT status']) assert.equal(findGitCalls(l, '/w').length, 1, l);
  for (const l of ['gitk status', 'mygit status', 'echo git', 'git-lfs status']) assert.equal(findGitCalls(l, '/w').length, 0, l);
  assert.deepEqual(findGitCalls('/usr/bin/git reset --hard', '/w')[0].words, ['/usr/bin/git', 'reset', '--hard']);
});

test("bash -lc 'git reset --hard' is found; four nested levels are not", () => {
  assert.equal(findGitCalls("bash -lc 'git reset --hard'", '/w').length, 1);
  const nest = (cmd, n) => (n === 0 ? cmd : nest(`bash -c ${JSON.stringify(cmd)}`, n - 1));
  assert.equal(findGitCalls(nest('git reset --hard', 3), '/w').length, 1);
  assert.equal(findGitCalls(nest('git reset --hard', 4), '/w').length, 0);
  assert.equal(findGitCalls('bash script.sh', '/w').length, 0);
  assert.equal(findGitCalls('bash -c', '/w').length, 0);
});

test('cd app && git reset --hard has the call in <cwd>/app; cd $X and cd - keep the directory', () => {
  assert.equal(findGitCalls('cd app && git reset --hard', '/w')[0].cwd, '/w/app');
  assert.equal(findGitCalls('cd /abs; git reset --hard', '/w')[0].cwd, '/abs');
  assert.equal(findGitCalls('cd a && cd b && git reset --hard', '/w')[0].cwd, '/w/a/b');
  assert.equal(findGitCalls('cd $X && git reset --hard', '/w')[0].cwd, '/w');
  assert.equal(findGitCalls('cd - && git reset --hard', '/w')[0].cwd, '/w');
  assert.equal(findGitCalls('git status; cd x', '/w')[0].cwd, '/w');
  assert.equal(findGitCalls('cd ~ && git reset --hard', '/w')[0].cwd, homedir());
  assert.equal(findGitCalls('sh -c "cd app; git clean -fd"', '/w')[0].cwd, '/w/app');
});

test('findGitCalls never throws and never finds a call in a line without the word git', async () => {
  const fc = (await import('fast-check')).default;
  fc.assert(fc.property(fc.string({ maxLength: 80 }), (s) => {
    findGitCalls(s, '/w');
  }), { numRuns: 300 });
  const alphabet = fc.constantFrom('a', 'b', ' ', ';', '&', '|', '"', "'", '\\', '(', ')', '`', 'cd', 'sh -c', 'sudo', '>', '$');
  fc.assert(fc.property(fc.array(alphabet, { maxLength: 30 }).map((a) => a.join('')), (s) => {
    assert.deepEqual(findGitCalls(s, '/w'), []);
  }), { numRuns: 300 });
});
