import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { runCommand } from '../src/ward-run.js';
import { makeWardEnv } from './fixtures/ward-env.js';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { makeArgvProgram, makeSlowProgram } from './fixtures/ward-fakes.js';
import { git, makeDir, makeRepo, removeDir } from './fixtures/repo.js';
import { makeLoggingGit } from './fixtures/logging-git.js';

const sink = () => { const t = { text: '' }; return { write: (s) => { t.text += s; }, t }; };

test('[R7.5] the command gets the same words, environment, cwd and stdio; its exit code and a signal (128 plus the number) come back', async () => {
  const w = makeWardEnv();
  const fake = makeArgvProgram('tool');
  const dir = makeDir('graveyard-cwd-');
  try {
    const pwdFile = join(dir, 'pwd.txt');
    writeFileSync(join(fake.dir, 'pwd-tool'), '#!/bin/sh\npwd -P > "$PWD_FILE"\nexit 0\n');
    chmodSync(join(fake.dir, 'pwd-tool'), 0o755);
    const env = { ...w.env, ...fake.env, FAKE_EXIT: '7', FAKE_NO_STDIN: '1', MARK: 'kept', PWD_FILE: pwdFile };
    const words = [fake.path, 'a b', '', '$X', '*', '--', '-x'];
    assert.equal(await runCommand(words, { cwd: dir, env, err: sink() }), 7);
    assert.deepEqual(fake.calls(), [words.slice(1)]);
    assert.equal(fake.envs()[0].MARK, 'kept');
    assert.equal(await runCommand([join(fake.dir, 'pwd-tool')], { cwd: dir, env, err: sink() }), 0);
    assert.match(readFileSync(pwdFile, 'utf8'), new RegExp(`${dir.split('/').pop()}\\n$`));
    assert.equal(await runCommand(['/bin/sh', '-c', 'kill -TERM $$'], { cwd: dir, env, err: sink() }), 143);
    assert.equal(await runCommand(['/bin/sh', '-c', 'kill -HUP $$'], { cwd: dir, env, err: sink() }), 129);
  } finally { removeDir(fake.dir); removeDir(dir); w.cleanup(); }
});

async function inRepo(fn, { logging = false } = {}) {
  const log = logging ? makeLoggingGit() : null;
  const w = makeWardEnv({ GRAVEYARD_NOW: '1790000000', ...(log ? { PATH: log.baseEnv.PATH, LOGGING_GIT_LOG: log.baseEnv.LOGGING_GIT_LOG } : {}) });
  const dir = makeRepo();
  try {
    writeFileSync(join(dir, 'b.txt'), 'b\n');
    git(dir, 'add', 'b.txt');
    git(dir, 'commit', '-q', '-m', 'second');
    const err = sink();
    const g = (...a) => git(dir, ...a, { env: w.env });
    await fn({ dir, env: w.env, err, log, g, run: (words, extra = {}) => runCommand(words, { cwd: dir, env: w.env, err, ...extra }) });
    w.assertHomeEmpty();
  } finally { removeDir(dir); if (log) removeDir(log.dir); w.cleanup(); }
}

test('run -- git reset --hard HEAD~1 makes a ward before the reset, and the ward holds the unstaged edit the reset removes; git starts for the snapshot only before the command', () => inRepo(async ({ dir, err, log, g, run }) => {
  writeFileSync(join(dir, 'a.txt'), 'precious edit\n');
  assert.equal(await run(['git', 'reset', '--hard', 'HEAD~1']), 0);
  const subs = log.calls().map((c) => c.sub);
  assert.equal(readFileSync(join(dir, 'a.txt'), 'utf8'), 'a\n');
  const ref = g('for-each-ref', '--format=%(refname)', 'refs/graveyard/ward/').trim();
  assert.match(ref, /^refs\/graveyard\/ward\/\d{8}T\d{6}$/);
  assert.equal(g('show', `${ref}:a.txt`), 'precious edit\n');
  assert.match(err.t.text, /^graveyard: saved w:\S+ before git reset --hard HEAD~1\. Raise it with: graveyard revive w:\S+\n$/);
  assert.equal(subs.at(-1), 'reset');
  assert.equal(subs.filter((s) => s === 'reset').length, 1);
}, { logging: true }));

test("an unknown program prints 'command not found: <program>. Check the name and PATH.' and returns 127; a file without the execute bit returns 126", () => inRepo(async ({ dir, err, run }) => {
  assert.equal(await run(['no-such-program-xyz', 'a']), 127);
  assert.equal(err.t.text, 'command not found: no-such-program-xyz. Check the name and PATH.\n');
  const file = join(dir, 'tool.sh');
  writeFileSync(file, '#!/bin/sh\nexit 0\n');
  chmodSync(file, 0o644);
  err.t.text = '';
  assert.equal(await run([file]), 126);
  assert.equal(err.t.text, `cannot run ${file}: permission denied. Check the file mode.\n`);
}));

test('run -- with no words prints the usage and returns 1', () => inRepo(async ({ err, run }) => {
  assert.equal(await run([]), 1);
  assert.equal(err.t.text, 'usage: graveyard ward run -- <command...>. Put -- before the command you want to guard.\n');
}));

