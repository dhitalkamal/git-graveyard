import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { shell } from './fixtures/hook-payloads.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const readJson = (p) => JSON.parse(readFileSync(join(root, p), 'utf8'));
const hookFiles = readdirSync(join(root, '.kiro/hooks')).filter((f) => f.endsWith('.json'));
const TRIGGERS = ['PreToolUse', 'PostToolUse', 'Stop'];

function scriptOf(command) {
  return command.match(/scripts\/hooks\/[a-z-]+\.js/)?.[0];
}

test('three hook files exist', () => {
  assert.deepEqual(hookFiles.sort(), ['guard-git.json', 'style-check.json', 'tests-on-stop.json']);
});

test('hook files follow the v1 schema and point at real scripts', () => {
  for (const file of hookFiles) {
    const doc = readJson(`.kiro/hooks/${file}`);
    assert.equal(doc.version, 'v1', file);
    assert.ok(Array.isArray(doc.hooks) && doc.hooks.length === 1, file);
    const [hook] = doc.hooks;
    assert.equal(`${hook.name}.json`, file);
    assert.ok(TRIGGERS.includes(hook.trigger), file);
    assert.equal(hook.action.type, 'command');
    assert.ok(existsSync(join(root, scriptOf(hook.action.command))), file);
  }
});

test('agent spec carries the same three hooks and the steering resource', () => {
  const spec = readJson('.kiro/agents/graveyard-builder.json');
  assert.equal(spec.name, 'graveyard-builder');
  assert.deepEqual(spec.resources, ['file://.kiro/steering/**/*.md']);
  assert.deepEqual(Object.keys(spec.hooks).sort(), ['postToolUse', 'preToolUse', 'stop']);
  const scripts = new Set(
    Object.values(spec.hooks).flat().map((h) => scriptOf(h.command)),
  );
  assert.deepEqual([...scripts].sort(), [
    'scripts/hooks/guard-git.js',
    'scripts/hooks/style-check.js',
    'scripts/hooks/tests-on-stop.js',
  ]);
  assert.ok(!spec.allowedTools.includes('execute_bash'));
});

test('guard-git command works from a subdirectory of the repo', () => {
  const { command } = readJson('.kiro/hooks/guard-git.json').hooks[0].action;
  const cwd = join(root, 'test', 'fixtures');
  const run = (cmd) =>
    spawnSync('/bin/sh', ['-c', command], { cwd, input: JSON.stringify(shell(cmd, cwd)), encoding: 'utf8' });
  assert.equal(run('git status').status, 0);
  assert.equal(run('git push --force').status, 2);
});

test('.gitignore does not hide .kiro', () => {
  const lines = readFileSync(join(root, '.gitignore'), 'utf8').split('\n');
  assert.ok(!lines.some((l) => l.trim().startsWith('.kiro')));
});
