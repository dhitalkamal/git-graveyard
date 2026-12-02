import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nightSettings, fogOffset } from '../src/ui/night.js';
import { COLORS, SCENE, contrast } from '../src/ui/palette.js';

test('[R10.1] nightSettings has fog, a moon light and a text-safe background from the palette', () => {
  const n = nightSettings();
  assert.equal(n.background, COLORS.night);
  assert.ok(contrast(COLORS.text, n.background) >= 4.5);
  assert.equal(n.fog.color, COLORS.night);
  assert.ok(n.fog.density > 0 && n.fog.density < 0.1);
  assert.equal(n.moon.color, SCENE.moon);
  assert.ok(n.moon.intensity > 0);
  assert.ok(n.moon.position[1] > 0, 'the moon is above the ground');
  assert.ok(n.hemi.intensity > 0 && n.hemi.intensity < n.moon.intensity);
  assert.equal(n.ground.color, SCENE.ground);
});

test('[R10.3] fog drifts with time when motion is on, and stays still when it is off', () => {
  assert.notDeepEqual(fogOffset(10, true), fogOffset(0, true));
  assert.deepEqual(fogOffset(10, false), fogOffset(0, false));
  assert.deepEqual(fogOffset(0, false), [0, 0]);
});
