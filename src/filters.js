import { isBig, isDying } from './sort.js';

export { SORTS, sortGraves, isBig, isDying } from './sort.js';

export function filterGraves(graves, { big = false, dying = false, all = false } = {}) {
  return graves.filter((g) => (all || !g.raisedOn) && (!big || isBig(g)) && (!dying || isDying(g)));
}
