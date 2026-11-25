import { devNull } from 'node:os';
import { GIT_FLAGS, failureOf } from './git.js';
import { checkIndex } from './index-guard.js';
import { execGit, wardEnv } from './ward-exec.js';
import { GitRefused } from './ward-errors.js';
import { runRead } from './ward-read.js';

const OFF = ['-c', `core.hooksPath=${devNull}`, '-c', 'gc.auto=0', '-c', 'commit.gpgsign=false', '-c', 'core.fsmonitor=false'];
const NEEDS_INDEX = new Set(['read-tree', 'add', 'write-tree']);
const REF = /^refs\/graveyard\/ward\/[A-Za-z0-9][A-Za-z0-9_-]*$/;
const HEX = /^[0-9a-f]+$/;

const zeroOf = (format) => '0'.repeat(format === 'sha256' ? 64 : 40);
const isId = (s, format) => typeof s === 'string' && HEX.test(s) && s.length === zeroOf(format).length;

// the exact forms of the design; anything else throws before git starts
export function checkWrite(args, format) {
  const [cmd, a, b, c] = args;
  const n = args.length;
  const ok = {
    'read-tree': () => n === 2 && !a.startsWith('-'),
    add: () => n === 3 && a === '-A' && b === '--ignore-errors',
    'write-tree': () => n === 1,
    'commit-tree': () => isId(a, format) && (n === 2 || (n === 4 && b === '-p' && isId(c, format))),
    'update-ref': () => (a === '-d' ? n === 4 && REF.test(b) && isId(c, format) : n === 4 && REF.test(a) && isId(b, format) && c === zeroOf(format)),
  }[cmd];
  if (!ok || !ok()) throw new GitRefused(args, 'write runner');
}

const FALLBACK = {
  GIT_AUTHOR_NAME: 'Graveyard', GIT_AUTHOR_EMAIL: 'graveyard@localhost',
  GIT_COMMITTER_NAME: 'Graveyard', GIT_COMMITTER_EMAIL: 'graveyard@localhost',
};

// epoch seconds for the ref name and the commit dates; GRAVEYARD_NOW is for tests
export function clockSeconds(env, now = () => Date.now()) {
  const forced = env.GRAVEYARD_NOW;
  return /^\d{1,11}$/.test(forced ?? '') ? Number(forced) : Math.floor(now() / 1000);
}

// repo: { top, format }; tempDir: the one directory a throwaway index may live in
export function openWardWriter({ repo, tempDir, env = process.env, signal, now }) {
  const cwd = repo.top;
  const seconds = clockSeconds(env, now);
  let identity = null;
  // git var is a read; it says whether git would find an identity
  const findIdentity = async () => {
    try {
      await runRead(['var', 'GIT_AUTHOR_IDENT'], { cwd, env, signal });
      await runRead(['var', 'GIT_COMMITTER_IDENT'], { cwd, env, signal });
      return {};
    } catch {
      return FALLBACK;
    }
  };
  async function exec(args, { input, indexFile } = {}) {
    checkWrite(args, repo.format);
    const extra = {};
    if (NEEDS_INDEX.has(args[0])) {
      checkIndex(indexFile, tempDir);
      extra.GIT_INDEX_FILE = indexFile;
    }
    if (args[0] === 'commit-tree') {
      identity ??= await findIdentity();
      Object.assign(extra, identity, { GIT_AUTHOR_DATE: `@${seconds} +0000`, GIT_COMMITTER_DATE: `@${seconds} +0000` });
    }
    return execGit(args, { cwd, env: wardEnv(env, extra), input, signal, flags: [...OFF, ...GIT_FLAGS] });
  }
  async function run(args, opts) {
    const r = await exec(args, opts);
    if (r.code !== 0) throw failureOf(args, r.code, r.stderr, cwd);
    return r.stdout;
  }
  // add exits 1 when it skipped files it could not read, and still writes the index
  async function runAdd(opts) {
    const args = ['add', '-A', '--ignore-errors'];
    const r = await exec(args, opts);
    if (r.code !== 0 && r.code !== 1) throw failureOf(args, r.code, r.stderr, cwd);
    return { code: r.code, stderr: r.stderr };
  }
  return { run, runAdd };
}
