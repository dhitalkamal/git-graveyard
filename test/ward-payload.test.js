import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shell, claudeBash, write, written, stop } from './fixtures/hook-payloads.js';
import { parsePayload } from '../src/ward-payload.js';

test('claudeBash builds hook_event_name PreToolUse, tool_name Bash and tool_input.command', () => {
  const p = claudeBash('git reset --hard', '/tmp/x');
  assert.equal(p.hook_event_name, 'PreToolUse');
  assert.equal(p.tool_name, 'Bash');
  assert.equal(p.tool_input.command, 'git reset --hard');
  assert.equal(p.cwd, '/tmp/x');
  assert.equal(shell('x').hook_event_name, 'preToolUse');
});

const text = (p) => JSON.stringify(p);

test('the Kiro shape and the Claude Code shape for the same command give the same { command, cwd }', () => {
  const kiro = parsePayload(text(shell('git reset --hard', '/tmp/x')));
  const claude = parsePayload(text(claudeBash('git reset --hard', '/tmp/x')));
  assert.deepEqual(kiro, { command: 'git reset --hard', cwd: '/tmp/x' });
  assert.deepEqual(claude, kiro);
});

test('shell, execute_bash, bash and run_command in any case are shells; write tools, other events, empty text, bad JSON and arrays give null', () => {
  for (const tool of ['shell', 'Shell', 'execute_bash', 'EXECUTE_BASH', 'bash', 'Bash', 'run_command', 'Run_Command']) {
    const p = { ...shell('git clean -fd', '/r'), tool_name: tool };
    assert.equal(parsePayload(text(p)).command, 'git clean -fd', tool);
  }
  const none = [write('a.txt', 'x'), written('a.txt'), stop(), { ...shell('x'), hook_event_name: 'postToolUse' },
    { ...shell('x'), tool_name: 'read' }, { ...shell('x'), tool_input: { command: 5 } }, { ...shell('x'), tool_input: null }];
  for (const p of none) assert.equal(parsePayload(text(p)), null);
  for (const bad of ['', '   ', 'not json', '[]', '[1,2]', 'null', '5', '"x"', '{']) assert.equal(parsePayload(bad), null, bad);
});

test('a missing or empty cwd gives cwd null so the caller can use its own', () => {
  const p = shell('git reset --hard');
  delete p.cwd;
  assert.equal(parsePayload(text(p)).cwd, null);
  assert.equal(parsePayload(text({ ...p, cwd: '' })).cwd, null);
  assert.equal(parsePayload(text({ ...p, cwd: 7 })).cwd, null);
});
