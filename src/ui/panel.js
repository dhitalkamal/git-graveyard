import { formatDuration } from '../duration.js';
import { isDying } from '../sort.js';
import { rowsFor } from './list-rows.js';
import { kindName } from './messages.js';
import { parseUnified } from './diff-view.js';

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

export const CHUNK = 300;

function fileNote(f) {
  if (f.binary) return 'binary file';
  if (f.omitted) return 'left out';
  return f.cut ? 'cut here' : null;
}

// what the Changes tab shows for one detail answer
export function changesView(detail) {
  const notice = detail.truncated
    ? `diff cut: ${detail.omittedLines} lines left out. Run graveyard show ${detail.grave.id} for the full diff.`
    : detail.files.length ? null : 'no file changes.';
  return {
    notice,
    files: detail.files.map((f) => ({
      title: f.binary ? f.path : `${f.path} +${f.added} -${f.removed}`,
      note: fileNote(f),
      rows: parseUnified(f.diff),
    })),
  };
}

// one page of rows; the view adds a show more button for the next page
export const chunk = (rows, page) => rows.slice(page * CHUNK, (page + 1) * CHUNK);
