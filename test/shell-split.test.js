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
