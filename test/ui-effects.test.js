import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { raisePlan, pulseValue, createLoop, RAISE_MS } from '../src/ui/effects.js';

test('[R10.3] with reduced motion the plan for raise has no beam and no rise steps, only the final look', () => {
  const p = raisePlan(false);
  assert.equal(p.total, 0);
  assert.deepEqual(p.at(0), { beam: 0, rise: 1, done: true });
  assert.deepEqual(p.at(500), { beam: 0, rise: 1, done: true });
});

test('[R4.4] with motion on, the beam fades in, holds and fades out while the stone rises', () => {
  const p = raisePlan(true);
  assert.equal(p.total, RAISE_MS);
  assert.equal(RAISE_MS, 1350);
  assert.deepEqual(p.at(0), { beam: 0, rise: 0, done: false });
  assert.equal(p.at(250).beam, 1);
  assert.equal(p.at(900).beam, 1);
  assert.ok(p.at(1150).beam > 0 && p.at(1150).beam < 1);
  assert.ok(p.at(600).rise > 0 && p.at(600).rise < 1);
  assert.deepEqual(p.at(RAISE_MS), { beam: 0, rise: 1, done: true });
});

test('property: beam stays in 0..1 and rise never goes down', () => {
  const p = raisePlan(true);
  fc.assert(fc.property(fc.integer({ min: -100, max: 3000 }), fc.integer({ min: 0, max: 500 }), (t, dt) => {
    const a = p.at(t);
    const b = p.at(t + dt);
    assert.ok(a.beam >= 0 && a.beam <= 1);
    assert.ok(b.rise >= a.rise);
  }));
});

test('[R10.3] the pulse goes between 0.2 and 0.9 every 1.2 s, and is a steady 0.6 with motion off', () => {
  assert.ok(Math.abs(pulseValue(0, true) - 0.55) < 1e-9);
  assert.ok(Math.abs(pulseValue(300, true) - 0.9) < 1e-9);
  assert.ok(Math.abs(pulseValue(900, true) - 0.2) < 1e-9);
  assert.ok(Math.abs(pulseValue(1500, true) - pulseValue(300, true)) < 1e-9);
  for (const t of [0, 300, 900, 5000]) assert.equal(pulseValue(t, false), 0.6);
});

function fakeLoop(motion) {
  const asked = [];
  const ticks = [];
  const loop = createLoop({ frame: (fn) => asked.push(fn), motionOn: () => motion.on, onTick: (t) => ticks.push(t) });
  return { loop, asked, ticks };
}

test('[R10.3] with motion off no effect asks for a frame; one draw happens at once', () => {
  const motion = { on: false };
  const { loop, asked, ticks } = fakeLoop(motion);
  loop.start();
  loop.run('raise', raisePlan(false));
  assert.equal(asked.length, 0);
  assert.equal(ticks.length, 2, 'start and the raise each draw once');
});

test('with motion on the loop asks for frames and stops when told', () => {
  const motion = { on: true };
  const { loop, asked } = fakeLoop(motion);
  loop.start();
  assert.equal(asked.length, 1);
  asked.shift()(16);
  assert.equal(asked.length, 1, 'it asks for the next frame');
  motion.on = false;
  asked.shift()(32);
  assert.equal(asked.length, 0, 'it stops once motion is off');
});
