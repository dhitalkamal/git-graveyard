import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { parseExpiry, expiryFor, timeLeft, stateOf, UNITS } from '../src/gc-time.js';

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

const DAYS = UNITS.day;
const time = fc.integer({ min: 0, max: 4e12 });
const length = fc.oneof(fc.integer({ min: 0, max: 400 * DAYS }), fc.constant(null));

test('property: a later now never gives more time left', () => {
  fc.assert(fc.property(time, length, time, fc.nat(1e10), (start, len, now, more) => {
    const a = timeLeft({ start, length: len, now, clock: 'object' });
    const b = timeLeft({ start, length: len, now: now + more, clock: 'object' });
    if (a.ms === null) assert.equal(b.ms, null);
    else assert.ok(b.ms <= a.ms);
  }));
});

test('property: dying holds exactly when left is 3 days or less', () => {
  fc.assert(fc.property(fc.integer({ min: 0, max: 400 * DAYS }), (ms) => {
    assert.equal(stateOf(ms) === 'dying', ms <= 3 * DAYS);
    assert.equal(stateOf(ms) === 'fading', ms > 3 * DAYS && ms <= 10 * DAYS);
    assert.equal(stateOf(ms) === 'fresh', ms > 10 * DAYS);
  }));
  assert.equal(stateOf(null), 'fresh');
});

test('time left is start plus length minus now, floored at 0', () => {
  const now = 1e12;
  assert.deepEqual(timeLeft({ start: now - 12 * DAYS, length: 14 * DAYS, now, clock: 'object' }),
    { ms: 2 * DAYS, clock: 'object', rough: false, estimate: true });
  assert.equal(timeLeft({ start: now - 20 * DAYS, length: 14 * DAYS, now, clock: 'object' }).ms, 0);
});

test('a never length gives null and clock never, a zero length gives 0', () => {
  assert.deepEqual(timeLeft({ start: 5, length: null, now: 9, clock: 'reflog' }),
    { ms: null, clock: 'never', rough: false, estimate: true });
  assert.equal(timeLeft({ start: 9e12, length: 0, now: 5, clock: 'reflog' }).ms, 0);
});

test('a rough clock is marked rough', () => {
  assert.equal(timeLeft({ start: 0, length: DAYS, now: 0, clock: 'pack', rough: true }).rough, true);
});
