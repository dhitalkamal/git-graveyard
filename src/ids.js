const LETTER = {
  'lost-commits': 'c', 'deleted-branch': 'c', 'dropped-stash': 's', 'ghost-file': 'g', 'ward-snapshot': 'w',
};
const MIN_LEN = 7;
const REF = /^(?:([csgw]):)?([0-9a-f]{4,64})$/i;

// sets g.id on every grave; the sha part grows until no two ids are equal
export function assignIds(graves) {
  const todo = graves.filter((g) => !g.id);
  const len = new Map(todo.map((g) => [g, MIN_LEN]));
  const idOf = (g) => `${LETTER[g.kind]}:${g.key.slice(0, len.get(g))}`;
  const taken = new Set(graves.filter((g) => g.id).map((g) => g.id));
  for (;;) {
    const groups = new Map();
    for (const g of todo) {
      const id = idOf(g);
      groups.set(id, [...(groups.get(id) ?? []), g]);
    }
    const clashes = [...groups].filter(([id, gs]) => gs.length > 1 || taken.has(id)).flatMap(([, gs]) => gs);
    const growable = clashes.filter((g) => len.get(g) < g.key.length);
    if (!growable.length) break;
    for (const g of growable) len.set(g, len.get(g) + 1);
  }
  for (const g of todo) g.id = idOf(g);
}

// { grave } for one match, else { reason: 'none' | 'ambiguous', matches }
export function resolveGrave(graves, text) {
  const exact = graves.find((g) => g.id === text);
  if (exact) return { grave: exact };
  const m = String(text).match(REF);
  if (!m) return { reason: 'none', matches: [] };
  const prefix = m[2].toLowerCase();
  const found = graves.filter((g) => g.key.startsWith(prefix) && (!m[1] || LETTER[g.kind] === m[1].toLowerCase()));
  if (found.length === 1) return { grave: found[0] };
  return { reason: found.length ? 'ambiguous' : 'none', matches: found.map((g) => g.id) };
}
