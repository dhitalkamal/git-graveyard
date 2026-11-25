import { test } from 'node:test';
import assert from 'node:assert/strict';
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
