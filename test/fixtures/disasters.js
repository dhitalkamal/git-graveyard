import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, utimesSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { makeDir } from './repo.js';

export const DAY = 24 * 60 * 60 * 1000;
export const MINUTE = 60 * 1000;
export const AUTHOR = { name: 'Grave Digger', email: 'digger@example.com' };

function cleanEnv() {
  const env = {};
  for (const [k, v] of Object.entries(process.env)) if (!k.startsWith('GIT_')) env[k] = v;
  return { ...env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null', LC_ALL: 'C' };
}

// a tiny driver: every command runs at a chosen time, which also stamps the reflog
export function driver(dir) {
  const base = cleanEnv();
  const stamp = (t) => `@${Math.floor(t / 1000)} +0000`;
  const run = (t, args, input) => execFileSync('git', args, {
    cwd: dir,
    env: { ...base, GIT_AUTHOR_DATE: stamp(t), GIT_COMMITTER_DATE: stamp(t) },
    encoding: 'utf8',
    input,
    stdio: ['pipe', 'pipe', 'pipe'],
  }).trim();
  const write = (file, text) => {
    mkdirSync(dirname(join(dir, file)), { recursive: true });
    writeFileSync(join(dir, file), text);
  };
  const commit = (t, message, files) => {
    for (const [file, text] of Object.entries(files)) write(file, text);
    run(t, ['add', '--', ...Object.keys(files)]);
    run(t, ['commit', '-q', '-m', message]);
    return run(t, ['rev-parse', 'HEAD']);
  };
  return { dir, run, write, commit };
}

function init(d, now) {
  d.run(now, ['init', '-q', '-b', 'main']);
  d.run(now, ['config', 'user.name', AUTHOR.name]);
  d.run(now, ['config', 'user.email', AUTHOR.email]);
  d.run(now, ['config', 'gc.auto', '0']);
  d.run(now, ['config', 'commit.gpgsign', 'false']);
  d.run(now, ['config', 'core.logAllRefUpdates', 'true']);
  d.commit(now - 40 * DAY, 'start the shop', {
    'README.md': '# shop\n\nA small shop.\n',
    'src/cart.js': 'export function total(items) {\n  return items.reduce((a, i) => a + i.price, 0);\n}\n',
  });
}

function resetThree(d, now) {
  const t = now - 28 * DAY;
  const commits = [
    d.commit(t, 'add payment client', { 'src/pay.js': 'export function pay() {\n  return "ok";\n}\n' }),
    d.commit(t + 10 * MINUTE, 'add payment retries', {
      'src/pay.js': 'export function pay(n = 3) {\n  for (let i = 0; i < n; i++) {\n    if (i >= 0) return "ok";\n  }\n}\n',
    }),
    d.commit(t + 20 * MINUTE, 'log failed payments', { 'src/log.js': 'export const log = [];\n' }),
  ].reverse();
  const killedAt = now - 27 * DAY;
  d.run(killedAt, ['reset', '-q', '--hard', 'HEAD~3']);
  return { tip: commits[0], commits, committedAt: t, killedAt };
}

function refactor(d, now) {
  const t = now - 21 * DAY;
  const files = {};
  for (let i = 1; i <= 12; i++) {
    const name = `src/shop/part${String(i).padStart(2, '0')}.js`;
    files[name] = Array.from({ length: 12 }, (_, k) => `export const p${i}_${k} = ${i * k};`).join('\n') + '\n';
  }
  const tip = d.commit(t, 'split the shop into twelve modules', files);
  const killedAt = now - 20 * DAY;
  d.run(killedAt, ['reset', '-q', '--hard', 'HEAD~1']);
  return { tip, commits: [tip], committedAt: t, killedAt };
}

function worktree(d, now) {
  const t = now - DAY;
  const rel = '.worktrees/experiment';
  d.write('.git/info/exclude', '.worktrees/\n');
  d.run(t, ['worktree', 'add', '-q', '--detach', rel]);
  const w = driver(join(d.dir, rel));
  const sha = w.commit(t, 'try a new checkout page', { 'src/checkout.js': 'export const page = "new";\n' });
  return { path: w.dir, sha };
}

// a teammate force-pushed origin/feature; the old commit lives only in that
// remote-tracking reflog
function forcePushedRemote(d, now) {
  const fetchedAt = now - 6 * DAY;
  const killedAt = now - 4 * DAY;
  const tree = d.run(fetchedAt, ['rev-parse', 'HEAD^{tree}']);
  const head = d.run(fetchedAt, ['rev-parse', 'HEAD']);
  const lost = d.run(fetchedAt, ['commit-tree', tree, '-p', head, '-m', 'teammate: first try at search']);
  const ref = 'refs/remotes/origin/feature';
  d.run(fetchedAt, ['update-ref', '-m', 'fetch: storing head', ref, lost]);
  const kept = d.run(killedAt, ['commit-tree', tree, '-p', head, '-m', 'teammate: search, second try']);
  d.run(killedAt, ['update-ref', '-m', 'fetch: forced-update', ref, kept]);
  return { lost, kept, killedAt };
}

function deletedBranch(d, now) {
  const t = now - 3 * DAY;
  d.run(t, ['switch', '-q', '-c', 'feature/payments']);
  const commits = [
    d.commit(t, 'add a card payment client', { 'src/card.js': 'export function charge() {\n  return true;\n}\n' }),
    d.commit(t + 30 * MINUTE, 'charge cards through the new client', {
      'src/cart.js': 'import { charge } from "./card.js";\nexport function total(items) {\n  charge();\n  return items.reduce((a, i) => a + i.price, 0);\n}\n',
    }),
  ].reverse();
  const lastSeen = now - 2 * DAY;
  d.run(lastSeen, ['switch', '-q', 'main']);
  d.run(lastSeen + MINUTE, ['branch', '-q', '-D', 'feature/payments']);
  return { tip: commits[0], commits, lastSeen };
}

export function setObjectTime(d, sha, t) {
  const file = join(d.dir, '.git', 'objects', sha.slice(0, 2), sha.slice(2));
  if (existsSync(file)) utimesSync(file, t / 1000, t / 1000);
}

function droppedStash(d, now) {
  const t = now - DAY;
  d.write('src/cart.js', 'export function total(items) {\n  return items.reduce((a, i) => a + i.price - (i.refund ?? 0), 0);\n}\n');
  d.write('notes/refund-ideas.md', '# refunds\n\n- partial refunds\n- refund to wallet\n');
  d.run(t, ['stash', 'push', '-q', '-u']);
  const sha = d.run(t, ['rev-parse', 'stash@{0}']);
  const [, index, untracked] = d.run(t, ['rev-list', '--parents', '-1', sha]).split(' ').slice(1);
  d.run(t, ['stash', 'drop', '-q']);
  for (const s of [sha, index, untracked]) setObjectTime(d, s, t);
  return { sha, index, untracked, stashedAt: Math.floor(t / 1000) * 1000 };
}

// two stashes that git stash list still shows; the older one lives only in the
// refs/stash reflog, so fsck --no-reflogs calls it unreachable
function keptStashes(d, now) {
  const t = now - 6 * 60 * MINUTE;
  d.write('README.md', '# shop\n\nA small shop. Now with refunds.\n');
  d.run(t, ['stash', 'push', '-q', '-m', 'readme wording']);
  d.write('README.md', '# shop\n\nA small shop that ships fast.\n');
  d.run(t + MINUTE, ['stash', 'push', '-q', '-m', 'readme wording, take two']);
  return d.run(t, ['stash', 'list', '--format=%H']).split('\n');
}

// a commit no ref or reflog names, like an interrupted cherry-pick
function dangling(d, now) {
  const t = now - 5 * DAY;
  const blob = d.run(t, ['hash-object', '-w', '--stdin'], 'export const shipping = 4.99;\n');
  const tree = d.run(t, ['mktree'], `100644 blob ${blob}\tshipping.js\n`);
  const head = d.run(t, ['rev-parse', 'HEAD']);
  const sha = d.run(t, ['commit-tree', tree, '-p', head, '-m', 'cherry-pick the shipping fix']);
  for (const s of [sha, tree, blob]) setObjectTime(d, s, t);
  return { sha, committedAt: Math.floor(t / 1000) * 1000 };
}

// git add, then git restore --staged --worktree: the blob stays, no tree names it
function stagedThenDiscarded(d, now) {
  const t = now - 12 * DAY;
  d.write('src/cart.js', 'export function total(items) {\n  // round to cents later\n  return items.reduce((a, i) => a + i.price, 0);\n}\n');
  d.run(t, ['add', 'src/cart.js']);
  const blob = d.run(t, ['rev-parse', ':src/cart.js']);
  d.run(t, ['restore', '--staged', '--worktree', 'src/cart.js']);
  setObjectTime(d, blob, t);
  return { blob, stagedAt: Math.floor(t / 1000) * 1000 };
}

// a snapshot graveyard saved before a risky command: one extra file on top of HEAD
function wardSnapshot(d, now) {
  const t = now - 2 * 60 * MINUTE;
  const command = 'git reset --hard HEAD~1';
  const blob = d.run(t, ['hash-object', '-w', '--stdin'], 'half-written idea\n');
  const listing = d.run(t, ['ls-tree', 'HEAD']);
  const tree = d.run(t, ['mktree'], `${listing}\n100644 blob ${blob}\twip-notes.txt\n`);
  const head = d.run(t, ['rev-parse', 'HEAD']);
  const sha = d.run(t, ['commit-tree', tree, '-p', head, '-m', `ward: ${command}\n\non branch main`]);
  const name = String(Math.floor(t / 1000));
  d.run(t, ['update-ref', `refs/graveyard/ward/${name}`, sha]);
  return { sha, name, command, at: Math.floor(t / 1000) * 1000 };
}

export function buildDisasters({ now = Date.now(), dir, packed = 'none' } = {}) {
  const root = dir ?? makeDir('graveyard-disasters-');
  const d = driver(root);
  init(d, now);
  const fx = { dir: root, now };
  fx.reset3 = resetThree(d, now);
  fx.refactor = refactor(d, now);
  fx.worktree = worktree(d, now);
  fx.remote = forcePushedRemote(d, now);
  fx.deleted = deletedBranch(d, now);
  fx.stash = droppedStash(d, now);
  fx.keptStashes = keptStashes(d, now);
  fx.dangling = dangling(d, now);
  fx.ghost = stagedThenDiscarded(d, now);
  fx.ward = wardSnapshot(d, now);
  if (packed === 'cruft') d.run(now, ['repack', '-q', '--cruft', '-d']);
  if (packed === 'plain') d.run(now, ['repack', '-q', '-a', '-d', '-k']);
  return fx;
}
