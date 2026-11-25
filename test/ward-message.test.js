import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildMessage } from '../src/ward-message.js';

test("the message of a command is 'ward: git reset --hard HEAD~1', a blank line, 'on branch main'", () => {
  assert.equal(buildMessage({ guarded: 'git reset --hard HEAD~1', branch: 'main' }), 'ward: git reset --hard HEAD~1\n\non branch main\n');
});

test("a detached HEAD gives 'detached at <sha7>' and no 'on branch' line", () => {
  const m = buildMessage({ guarded: 'git clean -fd', branch: null, head: 'abcdef0123456789' });
  assert.equal(m, 'ward: git clean -fd\n\ndetached at abcdef0\n');
  assert.doesNotMatch(m, /on branch/);
});
