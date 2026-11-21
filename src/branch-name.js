export function baseName(kind, key) {
  return `graveyard/${kind}-${key.slice(0, 7)}`;
}

export const MAX_TRIES = 1000;

export function candidates(base, count = MAX_TRIES) {
  return Array.from({ length: count }, (_, i) => (i === 0 ? base : `${base}-${i + 1}`));
}
