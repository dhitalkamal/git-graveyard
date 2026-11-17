import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { parseExpiry, expiryFor, UNITS } from '../src/gc-time.js';

const unit = fc.constantFrom(...Object.keys(UNITS));
const count = fc.integer({ min: 1, max: 5000 });

test('property: <n>.<unit>.ago equals n times the unit', () => {
  fc.assert(fc.property(count, unit, fc.constantFrom('.', ' '), (n, u, sep) => {
    const expected = n * UNITS[u];
    assert.equal(parseExpiry(`${n}${sep}${u}${sep}ago`), expected);
    assert.equal(parseExpiry(`${n}${sep}${u}s${sep}ago`), expected, 'plural agrees');
  }));
});

test('the unit lengths are second to year with a 30 day month', () => {
  const day = 86400000;
  assert.deepEqual(UNITS, {
    second: 1000, minute: 60000, hour: 3600000, day, week: 7 * day, month: 30 * day, year: 365 * day,
  });
});

test('never and false give null, now gives 0', () => {
  assert.equal(parseExpiry('never'), null);
  assert.equal(parseExpiry('false'), null);
  assert.equal(parseExpiry('now'), 0);
  assert.equal(parseExpiry(' Never '), null);
});

test('property: text that is not an expiry is not understood', () => {
  fc.assert(fc.property(fc.string({ maxLength: 20 }), (s) => {
    fc.pre(!/^\s*(never|false|now)\s*$/i.test(s) && !/^\s*\d+[. ][a-z]+[. ]ago\s*$/i.test(s));
    assert.equal(parseExpiry(s), undefined);
  }));
  assert.equal(parseExpiry('2.fortnights.ago'), undefined);
  assert.equal(parseExpiry('soon'), undefined);
});

test('an unset value uses the default without a warning', () => {
  const warnings = [];
  assert.equal(expiryFor('gc.pruneExpire', undefined, (w) => warnings.push(w)), 14 * 86400000);
  assert.equal(expiryFor('gc.reflogExpireUnreachable', '', (w) => warnings.push(w)), 30 * 86400000);
  assert.deepEqual(warnings, []);
});

test('a bad value uses the default and warns once with the name and value', () => {
  const warnings = [];
  assert.equal(expiryFor('gc.pruneExpire', 'soon', (w) => warnings.push(w)), 14 * 86400000);
  assert.deepEqual(warnings, ['warning: gc.pruneExpire=soon not understood, using 2 weeks.']);
});

test('a good value wins over the default', () => {
  assert.equal(expiryFor('gc.pruneExpire', '1.day.ago', () => assert.fail('no warning')), 86400000);
  assert.equal(expiryFor('gc.pruneExpire', 'never', () => {}), null);
});
