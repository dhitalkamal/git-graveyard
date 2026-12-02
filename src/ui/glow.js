// soft light shapes as alpha maps, made in code so no image file is needed

// r is the distance from the centre, 0 to 1
export function radialAlpha(r) {
  if (r >= 1) return 0;
  return (1 - Math.max(0, r)) ** 2;
}

// u runs across the beam (0 and 1 are its sides), v from the ground (0) to the top (1)
export function beamAlpha(u, v) {
  if (u <= 0 || u >= 1 || v >= 1) return 0;
  return Math.sin(Math.PI * u) ** 2 * (1 - Math.max(0, v)) ** 1.5;
}

function texture(THREE, w, h, alphaAt) {
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      // three reads an alpha map from its green channel
      const a = Math.round(255 * alphaAt(x, y));
      data.set([a, a, a, 255], (y * w + x) * 4);
    }
  }
  const tex = new THREE.DataTexture(data, w, h);
  tex.needsUpdate = true;
  return tex;
}

// edge: where the fall-off starts, 0 for a soft glow, near 1 for a disc with a soft rim
export const haloTexture = (THREE, n = 128, edge = 0) => texture(THREE, n, n, (x, y) => {
  const r = Math.hypot(x - n / 2 + 0.5, y - n / 2 + 0.5) / (n / 2);
  return radialAlpha(r <= edge ? 0 : (r - edge) / (1 - edge));
});

export const beamTexture = (THREE, w = 64, h = 128) => texture(THREE, w, h, (x, y) => beamAlpha((x + 0.5) / w, (y + 0.5) / h));