test('[R7.9] run -- git status and run -- ls make no snapshot and a logging git sees only the command own call; git checkout main costs one rev-parse and no snapshot', () => inRepo(async ({ g, log, run }) => {
  await run(['git', 'status']);
  assert.deepEqual(log.calls().map((c) => c.sub), ['status']);
  await run(['ls']);
  assert.equal(log.calls().length, 1);
  await run(['git', 'checkout', 'main']);
  assert.deepEqual(log.calls().slice(1).map((c) => c.sub), ['rev-parse', 'checkout']);
  assert.equal(g('for-each-ref', 'refs/graveyard/ward/'), '');
}, { logging: true }));

test('[R12.1] with GRAVEYARD_REAL_GIT set to a missing file, a read-only objects folder and a timeout, the command runs and its exit code comes back, and one warning line is printed', () => inRepo(async ({ dir, env, err, run }) => {
  const slow = makeSlowProgram();
  const objects = join(dir, '.git', 'objects');
  try {
    const cases = [
      { GRAVEYARD_REAL_GIT: '/nonexistent/git' },
      { GRAVEYARD_WARD_TIMEOUT_MS: '50', GRAVEYARD_REAL_GIT: slow.path },
      { readOnly: true },
    ];
    for (const c of cases) {
      const { readOnly, ...extra } = c;
      writeFileSync(join(dir, 'a.txt'), 'edit\n');
      err.t.text = '';
      if (readOnly) execFileSync('chmod', ['-R', 'a-w', objects]);
      const code = await run(['git', 'reset', '--hard', 'HEAD'], { env: { ...env, ...extra } });
      if (readOnly) execFileSync('chmod', ['-R', 'u+w', objects]);
      assert.equal(code, 0);
      assert.equal(readFileSync(join(dir, 'a.txt'), 'utf8'), 'a\n');
      assert.equal(err.t.text.split('\n').filter(Boolean).length, 1, JSON.stringify([c, err.t.text]));
      assert.match(err.t.text, readOnly ? /^graveyard: could not read 1 file, not saved: a\.txt\.\n$/ : /^graveyard: ward failed: .+ The command runs anyway\.\n$/);
    }
  } finally { removeDir(slow.dir); }
}));

test('the arguments, environment, cwd, stdio and exit code are unchanged; GRAVEYARD_SHIM_ACTIVE is not in the command environment', () => inRepo(async ({ dir, env, run }) => {
  const fake = makeArgvProgram('git');
  try {
    const realGit = execFileSync('which', ['git'], { encoding: 'utf8' }).trim();
    const input = { ...env, ...fake.env, GRAVEYARD_REAL_GIT: realGit, FAKE_EXIT: '3', FAKE_NO_STDIN: '1', MARK: 'kept' };
    assert.equal(await run(['git', 'reset', '--hard', 'a b'], { env: input }), 3);
    assert.deepEqual(fake.calls(), [['reset', '--hard', 'a b']]);
    const seen = fake.envs()[0];
    assert.equal('GRAVEYARD_SHIM_ACTIVE' in seen, false);
    const shellOwn = ['PWD', 'OLDPWD', 'SHLVL', '_'];
    for (const [k, v] of Object.entries(input)) if (!shellOwn.includes(k)) assert.equal(seen[k], v, k);
    assert.deepEqual(Object.keys(seen).filter((k) => !(k in input) && !shellOwn.includes(k)), []);
  } finally { removeDir(fake.dir); }
  const src = fileURLToPath(new URL('../src/ward-run.js', import.meta.url));
  const code = `import(${JSON.stringify(src)}).then((m) => m.runCommand(['sh', '-c', 'cat; echo out; echo err >&2; exit 4'], { cwd: ${JSON.stringify(dir)} })).then((c) => { process.exitCode = c; })`;
  const r = spawnSync(process.execPath, ['-e', code], { input: 'in\n', encoding: 'utf8', env });
  assert.deepEqual([r.status, r.stdout, r.stderr], [4, 'in\nout\n', 'err\n']);
}));

test('with a shim folder first on PATH, the snapshot own git calls carry GRAVEYARD_SHIM_ACTIVE and make no second ward; only the command call does not', () => inRepo(async ({ dir, env, g, run }) => {
  const shimDir = makeDir('graveyard-shimstub-');
  try {
    const realGit = execFileSync('which', ['git'], { encoding: 'utf8' }).trim();
    const log = join(shimDir, 'log');
    writeFileSync(join(shimDir, 'git'), `#!/bin/sh\nprintf '%s %s\\n' "\${GRAVEYARD_SHIM_ACTIVE-unset}" "$*" >> ${log}\nexec ${realGit} "$@"\n`);
    chmodSync(join(shimDir, 'git'), 0o755);
    writeFileSync(join(dir, 'a.txt'), 'edit\n');
    assert.equal(await run(['git', 'reset', '--hard', 'HEAD~1'], { env: { ...env, PATH: `${shimDir}:${env.PATH}` } }), 0);
    const lines = readFileSync(log, 'utf8').split('\n').filter(Boolean);
    assert.ok(lines.length > 3);
    assert.deepEqual(lines.slice(0, -1).filter((l) => !l.startsWith('1 ')), []);
    assert.match(lines.at(-1), /^unset .*reset --hard HEAD~1$/);
    assert.equal(g('for-each-ref', 'refs/graveyard/ward/').trim().split('\n').length, 1);
  } finally { removeDir(shimDir); }
}));

test('an error thrown before the spawn is caught, warned about, and the command runs', () => inRepo(async ({ err, run }) => {
  const boom = async () => { throw new Error('boom'); };
  assert.equal(await run(['sh', '-c', 'exit 5'], { guard: boom }), 5);
  assert.equal(err.t.text, 'graveyard: ward failed: boom. The command runs anyway.\n');
}));
