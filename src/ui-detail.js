import { openRepo } from './repo.js';
import { openBatch } from './batch.js';
import { emptyTreeId } from './changes.js';
import { graveDiffs } from './diffs.js';
import { resolveGrave } from './ids.js';
import { toJson } from './format.js';

export const CAP = 200 * 1024;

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

const lineCount = (text) => (text.match(/\n/g) ?? []).length + (text && !text.endsWith('\n') ? 1 : 0);

// keep whole lines up to the byte budget
function cutLines(text, budget) {
  const buf = Buffer.from(text);
  if (buf.length <= budget) return text;
  const end = buf.subarray(0, budget).lastIndexOf(10);
  return end === -1 ? '' : buf.subarray(0, end + 1).toString('utf8');
}

// files in order until the cap; the one that crosses it is cut, the rest are left out
export function capFiles(files, cap = CAP) {
  let left = cap;
  let omittedLines = 0;
  const out = files.map((f) => {
    if (f.binary) return { ...f, diff: null };
    if (left <= 0) {
      omittedLines += lineCount(f.diff);
      return { ...f, diff: null, omitted: true };
    }
    const kept = cutLines(f.diff, left);
    left -= Buffer.byteLength(kept);
    if (kept === f.diff) return f;
    omittedLines += lineCount(f.diff) - lineCount(kept);
    left = 0;
    return { ...f, diff: kept, cut: true };
  });
  return { files: out, truncated: omittedLines > 0, omittedLines };
}

export async function graveDetail(dir, grave) {
  const repo = await openRepo(dir);
  const cat = openBatch(repo.dir);
  try {
    const files = await graveDiffs(repo, cat, grave, await emptyTreeId(repo));
    return { grave: toJson([grave])[0], ...capFiles(files) };
  } finally {
    await cat.close();
  }
}
