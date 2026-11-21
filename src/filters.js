const DAY = 86400000;

export const SORTS = ['newest', 'dying', 'biggest'];

const lines = (g) => g.totals.added + g.totals.removed;
const at = (g) => g.diedAt ?? g.seenAt?.at ?? 0;

export const isBig = (g) => lines(g) >= 100 || g.totals.files >= 10;
export const isDying = (g) => !g.raisedOn && g.timeLeft.ms !== null && g.timeLeft.ms <= 3 * DAY;

// a raised grave is safe, so it sorts like a grave that never expires
const leftOf = (g) => (g.raisedOn ? Infinity : g.timeLeft.ms ?? Infinity);

export function filterGraves(graves, { big = false, dying = false, all = false } = {}) {
  return graves.filter((g) => (all || !g.raisedOn) && (!big || isBig(g)) && (!dying || isDying(g)));
}

export function sortGraves(graves, mode = 'newest') {
  const order = {
    newest: (a, b) => at(b) - at(a),
    dying: (a, b) => (leftOf(a) === leftOf(b) ? 0 : leftOf(a) < leftOf(b) ? -1 : 1),
    biggest: (a, b) => lines(b) - lines(a) || b.totals.files - a.totals.files,
  }[mode];
  if (!order) throw new Error(`unknown sort ${mode}. Valid: ${SORTS.join(', ')}`);
  return [...graves].sort(order);
}
