# Design: ward, part 2

Continues design.md (pipelines, modules, reading git commands, the two git
runners, names and messages, guard). Numbers like R4.3 point at requirements.md and
requirements-2.md. The split keeps each file under the 500 line limit.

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
| snapshot made | stdout | "saved w:<id> (<n> files) as refs/graveyard/ward/<id>" then "Raise it with: graveyard revive w:<id>" then "Remove it with: git update-ref -d refs/graveyard/ward/<id>" | 0 |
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

## Changes from the first design

What the build changed. The code is the truth where this list and the text above differ.

- snapshot() returns an unreadable list on every result, not only on "made". git
  add skips a file it cannot write to the object store and the tree can then equal
  HEAD. Without the list the guard printed nothing and the command ran with the edit
  unsaved. The guard now prints "graveyard: could not read <n> files, not saved:
  <paths>." (the text of ward-format.js formatUnreadable) before it looks at "made".
- ward-guard.js exports guard() and timeoutOf(env). guard() takes { env, timeoutMs,
  warn, snapshot } and returns { saved }. There is no readOnly option.
- ward-run.js exports runCommand(words, { cwd, env, err, guard }). The usage line for
  no words and the 126 and 127 messages are printed there. An error before the spawn
  prints the warning of R12.1 and runs the command.
- ward-hook.js exports runHook({ stdin, cwd, env, err, guard, readMs }). ward-cli.js
  handles the hook action itself so that no error can give a code other than 0.
- ward-payload.js exports parsePayload(text) and returns { command, cwd } or null;
  cwd is null when the payload has none, and the caller uses its own.
- ward-install.js install({ dir, kiro, claude, env }) returns [{ path, result }] with
  result "installed", "updated" or "already installed". Wrong JSON shapes in
  settings.json throw InstallFailed (a WardError, exit 1). Without a target it throws
  a UsageError.
- Promise tags (R15.7): test/ward-promises.test.js requires a test title for a tag
  only when the module it guards exists. R10.8, R10.11 and R10.12 wait for
  src/ward-shim.js and R11.6 waits for src/ward-list.js. The other seven are required
  now. Building the module turns the check on, with no edit to the test.
- Test home rule (R15.1): the check applies to test files whose imports reach
  ward-exec.js, the module that starts git, not to every ward-* test file. Pure
  parser tests have no git to isolate.
- The fixture ward uses test/fixtures/run-snapshot.js as designed. Its ref name is
  YYYYMMDDTHHMMSS from GRAVEYARD_NOW.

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
