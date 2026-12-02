# Design: ward

Covers requirements.md and requirements-2.md. Numbers like R4.3 point at a requirement criterion. The
scanner spec is in ../scanner/ and the revive spec in ../revive/. This design
changes the scanner in one place (R14), listed under "Scanner changes", and moves
one function out of src/gitw.js, listed under "Changes to built code".

## Pipelines

A ward is made in one of two ways: by hand (ward snapshot) or by a guard (ward run,
ward hook, the shim). All of them end in the same snapshot function.

Guard path, used by ward run, ward hook and the shim:

1. Read the input: words after "--" (run, shim) or a hook event on stdin (hook).
2. Find git calls: shell-split.js turns a command line or a word list into git calls,
   each with its working directory (R2.1 to R2.6, R2.9).
3. Classify each call: destructive.js answers yes, no or maybe (R1).
4. Resolve maybe with one rev-parse (R1.23), through the ward read runner.
5. Pick targets: one per distinct work tree, the first destructive call of each
   (R2.7, R2.8). A worktree remove call targets the worktree being removed.
6. Snapshot each target with a shared deadline (R8.9, R12.4).
7. Print one line to stderr per ward made, or one warning per failure (R7.3, R12.1).
8. run: start the user's command. hook: exit 0. The shim: has already exec'd run.

Steps 1 to 4 start no git unless the answer is maybe. A "no" call starts nothing
(R7.9). Every step from 2 on sits inside one try block: an unexpected error is
caught, warned about and the command runs (R12.6).

Snapshot path (ward-snapshot.js), for one target:

1. Open the repo through the read runner: top directory, git dir, object format,
   bare or not (R6.5, R6.6, R3.8).
2. Read HEAD sha (null when unborn), the branch name from symbolic-ref (null when
   detached).
3. Make a temp directory under os.tmpdir() with fs.mkdtemp. The throwaway index is
   <tempDir>/index (R5.2).
4. Unless HEAD is unborn: read-tree HEAD into the throwaway index (R3.3, R3.5).
5. add -A --ignore-errors over the whole work tree, run from the top directory.
   Exit 1 with "error:" lines on stderr means some files were unreadable: keep the
   index, remember the paths for one warning (R3.10).
6. write-tree gives the tree.
7. Compare the tree with the tree of HEAD (the empty tree when unborn). Equal means
   "nothing to save" (R6.3).
8. Compare the tree and the parent with the newest ward (one for-each-ref call).
   Equal means "already saved" (R6.4).
9. commit-tree with the message on stdin and parent HEAD (R3.4, R4.4 to R4.8).
10. update-ref with an all-zero old value, trying the name, then -2, -3 (R4.1 to
    R4.3).
11. diff-tree for the file count (R6.2).
12. finally: remove the temp directory.

Steps 4 to 6 and 9 to 10 write objects and one ref. Nothing else is written.
The real index, HEAD, the work tree and config are never opened for writing (R5.1).

Cost: the throwaway index has no stat data, so step 5 reads every tracked file once.
The time grows with the size of the repo. The 20 second limit (R8.9) bounds it, and a timeout
means a warning and the command runs. This is the price of never reading the real
index (R3.3). A faster path that copies the real index is not used, because the
copy would read it.

## Modules

One job each. Pure modules take data and return data and never start a process.

