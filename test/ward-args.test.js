import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseWardArgs } from '../src/ward-args.js';

test("snapshot before the demo gives the reason 'before the demo'; snapshot -- -x gives the reason '-x'; snapshot --bad throws a usage error that names --bad", () => {
  assert.deepEqual(parseWardArgs(['snapshot', 'before', 'the', 'demo']), { command: 'ward', action: 'snapshot', reason: 'before the demo' });
  assert.deepEqual(parseWardArgs(['snapshot']), { command: 'ward', action: 'snapshot', reason: '' });
  assert.equal(parseWardArgs(['snapshot', '--', '-x']).reason, '-x');
  assert.equal(parseWardArgs(['snapshot', 'try', '--', '--hard', 'now']).reason, 'try --hard now');
  assert.throws(() => parseWardArgs(['snapshot', '--bad']), { name: 'UsageError', message: /--bad/ });
  assert.throws(() => parseWardArgs([]), { name: 'UsageError', message: /usage: graveyard ward/ });
  assert.throws(() => parseWardArgs(['nope']), { name: 'UsageError', message: /unknown ward action nope. Valid: snapshot/ });
});
