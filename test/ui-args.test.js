import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { parseUiArgs } from '../src/ui-args.js';
import { UsageError } from '../src/usage-error.js';

test('default port is 4747 and open is true', () => {
  assert.deepEqual(parseUiArgs([]), { port: 4747, open: true });
});

test('--port and --no-open are read', () => {
  assert.deepEqual(parseUiArgs(['--port', '5000', '--no-open']), { port: 5000, open: false });
  assert.deepEqual(parseUiArgs(['--port=6000']), { port: 6000, open: true });
});

test('bad ports give a usage error with a next step', () => {
  for (const bad of ['0', '70000', 'abc', '-1', '12.5', '']) {
    assert.throws(() => parseUiArgs(['--port', bad]), (e) => e instanceof UsageError
      && /invalid port: .*\. Use a number from 1 to 65535\./.test(e.message), bad);
  }
  assert.throws(() => parseUiArgs(['--port']), /--port needs a number/);
});

test('unknown options and extra words are refused', () => {
  assert.throws(() => parseUiArgs(['--json']), /unknown option --json\. Valid: --port, --no-open/);
  assert.throws(() => parseUiArgs(['now']), /unexpected argument now/);
});

test('property: every port from 1 to 65535 is accepted', () => {
  fc.assert(fc.property(fc.integer({ min: 1, max: 65535 }), (p) => {
    assert.equal(parseUiArgs(['--port', String(p)]).port, p);
  }));
});