| File | Job | Pure |
|---|---|---|
| src/git-options.js | option tables per subcommand, abbreviation match, short-flag cluster scan | yes |
| src/git-call.js | one git word list -> { globals, sub, args }: skips global options, collects -C, --git-dir, --work-tree | yes |
| src/destructive.js | classify(call) -> yes, no or maybe; guardedText(words) | yes |
| src/shell-split.js | command line -> simple commands; wrappers, cd, sh -c, redirects; findGitCalls(input, cwd) | yes |
| src/ward-name.js | ref name from epoch seconds, candidate list with suffixes, id normalizing for delete | yes |
| src/ward-message.js | subject and body for a command or a reason; line cleaning | yes |
| src/ward-payload.js | hook event -> { command, cwd } or null, both shapes | yes |
| src/ward-read.js | the ward read runner and openWardRepo | no |
| src/ward-write.js | the ward write runner: allowlist, hooks off, index guard, identity env | no |
| src/index-guard.js | checkIndex and IndexGuard (moved out of gitw.js) | no (fs) |
| src/ward-snapshot.js | the snapshot path above | no |
| src/ward-judge.js | findGitCalls + classify + resolve maybe + pick targets | no |
| src/ward-guard.js | judge, snapshot, deadline, warnings; never throws | no |
| src/ward-run.js | guard, then start the command, map exit codes | no |
| src/ward-hook.js | stdin -> payload -> guard; always exit 0 | no |
| src/ward-install.js | install --kiro and --claude | no |
| src/ward-shim.js | shim text, shim and unshim | no |
| src/ward-list.js | list wards, resolve and delete one | no |
| src/ward-format.js | every line the ward commands print | yes |
| src/ward-args.js | parse the words after "ward" | yes |
| src/ward-cli.js | route a ward action to its module, map errors to exit codes | no |
| src/wards.js | parser gains manual snapshots (changed, R14) | parser yes |
| src/cli.js | route "ward" to ward-cli.js by dynamic import (changed) | no |
| src/args.js | accept the ward command, hand the rest to ward-args.js (changed) | yes |

bin/graveyard.js stays as it is.

Test helpers, shared, in test/fixtures/:

| File | Job |
|---|---|
| ward-env.js | temp HOME, GRAVEYARD_HOME, env with GIT_CONFIG_GLOBAL at the null device; assertHomeEmpty |
| ward-fakes.js | a fake git (prints its argv, one per NUL), a slow git, a fake node, a fake real git for shim tests |
| run-snapshot.js | a script the disaster fixture runs with node: calls snapshot() and prints JSON |
| hook-payloads.js | gains claudeBash(command, cwd), the Claude Code shape (changed, R8.11) |
| protected-state.js | gains workTreeDigest(dir): path, bytes hash and mtime of every file outside .git (changed, R5.1) |
| repo-states.js | reused: unborn, detached, bare, linked worktree, no identity. A sha-256 builder is added if missing (R15.8) |

## Reading git commands

### Option tables (git-options.js)

One table per subcommand that R1 judges: reset, clean, checkout, switch, restore,
rm, stash, branch, worktree, reflog, gc. Each lists the long options of that
subcommand, which long options take a value, and the short letters, with the
letters that take a value.

Matching rules:

- A destructive long option matches the exact name or any prefix of it with at
  least one letter after "--" (--har, --h). This also matches a prefix that git
  rejects as ambiguous. That costs a snapshot for a command that fails, never the
  other way round (R1.2).
- An override option (dry-run, cached, staged, worktree) matches only an exact name
  or a prefix that is unique in the table of that subcommand. An override can only
  remove a snapshot, so the check is strict here.
- A short cluster such as -rf or -fcb is scanned letter by letter. A letter that
  takes a value ends the scan, because the rest is its value (clean -efoo). Letters
  are matched case-sensitively (-D is not -d).
- A token after "--" is a path (R1.17).
- Tables come from git's own usage text. A test runs git <sub> -h in a temp repo,
  reads the long options and fails when the table lacks one (R1.2). It skips with a
  note when the usage text has no long options, as in some old versions.

### Global options (git-call.js)

parseCall(words) takes the words after the program name:

- With value, separate or after "=": -C, -c, --git-dir, --work-tree, --namespace,
  --super-prefix, --config-env.
- Any other word that starts with "-" before the subcommand is a flag with no value.
- The first other word is the subcommand. Everything after it is args.
- It returns { sub, args, dirs, gitDir, workTree }. dirs holds every -C value in
  order. A missing value (git -C at the end) gives sub null.

### Classify (destructive.js)

classify({ sub, args }) returns { answer, word, worktreePath }. word is set only
for maybe. worktreePath is set for worktree remove. The rules follow R1 in order;
the less obvious ones:

