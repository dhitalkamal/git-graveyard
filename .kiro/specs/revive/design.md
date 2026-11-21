# Design: revive

Covers requirements.md. Numbers like R4.3 point at a requirement criterion. The
scanner spec is in ../scanner/. This design changes it in one place (R11), listed
under "Scanner changes".

## Pipeline

revive(dir, id, { scan, baseEnv, warn }) runs these steps in order:

1. Preflight: one rev-parse call. A bare repo, or a git dir with no work tree,
   stops here (R8.5). A missing repo or git stops here too (R8.6, R8.7).
2. Open the repo: paths and object format (repo.js).
3. Scan with remotes on, ghosts on, and raised graves kept (R7.1). The scan returns
   raised graves always; hiding them is a filter step (see "Scanner changes").
4. Resolve the id with resolveGrave (ids.js). No match or several matches stop here
   (R7.2, R7.3).
5. Plan: a pure function turns the grave into a plan (revive-plan.js).
6. Check that the objects the plan needs still exist (R1.5).
7. Find the target commit. For lost commits, deleted branch and ward it is the grave's
   own commit. For stash and ghost, build a recovery commit in a temp directory
   (recovery.js), then delete the temp directory.
8. Create the branch with update-ref and an all-zero old value, trying -2, -3 and so
   on (branch-write.js).
9. Return { branch, id, kind, target, skipped, path, commitCount, base, unborn,
   unsigned, grave, plan }. cli.js prints it with revive-format.js, and next is
   worked out there from these fields.

Steps 1 to 6 write nothing. Only steps 7 and 8 write: new commit and tree objects,
then one ref.

## Modules

One job each. Pure modules take data and return data; they never run git.

