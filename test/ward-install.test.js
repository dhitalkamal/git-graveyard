import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { install } from '../src/ward-install.js';
import { InstallFailed, WardError } from '../src/ward-errors.js';
import { makeWardEnv } from './fixtures/ward-env.js';
import { makeDir, makeRepo, removeDir } from './fixtures/repo.js';

async function inRepo(fn) {
  const w = makeWardEnv();
  const made = makeRepo();
  // git reports the real path of the top, and install builds its paths from that
  const dir = realpathSync(made);
  try {
    const kiroPath = join(dir, '.kiro', 'hooks', 'graveyard-ward.json');
    const claudePath = join(dir, '.claude', 'settings.json');
    await fn({ dir, env: w.env, kiroPath, claudePath, add: (opts) => install({ dir, env: w.env, ...opts }) });
    w.assertHomeEmpty();
  } finally { removeDir(made); w.cleanup(); }
}

test('install --kiro writes .kiro/hooks/graveyard-ward.json with name graveyard-ward, trigger PreToolUse, matcher shell, timeout 30, two-space indent, a final newline, ASCII only', () => inRepo(async ({ kiroPath, add }) => {
  const r = await add({ kiro: true });
  assert.deepEqual(r.map((x) => x.path), [kiroPath]);
  const text = readFileSync(kiroPath, 'utf8');
  const file = JSON.parse(text);
  assert.equal(file.version, 'v1');
  assert.equal(file.hooks.length, 1);
  const [hook] = file.hooks;
  assert.equal(hook.name, 'graveyard-ward');
  assert.equal(hook.trigger, 'PreToolUse');
  assert.equal(hook.matcher, 'shell');
  assert.equal(hook.timeout, 30);
  assert.deepEqual(hook.action, { type: 'command', command: 'graveyard ward hook || true' });
  assert.equal(text, `${JSON.stringify(file, null, 2)}\n`);
  assert.equal(/[^\x20-\x7e\n]/.test(text), false);
}));

const ENTRY = { matcher: 'Bash', hooks: [{ type: 'command', command: 'graveyard ward hook || true' }] };

test('install --claude merges one PreToolUse entry with matcher Bash and keeps every other key and every other entry; it creates .claude/settings.json and its folder when missing', () => inRepo(async ({ dir, claudePath, add }) => {
  assert.equal(existsSync(join(dir, '.claude')), false);
  await add({ claude: true });
  assert.deepEqual(JSON.parse(readFileSync(claudePath, 'utf8')), { hooks: { PreToolUse: [ENTRY] } });
  rmSync(claudePath);
  const other = { matcher: 'Write', hooks: [{ type: 'command', command: 'echo caf\u00e9' }] };
  const start = { model: 'x', permissions: { allow: ['Bash(ls)'] }, hooks: { PostToolUse: [other], PreToolUse: [other] }, note: 'caf\u00e9' };
  writeFileSync(claudePath, JSON.stringify(start));
  await add({ claude: true });
  const text = readFileSync(claudePath, 'utf8');
  assert.deepEqual(JSON.parse(text), { ...start, hooks: { PostToolUse: [other], PreToolUse: [other, ENTRY] } });
  assert.deepEqual(Object.keys(JSON.parse(text)), ['model', 'permissions', 'hooks', 'note']);
  assert.equal(/[^\x20-\x7e\n]/.test(text), false);
  assert.ok(text.endsWith('}\n'));
}));

test("both files hold the command 'graveyard ward hook || true'", () => inRepo(async ({ kiroPath, claudePath, add }) => {
  await add({ kiro: true, claude: true });
  assert.equal(JSON.parse(readFileSync(kiroPath, 'utf8')).hooks[0].action.command, 'graveyard ward hook || true');
  assert.equal(JSON.parse(readFileSync(claudePath, 'utf8')).hooks.PreToolUse[0].hooks[0].command, 'graveyard ward hook || true');
}));

test("a second install prints 'already installed' and leaves the bytes and the mtime of both files; an existing entry whose command holds 'graveyard ward hook' counts as installed", () => inRepo(async ({ kiroPath, claudePath, add }) => {
  const first = await add({ kiro: true, claude: true });
  assert.deepEqual(first.map((x) => x.result), ['installed', 'installed']);
  const old = new Date('2020-01-01T00:00:00Z');
  for (const p of [kiroPath, claudePath]) utimesSync(p, old, old);
  const before = [kiroPath, claudePath].map((p) => readFileSync(p, 'utf8'));
  const second = await add({ kiro: true, claude: true });
  assert.deepEqual(second.map((x) => x.result), ['already installed', 'already installed']);
  assert.deepEqual([kiroPath, claudePath].map((p) => readFileSync(p, 'utf8')), before);
  for (const p of [kiroPath, claudePath]) assert.equal(statSync(p).mtimeMs, old.getTime());
  const mine = { matcher: '*', hooks: [{ type: 'command', command: 'node x.js; graveyard ward hook' }] };
  writeFileSync(claudePath, JSON.stringify({ hooks: { PreToolUse: [mine] } }));
  const third = await add({ claude: true });
  assert.equal(third[0].result, 'already installed');
  assert.deepEqual(JSON.parse(readFileSync(claudePath, 'utf8')), { hooks: { PreToolUse: [mine] } });
}));

