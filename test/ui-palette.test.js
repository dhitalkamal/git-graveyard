import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PAIRS, COLORS, contrast } from '../src/ui/palette.js';

test('contrast of black on white is 21 and of a color on itself is 1', () => {
  assert.equal(Math.round(contrast('#000000', '#ffffff') * 100) / 100, 21);
  assert.equal(contrast('#0b1020', '#0b1020'), 1);
  assert.equal(contrast('#ffffff', '#000000'), contrast('#000000', '#ffffff'));
});

test('[R10.2] every declared text and background pair has contrast of at least 4.5', () => {
  assert.ok(PAIRS.length >= 6);
  for (const [fg, bg] of PAIRS) {
    assert.ok(COLORS[fg] && COLORS[bg], `${fg} on ${bg} is declared`);
    const c = contrast(COLORS[fg], COLORS[bg]);
    assert.ok(c >= 4.5, `${fg} on ${bg} is ${c.toFixed(2)}`);
  }
});
