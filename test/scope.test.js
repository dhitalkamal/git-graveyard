import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { join, sep } from 'node:path';
import { mkdirSync, symlinkSync, writeFileSync } from 'node:fs';
import fc from 'fast-check';
import { scopeOf } from '../scripts/hooks/scope.js';
import { shell, write, written, stop } from './fixtures/hook-payloads.js';
import { makeDir, makeRepo, removeDir, runHook } from './fixtures/repo.js';

const guard = fileURLToPath(new URL('../scripts/hooks/guard-git.js', import.meta.url));
const style = fileURLToPath(new URL('../scripts/hooks/style-check.js', import.meta.url));
const onStop = fileURLToPath(new URL('../scripts/hooks/tests-on-stop.js', import.meta.url));

function setup() {
  const root = makeDir('graveyard-root-');
  const other = makeDir('graveyard-other-');
  mkdirSync(join(root, 'src'));
  const map = join(other, 'session_map.json');
  writeFileSync(
    map,
    JSON.stringify({
      'dashboard:chat-1': { sid: 's1', cwd: join(root, 'src') },
      'dashboard:chat-2': { sid: 's2', cwd: other },
    }),
  );
  return { root, other, map, done: () => { removeDir(root); removeDir(other); } };
}

test('cwd inside the root is in scope, with that cwd', () => {
  const s = setup();
  try {
    const opts = { root: s.root, mapFile: s.map };
    assert.deepEqual(scopeOf({ cwd: s.root }, opts), { signal: 'cwd', cwd: s.root });
    assert.equal(scopeOf({ cwd: join(s.root, 'src') }, opts).signal, 'cwd');
    assert.equal(scopeOf({ cwd: s.other }, opts), null);
    assert.equal(scopeOf({ cwd: `${s.root}-sibling` }, opts), null);
    assert.equal(scopeOf({}, opts), null);
  } finally {
    s.done();
  }
});

test('a symlink into the root counts as inside', () => {
  const s = setup();
  try {
    const link = join(s.other, 'link');
    symlinkSync(s.root, link);
    assert.equal(scopeOf({ cwd: link }, { root: s.root, mapFile: s.map }).signal, 'cwd');
  } finally {
    s.done();
  }
});

test('a path that does not exist yet resolves through its existing parent symlink', () => {
  const s = setup();
  try {
    const alias = join(s.other, 'alias');
    symlinkSync(s.root, alias);
    const opts = { root: alias, mapFile: s.map };
    assert.ok(scopeOf({ cwd: join(s.root, 'new', 'deep') }, opts));
    assert.ok(scopeOf({ cwd: join(alias, 'new', 'deep') }, { root: s.root, mapFile: s.map }));
    assert.equal(scopeOf({ cwd: join(s.other, 'new', 'deep') }, opts), null);
    assert.equal(scopeOf({ cwd: join(alias, '..', 'x', 'y') }, opts), null);
  } finally {
    s.done();
  }
});

test('property: any path under the root is in scope, any path under another dir is not', () => {
  const s = setup();
  try {
    const opts = { root: s.root, mapFile: s.map };
    fc.assert(
      fc.property(fc.array(fc.stringMatching(/^[a-z0-9]{1,6}$/), { maxLength: 4 }), (parts) => {
        assert.ok(scopeOf({ cwd: join(s.root, ...parts) }, opts));
        assert.equal(scopeOf({ cwd: join(s.other, ...parts) }, opts), null);
      }),
    );
  } finally {
    s.done();
  }
});

test('session_key maps to the session cwd when the payload cwd is elsewhere', () => {
  const s = setup();
  try {
    const opts = { root: s.root, mapFile: s.map };
    const inRoot = { cwd: s.other, session_key: 'chat-1' };
    assert.deepEqual(scopeOf(inRoot, opts), { signal: 'session', cwd: join(s.root, 'src') });
    assert.equal(scopeOf({ cwd: s.other, session_key: 'dashboard:chat-1' }, opts).signal, 'session');
    assert.equal(scopeOf({ cwd: s.other, parent_session_key: 'chat-1' }, opts).signal, 'session');
    assert.equal(scopeOf({ cwd: s.other, session_key: 'chat-2' }, opts), null);
    assert.equal(scopeOf({ cwd: s.other, session_key: 'chat-99' }, opts), null);
  } finally {
    s.done();
  }
});

