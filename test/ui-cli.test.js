import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import { run } from '../src/cli.js';
import { startUi } from '../src/ui-cli.js';
import { openerCommand } from '../src/ui-open.js';
import { makeRepo, makeDir, removeDir } from './fixtures/repo.js';

const sink = () => ({ text: '', write(s) { this.text += s; } });

async function runUi(dir, over = {}) {
  const out = sink();
  const err = sink();
  const opened = [];
  const stop = Promise.resolve();
  const code = await startUi({
    cwd: dir, out, err, port: 0, open: true, opener: async (u) => { opened.push(u); }, wait: () => stop, ...over,
  });
  return { code, out: out.text, err: err.text, opened };
}

test('outside a repo prints not a git repository and returns 1', async () => {
  const dir = makeDir('graveyard-norepo-');
  try {
    const err = sink();
    const code = await run(['ui', '--no-open'], { cwd: dir, out: sink(), err });
    assert.equal(code, 1);
    assert.match(err.text, /^not a git repository: .*\. Run graveyard from inside a repo\.$/m);
  } finally {
    removeDir(dir);
  }
});

test('a port in use says so, names --port, and returns 1', async () => {
  const dir = makeRepo();
  const blocker = createServer();
  await new Promise((r) => blocker.listen(0, '127.0.0.1', r));
  const port = blocker.address().port;
  try {
    const r = await runUi(dir, { port, open: false });
    assert.equal(r.code, 1);
    assert.equal(r.err, `port ${port} is in use. Run graveyard ui --port <other>.\n`);
  } finally {
    blocker.close();
    removeDir(dir);
  }
});

test('it prints the url, opens it once, and returns 0 when told to stop', async () => {
  const dir = makeRepo();
  try {
    const r = await runUi(dir);
    assert.equal(r.code, 0);
    const m = r.out.match(/^graveyard ui: (http:\/\/127\.0\.0\.1:\d+\/) \(Ctrl-C to stop\)$/m);
    assert.ok(m, r.out);
    assert.deepEqual(r.opened, [m[1]]);
  } finally {
    removeDir(dir);
  }
});

test('--no-open does not call the opener', async () => {
  const dir = makeRepo();
  try {
    assert.deepEqual((await runUi(dir, { open: false })).opened, []);
  } finally {
    removeDir(dir);
  }
});

test('an opener failure prints the url and keeps running', async () => {
  const dir = makeRepo();
  try {
    const r = await runUi(dir, { opener: async () => { throw new Error('no opener'); } });
    assert.equal(r.code, 0);
    assert.match(r.err, /^could not open a browser\. Open http:\/\/127\.0\.0\.1:\d+\/ yourself\.$/m);
  } finally {
    removeDir(dir);
  }
});

test('openerCommand uses an argument array for each platform', () => {
  assert.deepEqual(openerCommand('darwin', 'http://x/'), ['open', ['http://x/']]);
  assert.deepEqual(openerCommand('linux', 'http://x/'), ['xdg-open', ['http://x/']]);
  assert.deepEqual(openerCommand('win32', 'http://x/'), ['rundll32', ['url.dll,FileProtocolHandler', 'http://x/']]);
});
