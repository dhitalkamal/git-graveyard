const DAY = 86400000;

export const SORTS = ['newest', 'dying', 'biggest'];

const lines = (g) => g.totals.added + g.totals.removed;
const at = (g) => g.diedAt ?? g.seenAt?.at ?? 0;

export const isBig = (g) => lines(g) >= 100 || g.totals.files >= 10;
export const isDying = (g) => g.timeLeft.ms !== null && g.timeLeft.ms <= 3 * DAY;

export function filterGraves(graves, { big = false, dying = false } = {}) {
  return graves.filter((g) => (!big || isBig(g)) && (!dying || isDying(g)));
}

export function sortGraves(graves, mode = 'newest') {
  const order = {
    newest: (a, b) => at(b) - at(a),
    dying: (a, b) => (a.timeLeft.ms ?? Infinity) === (b.timeLeft.ms ?? Infinity)
      ? 0 : (a.timeLeft.ms ?? Infinity) < (b.timeLeft.ms ?? Infinity) ? -1 : 1,
    biggest: (a, b) => lines(b) - lines(a) || b.totals.files - a.totals.files,
  }[mode];
  if (!order) throw new Error(`unknown sort ${mode}. Valid: ${SORTS.join(', ')}`);
  return [...graves].sort(order);
}
