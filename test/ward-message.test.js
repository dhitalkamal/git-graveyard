import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildMessage } from '../src/ward-message.js';

test("the message of a command is 'ward: git reset --hard HEAD~1', a blank line, 'on branch main'", () => {
  assert.equal(buildMessage({ guarded: 'git reset --hard HEAD~1', branch: 'main' }), 'ward: git reset --hard HEAD~1\n\non branch main\n');
});
