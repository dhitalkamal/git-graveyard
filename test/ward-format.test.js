import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatSnapshot } from '../src/ward-format.js';

test("the saved text names the id, the file count, the ref, the revive command and 'kept until you run graveyard ward delete', and prints no time left", () => {
  const text = formatSnapshot({ made: true, id: '20260101T000000', ref: 'refs/graveyard/ward/20260101T000000', files: 3 });
  assert.equal(text, 'saved w:20260101T000000 (3 files) as refs/graveyard/ward/20260101T000000\nRaise it with: graveyard revive w:20260101T000000\nKept until you run graveyard ward delete 20260101T000000.\n');
  assert.match(formatSnapshot({ made: true, id: 'x', ref: 'r', files: 1 }), /\(1 file\)/);
  assert.doesNotMatch(text, /left|expire|prune/i);
});
test('nothing to save and already saved have their own text', () => {
  assert.equal(formatSnapshot({ made: false, why: 'nothing' }), 'nothing to save: the work tree matches HEAD. No ward made.\n');
  assert.equal(formatSnapshot({ made: false, why: 'saved', id: '20260101T000000' }), 'already saved as w:20260101T000000. No new ward made.\n');
});
