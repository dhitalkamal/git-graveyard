// sorted graves -> places. index 0 stands in the front row, nearest the camera at +z
export function layoutFor(sorted, { perRow = 8, gapX = 2.4, gapZ = 3 } = {}) {
  const rows = Math.ceil(sorted.length / perRow);
  const out = new Map();
  sorted.forEach((g, i) => {
    const row = Math.floor(i / perRow);
    const col = i % perRow;
    const inRow = Math.min(perRow, sorted.length - row * perRow);
    // odd rows shift by half a gap so stones do not hide each other
    const shift = row % 2 ? gapX / 2 : 0;
    out.set(g.id, { x: (col - (inRow - 1) / 2) * gapX + shift, z: (rows - 1 - row) * gapZ, row });
  });
  return out;
}

// stones that stand somewhere else after a tab or sort change
export function gliding(before, after) {
  const out = [];
  for (const [id, to] of after) {
    const from = before.get(id);
    if (from && (from.x !== to.x || from.z !== to.z)) out.push({ id, from, to });
  }
  return out;
}

// place at t in 0..1 with an ease-out
export function glideAt({ from, to }, t) {
  const k = 1 - (1 - Math.min(1, Math.max(0, t))) ** 3;
  return { x: from.x + (to.x - from.x) * k, z: from.z + (to.z - from.z) * k };
}
