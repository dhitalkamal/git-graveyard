import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shell, claudeBash } from './fixtures/hook-payloads.js';

test('claudeBash builds hook_event_name PreToolUse, tool_name Bash and tool_input.command', () => {
  const p = claudeBash('git reset --hard', '/tmp/x');
  assert.equal(p.hook_event_name, 'PreToolUse');
  assert.equal(p.tool_name, 'Bash');
  assert.equal(p.tool_input.command, 'git reset --hard');
  assert.equal(p.cwd, '/tmp/x');
  assert.equal(shell('x').hook_event_name, 'preToolUse');
});
