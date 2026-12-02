import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { radialAlpha, beamAlpha } from '../src/ui/glow.js';

const unit = fc.double({ min: 0, max: 1, noNaN: true });

test('[R11.2] radialAlpha is 1 at the centre, 0 at the edge, and never rises outward', () => {
  assert.equal(radialAlpha(0), 1);
  assert.equal(radialAlpha(1), 0);
  assert.equal(radialAlpha(1.5), 0);
  fc.assert(fc.property(unit, unit, (a, b) => {
    const [near, far] = a <= b ? [a, b] : [b, a];
    assert.ok(radialAlpha(near) >= radialAlpha(far));
    assert.ok(radialAlpha(a) >= 0 && radialAlpha(a) <= 1);
  }));
});

test('[R11.3] beamAlpha is 0 at the side edges and at the top, and highest near the middle and the bottom', () => {
  for (const v of [0, 0.3, 0.9]) {
    assert.equal(beamAlpha(0, v), 0, `left edge at ${v}`);
    assert.equal(beamAlpha(1, v), 0, `right edge at ${v}`);
  }
  for (const u of [0.2, 0.5, 0.8]) assert.equal(beamAlpha(u, 1), 0, `top at ${u}`);
  assert.ok(beamAlpha(0.5, 0.05) > beamAlpha(0.5, 0.6));
  assert.ok(beamAlpha(0.5, 0.3) > beamAlpha(0.25, 0.3));
  fc.assert(fc.property(unit, unit, (u, v) => {
    const a = beamAlpha(u, v);
    assert.ok(a >= 0 && a <= 1);
    assert.ok(Math.abs(a - beamAlpha(1 - u, v)) < 1e-9, 'the beam is the same on both sides');
  }));
});