test('a graveyard-ward.json with other content is replaced and the result says updated', () => inRepo(async ({ kiroPath, add }) => {
  await add({ kiro: true });
  const good = readFileSync(kiroPath, 'utf8');
  writeFileSync(kiroPath, '{"version":"v0","hooks":[]}\n');
  const r = await add({ kiro: true });
  assert.deepEqual(r, [{ path: kiroPath, result: 'updated' }]);
  assert.equal(readFileSync(kiroPath, 'utf8'), good);
}));

test('a settings.json that is not JSON, or is an array, is left as it was, the message names the file and says to fix it, and the code is 1', () => inRepo(async ({ dir, env, claudePath, add }) => {
  mkdirSync(join(dir, '.claude'));
  const bad = ['{"hooks": ', '[]', '"text"', '{"hooks": []}', '{"hooks": {"PreToolUse": {}}}'];
  for (const text of bad) {
    writeFileSync(claudePath, text);
    await assert.rejects(add({ claude: true }), (e) => {
      assert.ok(e instanceof InstallFailed);
      assert.ok(e instanceof WardError);
      assert.match(e.message, new RegExp(`^${claudePath.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} is not valid JSON: .+\\. Fix the file, then run install again\\.$`));
      return true;
    }, text);
    assert.equal(readFileSync(claudePath, 'utf8'), text);
  }
  const { runWard } = await import('../src/ward-cli.js');
  const err = { text: '', write(s) { this.text += s; } };
  assert.equal(await runWard({ command: 'ward', action: 'install', kiro: false, claude: true }, { cwd: dir, env, out: err, err }), 1);
  assert.match(err.text, /Fix the file, then run install again\.\n$/);
}));

test('the file is written through a temp file in the same folder and renamed; no temp file stays', () => inRepo(async ({ dir, kiroPath, claudePath, add }) => {
  await add({ kiro: true, claude: true });
  writeFileSync(kiroPath, 'old\n');
  writeFileSync(claudePath, '{}\n');
  const inodes = [kiroPath, claudePath].map((p) => statSync(p).ino);
  await add({ kiro: true, claude: true });
  assert.notEqual(statSync(kiroPath).ino, inodes[0]);
  assert.notEqual(statSync(claudePath).ino, inodes[1]);
  for (const folder of [join(dir, '.kiro', 'hooks'), join(dir, '.claude')]) assert.equal(readdirSync(folder).some((n) => n.endsWith('.tmp')), false);
  assert.deepEqual(readdirSync(join(dir, '.claude')), ['settings.json']);
}));

test('--kiro --claude does both; neither prints the usage and returns 1', () => inRepo(async ({ dir, env, kiroPath, claudePath, add }) => {
  const both = await add({ kiro: true, claude: true });
  assert.deepEqual(both.map((x) => x.path), [kiroPath, claudePath]);
  const { runWard } = await import('../src/ward-cli.js');
  const err = { text: '', write(s) { this.text += s; } };
  assert.equal(await runWard({ command: 'ward', action: 'install', kiro: false, claude: false }, { cwd: dir, env, out: err, err }), 1);
  assert.equal(err.text, 'usage: graveyard ward install --kiro --claude. Give --kiro, --claude or both.\n');
}));

function digest(root) {
  const out = {};
  const walk = (d) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, e.name);
      if (e.name === '.git') continue;
      if (e.isDirectory()) walk(p); else out[p] = readFileSync(p, 'utf8');
    }
  };
  walk(root);
  return out;
}

test('install writes only its two paths: the temp HOME stays empty, no .gitignore is touched and no other file in the repo changes', () => inRepo(async ({ dir, env, kiroPath, claudePath, add }) => {
  writeFileSync(join(dir, '.gitignore'), 'node_modules\n');
  const before = digest(dir);
  await add({ kiro: true, claude: true });
  const after = digest(dir);
  const changed = Object.keys(after).filter((p) => before[p] !== after[p]).sort();
  assert.deepEqual(changed, [claudePath, kiroPath].sort());
  assert.deepEqual(Object.keys(before).filter((p) => !(p in after)), []);
  assert.deepEqual(readdirSync(env.HOME), []);
  assert.deepEqual(readdirSync(env.GRAVEYARD_HOME), []);
}));

test('outside a repo install prints the message of R6.5, returns 1 and writes nothing', async () => {
  const plain = makeDir('graveyard-plain-');
  const w = makeWardEnv({ GIT_CEILING_DIRECTORIES: dirname(plain) });
  try {
    const { runWard } = await import('../src/ward-cli.js');
    const err = { text: '', write(s) { this.text += s; } };
    assert.equal(await runWard({ command: 'ward', action: 'install', kiro: true, claude: true }, { cwd: plain, env: w.env, out: err, err }), 1);
    assert.equal(err.text, `not a git repository: ${plain}. Run graveyard from inside a repo.\n`);
    assert.deepEqual(readdirSync(plain), []);
  } finally { removeDir(plain); w.cleanup(); }
});