| Subcommand | Rule |
|---|---|
| reset | yes when a destructive long option (hard, merge, keep) comes before "--" |
| clean | yes when a short cluster holds f or a long option is a prefix of force; then no when dry-run or a cluster with n is present |
| checkout | yes: "--" or "." anywhere, -f or --force, --pathspec-from-file, two or more words without "--". no: -b, -B, --orphan. maybe: exactly one word. else no |
| switch | yes for --discard-changes, -f, --force or a cluster with f before a value letter (-fc) |
| restore | yes, except --staged or -S without --worktree or -W |
| stash | action is the first word that does not start with "-"; drop and clear are yes |
| branch | yes for a cluster with D, or (d or --delete) with (f or --force) |
| worktree | action remove with -f or --force (count of f irrelevant) is yes; worktreePath is the first word after the action |
| reflog | action expire or delete is yes |
| gc | yes for --prune or --prune=<v> unless v is "never"; abbreviations count |
| filter-branch, filter-repo | yes |
| rm | yes for -f or --force, also in a cluster; no with --cached, -n or --dry-run |
| any other | no |

Words of checkout (R1.21): the non-option words that are not the value of an option
that takes one (--conflict <style>, --pathspec-from-file <file>, --orphan <name>,
-b and -B are already no). A word equal to "--" is not a word.

guardedText(program words) builds the text of R1.18: "git" plus the arguments,
the program word replaced by its base name so that /usr/bin/git and git read the
same, white-space words wrapped in single quotes, control characters (code below
32 or 127) replaced by one space, cut to 200 characters on a code point boundary.

### Shell lines (shell-split.js)

The tokenizer is a copy of splitCommands in scripts/hooks/git-rules.js, because
scripts/ is not shipped (package.json files lists bin and src) and src must not
import it. The two must not drift: a test feeds both the same set of lines and
compares the simple commands (R2.1).

Steps for findGitCalls(input, cwd), input a string or a word list:

1. For a string, split into simple commands (R2.1). Quotes, backslashes and the
   operators of R2.1 are handled as in the hook. An open quote ends the command
   (R2.9). Nothing is run.
2. Drop redirections: a word that starts with > or < or has the form <digits>>,
   with the word after it when the operator stands alone. So "git checkout main
   >out" is one word, not two (R1.22).
3. Skip leading VAR=value words and the wrappers sudo, command, exec, env, nohup,
   time and "!". For sudo, the options that take a value (-u, -g, -C, -D, -h, -p,
   -r, -t, -U, -T) skip their value. For env, flags and VAR=value words are
   skipped (R2.2).
4. If the program word has the base name git or git.exe, parseCall the rest and
   emit { cwd, call }. The cwd of the call is the working directory at that point.
5. If it is sh, bash or zsh with a "-c" style flag (/^-\w*c$/) and a script word,
   run the steps again on the script, depth at most 3 (R2.4).
6. A simple command "cd <dir>" changes the working directory for the rest of the
   line. A dir starting with ~ is expanded with os.homedir(). A dir that holds $
   or is "-" is not known: the working directory stays as it was. Relative dirs
   resolve against the current one (R2.5). A cd into a dir that does not exist is
   found out later, when the repo cannot be opened, and then the target is skipped.

The shell is never started. Variables, substitutions other than the ones the
splitter breaks on, aliases, xargs and find -exec are not followed (R2 limit).

## The two git runners

Both start the program named by GRAVEYARD_REAL_GIT, else "git", with
execFile and an argument array, never a shell (R5.8). Both set
GRAVEYARD_SHIM_ACTIVE=1 and the fixed env of git.js (LC_ALL=C and the rest) on the
child only. Neither adds the variable to the environment of the user's command.
Both take an AbortSignal; abort sends SIGTERM, so git removes its own lock files.

### Read runner (ward-read.js)

Allowlist, exact forms:

