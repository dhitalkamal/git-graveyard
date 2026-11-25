import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCall } from '../src/git-call.js';
import { classify } from '../src/destructive.js';

const words = (line) => line.split(' ').filter(Boolean);
const check = (line) => classify(parseCall(words(line)));
const ans = (line) => check(line).answer;

test('reset --hard HEAD~1 is yes, reset HEAD~1 --hard is yes, reset -- --hard is no', () => {
  assert.equal(ans('reset --hard HEAD~1'), 'yes');
  assert.equal(ans('reset HEAD~1 --hard'), 'yes');
  assert.equal(ans('reset -- --hard'), 'no');
  for (const f of ['--merge', '--keep', '--har', '--hard=x']) assert.equal(ans(`reset ${f}`), 'yes', f);
  for (const l of ['reset', 'reset --soft', 'reset --mixed', 'reset HEAD file', 'status']) assert.equal(ans(l), 'no', l);
});

test('clean -fd, -df, -xdf, -ffd and --force are yes; clean -n, -nfd and --dry-run are no', () => {
  for (const l of ['clean -fd', 'clean -df', 'clean -xdf', 'clean -ffd', 'clean --force', 'clean -f', 'clean --forc']) assert.equal(ans(l), 'yes', l);
  for (const l of ['clean -n', 'clean -nfd', 'clean --dry-run', 'clean -fdn', 'clean --dry', 'clean -d', 'clean']) assert.equal(ans(l), 'no', l);
});

test('checkout -- file, checkout . and checkout main -- file are yes; checkout -f main is yes', () => {
  for (const l of ['checkout -- file', 'checkout .', 'checkout main -- file', 'checkout -f main', 'checkout --force main', 'checkout -- .']) assert.equal(ans(l), 'yes', l);
});

test('checkout src/app.js is maybe with word src/app.js, and checkout main is maybe with word main', () => {
  assert.deepEqual(check('checkout src/app.js'), { answer: 'maybe', word: 'src/app.js' });
  assert.deepEqual(check('checkout main'), { answer: 'maybe', word: 'main' });
  assert.deepEqual(check('checkout --detach main'), { answer: 'maybe', word: 'main' });
  for (const l of ['checkout -b x', 'checkout -B x', 'checkout --orphan x', 'checkout -b x main', 'checkout', 'checkout --detach']) assert.equal(ans(l), 'no', l);
  assert.deepEqual(check('checkout --conflict diff3 file'), { answer: 'maybe', word: 'file' });
  assert.equal(ans('checkout --conflict=diff3'), 'no');
});

test('checkout HEAD src/app.js is yes and checkout --pathspec-from-file list.txt is yes', () => {
  assert.equal(ans('checkout HEAD src/app.js'), 'yes');
  assert.equal(ans('checkout --pathspec-from-file list.txt'), 'yes');
  assert.equal(ans('checkout --pathspec-from-file=list.txt'), 'yes');
});

test('switch --discard-changes main, -f main, --force main and -fc new are yes; switch main and switch -c new are no', () => {
  for (const l of ['switch --discard-changes main', 'switch -f main', 'switch --force main', 'switch -fc new', 'switch --discard main']) assert.equal(ans(l), 'yes', l);
  for (const l of ['switch main', 'switch -c new', 'switch -cf', 'switch --create new']) assert.equal(ans(l), 'no', l);
});

test('restore file is yes, restore --staged file is no, restore --staged --worktree file is yes, restore -S -W is yes', () => {
  for (const l of ['restore file', 'restore .', 'restore --staged --worktree file', 'restore -S -W file', 'restore -SW file', 'restore --source HEAD~1 file', 'restore --st --wor file']) assert.equal(ans(l), 'yes', l);
  for (const l of ['restore --staged file', 'restore -S file', 'restore --st file']) assert.equal(ans(l), 'no', l);
  assert.equal(ans('restore --s file'), 'yes');
});

test('stash drop and stash clear are yes; stash, stash push, pop, apply and list are no', () => {
  for (const l of ['stash drop', 'stash drop stash@{1}', 'stash clear']) assert.equal(ans(l), 'yes', l);
  for (const l of ['stash', 'stash push', 'stash pop', 'stash apply', 'stash list', 'stash -m drop', 'stash push -m clear']) assert.equal(ans(l), 'no', l);
});
test('branch -D x and -Dr x are yes; branch -d -f x and --delete --force x are yes; branch -d x and branch --list are no', () => {
  for (const l of ['branch -D x', 'branch -Dr x', 'branch -d -f x', 'branch -df x', 'branch --delete --force x', 'branch --del --for x']) assert.equal(ans(l), 'yes', l);
  for (const l of ['branch -d x', 'branch --list', 'branch', 'branch x', 'branch --delete x', 'branch -f x']) assert.equal(ans(l), 'no', l);
});

test('worktree remove --force path and -ff are yes with worktreePath; worktree add, list and remove path are no', () => {
  assert.deepEqual(check('worktree remove --force ../wt'), { answer: 'yes', worktreePath: '../wt' });
  assert.deepEqual(check('worktree remove -f -f ../wt'), { answer: 'yes', worktreePath: '../wt' });
  assert.equal(check('worktree remove -ff ../wt').answer, 'yes');
  for (const l of ['worktree add x', 'worktree list', 'worktree remove ../wt', 'worktree prune']) assert.equal(ans(l), 'no', l);
});
test('reflog expire and reflog delete are yes; reflog and reflog show are no', () => {
  for (const l of ['reflog expire --all', 'reflog delete HEAD@{1}', 'reflog expire --expire=now --all']) assert.equal(ans(l), 'yes', l);
  for (const l of ['reflog', 'reflog show', 'reflog show --all', 'reflog exists main']) assert.equal(ans(l), 'no', l);
});

