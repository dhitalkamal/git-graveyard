import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { parseCall } from '../src/git-call.js';

test('-C, -c and --git-dir are skipped with their value and the subcommand is found', () => {
  const c = parseCall(['-C', 'app', '-c', 'a=b', '--git-dir', 'x/.git', '--no-pager', 'reset', '--hard']);
  assert.equal(c.sub, 'reset');
  assert.deepEqual(c.args, ['--hard']);
  assert.equal(parseCall(['--git-dir=x', 'status']).sub, 'status');
  assert.equal(parseCall(['status']).sub, 'status');
  assert.equal(parseCall([]).sub, null);
});

test('every -C comes back in order, and --git-dir and --work-tree in both forms; a missing value gives sub null', () => {
  const c = parseCall(['-C', 'a', '-C', 'b', '--git-dir', 'g', '--work-tree=w', 'clean', '-fd']);
  assert.deepEqual(c.dirs, ['a', 'b']);
  assert.equal(c.gitDir, 'g');
  assert.equal(c.workTree, 'w');
  const d = parseCall(['--git-dir=g2', '--work-tree', 'w2', 'status']);
  assert.equal(d.gitDir, 'g2');
  assert.equal(d.workTree, 'w2');
  const m = parseCall(['reset', '--hard', '-C']);
  assert.equal(m.sub, 'reset');
  const bad = parseCall(['-C']);
  assert.equal(bad.sub, null);
  assert.deepEqual(bad.args, []);
});

const GLOBALS = [['-C', 'dir'], ['-c', 'k=v'], ['--git-dir=g'], ['--git-dir', 'g'], ['--work-tree', 'w'], ['--namespace=n'],
  ['--no-pager'], ['-p'], ['--bare'], ['--literal-pathspecs'], ['--super-prefix', 's'], ['--config-env=a=B']];

test('any global options in any order leave sub and args unchanged', () => {
  fc.assert(fc.property(
    fc.array(fc.constantFrom(...GLOBALS), { maxLength: 6 }),
    fc.constantFrom('reset', 'status', 'clean', 'checkout'),
    fc.array(fc.constantFrom('--hard', '-fd', 'main', '--', '.', 'a b'), { maxLength: 4 }),
    (globals, sub, args) => {
      const c = parseCall([...globals.flat(), sub, ...args]);
      assert.equal(c.sub, sub);
      assert.deepEqual(c.args, args);
    },
  ));
});