| Command | Used for |
|---|---|
| rev-parse (flags and one revision) | open the repo, HEAD, tree of HEAD, R1.23 resolution, ref lookup for delete |
| symbolic-ref -q HEAD | the branch name |
| for-each-ref with --format | the newest ward, the list |
| diff-tree -r --name-only -z --no-renames <a> <b> | the file count |
| worktree list --porcelain | R2.7 |
| var GIT_AUTHOR_IDENT, var GIT_COMMITTER_IDENT | find out whether git has an identity |

Anything else throws GitRefused before start. openWardRepo(dir, { env }) runs one
rev-parse with --path-format=absolute --git-dir --show-toplevel --show-object-format
--is-bare-repository, in that order, and returns { dir, top, gitDir, format, bare }.
GIT_DIR and GIT_WORK_TREE of the call, from --git-dir and --work-tree, go in the env
of every call for that target; GIT_INDEX_FILE from the parent process is removed.

The R1.23 call is rev-parse --verify --quiet --end-of-options "<word>^{commit}",
the word as one argument. An exit other than 0, a timeout or no output means path.

### Write runner (ward-write.js)

Separate file, separate allowlist from gitw.js (R13.2). Exact forms (R13.3):

| Command | Index rule |
|---|---|
| read-tree <one commit-ish, no flag> | guarded GIT_INDEX_FILE |
| add -A --ignore-errors | guarded GIT_INDEX_FILE, cwd is the top directory |
| write-tree | guarded GIT_INDEX_FILE |
| commit-tree <tree> [-p <parent>] | GIT_INDEX_FILE removed; message on stdin |
| update-ref <ref> <new> <zero> | ref must match refs/graveyard/ward/<name> |
| update-ref -d <ref> <old> | same ref rule; old is the full id |

<name> is [A-Za-z0-9_-]+, so no slash, dot or space can reach the ref. new and old
are hex of the length of the object format. Any other form throws GitRefused before
start.

Every call starts with -c core.hooksPath=<null device> -c gc.auto=0
-c commit.gpgsign=false -c core.fsmonitor=false, then the flags of git.js (R5.5).
core.fsmonitor=false is added because that setting can name a program that git
would run during add.