test('gc --prune=now and gc --prune are yes; gc, gc --no-prune and gc --prune=never are no', () => {
  for (const l of ['gc --prune=now', 'gc --prune', 'gc --prune=2.weeks.ago', 'gc --prun=now', 'gc --aggressive --prune=all']) assert.equal(ans(l), 'yes', l);
  for (const l of ['gc', 'gc --no-prune', 'gc --prune=never', 'gc --auto', 'gc -- --prune=now']) assert.equal(ans(l), 'no', l);
});
test('filter-branch and filter-repo are yes', () => {
  assert.equal(ans('filter-branch --all'), 'yes');
  assert.equal(ans('filter-repo --path x'), 'yes');
});

test('rm -f, --force, -rf and -fr are yes; rm, rm --cached file, rm -n file and rm -rf --cached are no', () => {
  for (const l of ['rm -f file', 'rm --force file', 'rm -rf dir', 'rm -fr dir', 'rm -r -f dir', 'rm --forc file']) assert.equal(ans(l), 'yes', l);
  for (const l of ['rm file', 'rm --cached file', 'rm -n file', 'rm -rf --cached dir', 'rm -f --dry-run file', 'rm -r dir', 'rm -f --c file']) assert.equal(ans(l), 'no', l);
});

test('every form of the no-list answers no, and checkout main answers maybe', () => {
  const no = ['status', 'log', 'diff', 'show', 'commit', 'push', 'add', 'reset', 'reset --soft', 'reset --mixed', 'reset HEAD file',
    'checkout -b name', 'checkout -B name', 'checkout --orphan name', 'switch main', 'switch -c name', 'restore --staged file',
    'stash', 'stash push', 'stash pop', 'stash apply', 'stash list', 'branch', 'branch -d name', 'branch --list', 'clean -n',
    'clean --dry-run', 'rm', 'rm --cached file', 'rm -n file', 'worktree add x', 'worktree list', 'worktree remove path',
    'reflog', 'reflog show', 'gc', 'gc --no-prune', 'gc --prune=never'];
  for (const l of no) assert.equal(ans(l), 'no', l);
  assert.equal(ans('checkout main'), 'maybe');
});

test('the guarded text uses the base name git, quotes a word with white space, replaces control characters and cuts at 200 characters', async () => {
  const { guardedText } = await import('../src/destructive.js');
  assert.equal(guardedText(['/usr/bin/git', 'reset', '--hard', 'HEAD~1']), 'git reset --hard HEAD~1');
  assert.equal(guardedText(['git.exe', 'checkout', '--', 'a b']), "git checkout -- 'a b'");
  assert.equal(guardedText(['git', 'x\ny', 'bell\u0007']), "git 'x y' bell ");
  const long = guardedText(['git', 'x'.repeat(500)]);
  assert.equal([...long].length, 200);
  assert.equal(guardedText(['git']), 'git');
});

test('git status never matches, and every spelling of reset --hard, --merge and --keep is yes', async () => {
  const fc = (await import('fast-check')).default;
  const GLOBALS = [['-C', 'dir'], ['-c', 'k=v'], ['--git-dir=g'], ['--work-tree', 'w'], ['--no-pager'], ['-p'], ['--bare']];
  const globals = fc.array(fc.constantFrom(...GLOBALS), { maxLength: 4 }).map((a) => a.flat());
  const anyArg = fc.array(fc.constantFrom('--hard', '-fd', 'main', '--', '.', 'a b', '-s', '--short'), { maxLength: 5 });
  fc.assert(fc.property(globals, anyArg, (g, args) => {
    assert.equal(classify(parseCall([...g, 'status', ...args])).answer, 'no');
  }));
  const prefixes = ['hard', 'merge', 'keep'].flatMap((n) => [...n].map((_, i) => `--${n.slice(0, i + 1)}`));
  const around = fc.array(fc.constantFrom('HEAD', 'main', 'HEAD~2', 'a/b', '-q'), { maxLength: 3 });
  fc.assert(fc.property(globals, fc.constantFrom(...prefixes), around, around, fc.boolean(), (g, flag, before, after, tail) => {
    const rest = tail ? ['--', 'x'] : [];
    assert.equal(classify(parseCall([...g, 'reset', ...before, flag, ...after, ...rest])).answer, 'yes');
  }));
});
test('rm -f spellings are yes and the --cached variants are no; a checkout with a word and no -- is never no', async () => {
  const fc = (await import('fast-check')).default;
  fc.assert(fc.property(fc.constantFrom('-f', '--force', '-rf', '-fr', '-rfq', '--forc'), fc.array(fc.constantFrom('a', 'b/c'), { minLength: 1, maxLength: 3 }), (flag, paths) => {
    assert.equal(ans(`rm ${flag} ${paths.join(' ')}`), 'yes');
    assert.equal(ans(`rm ${flag} --cached ${paths.join(' ')}`), 'no');
  }));
  fc.assert(fc.property(fc.array(fc.constantFrom('-q', '--detach', '--quiet'), { maxLength: 2 }), fc.array(fc.constantFrom('main', 'src/app.js', 'x y', 'v1.0'), { minLength: 1, maxLength: 3 }), (flags, words) => {
    assert.notEqual(classify(parseCall(['checkout', ...flags, ...words])).answer, 'no');
  }));
});
