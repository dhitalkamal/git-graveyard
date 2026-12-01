import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { parseArgs, UsageError, SCAN_FLAGS } from '../src/args.js';

const BOOLS = ['--json', '--big', '--dying', '--remotes', '--no-ghosts'];

test('property: any valid flag combination parses', () => {
  const sort = fc.constantFrom('newest', 'dying', 'biggest');
  fc.assert(fc.property(fc.subarray(BOOLS), fc.option(sort, { nil: undefined }), fc.boolean(), fc.boolean(), (flags, s, explicit, eq) => {
    const argv = [...(explicit ? ['scan'] : []), ...flags];
    if (s) argv.push(...(eq ? [`--sort=${s}`] : ['--sort', s]));
    const r = parseArgs(argv);
    assert.equal(r.command, 'scan');
    for (const f of BOOLS) assert.equal(r.options[f.slice(2).replace(/-(.)/g, (_, c) => c.toUpperCase())], flags.includes(f));
    assert.equal(r.options.sort, s ?? 'newest');
  }));
});

test('property: any unknown flag is a UsageError', () => {
  const name = fc.stringMatching(/^-{1,2}[a-z][a-z0-9-]{0,12}$/).filter((f) => !SCAN_FLAGS.includes(f) && f !== '--version');
  fc.assert(fc.property(name, fc.constantFrom('scan', 'show'), (flag, cmd) => {
    const argv = cmd === 'show' ? ['show', 'c:abc1234', flag] : ['scan', flag];
    assert.throws(() => parseArgs(argv), (e) => e instanceof UsageError && e.message.includes(`unknown option ${flag}`));
  }));
});

test('no command means scan, show takes one id', () => {
  assert.deepEqual(parseArgs([]).command, 'scan');
  assert.deepEqual(parseArgs(['show', 'c:abc1234']), { command: 'show', id: 'c:abc1234', options: {} });
});

test('show with no id, two ids, or a scan flag is a usage error', () => {
  assert.throws(() => parseArgs(['show']), (e) => e instanceof UsageError && /usage: graveyard show <id>/.test(e.message));
  assert.throws(() => parseArgs(['show', 'a', 'b']), UsageError);
  assert.throws(() => parseArgs(['show', 'c:abc1234', '--json']), UsageError);
});

test('a bad or missing sort value, an extra word and an unknown command are usage errors', () => {
  assert.throws(() => parseArgs(['--sort', 'oldest']), (e) => /unknown sort oldest\. Valid: newest, dying, biggest/.test(e.message));
  assert.throws(() => parseArgs(['--sort']), /--sort needs a value/);
  assert.throws(() => parseArgs(['scan', 'extra']), UsageError);
  assert.throws(() => parseArgs(['raise']), (e) => /unknown command raise\. Valid: scan, show, revive/.test(e.message));
});

test('revive with no id is a UsageError with the usage line', () => {
  assert.throws(() => parseArgs(['revive']), (e) => e instanceof UsageError
    && e.message === 'usage: graveyard revive <id> [--json]. Run graveyard scan to list ids.');
});

test('revive with two ids is a usage error, with one id and --json it parses', () => {
  assert.throws(() => parseArgs(['revive', 'c:abc1234', 'c:def5678']), (e) => e instanceof UsageError && /usage: graveyard revive <id>/.test(e.message));
  assert.deepEqual(parseArgs(['revive', 'c:abc1234']), { command: 'revive', id: 'c:abc1234', options: { json: false } });
  assert.deepEqual(parseArgs(['revive', '--json', 'c:abc1234']), { command: 'revive', id: 'c:abc1234', options: { json: true } });
});

test('revive with an unknown option names it and lists --json', () => {
  for (const flag of ['--all', '--force', '-x']) {
    assert.throws(() => parseArgs(['revive', 'c:abc1234', flag]), (e) => e instanceof UsageError
      && e.message === `unknown option ${flag}. Valid: --json`);
  }
});

test('scan accepts --all, show and revive do not', () => {
  assert.equal(parseArgs(['scan', '--all']).options.all, true);
  assert.equal(parseArgs(['--all']).options.all, true);
  assert.equal(parseArgs(['scan']).options.all, false);
  assert.throws(() => parseArgs(['show', 'c:abc1234', '--all']), (e) => e instanceof UsageError && /unknown option --all/.test(e.message));
  assert.throws(() => parseArgs(['revive', 'c:abc1234', '--all']), (e) => e instanceof UsageError && /unknown option --all/.test(e.message));
});

test('ward snapshot, run, hook, install, shim, unshim, list and delete parse; an unknown action names the valid ones', async () => {
  const { parseArgs, UsageError } = await import('../src/args.js');
  assert.deepEqual(parseArgs(['ward', 'snapshot', 'why']), { command: 'ward', action: 'snapshot', reason: 'why' });
  assert.deepEqual(parseArgs(['ward', 'run', '--', 'git', 'reset', '--hard']), { command: 'ward', action: 'run', words: ['git', 'reset', '--hard'] });
  assert.deepEqual(parseArgs(['ward', 'hook']), { command: 'ward', action: 'hook' });
  assert.deepEqual(parseArgs(['ward', 'list']), { command: 'ward', action: 'list' });
  assert.deepEqual(parseArgs(['ward', 'install', '--kiro']), { command: 'ward', action: 'install', kiro: true, claude: false });
  assert.deepEqual(parseArgs(['ward', 'install', '--claude', '--kiro']), { command: 'ward', action: 'install', kiro: true, claude: true });
  assert.deepEqual(parseArgs(['ward', 'shim']), { command: 'ward', action: 'shim', dir: null });
  assert.deepEqual(parseArgs(['ward', 'shim', '--dir', '/x y']), { command: 'ward', action: 'shim', dir: '/x y' });
  assert.deepEqual(parseArgs(['ward', 'unshim', '--dir=/z']), { command: 'ward', action: 'unshim', dir: '/z' });
  assert.deepEqual(parseArgs(['ward', 'delete', 'w:abc']), { command: 'ward', action: 'delete', id: 'w:abc' });
  assert.throws(() => parseArgs(['ward', 'nope']), (e) => e instanceof UsageError && /Valid: snapshot, run, list, delete, hook, install, shim, unshim/.test(e.message));
  assert.throws(() => parseArgs(['ward', 'run', 'git', 'status']), { name: 'UsageError', message: /ward run -- <command/ });
  assert.throws(() => parseArgs(['ward', 'run', '--']), { name: 'UsageError' });
  assert.throws(() => parseArgs(['ward', 'install']), { name: 'UsageError', message: /--kiro, --claude|--kiro --claude/ });
  assert.throws(() => parseArgs(['ward', 'install', '--bad']), { name: 'UsageError', message: /--bad/ });
  assert.throws(() => parseArgs(['ward', 'delete']), { name: 'UsageError' });
  assert.throws(() => parseArgs(['ward', 'delete', 'a', 'b']), { name: 'UsageError' });
  assert.throws(() => parseArgs(['ward', 'shim', '--dir']), { name: 'UsageError', message: /--dir needs a folder/ });
});

test('ui parses its options and unknown ones name the valid ones', () => {
  assert.deepEqual(parseArgs(['ui', '--port', '5000', '--no-open']), { command: 'ui', options: { port: 5000, open: false } });
  assert.deepEqual(parseArgs(['ui']), { command: 'ui', options: { port: 4747, open: true } });
  assert.throws(() => parseArgs(['ui', '--x']), /unknown option --x\. Valid: --port, --no-open/);
});