The index guard is checkIndex, moved to src/index-guard.js (see "Changes to built
code"). add is refused unless it is exactly "-A --ignore-errors". add exits 1 when
it skipped files: the runner returns { code, stderr } for add instead of throwing
on code 1, and throws on other non-zero codes. Every other command throws on
non-zero, as gitw.js does.

Identity: run once per snapshot. If both var calls pass, nothing is added. If one
fails, GIT_AUTHOR_NAME, GIT_AUTHOR_EMAIL, GIT_COMMITTER_NAME and
GIT_COMMITTER_EMAIL are set to Graveyard and graveyard@localhost for commit-tree
only (R3.13). Dates: GIT_AUTHOR_DATE and GIT_COMMITTER_DATE are set to
"@<seconds> +0000", where seconds is GRAVEYARD_NOW when it holds 1 to 11 digits,
else the clock read once at the start of the snapshot. The ref name and the commit
date then agree (R4.11).

## Names and messages

ward-name.js: wardName(seconds) formats YYYYMMDDTHHMMSS from the UTC fields.
candidates(name) yields name, name-2, name-3, up to 1000, then the caller stops with
"no free ward name" (exit 2, because a thousand wards in one second is a bug).
normalizeId(text) strips "w:" and "refs/graveyard/ward/" and returns the name or
null when it does not match ^[A-Za-z0-9][A-Za-z0-9_-]*$ (R11.5, R11.6). A legacy
epoch name (digits only) passes, so old wards can be deleted.

Taking a name: update-ref fails when the ref exists. The snapshot then reads the
ref with rev-parse. If it exists, go to the next candidate. If it does not, the
failure has another cause, so it is thrown. This is the createBranch pattern of
revive (R4.3).

ward-message.js: line(text) replaces each run of white space and control characters
with one space, trims, and cuts to 200 code points. It returns "" for an empty
result.

- subject for a command: "ward: " + line(guardedText).
- subject for a reason: "ward snapshot: " + line(reason), or "ward snapshot" when
  the line is empty.
- body: "on branch <name>" or "detached at <sha7>" (R4.5, R4.6). An unborn branch has
  a name, so it says "on branch <name>".
- message = subject + "\n\n" + body + "\n".

Because line() leaves no newline, nothing in a command or reason can start a body
line (R4.9). The message goes to commit-tree on stdin (R4.10).

## Guard

### ward-judge.js

judge(input, cwd, { read, signal }) returns targets: { dir, env, text, worktree }.

1. findGitCalls gives calls with their cwd.
2. For each call: dir = cwd resolved through every -C in order (R2.6).
   env.GIT_DIR and env.GIT_WORK_TREE come from --git-dir and --work-tree, resolved
   against dir.
3. classify. For maybe, run the R1.23 call in dir; a commit means no, anything
   else means yes.
4. For a yes with worktreePath: run worktree list --porcelain in dir and compare
   real paths. A match makes the target dir that worktree (R2.7).
5. The target key is the real path of the top directory plus the git dir. Keep the
   first yes call per key (R2.8). A dir that is not in a repo gives no target.

### ward-guard.js

guard(input, cwd, { env, timeoutMs, warn, readOnly }) returns { saved: [...] } and
never throws.

- One AbortController and one timer for the whole guard, timeoutMs from
  GRAVEYARD_WARD_TIMEOUT_MS (default 20000; a value that is not a positive integer
  is ignored). The timer is cleared at the end and does not keep the process alive.
- judge, then snapshot for each target in order.
- A ward made gives one stderr line: "graveyard: saved w:<id> before <text>. Raise
  it with: graveyard revive w:<id>" (R7.3). Nothing made gives no line (R7.4).
- A snapshot result with unreadable files gives one line first: "graveyard: could
  not read <n> files, not saved: <paths>." This holds when no ward was made too.
- Any error, including the abort, gives one line: "graveyard: ward failed: <what
  happened>. The command runs anyway." For the abort, <what happened> is "it took
  longer than <n> seconds". The error text is the first line of the message of the
  error, cut to 200 characters (R12.1).

### ward-run.js

run(words, { cwd, env, err }):

1. No words: usage error, exit 1 (R7.8).
2. guard(words, cwd).
3. spawn(words[0], words.slice(1), { stdio: 'inherit', cwd, env }), no shell. env is
   the env the process got; the shim's GRAVEYARD_REAL_GIT is already in it.
4. Forward SIGINT, SIGTERM and SIGHUP to the child while it runs.
5. On close: code, or 128 plus the signal number (os.constants.signals) (R7.6).
6. On spawn error: ENOENT prints "command not found: <program>. Check the name and
   PATH." and returns 127. EACCES and ENOEXEC return 126 with "cannot run
   <program>: permission denied. Check the file mode." (R7.7).

The process waits for the guard before it spawns the command, so the snapshot is
always done first (R7.10). ward run prints nothing to stdout.

### ward-hook.js

1. Read stdin to the end, at most 1 MiB, with a 5 second read limit. Over the limit
   or no data: stop.
2. ward-payload.js: JSON.parse; the value must be an object. event =
   hook_event_name lower-cased must be "pretooluse". tool = tool_name lower-cased
   must be shell, execute_bash, bash or run_command. tool_input.command must be a
   string. cwd is the payload cwd when it is a non-empty string, else the process
   cwd. Anything else: stop (R8.2, R8.3, R8.11).
3. guard(command, cwd). Output goes to stderr only (R8.5).
4. The entry function is wrapped: whatever happens, it returns 0. ward-cli.js maps
   the hook action to this wrapper, not to the general error mapping (R8.6).

The hook reads and writes only the repo it guards and the temp directory (R8.10).

Install, the shim, list and delete, output and errors, changes to built code, the
scanner changes, the fixture, the test plan, the coverage table and the risks are in
design-2.md.
