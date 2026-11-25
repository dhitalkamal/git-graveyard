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

test("a reason gives 'ward snapshot: <reason>' with white space runs as one space and a cut at 200; white space only gives 'ward snapshot'", () => {
  assert.equal(buildMessage({ reason: 'before   the\tdemo', branch: 'main' }), 'ward snapshot: before the demo\n\non branch main\n');
  assert.equal(buildMessage({ reason: '  \t ', branch: 'main' }), 'ward snapshot\n\non branch main\n');
  assert.equal(buildMessage({ branch: 'main' }), 'ward snapshot\n\non branch main\n');
  const long = buildMessage({ reason: 'x'.repeat(500), branch: 'm' }).split('\n')[0];
  assert.equal([...long.slice('ward snapshot: '.length)].length, 200);
});
