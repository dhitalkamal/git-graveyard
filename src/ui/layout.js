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
