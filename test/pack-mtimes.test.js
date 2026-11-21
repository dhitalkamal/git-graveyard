import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { readMtime } from '../src/pack-mtimes.js';
import { writeMtimes } from './fixtures/pack-files.js';

const seconds = fc.array(fc.integer({ min: 0, max: 4294967295 }), { minLength: 1, maxLength: 50 });

test('property: a written .mtimes file reads back every mtime', () => {
  fc.assert(fc.property(seconds, fc.constantFrom(1, 2), (list, hashId) => {
    const buf = writeMtimes(list, hashId);
    list.forEach((s, i) => assert.equal(readMtime(buf, i, list.length), s * 1000));
  }));
});

test('property: a bad magic, version or length throws', () => {
  fc.assert(fc.property(seconds, (list) => {
    const good = writeMtimes(list);
    const magic = Buffer.from(good);
    magic.write('XXXX', 0, 'latin1');
    const version = Buffer.from(good);
    version.writeUInt32BE(2, 4);
    for (const bad of [magic, version, good.subarray(0, good.length - 1), Buffer.concat([good, Buffer.alloc(4)])]) {
      assert.throws(() => readMtime(bad, 0, list.length), /mtimes/);
    }
    assert.throws(() => readMtime(good, list.length, list.length), /mtimes/);
  }));
});

test('a file shorter than its header throws', () => {
  assert.throws(() => readMtime(Buffer.alloc(3), 0, 1), /mtimes/);
});
