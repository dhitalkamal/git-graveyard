const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

export function formatSnapshot(r) {
  if (r.made) {
    return `saved w:${r.id} (${plural(r.files, 'file')}) as ${r.ref}\nRaise it with: graveyard revive w:${r.id}\nKept until you run graveyard ward delete ${r.id}.\n`;
  }
  if (r.why === 'saved') return `already saved as w:${r.id}. No new ward made.\n`;
  return 'nothing to save: the work tree matches HEAD. No ward made.\n';
}

export function formatUnreadable(paths) {
  const shown = paths.slice(0, 3).join(', ');
  return `graveyard: could not read ${plural(paths.length, 'file')}, not saved: ${shown}${paths.length > 3 ? ', ...' : ''}.\n`;
}

// results: [{ path, result }] from ward-install.js
export function formatInstall(results) {
  return results.map((r) => (r.result === 'already installed' ? `already installed: ${r.path}\n` : `${r.result}: ${r.path}\n`)).join('');
}
