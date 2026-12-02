import { formatDuration } from '../duration.js';

const TAGS = {
  'lost-commits': '[lost]',
  'deleted-branch': '[branch]',
  'dropped-stash': '[stash]',
  'ghost-file': '[ghost]',
  'ward-snapshot': '[ward]',
};

const stamp = (iso) => `${iso.slice(0, 16).replace('T', ' ')} UTC`;

function diedText(g) {
  if (g.diedAt) return `${g.diedAtLabel ?? 'died'}: ${stamp(g.diedAt)}`;
  if (g.seenAt) return `${g.seenAt.label}: ${stamp(g.seenAt.at)}`;
  return 'died: unknown';
}

function leftText(g) {
  if (g.raisedOn) return `raised on ${g.raisedOn}`;
  return `time left: ${formatDuration(g.timeLeft.ms)} (estimate)`;
}

const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

export function rowsFor(graves) {
  return graves.map((g) => ({
    id: g.id,
    tag: TAGS[g.kind] ?? '[grave]',
    headline: g.headline,
    size: `${plural(g.totals.files, 'file')}, +${g.totals.added} -${g.totals.removed}`,
    killer: g.killer ?? 'unknown',
    died: diedText(g),
    left: leftText(g),
    raised: Boolean(g.raisedOn),
  }));
}
