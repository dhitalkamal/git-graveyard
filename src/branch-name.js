export function baseName(kind, key) {
  return `graveyard/${kind}-${key.slice(0, 7)}`;
}