| File | Job | Pure |
|---|---|---|
| src/gitw.js | the write runner: allowlist, hooks off, signing off, index guard, identity env | no |
| src/revive-plan.js | grave -> plan: type (ref, stash, ghost), target sha, parents, message, branch base | yes |
| src/branch-name.js | base name graveyard/<kind>-<sha7>, suffix candidates, ghost path rules | yes |
| src/recovery.js | build the stash commit and the ghost commit with a temporary index | no |
| src/branch-write.js | create one new branch, find a free name, tell "taken" from "blocked" | no |
| src/revive.js | the pipeline above, errors, temp directory life cycle | no |
| src/revive-format.js | text and --json output, next commands | yes |
| src/raised.js | read trailers and tips of refs/heads/graveyard/*, mark raised graves | marking yes |
| src/args.js | add the revive command and the --all option (changed) | yes |
| src/filters.js | hide raised graves unless --all (changed) | yes |
| src/format.js | "raised on <branch>" in place of time left (changed) | yes |
| src/scan.js | call raised.js once (changed) | no |
| src/cli.js | run revive, map errors to exit codes (changed) | no |

bin/graveyard.js stays as it is.

Test helpers, shared, in test/fixtures/:

| File | Job |
|---|---|
| repo-states.js | builders for an unborn repo, a detached repo, a bare repo, a repo with a linked worktree, a repo with no identity |
| protected-state.js | snapshot of HEAD, index bytes, status and refs, and compare(before, after) |

## The write runner

gitw.js is the only file that may start a git command that writes. scan.js, show.js
and everything they import must not reach it. A test walks the import graph from
src/scan.js and src/show.js and fails when gitw.js is in it (R9.1, R9.4).

openWriter({ repo, tempDir, baseEnv }) returns run(args, { input, indexFile }).
The tempDir is created by revive.js and passed in, so the runner knows which
directory is allowed.

Every call:

- Prefix: -c core.hooksPath=/dev/null -c commit.gpgsign=false -c tag.gpgsign=false,
  then the fixed -c flags of git.js (R5.6, R5.7). Hooks are off because update-ref
  runs reference-transaction (R5.6).
- Env: the fixed env of git.js. GIT_INDEX_FILE from the caller's environment is
  removed first, so a hook-style parent process cannot point us at its index.
- No shell, execFile with an argument array. A path goes on stdin as a NUL-separated
  record, or after "--" with GIT_LITERAL_PATHSPECS=1 set. It goes nowhere else on
  the command line (R8.10).
- Identity: run once at the start, git var GIT_AUTHOR_IDENT and
  git var GIT_COMMITTER_IDENT. If either fails, set GIT_AUTHOR_NAME,
  GIT_AUTHOR_EMAIL, GIT_COMMITTER_NAME and GIT_COMMITTER_EMAIL to Graveyard and
  graveyard@localhost for commit-tree only (R8.8). Config is never written.

Allowlist, exactly these (R9.2):

| Command | Used for | Index rule |
|---|---|---|
| read-tree <commit-ish> | load a tree into the temporary index | needs guarded GIT_INDEX_FILE |
| update-index -z --index-info | add entries from stdin | needs guarded GIT_INDEX_FILE |
| write-tree | write the tree objects of the temporary index | needs guarded GIT_INDEX_FILE |
| commit-tree <tree> [-p <parent>] | write the recovery commit, message on stdin | GIT_INDEX_FILE removed |
| update-ref -m "graveyard: revive <id>" refs/heads/<name> <new> <zero> | create the branch; the message becomes its first reflog line | GIT_INDEX_FILE removed |

hash-object -w and mktree are allowed by R9.2 but nothing here needs them: the blobs
already exist and write-tree writes the trees. They stay off the list until a task
needs them. Any other first argument, and read-tree, update-index or write-tree
used with other flags than the ones above, throws GitRefused before spawn (R5.3).
update-ref is refused unless its arguments are exactly -m, a message that starts
with "graveyard: revive ", a ref that starts with refs/heads/graveyard/, a new id,
and the all-zero id of the repo's object format, in that order. The message is one
argument, so the id in it needs no quoting. The reflog line exists when
core.logAllRefUpdates is on, which is the default in a repo with a work tree.

Index guard (R9.3). For read-tree, update-index and write-tree the runner requires
GIT_INDEX_FILE and checks, before spawn:

1. It is set and absolute.
2. realpath(dirname(file)) equals realpath(tempDir), so "..", relative paths and a
   symlinked directory are refused.
3. basename has no separator.
4. If the file exists, lstat says regular file, so a symlink in the temp directory is
   refused.

On a failed check it throws IndexGuard with the path and does not start git.

Reads (cat-file -e, ls-tree, rev-parse, config --get, var) go through git.js, or
for var through a one-line allowance in gitw.js, never through update-ref paths.
git.js ALLOWED gains no write command.

## How each kind is raised

### lost commits, deleted branch, ward

Plan: type ref, target grave.commits[0].sha for lost commits and deleted branch,
grave.key for a ward. For a deleted branch the newest commit is the old tip, which
is also grave.key. No commit is built (R1.4). After update-ref, the branch makes the
commits reachable, so the next scan no longer reports lost commits and deleted
branches (R11.7). A ward keeps its ref and is marked raised by tip match (R11.4).

### dropped stash

Plan: type stash, base = parent 1 of the stash commit, source = the stash commit,
untracked = parent 3 or null. Steps, with GIT_INDEX_FILE = <tempDir>/index:

1. read-tree <stash commit>. The index now holds the stash tree (R2.2).
2. If parent 3 exists: ls-tree -r -z <parent 3> (read) gives the untracked entries.
   ls-tree -r -z --name-only <stash commit> gives the tracked paths. Keep an
   untracked entry only when its path is not a tracked path and has no file/dir
   conflict with one: no tracked path is a prefix directory of it, and it is not a
   prefix directory of a tracked path (R2.4). Skipped entries are counted and
   printed as "skipped N untracked paths that clash with tracked ones". Git cannot
   record both, and update-index --index-info would silently replace the tracked
   one.
3. update-index -z --index-info with the kept entries on stdin, each as
   "<mode> SP <sha> TAB <path> NUL" (R2.3, R8.10).
4. write-tree gives the tree.
5. commit-tree <tree> -p <parent 1>, message on stdin (R2.1, R2.5, R2.6).

Message:

```
graveyard: revive stash <sha7>, <headline>

Revived from stash commit <full sha>.

Graveyard-Revived: <full stash sha>
```

The first parent is read from the stash commit through the batch reader of the scan,
or one cat-file -p call, never from the grave's display fields. If the first parent
was pruned, 1.5 applies: nothing is created.

Result: git diff <parent 1> <recovery> shows the tracked changes and the untracked
files and nothing else (R2.8), because the tree is the stash tree plus added files.

### ghost file

Plan: type ghost, blob = grave.key, path = recoveredPath(grave).

recoveredPath (branch-name.js, pure, R3.2, R3.3):
- With a guess: recovered/<sha7>/<guess.path>.
- Without, or when the guess path is empty, absolute, has a "." or ".." or ".git"
  component, or has a NUL: recovered/<sha7>/blob.txt. The guard is defensive; guesses
  come from HEAD paths and pass it.

Steps, with GIT_INDEX_FILE = <tempDir>/index:

1. Find HEAD: rev-parse --verify -q HEAD. Empty means unborn (R8.3).
2. Path clash check on HEAD with GIT_LITERAL_PATHSPECS=1:
   ls-tree -z HEAD -- <prefix> for each prefix of the path. Rules:
   - a prefix shorter than the full path that is a blob: fail (a file sits where a
     directory must go);
   - the full path is a tree: fail;
   - the full path is a blob with another id: fail (R3.6);
   - the full path is a blob with the same id: fine, the tree equals HEAD's.
   Failure throws PathClash, exit 1, nothing created. This is needed because
   update-index --index-info replaces conflicting entries without a word.
3. With HEAD: read-tree HEAD. Without HEAD: nothing; the index starts empty.
4. update-index -z --index-info with one entry: 100644 <blob> TAB <path> NUL (R3.1).
5. write-tree, then commit-tree <tree> with -p HEAD, or no -p when unborn (R8.3).
   Message as for stashes, subject "graveyard: revive ghost file <sha7>,
   <headline>", trailer with the blob sha (R3.7).

The branch points at the recovery commit. The work tree is not written (R3.9), and
neither is the real index (R3.4). Detached HEAD works the same (R8.1): HEAD is a sha.
In a linked worktree HEAD is that worktree's HEAD, which is what R8.4 asks.

## Branch creation

branch-write.js createBranch(repo, w, base, target):

1. name = base (graveyard/<kind>-<sha7>), then base-2, base-3, up to base-1000
   (R4.1, R4.2).
2. Run update-ref -m "graveyard: revive <id>" refs/heads/<name> <target> <zero>.
   Exit 0: done (R4.3).
3. On failure, read refs/heads/<name> with rev-parse --verify -q. If it exists, the
   name was taken, possibly a moment ago: try the next suffix (R4.4).
4. If it does not exist, the failure is something else, usually a directory/file
   clash such as an existing branch called "graveyard". Find the blocking ref by
   testing each prefix of the name with rev-parse --verify -q. Throw BranchBlocked
   naming it (R4.5). The same path covers a lock file left by another process;
   the message then names the name that failed.
5. After 1000 tries throw NoFreeName.

The zero id has the length of the object format: 40 zeros for sha1, 64 for sha256
(R8.9). repo.format decides; no length is hard coded elsewhere.

## Output

revive-format.js, plain ASCII, one tag:

```
[raised] c:1a2b3c4 lost-commits on branch graveyard/lost-commits-1a2b3c4
target: 1a2b3c4

next:
  git switch graveyard/lost-commits-1a2b3c4
  git diff HEAD...graveyard/lost-commits-1a2b3c4
  git cherry-pick 1a2b3c4
```

Rules:
- The cherry-pick target is the target sha7, the recovery commit for stash and ghost
  (R6.2).
- With more than one commit, one more line: git cherry-pick <base7>..<newest7>, where
  base is the first parent of the oldest commit (R6.3). A root commit has no base, so
  that line is left out.
- A ghost adds "recovered file: <path>" (R6.4). The path is printed as text, not as
  a command, so odd names stay safe.
- Unborn HEAD: no git diff and no cherry-pick line; git log <branch> instead.
- When commit.gpgsign was true: one line, "recovery commit is unsigned." (R5.8).
- No time left, no state (R6.5).
- --json prints one object: { branch, id, kind, target, next } where next is the
  array of command strings, and nothing else on stdout (R6.7).
- Warnings from the scan go to stderr (R7.7).

## Errors and exit codes

| Error | When | Message | Exit |
|---|---|---|---|
| UsageError | no id, two ids, unknown option | usage: graveyard revive <id> [--json]. Run graveyard scan to list ids. Unknown option: "unknown option <x>. Valid: --json" | 1 |
| UsageError | no match | no grave matches <id>. Run graveyard scan to list graves. | 1 |
| UsageError | several matches | <id> matches <n> graves: then one line each: id, kind, headline. Then "Use more characters." | 1 |
| BareRepo | bare or no work tree | bare repository: <dir>. Run graveyard revive from a repo with a work tree. | 1 |
| NotARepo, GitMissing | as in the scanner | as in the scanner | 1 |
| Pruned | an object the plan needs is gone | cannot revive <id>: object <sha7> was pruned by git. Nothing was created. | 1 |
| PathClash | ghost path taken in HEAD | cannot revive <id>: <path> already exists in HEAD. Nothing was created. Run graveyard show <id> to read the blob instead. | 1 |
| BranchBlocked | ref in the way | cannot create branch <name>: ref <blocking> is in the way. Rename or delete that ref, then run revive again. | 1 |
| NoFreeName | 1000 names taken | no free branch name for <base>. Delete old graveyard/ branches, then run revive again. | 1 |
| IndexGuard, GitRefused | a bug | the message of the error | 2 |
| any other | | the message | 2 |

The new classes extend one ReviveError so cli.js maps them in one line. Exit 2 is for
internal errors only, as in the style rules.

Cleanup: revive.js creates the temp directory with fs.mkdtemp under os.tmpdir() and
removes it in a finally block, on success and on failure (R5.2). Objects written
before a failure stay (R5.9).

## Scanner changes (R11)

This is the one change to ../scanner/. When revive is built, update these in the same
branch:

| Scanner file | Change |
|---|---|
| requirements.md R6.1 | the grave record gains raisedOn |
| requirements.md R8 | new criterion for --all; "raised" state in --json |
| design.md data model | raisedOn: string or null; state may print as "raised" |
| design.md git commands | add the for-each-ref line below |
| design.md pipeline | step 10 also marks raised graves |

New read command, allowed in the scanner:

```
git for-each-ref --format=%(refname)%1f%(objectname)%1f%(trailers:key=Graveyard-Revived,valueonly,unfold)%1e refs/heads/graveyard/
```

raised.js parses it. Rules:

- Only refs under refs/heads/graveyard/ count (R11.9). The trailer atom reads the tip
  commit's last paragraph only, which matches R11.1 and R11.10.
- markRaised(graves, tips) is pure. A grave is raised when its key equals a trailer
  value, or, for kind ward-snapshot, when it equals a tip's objectname (R11.2,
  R11.4). raisedOn is the first matching branch name in refname order, with the
  refs/heads/ prefix removed. Other graves get raisedOn null (R11.6).
- scan() always returns raised graves, marked. It does not hide them.
- filters.js: filterGraves gains { all }. Without all, raised graves are dropped. A
  raised grave never passes --dying, and --sort dying puts it with "never" (it is
  safe). show and revive call scan directly, so they see raised graves (R11.3,
  R7.1).
- format.js: where time left and state print, a raised grave prints
  "raised on <branch>". toJson gives state "raised" and keeps timeLeft as scanned.
- args.js: --all joins the scan flags. show and revive do not take it.

Cost: one for-each-ref call per scan, limited to one namespace. The speed test of the
scanner (R11.2 there, 5000 reflog entries) must still pass.

Known limit, from R11.10: commit on top of a revived branch and the grave returns to
the list. The trailer lives only on the first commit.

## Test plan

One test file per module. Fixtures come from the disaster fixture and the new
builders. Property-based tests cover the pure parts.

| File | Proves |
|---|---|
| test/gitw.test.js | allowlist, refusal of others, hooksPath marker test, signing off, index guard cases, zero id length, update-ref refuses non-zero old value |
| test/branch-name.test.js | property: names are valid per git check-ref-format, suffix list is unique and ordered; recoveredPath rules, including odd names |
| test/revive-plan.test.js | each kind gives the right plan; property: target is always an object named by the grave |
| test/recovery.test.js | stash tree equals stash tree plus untracked; clash skipped; ghost tree equals HEAD plus one file; PathClash cases; unborn root commit; real index bytes unchanged |
| test/branch-write.test.js | free name, taken name, race (ref created between tries), blocked by "graveyard", never overwrites |
| test/revive.test.js | every kind end to end on the fixture; protected state before and after; detached, unborn, linked worktree, bare, no identity, gpgsign on, sha-256; ambiguous and unknown ids; remote grave id; twice-revive |
| test/revive-format.test.js | next commands per kind, unborn variant, json shape, no time left |
| test/raised.test.js | parse round trip; marking; ward tip rule; trailer outside the namespace ignored; property: raised never changes other fields |
| test/scan-raised.test.js | revived stash hidden by default, shown by --all, resolvable, back after branch delete |
| test/args.test.js, test/cli.test.js | revive usage cases, --all, exit codes |
| test/read-only.test.js | scan and show stay read-only after revive exists; import graph never reaches gitw.js |

Protected-state helper: before each revive it runs git status with
GIT_OPTIONAL_LOCKS=0 once, because a plain status can rewrite the index and change
its bytes. It then records symbolic HEAD, HEAD sha, the sha256 of the index file,
status --porcelain, and for-each-ref output. After revive it records the same and
compares, allowing exactly one new ref (R5.1).

Hook marker test (R5.6): the repo gets .git/hooks/reference-transaction, a shell
script that touches a marker file outside the repo. Revive runs for each of the five
kinds. The marker must not exist. As a control, the same hook is run once by plain
git update-ref in the test and the marker must then exist, so the test cannot pass
because the hook was never able to run.

No-identity test: HOME and XDG_CONFIG_HOME point to an empty temp directory,
GIT_CONFIG_GLOBAL and GIT_CONFIG_SYSTEM to the null device, user.useConfigOnly set
true in the repo, so git var fails.

## Requirement coverage

| Requirement | Where in this design |
|---|---|
| R1 | How each kind is raised, lost commits; Errors (Pruned) |
| R2 | dropped stash |
| R3 | ghost file |
| R4 | Branch creation |
| R5 | The write runner; Pipeline step 7; Test plan, protected state |
| R6 | Output |
| R7 | Pipeline steps 3 and 4; Errors |
| R8 | Pipeline step 1; ghost file (unborn, detached, linked); write runner (identity); Branch creation (zero id) |
| R9 | The write runner |
| R10 | Test plan; test helpers |
| R11 | Scanner changes; Test plan |

## Changes from the first design

What the build changed, with the task that did it.

- The trailer for-each-ref line has no separator option. git 2.54 printed "%1d" as
  literal text, so values come one per line and raised.js splits on newlines (8.1).
- gitw.js checks the exact forms of update-index (-z --index-info), read-tree (one
  commit-ish, no flag) and write-tree (no argument), not only the command name. This
  was added after task 1.6 as its own commit. update-ref also checks the old id
  length against the object format.
- git commit-tree never reads commit.gpgsign, so the -c commit.gpgsign=false flag is a
  second guard, not the one that stops signing. revive.js reads the setting itself
  to set unsigned (6.16, 6.17). The test proves it with a gpg.program marker and by
  adding -S on purpose.
- createBranch takes an optional exists(ref) function. Tests use it to reach the
  1000-name limit without making 1000 refs (4.5).
- revive.js checks that the objects a plan names exist before it creates anything
  (Pruned, 6.8). It returns commitCount and base (first parent of the oldest commit)
  for the cherry-pick range, and unborn for the unborn variant (7.7a).
- Error classes: ReviveError and its subclasses are in src/revive-errors.js.
  GitRefused and IndexGuard are in src/gitw.js and are not ReviveErrors, so the cli
  gives them exit 2. UsageError for ids comes from args.js.
- Scan crashed on an unborn HEAD because git worktree list prints an all-zero HEAD
  for it. refs.js now skips it (6.18a). Git cannot read the HEAD reflog while HEAD is
  unborn, so a deleted branch is then listed as lost commits. Revive works the same
  either way. This is a known limit (6.19).
- A second revive of a lost commits, deleted branch or ghost grave fails with "no
  grave matches", because the first one made the work reachable (R4.6, 9.1).
- Lost commits, deleted branch and ghost graves leave scan by reachability and are
  not listed even with --all. Only a stash or ward stays in the result as raised,
  by trailer or tip (8.7, 8.8, 8.9).
- Test layout: revive.test.js, revive-safety.test.js and revive-states.test.js share
  test/fixtures/revive-helpers.js, because one file would pass 300 lines. Task
  titles that name test/revive.test.js live in one of the three. logging-git.js is a
  git shim that logs each call and runs the real git (6.13).
- revive-format.js also holds toJson and formatReviveJson (7.6). cli.js has a
  runRevive function and prints with --json.
