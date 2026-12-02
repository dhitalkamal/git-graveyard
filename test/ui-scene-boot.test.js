import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sceneFailure, sceneLabel } from '../src/ui/scene-boot.js';

test('[R5.8] sceneFailure says the 3D view is off, why, and that the list has every grave', () => {
  assert.equal(sceneFailure({ webgl: false }), '3D view is off: WebGL is not available in this browser. The list below has every grave.');
  assert.equal(sceneFailure({ webgl: true, error: new Error('x') }), '3D view is off: the 3D code did not load. The list below has every grave.');
  assert.equal(sceneFailure({ webgl: true }), null);
});

test('[R7.4] the scene label counts the graves and points at the list', () => {
  assert.equal(sceneLabel(0), '3D cemetery, no graves. The list below has the same graves.');
  assert.equal(sceneLabel(1), '3D cemetery, 1 grave. The list below has the same graves.');
  assert.equal(sceneLabel(7), '3D cemetery, 7 graves. The list below has the same graves.');
});
