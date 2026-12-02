import { scan as scanRepo } from './scan.js';
import { openRepo } from './repo.js';
import { openBatch } from './batch.js';
import { emptyTreeId } from './changes.js';
import { fullDiff } from './diffs.js';
import { resolveGrave } from './ids.js';
import { formatGrave, formatDate } from './format.js';
import { UsageError } from './args.js';

function commitLines(g) {
  if (!g.commits.length) return '';
  const rows = g.commits.map((c) => `  ${c.sha.slice(0, 7)} ${c.subject} (${c.author}, ${formatDate(c.date)} UTC)`);
  return `\n\ncommits:\n${rows.join('\n')}`;
}

export async function showGrave(dir, id, { now = Date.now(), scan = scanRepo, baseEnv, warn } = {}) {
  const graves = await scan(dir, { now, baseEnv, ...(warn ? { warn } : {}) });
  const found = resolveGrave(graves, id);
  if (!found.grave) {
    if (found.reason === 'ambiguous') throw new UsageError(`${id} matches: ${found.matches.join(', ')}. Use more characters.`);
    throw new UsageError(`no grave matches ${id}. Run graveyard scan to list graves.`);
  }
  const repo = await openRepo(dir, { baseEnv });
  const cat = openBatch(repo.dir, { baseEnv });
  try {
    const diff = await fullDiff(repo, cat, found.grave, await emptyTreeId(repo));
    return `${formatGrave(found.grave)}${commitLines(found.grave)}\n\ndiff:\n${diff}`;
  } finally {
    await cat.close();
  }
}
