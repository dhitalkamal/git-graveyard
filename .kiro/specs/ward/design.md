# Design: ward

Covers requirements.md. Numbers like R4.3 point at a requirement criterion. The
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

## Install (ward-install.js)

target top: openWardRepo(cwd) through the read runner; the file paths are built
from top. A repo error becomes the message of R6.5, exit 1 (R9.12).

Kiro file, content of .kiro/hooks/graveyard-ward.json, same shape as the three
hooks of this repo:

    {
      "version": "v1",
      "hooks": [
        {
          "name": "graveyard-ward",
          "description": "Save the work tree before a destructive git command. Never blocks.",
          "trigger": "PreToolUse",
          "matcher": "shell",
          "action": { "type": "command", "command": "graveyard ward hook || true" },
          "timeout": 30
        }
      ]
    }

Claude entry merged into .claude/settings.json:

    { "matcher": "Bash", "hooks": [ { "type": "command", "command": "graveyard ward hook || true" } ] }

Rules:

- Read the file. Absent: start from {}. Not JSON, or not an object: throw
  "<path> is not valid JSON: <why>. Fix the file, then run install again." with
  nothing written, exit 1 (R9.7). hooks and hooks.PreToolUse that are not an object
  and an array are treated the same way.
- If any entry of PreToolUse holds a hook whose command contains "graveyard ward
  hook", it is installed: no change (R9.8).
- Else push the entry on hooks.PreToolUse, creating the parents. Keys and entries
  that were there keep their order.
- Serialize with two-space indent and a final newline, non-ASCII characters
  escaped as \uXXXX so the file is ASCII (R9.13). If the bytes equal the file,
  print "already installed" and write nothing (R9.4). The Kiro file is compared the
  same way; a different existing file prints "updated" (R9.5).
- Write to <name>.<pid>.tmp in the same folder, then rename (R9.9). mkdir -p for
  the folder (R9.6).
- Only these two paths are touched (R9.11). The user's home is never read.

Known effect: a Claude settings file that holds hand formatting is re-indented, and
a JSON file has no comments to lose. Key order and values stay.

## The shim (ward-shim.js)

The script, with <...> filled at install time. Every path goes through
shq(s) = "'" + s.replace(/'/g, "'\\''") + "'" (R10.13).

    #!/bin/sh
    # graveyard git shim v1. Remove it with: graveyard ward unshim
    GRAVEYARD_NODE=<shq(process.execPath)>
    GRAVEYARD_BIN=<shq(path of bin/graveyard.js)>
    self=$(CDPATH= cd -P -- "$(dirname -- "$0")" 2>/dev/null && pwd -P)
    real=
    oldifs=$IFS; IFS=:
    for d in $PATH; do
      [ -n "$d" ] || d=.
      [ -f "$d/git" ] && [ -x "$d/git" ] || continue
      phys=$(CDPATH= cd -P -- "$d" 2>/dev/null && pwd -P) || continue
      [ "$phys" = "$self" ] && continue
      { IFS= read -r l1; IFS= read -r l2; } < "$d/git" 2>/dev/null
      case $l2 in "# graveyard git shim"*) continue ;; esac
      real=$d/git; break
    done
    IFS=$oldifs
    [ -n "$real" ] || { echo "git not found on PATH. Install git and try again." >&2; exit 127; }
    [ "$GRAVEYARD_SHIM_ACTIVE" = 1 ] && exec "$real" "$@"
    sub=; skip=0
    for a in "$@"; do
      if [ "$skip" = 1 ]; then skip=0; continue; fi
      case $a in
        -C|-c|--git-dir|--work-tree|--namespace|--super-prefix|--config-env) skip=1 ;;
        -*) ;;
        *) sub=$a; break ;;
      esac
    done
    case $sub in
      <subcommands of R10.8, joined with |>)
        if [ -x "$GRAVEYARD_NODE" ] && [ -f "$GRAVEYARD_BIN" ]; then
          GRAVEYARD_REAL_GIT=$real; export GRAVEYARD_REAL_GIT
          exec "$GRAVEYARD_NODE" "$GRAVEYARD_BIN" ward run -- "$real" "$@"
        fi ;;
    esac
    exec "$real" "$@"

The marker test in the loop reads the first two lines of each candidate with the
shell builtin read and skips the file when the second line starts with "# graveyard
git shim". It starts no process. The loop runs on every call, and a call that is not
guarded starts only the one process, real git.

Decisions:

- The subcommand set is one exported constant, SHIM_SUBCOMMANDS, used to write the
  case line and by the property test (R10.8). Nothing else decides what the shim
  guards; the exact check is destructive.js in Node.
- exec replaces the shell, so stdin, stdout, stderr, signals and the exit code are
  git's own (R10.12). "$@" keeps every argument whole.
