import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wardName } from '../src/ward-name.js';

test('wardName(0) is 19700101T000000 and uses UTC', () => {
  assert.equal(wardName(0), '19700101T000000');
  assert.equal(wardName(1790000000), '20260921T141320');
  assert.equal(wardName(86399), '19700101T235959');
});