test('a missing or broken session map never puts a payload in scope', () => {
  const s = setup();
  try {
    writeFileSync(s.map, 'not json');
    assert.equal(scopeOf({ cwd: s.other, session_key: 'chat-1' }, { root: s.root, mapFile: s.map }), null);
    assert.equal(scopeOf({ cwd: s.other, session_key: 'chat-1' }, { root: s.root, mapFile: join(s.other, 'none.json') }), null);
  } finally {
    s.done();
  }
});

test('an absolute tool path inside the root is a signal, a relative or outside one is not', () => {
  const s = setup();
  try {
    const opts = { root: s.root, mapFile: s.map };
    const inside = { cwd: s.other, tool_input: { path: join(s.root, 'a.md') } };
    assert.deepEqual(scopeOf(inside, opts), { signal: 'path', cwd: s.root });
    assert.equal(scopeOf({ cwd: s.other, tool_input: { path: join(s.other, 'a.md') } }, opts), null);
    assert.equal(scopeOf({ cwd: s.other, tool_input: { path: `a${sep}b.md` } }, opts), null);
  } finally {
    s.done();
  }
});

test('hooks: a payload from another project exits 0 with no output, even when it should block', () => {
  const s = setup();
  const env = { GRAVEYARD_ROOT: s.root, GRAVEYARD_SESSION_MAP: s.map };
  const quiet = (r) => {
    assert.equal(r.status, 0);
    assert.equal(r.stdout, '');
    assert.equal(r.stderr, '');
  };
  try {
    writeFileSync(join(s.other, 'bad.md'), 'caf\u00e9\n');
    quiet(runHook(guard, shell('git push --force origin main', s.other), env));
    quiet(runHook(guard, write('.gitignore', '.kiro\n', s.other), env));
    quiet(runHook(style, written('bad.md', s.other), env));
    quiet(runHook(onStop, stop(s.other), env));
    quiet(runHook(guard, { ...shell('git push --force', s.other), session_key: 'chat-2' }, env));
  } finally {
    s.done();
  }
});

test('hooks: a payload with a session_key for this project runs, using the session cwd', () => {
  const repo = makeRepo('main');
  const other = makeDir('graveyard-other-');
  const map = join(other, 'session_map.json');
  writeFileSync(map, JSON.stringify({ 'dashboard:chat-7': { cwd: repo } }));
  const env = { GRAVEYARD_ROOT: repo, GRAVEYARD_SESSION_MAP: map };
  try {
    const payload = { ...shell('git commit -m x', other), session_key: 'chat-7' };
    const r = runHook(guard, payload, env);
    assert.equal(r.status, 2);
    assert.match(r.stderr, /git commit on main/);
  } finally {
    removeDir(repo);
    removeDir(other);
  }
});

test('hooks: stop with only a session_key runs the tests of this project', () => {
  const root = makeDir('graveyard-root-');
  const other = makeDir('graveyard-other-');
  const map = join(other, 'session_map.json');
  writeFileSync(map, JSON.stringify({ 'dashboard:chat-3': { cwd: root } }));
  writeFileSync(join(root, 'package.json'), '{"type":"module","scripts":{"test":"node --test"}}');
  writeFileSync(
    join(root, 'a.test.js'),
    "import { test } from 'node:test';\nimport assert from 'node:assert';\ntest('red one', () => assert.equal(1, 2));\n",
  );
  try {
    const r = runHook(onStop, { ...stop(other), session_key: 'chat-3' }, {
      GRAVEYARD_ROOT: root,
      GRAVEYARD_SESSION_MAP: map,
    });
    assert.match(JSON.parse(r.stdout).reason, /^tests fail: red one\./);
  } finally {
    removeDir(root);
    removeDir(other);
  }
});