- The shim reads no variable of the ward family except GRAVEYARD_SHIM_ACTIVE, which
  only the ward's own git calls carry (R5.8, R10.11). It never sets that variable.
  A hook that runs git again goes through the shim, finds the real git by the walk
  and is guarded. The walk cannot return the shim: it skips the shim folder by
  physical path, so a symlinked folder or a second PATH entry for it is skipped, and
  it skips any git file with the marker, so a copy of the shim elsewhere on PATH is
  skipped.
- GRAVEYARD_REAL_GIT is set only on the line that starts ward run. It is the one
  environment change (R10.11, R10.12, R12.2).
- Windows has no sh. ward shim there prints "the git shim needs sh. Use ward
  install --kiro or --claude instead." and exits 1.

shim(dir): dir is --dir, else GRAVEYARD_HOME/bin when that variable is set, else
os.homedir()/.graveyard/bin. mkdir -p. If <dir>/git exists and does not hold the
marker in its first two lines, throw (R10.3). Write to <dir>/git.<pid>.tmp with mode
0755 and rename. Print the folder and the line: export PATH="<dir>:$PATH" with the
dir quoted for sh (R10.2). No shell startup file is edited.

unshim(dir): same dir rule. Missing: "no shim in <dir>", exit 0. Foreign: refuse,
exit 1. Marker: unlink the file (R10.4).

## List and delete (ward-list.js)

list: read-only. It reuses the scanner pieces that need no fsck: liveRefs (refs.js),
openBatch and readCommits (batch.js, scan.js helpers), wardGraves (wards.js) and
fillChanges (changes.js), so the line holds the headline, origin and file count the
scanner shows. Newest first by committer date. A ward ref whose commit is gone is
skipped with a warning, as in the scanner (R11.4). The line:

    [ward] w:20261121T071500  2026-11-21 07:15 UTC  git reset --hard HEAD~1  main  3 files

The command column is the guarded command, "snapshot: <reason>" or "snapshot". The
branch column is omitted when unknown. Time is the committer date in UTC. No time
left is printed; the ward has none (R6.9).

delete(id):

1. normalizeId (ward-name.js). null: refuse, exit 1 (R11.6).
2. rev-parse --verify --quiet refs/graveyard/ward/<name> gives the sha. A missing
   ref refuses.
3. update-ref -d refs/graveyard/ward/<name> <sha> through the write runner. The old
   value makes the delete fail when another process moved the ref.
4. Print "deleted w:<name> (<sha7>)" and "Undo: git update-ref
   refs/graveyard/ward/<name> <sha>" with the full sha (R11.7).

Objects stay for gc (R11.8).

## Output and errors

All text lives in ward-format.js. Plain ASCII, tags like [ward], no time left.

| Case | stdout or stderr | Text | Exit |
|---|---|---|---|
| snapshot made | stdout | "saved w:<id> (<n> files) as refs/graveyard/ward/<id>" then "Raise it with: graveyard revive w:<id>" then "Kept until you run graveyard ward delete <id>" | 0 |
| nothing to save | stdout | nothing to save: the work tree matches HEAD. No ward made. | 0 |
| already saved | stdout | already saved as w:<id>. No new ward made. | 0 |
| unreadable files | stderr | graveyard: could not read <n> files, not saved: <first three paths>. | 0 |
| list empty | stdout | no wards. Run graveyard ward snapshot to make one. | 0 |
| usage | stderr | usage line of the action, and what to run | 1 |
| NotARepo, GitMissing | stderr | as in the scanner | 1 |
| BareRepo | stderr | bare repository: <dir>. Run graveyard ward from a repo with a work tree. | 1 |
| WardRefused | stderr | cannot delete <id>: it is not a ward ref. Run graveyard ward list to see ids. | 1 |
| InstallFailed | stderr | <path> is not valid JSON: <why>. Fix the file, then run install again. | 1 |
| ShimForeign | stderr | <dir>/git exists and is not a graveyard shim. Remove it or choose another folder with --dir. | 1 |
| ward run, hook, shim | stderr | the warning of ward-guard; the command exit code (run), 0 (hook) | per R7, R8 |
| GitRefused, IndexGuard, NoFreeName, any other | stderr | the message | 2 |

The new classes extend one WardError (user errors, exit 1) in src/ward-errors.js;
GitRefused and IndexGuard are not WardErrors, so ward-cli.js gives them exit 2.
ward run and ward hook do not use this table for their exit codes.

Cleanup: ward-snapshot.js creates the temp directory with fs.mkdtemp under
os.tmpdir() (mode 0700) and removes it in a finally block, on success, failure and
abort (R5.2).

## Changes to built code

- src/gitw.js: checkIndex and IndexGuard move to src/index-guard.js and gitw.js
  imports them. Behavior and messages stay. The index guard tests in
  test/gitw.test.js keep passing; the cases are copied to test/index-guard.test.js
  for the new home. This is one commit.
