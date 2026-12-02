import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openWardRepo, runRead } from './ward-read.js';
import { openWardWriter, clockSeconds } from './ward-write.js';
import { candidates, wardName } from './ward-name.js';
import { buildMessage } from './ward-message.js';
import { GitFailed } from './git.js';

const EMPTY = { sha1: '4b825dc642cb6eb9a060e54bf8d69288fbee4904', sha256: '6ef19b41225c5369f1c104d45d8d85efa9b057b53b14b4b9b939dd74decc5321' };
const zeroOf = (repo) => '0'.repeat(repo.format === 'sha256' ? 64 : 40);

async function headOf(repo, opts) {
  try {
    return (await runRead(['rev-parse', '--verify', '-q', 'HEAD'], opts)).trim() || null;
  } catch (e) {
    if (e instanceof GitFailed) return null;
    throw e;
  }
}

async function branchOf(opts) {
  try {
    return (await runRead(['symbolic-ref', '-q', 'HEAD'], opts)).trim().replace(/^refs\/heads\//, '');
  } catch (e) {
    if (e instanceof GitFailed) return null;
    throw e;
  }
}

// update-ref with an all-zero old value never overwrites; a name that exists means try the next one
async function takeName({ w, repo, sha, opts, base }) {
  for (const id of candidates(base)) {
    const ref = `refs/graveyard/ward/${id}`;
    try {
      await w.run(['update-ref', ref, sha, zeroOf(repo)]);
      return id;
    } catch (e) {
      if (!(e instanceof GitFailed)) throw e;
      let taken = true;
      try {
        await runRead(['rev-parse', '--verify', '-q', ref], opts);
      } catch (err) {
        if (!(err instanceof GitFailed)) throw err;
        taken = false;
      }
      if (!taken) throw e;
    }
  }
  throw new Error(`no free ward name near ${base}. Run graveyard ward list and delete old wards.`);
}

// saves the work tree (tracked, staged, unstaged, untracked, not ignored) as a commit under refs/graveyard/ward/
export async function snapshot({ dir, guarded = null, reason = '', env = process.env, signal, now }) {
  const repo = await openWardRepo(dir, { env, signal });
  const opts = { cwd: repo.top, env, signal };
  const head = await headOf(repo, opts);
  const branch = await branchOf(opts);
  const tempDir = await mkdtemp(join(tmpdir(), 'graveyard-ward-'));
  try {
    const w = openWardWriter({ repo, tempDir, env, signal, now });
    const indexFile = join(tempDir, 'index');
    if (head) await w.run(['read-tree', head], { indexFile });
    const added = await w.runAdd({ indexFile });
    const unreadable = [...new Set([...added.stderr.matchAll(/unable to index file '([^']+)'/g)].map((m) => m[1]))];
    const tree = (await w.run(['write-tree'], { indexFile })).trim();
    const emptyTree = EMPTY[repo.format] ?? EMPTY.sha1;
    const headTree = head ? (await runRead(['rev-parse', `${head}^{tree}`], opts)).trim() : emptyTree;
    if (tree === headTree) return { made: false, why: 'nothing', unreadable };
    const newest = (await runRead(['for-each-ref', '--sort=-committerdate', '--count=1', '--format=%(refname)%1f%(tree)%1f%(parent)', 'refs/graveyard/ward/'], opts)).trim();
    const [ref, newestTree, newestParent] = newest.split('\x1f');
    if (newest && newestTree === tree && newestParent === (head ?? '')) return { made: false, why: 'saved', id: ref.slice(ref.lastIndexOf('/') + 1), unreadable };
    const message = buildMessage({ guarded, reason, branch, head });
    const sha = (await w.run(['commit-tree', tree, ...(head ? ['-p', head] : [])], { input: message })).trim();
    const id = await takeName({ w, repo, sha, opts, base: wardName(clockSeconds(env, now)) });
    const diff = await runRead(['diff-tree', '-r', '--name-only', '-z', '--no-renames', headTree === emptyTree ? emptyTree : head, tree], opts);
    const files = diff.split('\0').filter(Boolean).length;
    return { made: true, files, id, ref: `refs/graveyard/ward/${id}`, sha, branch, unreadable };
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
}
