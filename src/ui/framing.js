import { MAX_LEAN } from './visual.js';

// where the camera stands so the shown stones fill the view. pure
export const FOV = 45;
const PITCH = (17 * Math.PI) / 180;
const HALF_W = 0.6;
const MARGIN = 0.92;

// the epitaph plaque at the foot of each stone, in scene units from the stone centre
export const PLAQUE = { halfW: 0.67, front: 0.62, depth: 0.12, top: 0.45 };

function fits(target, d, points, aspect) {
  const pos = [target[0], target[1] + d * Math.sin(PITCH), target[2] + d * Math.cos(PITCH)];
  const v = Math.tan((FOV * Math.PI) / 360) * MARGIN;
  const fw = [0, -Math.sin(PITCH), -Math.cos(PITCH)];
  const up = [0, Math.cos(PITCH), -Math.sin(PITCH)];
  return points.every(([x, y, z]) => {
    const p = [x - pos[0], y - pos[1], z - pos[2]];
    const depth = p[1] * fw[1] + p[2] * fw[2];
    const h = p[1] * up[1] + p[2] * up[2];
    return depth > 0.5 && Math.abs(p[0] / depth) <= v * aspect && Math.abs(h / depth) <= v;
  });
}

// places [{x, z}], heights in scene units, aspect = width / height
export function cameraFor(places, heights, aspect) {
  if (!places.length) return { target: [0, 1, 0], position: [0, 1 + 10 * Math.sin(PITCH), 10 * Math.cos(PITCH)] };
  const xs = places.map((p) => p.x);
  const zs = places.map((p) => p.z);
  const top = Math.max(...heights, 1);
  const target = [(Math.min(...xs) + Math.max(...xs)) / 2, top * 0.45, (Math.min(...zs) + Math.max(...zs)) / 2];
  const points = places.flatMap((p, i) => {
    const h = heights[i] ?? top;
    // a stone may lean by up to MAX_LEAN to either side, which moves its top sideways
    const reach = HALF_W + h * Math.sin(MAX_LEAN);
    return [
      ...[-HALF_W, HALF_W].flatMap((dx) => [[p.x + dx, 0, p.z], [p.x + dx, h, p.z]]),
      ...[-reach, reach].map((dx) => [p.x + dx, h * Math.cos(MAX_LEAN), p.z]),
      ...[-PLAQUE.halfW, PLAQUE.halfW].flatMap((dx) => [
        [p.x + dx, 0, p.z + PLAQUE.front - PLAQUE.depth], [p.x + dx, PLAQUE.top, p.z + PLAQUE.front + PLAQUE.depth]]),
    ];
  });
  let lo = 2;
  let hi = 4;
  while (!fits(target, hi, points, aspect)) hi *= 2;
  for (let i = 0; i < 30; i += 1) {
    const mid = (lo + hi) / 2;
    if (fits(target, mid, points, aspect)) hi = mid;
    else lo = mid;
  }
  return { target, position: [target[0], target[1] + hi * Math.sin(PITCH), target[2] + hi * Math.cos(PITCH)] };
}
