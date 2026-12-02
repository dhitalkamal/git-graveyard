const IDENT = /^(.*) <(.*)> (\d+) ([+-]\d{4})$/;

function parseIdent(text) {
  const m = text.match(IDENT);
  if (!m) return { name: text, email: '', time: 0 };
  return { name: m[1], email: m[2], time: Number(m[3]) * 1000 };
}

export function parseCommit(buf) {
  const text = buf.toString('utf8');
  const split = text.indexOf('\n\n');
  const head = split === -1 ? text : text.slice(0, split);
  const message = split === -1 ? '' : text.slice(split + 2);
  const commit = { tree: '', parents: [], author: null, committer: null };
  for (const line of head.split('\n')) {
    if (line.startsWith(' ')) continue;
    const sp = line.indexOf(' ');
    const key = line.slice(0, sp);
    const value = line.slice(sp + 1);
    if (key === 'tree') commit.tree = value;
    else if (key === 'parent') commit.parents.push(value);
    else if (key === 'author') commit.author = parseIdent(value);
    else if (key === 'committer') commit.committer = parseIdent(value);
  }
  const lines = message.replace(/\n+$/, '').split('\n');
  commit.subject = lines[0] ?? '';
  commit.body = lines.slice(1).join('\n').replace(/^\n+/, '');
  commit.message = message;
  return commit;
}

export function parseTree(buf, hashBytes = 20) {
  const entries = [];
  let i = 0;
  while (i < buf.length) {
    const sp = buf.indexOf(0x20, i);
    const nul = buf.indexOf(0, sp);
    if (sp === -1 || nul === -1) break;
    const mode = buf.subarray(i, sp).toString();
    const name = buf.subarray(sp + 1, nul).toString('utf8');
    const sha = buf.subarray(nul + 1, nul + 1 + hashBytes).toString('hex');
    entries.push({ mode, name, sha });
    i = nul + 1 + hashBytes;
  }
  return entries;
}
