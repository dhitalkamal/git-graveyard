// the look of one stone. pure: no three, no dom, no clock read
export const MIN_H = 0.8;
export const MAX_H = 3.2;
export const LINES_AT_MAX = 2000;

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

export function visualFor(grave) {
  return {
    shape: SHAPE_OF[grave.kind] ?? 'slab',
    height: heightOf(grave),
    shield: grave.kind === 'ward-snapshot',
  };
}
