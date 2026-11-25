const pad = (n, w = 2) => String(n).padStart(w, '0');

// refs/graveyard/ward/<YYYYMMDDTHHMMSS>, UTC, from epoch seconds
export function wardName(seconds) {
  const d = new Date(seconds * 1000);
  const date = `${pad(d.getUTCFullYear(), 4)}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}`;
  return `${date}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}`;
}

export function candidates(name, limit = 1000) {
  return Array.from({ length: limit }, (_, i) => (i === 0 ? name : `${name}-${i + 1}`));
}
