// the look of one stone. pure: no three, no dom, no clock read
import { isDying } from '../sort.js';

export const MIN_H = 0.8;
export const MAX_H = 3.2;
export const LINES_AT_MAX = 2000;
export const MAX_LEAN = 0.28;
export const HORIZON = 30 * 86400000;
const CRACK_STEPS = 16;

const SHAPE_OF = {
  'lost-commits': 'slab',
  'deleted-branch': 'cross',
  'dropped-stash': 'urn',
  'ghost-file': 'obelisk',
  'ward-snapshot': 'shield',
};
export const SHAPES = Object.values(SHAPE_OF);

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

function heightOf(g) {
  const lines = g.totals.added + g.totals.removed;
  return MIN_H + (MAX_H - MIN_H) * clamp(Math.log10(1 + lines) / Math.log10(1 + LINES_AT_MAX), 0, 1);
}

// 0 when the grave never expires, 1 when gc may prune it now
function urgencyOf(g) {
  const ms = g.timeLeft?.ms;
  if (typeof ms !== 'number' || !Number.isFinite(ms)) return 0;
  return 1 - clamp(ms / HORIZON, 0, 1);
}

function tintOf({ pulse, urgency, shield }) {
  if (pulse) return 'danger';
  if (urgency >= 0.5) return 'warn';
  return shield ? 'ward' : 'none';
}

// a raised grave keeps its shape and height, and stands straight, whole and lit
export function visualFor(grave) {
  const risen = Boolean(grave.raisedOn) || grave.state === 'raised';
  const urgency = risen ? 0 : urgencyOf(grave);
  const shield = grave.kind === 'ward-snapshot';
  const pulse = !risen && isDying(grave);
  return {
    shape: SHAPE_OF[grave.kind] ?? 'slab',
    height: heightOf(grave),
    crack: Math.round(urgency * CRACK_STEPS) / CRACK_STEPS,
    lean: MAX_LEAN * urgency,
    pulse,
    risen,
    lit: risen,
    shield,
    tint: risen ? 'raised' : tintOf({ pulse, urgency, shield }),
  };
}