- src/args.js: parseArgs accepts "ward" and returns { command: 'ward', ...parsed
  by ward-args.js }. COMMANDS gains ward.
- src/cli.js: one new branch, which imports ward-cli.js with import() so that scan
  code does not load for the hook and the shim path.
- src/wards.js and the fixture: see below.
- scripts/sandbox.js: no change in its checks. It already walks all kinds through
  scan; the ward it finds is now one made by real snapshot code (R15.4).

## Scanner changes (R14)

wards.js, parseWard(subject, body) returns { command, reason, branch }.

- Subject matches /^ward:[ \t]*(\S.*?)[ \t]*$/: command set, reason null.
- Subject matches /^ward snapshot(?::[ \t]*(\S.*?))?[ \t]*$/: command null, reason
  is the group or null.
- The kind of subject is decided by the text before the first colon, "ward" or
  "ward snapshot", so a reason that holds "ward: x" stays a reason (R14.5).
- branch is read from "on branch <name>" as today. "detached at <sha7>" gives null
  (R14.4).

wardGraves: headline is "Saved before <command>" for a command, "Ward snapshot:
<reason>" for a reason, "Ward snapshot" for neither. killer is the command, else
"ward snapshot". Nothing else changes, and a ward with an epoch name still lists
(R14.6).

Spec edits in the same branch: scanner/requirements.md R5.3 gains the reason
subject and the detached body; scanner/design.md "Ward snapshots" gains the same
two lines. test/spec-sync.test.js gains a check that both files name "ward
snapshot:" and "detached at".

## The disaster fixture (R15.3)

test/fixtures/disasters.js wardSnapshot(d, now) becomes:

1. Write wip-notes.txt with "half-written idea\n" in the work tree (untracked).
2. Run node test/fixtures/run-snapshot.js with the repo dir, the guarded command
   "git reset --hard HEAD~1", GRAVEYARD_NOW set to floor((now - 2 hours) / 1000)
   and an env made by the fixture's cleanEnv. The script imports snapshot() from
   src/ward-snapshot.js and prints { sha, id } as JSON. A child process is used
   because the fixture is synchronous and snapshot() is async.
3. Remove wip-notes.txt.
4. Return { sha, name: id, command, at: seconds * 1000 }, the same fields as now.

The ref is now refs/graveyard/ward/<YYYYMMDDTHHMMSS>, so tests that built the name
from epoch seconds use fx.ward.name and keep working. The snapshot holds the whole
work tree as the other disasters left it. If that adds files besides wip-notes.txt,
the tests that count the ward's files are updated in the same commit, and the task
names which. The old plumbing code in the fixture is deleted, not kept.

## Test plan

One test file per module. Property tests cover the pure parts; git integration uses
throwaway repos. Every test that runs ward code sets HOME to a temp folder through
ward-env.js and ends with assertHomeEmpty (R15.1, R15.2).

