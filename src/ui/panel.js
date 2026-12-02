import { formatDuration } from '../duration.js';
import { isDying } from '../sort.js';
import { rowsFor } from './list-rows.js';
import { kindName } from './messages.js';

const stamp = (iso) => `${iso.slice(0, 16).replace('T', ' ')} UTC`;

function whenRow(g) {
  if (g.diedAt) return [g.diedAtLabel ?? 'died', stamp(g.diedAt)];
  if (g.seenAt) return [g.seenAt.label, stamp(g.seenAt.at)];
  return ['died', 'unknown'];
}

function leftRow(g) {
  if (g.raisedOn) return ['raised on', g.raisedOn];
  const { ms, rough } = g.timeLeft;
  const note = ms !== null && rough ? 'estimate, rough guess' : 'estimate';
  return ['time left', `${formatDuration(ms)} (${note})${isDying(g) ? ', dying' : ''}`];
}

function guessText(g) {
  return g.guess ? `${g.guess.path}, ${g.guess.score} percent match` : 'none, owner unknown';
}

// what the Overview tab shows, as graveyard show prints it
export function overviewFields(g) {
  const [r] = rowsFor([g]);
  const first = g.kind === 'ghost-file' ? ['guess', guessText(g)] : ['branch', g.origin ?? 'unknown'];
  return {
    title: g.headline,
    tag: `${r.tag} ${kindName(g.kind)}`,
    rows: [first, ['killer', g.killer ?? 'unknown'], whenRow(g), ['holds', r.size], leftRow(g)],
    files: (g.files ?? []).map((f) => `${f.status} ${f.path} +${f.added} -${f.removed}`),
    commits: (g.commits ?? []).map((c) => `${c.sha.slice(0, 7)} ${c.subject} (${c.author}, ${stamp(c.date)})`),
  };
}
