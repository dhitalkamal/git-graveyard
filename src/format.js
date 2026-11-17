const TAGS = {
  'lost-commits': '[lost]',
  'deleted-branch': '[branch]',
  'dropped-stash': '[stash]',
  'ghost-file': '[ghost]',
  'ward-snapshot': '[ward]',
};

export function formatDate(ms) {
  return new Date(ms).toISOString().slice(0, 16).replace('T', ' ');
}

function plural(n, word) {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

export function formatGrave(g) {
  const id = g.id ?? `c:${g.key.slice(0, 7)}`;
  const parts = [plural(g.commits.length, 'commit')];
  if (g.origin) parts.push(`on ${g.origin}`);
  const lines = [
    `${TAGS[g.kind] ?? '[grave]'} ${id}  ${g.headline}`,
    `    ${parts.join(' ')}`,
    `    killer: ${g.killer ?? 'unknown'}`,
  ];
  if (g.diedAt) lines.push(`    died: ${formatDate(g.diedAt)} UTC`);
  return lines.join('\n');
}

export function formatScan(graves) {
  if (!graves.length) return 'no graves found\n';
  return `${graves.map(formatGrave).join('\n\n')}\n`;
}