| File | Proves |
|---|---|
| test/git-options.test.js | prefix rules, override uniqueness, cluster scan; table completeness against git <sub> -h |
| test/git-call.test.js | global options skipped, -C chain, --git-dir, missing value; property: any global options in any order leave sub and args unchanged |
| test/destructive.test.js | every row of R1.1 to R1.22; "git checkout src/app.js" is maybe, "git checkout main" is maybe; property (fast-check): git status never yes; every spelling of reset --hard, --merge, --keep is yes with any globals, revision and path; rm -f spellings yes and the --cached variants no; checkout with a word and no "--" is never no |
| test/destructive-git.test.js | R1.2 against real git: for each destructive long option, the shortest prefix git accepts is yes; R1.23 in a temp repo: "src/app.js" resolves to yes, "main" to no, a word with a leading dash and a newline reach git as one argument |
| test/shell-split.test.js | R2.1 to R2.9; same simple commands as scripts/hooks/git-rules.js for a shared line set; redirects; wrappers; sh -c depth 3; cd handling; open quote |
| test/ward-name.test.js | name format from epoch seconds, UTC, suffixes unique and ordered, normalizeId cases of R11.6; property: names pass git check-ref-format |
| test/ward-message.test.js | subject and body forms; property: no newline in a subject, length at most 200 |
| test/wards.test.js | parseWard round trip with ward-message (R14.7), the four subjects, detached body |
| test/ward-payload.test.js | Kiro and Claude Code shapes give the same result; other events, tools, non-JSON, arrays |
| test/ward-write.test.js | allowlist and refusal (fake git proves nothing spawned), the zero id, ref pattern, hooksPath marker test with a reference-transaction hook and a control, index guard cases (also in test/index-guard.test.js), add exit 1 handling |
| test/ward-read.test.js | allowlist, GRAVEYARD_REAL_GIT used, GRAVEYARD_SHIM_ACTIVE set on the child only |
| test/ward-snapshot.test.js | tree equals work tree state; ignored files left out; deleted tracked file absent; unreadable file warns and the ward exists; staged vs disk version; unborn, detached, linked worktree, sha-256, no identity, paths with spaces, newline and leading dash; submodule gitlink; nothing to save; already saved; name collisions in the same second (GRAVEYARD_NOW); protected state and work tree digest before and after; a throw in the middle leaves no temp directory |
| test/ward-guard.test.js | timeout with the slow fake git, failure warnings, no throw, one ward per work tree for a line with two calls |
| test/ward-run.test.js | arguments, stdio, cwd and exit code unchanged; signal exit; 127 and 126; snapshot failure still runs the command; non-destructive runs no git (logging git proves it); snapshot before the command |
| test/ward-hook.test.js | both payload shapes, always exit 0, nothing on stdout, one stderr line, not a repo, missing cwd, 1 MiB limit, timeout |
| test/ward-install.test.js | both files, idempotence by bytes, merge keeps other keys and entries, invalid JSON, updated, tmp then rename, only two paths written, HOME stays empty |
| test/ward-shim.test.js | write, replace, refuse a foreign file, unshim cases, 0755, folder with spaces and quotes, PATH walk skips own folder, a symlinked folder and a copy; no loop under a timeout |
| test/ward-shim-run.test.js | property: arguments reach a fake real git unchanged; non-destructive calls start no node (fake node would record); destructive calls reach it; broken node path runs real git; pre-commit hook that runs git reset --hard makes a ward; rebase -x does too; GRAVEYARD_REAL_GIT is the only added variable (the fake real git prints its env and the test diffs it against the input) |
| test/ward-list.test.js | list lines, empty, read-only, skipped missing commit; delete refusals (the list of R11.6), delete result, undo line works |
| test/ward-promises.test.js | each tag of R15.7 has a test title that starts with it; no ward module imports node:http, node:https, node:net or node:dns (R13.6); the import graph from scan.js, show.js, ward-list.js and destructive.js never reaches ward-write.js, gitw.js or index-guard.js writes (R13.1) |
| test/ward-readonly.test.js | scan, show and ward list leave the repo unchanged with a ward present (R13.5) |
| test/disasters.test.js, scan.test.js | the fixture ward has the new name form, the command and the time |

Hook marker test (R5.5): the repo gets .git/hooks/reference-transaction, a shell
script that touches a marker file outside the repo. A snapshot runs. The marker
must not exist. As a control, plain git update-ref in the same repo makes the
marker, so the test cannot pass because the hook was unable to run (the same
control as in the revive design).

Promise tags: [R5.1], [R5.5], [R7.5], [R7.9], [R8.6], [R10.8], [R10.11], [R10.12],
[R11.6], [R12.1], [R13.3]. R7.5 and R10.12 share the argument and exit code
properties.

Timing in tests: GRAVEYARD_WARD_TIMEOUT_MS is set small with a slow fake git. No
test sleeps for the real 20 seconds.

## Requirement coverage

| Requirement | Where in this design |
|---|---|
| R1 | Reading git commands: option tables, global options, classify; Guard (R1.23) |
| R2 | Reading git commands: shell lines; ward-judge |
| R3 | Snapshot path; write runner (identity, dates) |
| R4 | Names and messages |
| R5 | Snapshot path; the two git runners; Test plan (hook marker) |
| R6 | Snapshot path; Output and errors |
| R7 | ward-run.js |
| R8 | ward-hook.js |
| R9 | Install |
| R10 | The shim |
| R11 | List and delete |
| R12 | ward-guard.js; ward-run.js; ward-hook.js; Test plan |
| R13 | The two git runners; Modules; Test plan (ward-promises, ward-readonly) |
| R14 | Scanner changes |
| R15 | Test plan; The disaster fixture; test helpers |

## Risks

- The snapshot reads every tracked file once (Pipelines, Cost). A repo with a very
  large work tree or untracked build output that is not ignored can hit the 20
  second limit. The result is a warning and no ward; the command still runs.
- Claude Code may not show stderr of a hook that exits 0. The ward is made either
  way. The README says to run graveyard ward list to see wards.
- A sparse checkout shows the paths outside the cone as deleted in the snapshot.
  The ward holds less than the repo. It cannot lose work, because those files are
  not on disk.
- Clean and smudge filters of the user's config (LFS and others) run during add, as
  they do for git add.
- The shim cannot fall back when node itself fails to start after the exec. The
  fallback of R10.10 covers only a missing node or bin path.
- git checkout <word> is judged with one extra rev-parse. A branch that exists only
  as a remote branch name is read as a path, so one snapshot may be made that was
  not needed (R1.23).
