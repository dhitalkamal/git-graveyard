import { createHash } from 'node:crypto';
import { existsSync, lstatSync, readFileSync, readdirSync, readlinkSync } from 'node:fs';
import { git } from './repo.js';

const QUIET = { env: { GIT_OPTIONAL_LOCKS: '0' } };

function tryGit(dir, ...args) {
  try {
    return git(dir, ...args, QUIET);
  } catch {
    return '';
  }
}

// a plain git status can rewrite the index, so run it once before the bytes are read
export function snapshotState(dir) {
  git(dir, 'status', '--porcelain', QUIET);
  const indexPath = git(dir, 'rev-parse', '--path-format=absolute', '--git-path', 'index', QUIET).trim();
  const bytes = existsSync(indexPath) ? readFileSync(indexPath) : null;
  return {
    symbolicHead: tryGit(dir, 'symbolic-ref', '-q', 'HEAD').trim(),
    head: tryGit(dir, 'rev-parse', '--verify', '-q', 'HEAD').trim(),
    index: bytes ? createHash('sha256').update(bytes).digest('hex') : 'none',
    status: git(dir, 'status', '--porcelain', '--ignored', QUIET),
    refs: Object.fromEntries(git(dir, 'for-each-ref', '--format=%(refname) %(objectname)', QUIET)
      .split('\n').filter(Boolean).map((l) => l.split(' '))),
  };
}

// returns a list of problems; newRefs are the refs that may be new
export function compareState(before, after, { newRefs = [] } = {}) {
  const problems = [];
  if (before.symbolicHead !== after.symbolicHead) problems.push(`HEAD symbolic ref ${before.symbolicHead} -> ${after.symbolicHead}`);
  if (before.head !== after.head) problems.push(`HEAD sha ${before.head} -> ${after.head}`);
  if (before.index !== after.index) problems.push(`index bytes ${before.index} -> ${after.index}`);
  if (before.status !== after.status) problems.push('status porcelain changed');
  for (const [ref, sha] of Object.entries(before.refs)) {
    if (after.refs[ref] !== sha) problems.push(`refs: ${ref} ${sha} -> ${after.refs[ref]}`);
  }
  for (const ref of Object.keys(after.refs)) {
    if (!(ref in before.refs) && !newRefs.includes(ref)) problems.push(`refs: new ref ${ref}`);
  }
  return problems;
}

// one hash over the path, bytes and mtime of every file outside .git
export function workTreeDigest(dir) {
  const h = createHash('sha256');
  const walk = (rel) => {
    const abs = rel ? `${dir}/${rel}` : dir;
    for (const name of readdirSync(abs).sort()) {
      if (!rel && name === '.git') continue;
      const path = rel ? `${rel}/${name}` : name;
      const st = lstatSync(`${dir}/${path}`);
      if (st.isDirectory()) { walk(path); continue; }
      const bytes = st.isSymbolicLink() ? readlinkSync(`${dir}/${path}`) : readFileSync(`${dir}/${path}`);
      h.update(`${path}\0${st.mtimeMs}\0`).update(bytes).update('\0');
    }
  };
  walk('');
  return h.digest('hex');
}
