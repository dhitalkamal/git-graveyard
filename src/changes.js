import { git } from './git.js';

const STATUS = { A: 'added', M: 'modified', D: 'deleted', T: 'modified' };

// output of diff-tree -r -z --raw --numstat --no-renames: raw pairs, then numstat records
export function parseDiffTree(out) {
  const tokens = out.split('\0');
  if (tokens.at(-1) === '') tokens.pop();
  const files = [];
  let i = 0;
  while (i < tokens.length && tokens[i].startsWith(':')) {
    const letter = tokens[i].split(' ').at(-1);
    files.push({ path: tokens[i + 1], status: STATUS[letter] ?? 'modified', added: 0, removed: 0, binary: false });
    i += 2;
  }
  for (let n = 0; i < tokens.length && n < files.length; i++, n++) {
    const [added, removed] = tokens[i].split('\t');
    if (added === '-') files[n].binary = true;
    else {
      files[n].added = Number(added);
      files[n].removed = Number(removed);
    }
  }
  return files;
}

const CHUNK = 8;

export async function emptyTreeId(repo) {
  return (await git(['hash-object', '-t', 'tree', '--stdin'], { cwd: repo.dir, baseEnv: repo.baseEnv, input: '' })).trim();
}

async function diffFiles(repo, from, to, empty) {
  const out = await git(['diff-tree', '-r', '-z', '--raw', '--numstat', '--no-renames', from ?? empty, to], {
    cwd: repo.dir, baseEnv: repo.baseEnv,
  });
  return parseDiffTree(out);
}

function countLines(buf) {
  let n = 0;
  for (const b of buf) if (b === 10) n++;
  return buf.length && buf[buf.length - 1] !== 10 ? n + 1 : n;
}

// a ghost has one blob: diff it against the guessed HEAD file, or count it as new
async function ghostFiles(repo, cat, grave) {
  const [head, blob] = grave.source.pairs[0];
  const path = grave.guess?.path ?? '(unknown file)';
  if (!head) {
    const obj = await cat.get(blob);
    return [{ path, status: 'added', added: obj ? countLines(obj.data) : 0, removed: 0, binary: false }];
  }
  const out = await git(['diff', '--numstat', head, blob], { cwd: repo.dir, baseEnv: repo.baseEnv });
  const [added, removed] = out.split('\t');
  return [{ path, status: 'modified', added: Number(added), removed: Number(removed), binary: false }];
}

async function filesOf(repo, cat, grave, empty) {
  if (grave.kind === 'ghost-file') return ghostFiles(repo, cat, grave);
  const files = [];
  for (const [from, to, label] of grave.source.pairs) {
    for (const f of await diffFiles(repo, from, to, empty)) {
      files.push(label === 'untracked' ? { ...f, status: 'untracked' } : f);
    }
  }
  return files.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
}

export function totalsOf(files) {
  return {
    files: files.length,
    added: files.reduce((n, f) => n + f.added, 0),
    removed: files.reduce((n, f) => n + f.removed, 0),
  };
}

// sets files and totals on every grave; no full diffs are built here
export async function fillChanges(repo, cat, graves) {
  const empty = await emptyTreeId(repo);
  for (let i = 0; i < graves.length; i += CHUNK) {
    await Promise.all(graves.slice(i, i + CHUNK).map(async (g) => {
      g.files = await filesOf(repo, cat, g, empty);
      g.totals = totalsOf(g.files);
    }));
  }
}
