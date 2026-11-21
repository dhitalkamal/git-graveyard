import { spawn } from 'node:child_process';
import { lstatSync, realpathSync } from 'node:fs';
import { basename, dirname, isAbsolute } from 'node:path';
import { devNull } from 'node:os';
import { GIT_FLAGS, FIXED_ENV, GitMissing, failureOf } from './git.js';

export class GitRefused extends Error {
  constructor(args) {
    super(`git ${args.join(' ')} is not allowed in revive. Only the five write commands of the design may run.`);
    this.name = 'GitRefused';
  }
}

export class IndexGuard extends Error {
  constructor(file, why) {
    super(`refused index file ${file ?? '(unset)'}: ${why}. Revive only uses an index inside its own temp directory.`);
    this.name = 'IndexGuard';
  }
}

const OFF = ['-c', `core.hooksPath=${devNull}`, '-c', 'commit.gpgsign=false', '-c', 'tag.gpgsign=false'];
const NEEDS_INDEX = new Set(['read-tree', 'update-index', 'write-tree']);
const ALLOWED = new Set(['read-tree', 'update-index', 'write-tree', 'commit-tree', 'update-ref']);

const zeroOf = (format) => '0'.repeat(format === 'sha256' ? 64 : 40);

function checkUpdateRef(args, format) {
  const [, flag, message, ref, next, old, ...extra] = args;
  const ok = flag === '-m' && message?.startsWith('graveyard: revive ') && ref?.startsWith('refs/heads/graveyard/')
    && /^[0-9a-f]+$/.test(next ?? '') && next.length === zeroOf(format).length && old === zeroOf(format) && !extra.length;
  if (!ok) throw new GitRefused(args);
}

// the exact forms of the design; read-tree takes one commit-ish and no flag
function checkIndexCommand(args) {
  const rest = args.slice(1);
  const forms = {
    'update-index': () => rest.length === 2 && rest[0] === '-z' && rest[1] === '--index-info',
    'read-tree': () => rest.length === 1 && !rest[0].startsWith('-'),
    'write-tree': () => rest.length === 0,
  };
  if (!forms[args[0]]()) throw new GitRefused(args);
}

export function checkWrite(args, format) {
  if (!ALLOWED.has(args[0])) throw new GitRefused(args);
  if (NEEDS_INDEX.has(args[0])) checkIndexCommand(args);
  if (args[0] === 'update-ref') checkUpdateRef(args, format);
}

// the index file must sit directly in the temp directory this run created
export function checkIndex(file, tempDir) {
  if (!file) throw new IndexGuard(file, 'GIT_INDEX_FILE is not set');
  if (!isAbsolute(file)) throw new IndexGuard(file, 'the path is not absolute');
  const name = basename(file);
  if (name === '.' || name === '..') throw new IndexGuard(file, 'the path has no file name');
  let dir;
  try {
    dir = realpathSync(dirname(file));
  } catch {
    throw new IndexGuard(file, 'the directory does not exist');
  }
  if (dir !== realpathSync(tempDir)) throw new IndexGuard(file, 'the file is outside the temp directory');
  let st = null;
  try {
    st = lstatSync(file);
  } catch { /* a new file is fine */ }
  if (st && !st.isFile()) throw new IndexGuard(file, 'the file is not a regular file');
}

function spawnWrite(args, { cwd, env }) {
  return spawn('git', [...OFF, ...GIT_FLAGS, ...args], { cwd, env, stdio: ['pipe', 'pipe', 'pipe'] });
}

const FALLBACK_IDENTITY = {
  GIT_AUTHOR_NAME: 'Graveyard', GIT_AUTHOR_EMAIL: 'graveyard@localhost',
  GIT_COMMITTER_NAME: 'Graveyard', GIT_COMMITTER_EMAIL: 'graveyard@localhost',
};

function exec(args, { cwd, env, input }) {
  return new Promise((resolve, reject) => {
    const child = spawnWrite(args, { cwd, env });
    const out = [];
    const err = [];
    let failed = false;
    child.stdout.on('data', (d) => out.push(d));
    child.stderr.on('data', (d) => err.push(d));
    child.on('error', (e) => {
      failed = true;
      reject(e.code === 'ENOENT' ? new GitMissing() : e);
    });
    child.on('close', (code) => {
      if (failed) return;
      if (code !== 0) reject(failureOf(args, code, Buffer.concat(err).toString(), cwd));
      else resolve(Buffer.concat(out).toString('utf8'));
    });
    child.stdin.on('error', () => {});
    child.stdin.end(input ?? '');
  });
}

export function openWriter({ repo, tempDir, baseEnv = process.env }) {
  const cwd = repo.top ?? repo.dir;
  let identity = null;
  // git var is a read; it picks the identity git itself would use
  const findIdentity = async (env) => {
    try {
      await exec(['var', 'GIT_AUTHOR_IDENT'], { cwd, env });
      await exec(['var', 'GIT_COMMITTER_IDENT'], { cwd, env });
      return {};
    } catch {
      return FALLBACK_IDENTITY;
    }
  };

  async function run(args, { input, indexFile } = {}) {
    checkWrite(args, repo.format);
    const env = { ...baseEnv, ...FIXED_ENV };
    delete env.GIT_INDEX_FILE;
    if (NEEDS_INDEX.has(args[0])) {
      checkIndex(indexFile, tempDir);
      env.GIT_INDEX_FILE = indexFile;
    }
    if (args[0] === 'commit-tree') {
      identity ??= await findIdentity(env);
      Object.assign(env, identity);
    }
    return exec(args, { cwd, env, input });
  }
  return { run };
}
