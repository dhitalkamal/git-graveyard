const TAGS = {
  'lost-commits': '[lost]',
  'deleted-branch': '[branch]',
  'dropped-stash': '[stash]',
  'ghost-file': '[ghost]',
  'ward-snapshot': '[ward]',
};

const DAY = 86400000;
const HOUR = 3600000;
const MINUTE = 60000;

export function formatDate(ms) {
  return new Date(ms).toISOString().slice(0, 16).replace('T', ' ');
}

function plural(n, word) {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

export function formatDuration(ms) {
  if (ms === null) return 'never';
  if (ms === 0) return 'none, gc may prune it now';
  if (ms >= DAY) return `about ${plural(Math.ceil(ms / DAY), 'day')}`;
  if (ms >= HOUR) return `about ${plural(Math.ceil(ms / HOUR), 'hour')}`;
  return `about ${plural(Math.ceil(ms / MINUTE), 'minute')}`;
}

function timeLine(g) {
  if (g.diedAt) return `${g.diedAtLabel ?? 'died'}: ${formatDate(g.diedAt)} UTC`;
  if (g.seenAt) return `${g.seenAt.label}: ${formatDate(g.seenAt.at)} UTC`;
  return 'died: unknown';
}

function leftLine(g) {
  if (g.raisedOn) return `raised on ${g.raisedOn}`;
  const { ms, rough } = g.timeLeft;
  const note = ms !== null && rough ? 'estimate, rough guess' : 'estimate';
  return `time left: ${formatDuration(ms)} (${note}), ${g.state}`;
}

function totalsText(g) {
  return `${plural(g.totals.files, 'file')}, +${g.totals.added} -${g.totals.removed}`;
}

function summaryLine(g) {
  if (g.kind === 'ghost-file') {
    const who = g.guess ? `${g.guess.path}, ${g.guess.score} percent match` : 'none, owner unknown';
    return `guess: ${who}, ${totalsText(g)}`;
  }
  const parts = [];
  if (g.kind === 'lost-commits' || g.kind === 'deleted-branch') {
    parts.push(plural(g.commits.length, 'commit') + (g.origin ? ` on ${g.origin}` : ''));
  } else if (g.origin) {
    parts.push(`on ${g.origin}`);
  }
  parts.push(totalsText(g));
  return parts.join(', ');
}

export function formatGrave(g) {
  return [
    `${TAGS[g.kind] ?? '[grave]'} ${g.id}  ${g.headline}`,
    `    ${summaryLine(g)}`,
    `    killer: ${g.killer ?? 'unknown'}`,
    `    ${timeLine(g)}`,
    `    ${leftLine(g)}`,
  ].join('\n');
}

export function formatScan(graves) {
  if (!graves.length) return 'no graves found\n';
  return `${graves.map(formatGrave).join('\n\n')}\n`;
}

const iso = (ms) => new Date(ms).toISOString();

// grave records for --json: no source, times as ISO 8601 strings
export function toJson(graves) {
  return graves.map(({ source, ...g }) => ({
    ...g,
    diedAt: g.diedAt === null ? null : iso(g.diedAt),
    seenAt: g.seenAt ? { ...g.seenAt, at: iso(g.seenAt.at) } : null,
    commits: g.commits.map((c) => ({ ...c, date: iso(c.date) })),
    ...(g.raisedOn ? { state: 'raised' } : {}),
  }));
}
