import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { cameraFor, FOV, PLAQUE } from '../src/ui/framing.js';
import { layoutFor } from '../src/ui/layout.js';
import { MAX_LEAN } from '../src/ui/visual.js';

const ids = (n) => Array.from({ length: n }, (_, i) => ({ id: `c:${i}` }));
const rad = (d) => (d * Math.PI) / 180;

// a point in camera space: right, up, forward distance
function toCamera(cam, p) {
  const f = cam.target.map((t, i) => t - cam.position[i]);
  const len = Math.hypot(...f);
  const fw = f.map((x) => x / len);
  const right = [-fw[2], 0, fw[0]].map((x) => x / Math.hypot(fw[2], fw[0]));
  const up = [right[1] * fw[2] - right[2] * fw[1], right[2] * fw[0] - right[0] * fw[2], right[0] * fw[1] - right[1] * fw[0]];
  const d = p.map((x, i) => x - cam.position[i]);
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  return { x: dot(d, right), y: dot(d, up), z: dot(d, fw) };
}

function inView(cam, p, aspect) {
  const c = toCamera(cam, p);
  const v = Math.tan(rad(FOV) / 2);
  return c.z > 0 && Math.abs(c.x / c.z) <= v * aspect + 1e-9 && Math.abs(c.y / c.z) <= v + 1e-9;
}

test('[R11.1] one row of 7 stones fills most of the width; the target is the middle of the stones', () => {
  const places = layoutFor(ids(7));
  const cam = cameraFor([...places.values()], [1, 1, 1, 1, 1, 1, 1], 1280 / 500);
  assert.ok(Math.abs(cam.target[0]) < 1e-9);
  assert.ok(Math.abs(cam.target[2]) < 1e-9);
  const left = toCamera(cam, [-7.2, 0, 0]);
  const share = Math.abs(left.x / left.z) / (Math.tan(rad(FOV) / 2) * (1280 / 500));
  assert.ok(share > 0.7 && share < 1, `the row spans ${share.toFixed(2)} of the half width`);
});

test('an empty cemetery still gives a camera above the ground', () => {
  const cam = cameraFor([], [], 2);
  assert.ok(cam.position[1] > 0);
  assert.ok(cam.position.every(Number.isFinite));
});

test('[R11.1] property: every stone is inside the view for any count and aspect', () => {
  fc.assert(fc.property(fc.integer({ min: 1, max: 60 }), fc.double({ min: 0.5, max: 4, noNaN: true }),
    fc.array(fc.double({ min: 0.8, max: 3.2, noNaN: true }), { minLength: 60, maxLength: 60 }), (n, aspect, hs) => {
      const places = [...layoutFor(ids(n)).values()];
      const heights = hs.slice(0, n);
      const cam = cameraFor(places, heights, aspect);
      places.forEach((p, i) => {
        for (const dx of [-0.5, 0.5]) {
          assert.ok(inView(cam, [p.x + dx, 0, p.z], aspect), `base of stone ${i}`);
          assert.ok(inView(cam, [p.x + dx, heights[i], p.z], aspect), `top of stone ${i}`);
        }
      });
    }));
});

// inside the view with room to spare: at most 95 percent of the half width and half height
function inMargin(cam, p, aspect) {
  const c = toCamera(cam, p);
  const v = Math.tan(rad(FOV) / 2) * 0.95;
  return c.z > 0 && Math.abs(c.x / c.z) <= v * aspect + 1e-9 && Math.abs(c.y / c.z) <= v + 1e-9;
}

test('[R11.1] property: every stone and every plaque corner is inside the view with a margin', () => {
  fc.assert(fc.property(fc.integer({ min: 1, max: 40 }), fc.double({ min: 0.6, max: 4, noNaN: true }),
    fc.array(fc.double({ min: 0.8, max: 3.6, noNaN: true }), { minLength: 40, maxLength: 40 }), (n, aspect, hs) => {
      const places = [...layoutFor(ids(n)).values()];
      const heights = hs.slice(0, n);
      const cam = cameraFor(places, heights, aspect);
      places.forEach((p, i) => {
        for (const dx of [-PLAQUE.halfW, PLAQUE.halfW]) {
          for (const [y, dz] of [[0, PLAQUE.front - PLAQUE.depth], [PLAQUE.top, PLAQUE.front + PLAQUE.depth]]) {
            assert.ok(inMargin(cam, [p.x + dx, y, p.z + dz], aspect), `plaque ${i} corner`);
          }
        }
        // a stone may lean by up to MAX_LEAN, which moves its top sideways
        const reach = 0.6 + heights[i] * Math.sin(MAX_LEAN);
        for (const dx of [-reach, reach]) {
          assert.ok(inMargin(cam, [p.x + dx, heights[i] * Math.cos(MAX_LEAN), p.z], aspect), `top of stone ${i}`);
          assert.ok(inMargin(cam, [p.x + dx * 0.6 / reach, heights[i], p.z], aspect), `top of stone ${i} upright`);
        }
      });
    }), { seed: 464956680, path: '75:5:2:1:1:6:1:1:1:1:3:2:1:1:3:2:3:1:2:2:1:3:3:2:1:3:56:4:3:3:3:3:3:3:3:3:3:3:3:3:3:3:3:3:3:3:3:3:3:3:3:3:3:3:3:3:3:3:3:3:3:3:3:3:3', endOnFailure: true });
  fc.assert(fc.property(fc.integer({ min: 1, max: 40 }), fc.double({ min: 0.6, max: 4, noNaN: true }),
    fc.array(fc.double({ min: 0.8, max: 3.6, noNaN: true }), { minLength: 40, maxLength: 40 }), (n, aspect, hs) => {
      const places = [...layoutFor(ids(n)).values()];
      const heights = hs.slice(0, n);
      const cam = cameraFor(places, heights, aspect);
      places.forEach((p, i) => {
        const reach = 0.6 + heights[i] * Math.sin(MAX_LEAN);
        for (const dx of [-reach, reach]) assert.ok(inMargin(cam, [p.x + dx, heights[i] * Math.cos(MAX_LEAN), p.z], aspect), `lean ${i}`);
      });
    }), { numRuns: 500 });
});
