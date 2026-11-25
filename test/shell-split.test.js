import { test } from 'node:test';
import assert from 'node:assert/strict';
import { splitCommands, findGitCalls } from '../src/shell-split.js';

test('splits at ; && || | newline parentheses and backticks, and keeps quoted words whole', () => {
  assert.deepEqual(splitCommands('a b; c && d || e | f\ng (h) `i`'), [['a', 'b'], ['c'], ['d'], ['e'], ['f'], ['g'], ['h'], ['i']]);
  assert.deepEqual(splitCommands(`git commit -m "a; b" 'c && d' e\\ f`), [['git', 'commit', '-m', 'a; b', 'c && d', 'e f']]);
  assert.deepEqual(splitCommands('echo "" x'), [['echo', '', 'x']]);
});
