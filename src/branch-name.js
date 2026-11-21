export function baseName(kind, key) {
  return `graveyard/${kind}-${key.slice(0, 7)}`;
}

export const MAX_TRIES = 1000;

export function candidates(base, count = MAX_TRIES) {
  return Array.from({ length: count }, (_, i) => (i === 0 ? base : `${base}-${i + 1}`));
}

function safePath(path) {
  if (typeof path !== 'string' || !path || path.includes('\0') || path.startsWith('/')) return false;
  return path.split('/').every((part) => part && part !== '.' && part !== '..' && part.toLowerCase() !== '.git');
}

export function recoveredPath(grave) {
  const guess = grave.guess?.path;
  return `recovered/${grave.key.slice(0, 7)}/${safePath(guess) ? guess : 'blob.txt'}`;
}
