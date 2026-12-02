import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { lanternAt, lanternFor, createFocus } from '../src/ui/lantern.js';

test('[R13.1] the lantern stands beside the stone, at its front, below its top', () => {
  const [x, y, z] = lanternAt({ x: 2, z: -3 }, 2.4);
  assert.ok(x > 2.5 && x < 3.5, `x ${x}`);
  assert.ok(z > -3 && z < -2, `z ${z}`);
  assert.ok(y > 0 && y < 2.4, `y ${y}`);
});

test('property: the lantern is never above a stone or under the ground', () => {
  fc.assert(fc.property(fc.double({ min: -50, max: 50, noNaN: true }), fc.double({ min: -50, max: 50, noNaN: true }),
    fc.double({ min: 0.8, max: 3.6, noNaN: true }), (px, pz, h) => {
      const [x, y, z] = lanternAt({ x: px, z: pz }, h);
      assert.ok(y > 0.2 && y < h);
      assert.ok(x > px && z > pz);
    }));
});

test('[R13.1] focus wins over picked, picked is the fallback, nothing hides it', () => {
  assert.equal(lanternFor('c:1', 'c:2'), 'c:1');
  assert.equal(lanternFor(null, 'c:2'), 'c:2');
  assert.equal(lanternFor(null, null), null);
});

test('createFocus tells listeners only when the focus changes', () => {
  const f = createFocus();
  const heard = [];
  f.subscribe((id) => heard.push(id));
  f.set('c:1');
  f.set('c:1');
  f.set(null);
  assert.deepEqual(heard, ['c:1', null]);
  assert.equal(f.get(), null);
});
