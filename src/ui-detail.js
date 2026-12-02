import { openRepo } from './repo.js';
import { openBatch } from './batch.js';
import { emptyTreeId } from './changes.js';
import { graveDiffs } from './diffs.js';
import { resolveGrave } from './ids.js';
import { toJson } from './format.js';

const ID = /^(?:[csgw]:)?[0-9a-f]{4,64}$/i;

// the id text from the url, or null when it cannot be a grave id
export function readId(raw) {
  let id;
  try {
    id = decodeURIComponent(raw);
  } catch {
    return null;
  }
  return ID.test(id) ? id : null;
}

// { status, body } for one grave id, using graves from one scan
export function findOne(graves, id) {
  const found = resolveGrave(graves, id);
  if (found.grave) return { grave: found.grave };
  if (found.reason === 'ambiguous') {
    return { status: 409, body: { error: `${id} matches: ${found.matches.join(', ')}. Pick one.`, matches: found.matches } };
  }
  return { status: 404, body: { error: `no grave matches ${id}. Reload the page to see the graves.` } };
}

export async function graveDetail(dir, grave) {
  const repo = await openRepo(dir);
  const cat = openBatch(repo.dir);
  try {
    const files = await graveDiffs(repo, cat, grave, await emptyTreeId(repo));
    return { grave: toJson([grave])[0], files, truncated: false, omittedLines: 0 };
  } finally {
    await cat.close();
  }
}
