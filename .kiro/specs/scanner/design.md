# Design: scanner

Covers requirements.md. Numbers like R1.6 point at a requirement criterion.

## Pipeline

scan(dir, { now = Date.now(), ghosts = true, remotes = false }) runs these steps in
order:

1. Open the repo: paths, object format, gc settings (repo.js, gc-time.js).
2. Collect live refs: refs/, peeled tags, HEAD, worktree HEADs (refs.js).
3. Read every reflog entry (reflog.js).
4. List unreachable objects with one fsck run (fsck.js).
5. Start one cat-file --batch-check and one cat-file --batch process (batch.js).
   Drop reflog commits whose objects are gone (reach.js). Read every unreachable
   commit. Only when ghosts is on, read the unreachable trees and the blobs the
   seance needs (R4.9).
6. Compute the lost set L: commits reachable from reflog commits but not from live
   refs, with parents (reach.js). Then keep only what the reflog commits of refs
   other than refs/stash reach, and split local from remote-only (lost.js).
7. Build graves, in this priority, so a commit lands in one grave only:
   deleted branches (branches.js), lost commits from reflogs (lost.js), dropped
   stashes (stash.js), dangling commits with no reflog (lost.js), ghost files
   (ghosts.js, seance.js), ward snapshots (wards.js).
8. Count files and lines per grave (changes.js).
9. Work out time left and state from now (gc-time.js, object-time.js,
   time-left.js).
10. Fill the record defaults, mark raised graves (raised.js, one for-each-ref call
    over refs/heads/graveyard/), sort newest first and assign ids (ids.js).

show(dir, id) runs scan, resolves the id, then builds the full diff for that one
grave (show.js, diffs.js). Diffs are never built during a scan (R6.8).

## Modules

One job each. Pure modules take data and return data; they never run git.

| File | Job | Pure |
|---|---|---|
| src/git.js | run git with execFile and an argument array, fixed env, typed errors | no |
| src/batch.js | one long-lived cat-file process, request in, object out; readCounts() counts objects read by type so tests can prove what was read | no |
| src/repo.js | find the repo, git dir, common dir, objects dir, object format | no |
| src/reach.js | which reflog shas still exist, and the lost set from one rev-list call | parser yes |
| src/refs.js | live refs: for-each-ref, HEAD, worktree HEADs | no |
| src/reflog.js | read and parse git log -g --all | parser yes |
| src/fsck.js | read and parse fsck --unreachable | parser yes |
| src/objects.js | parse raw commit and tree objects | yes |
| src/lost.js | lost set, chain grouping, killer, dangling chains | grouping yes |
| src/branches.js | deleted branch detection from HEAD reflog entries | yes |
| src/stash.js | stash recognition and stash graves | recognition yes |
| src/seance.js | line sets, Jaccard, best match via an inverted index | yes |
| src/ghosts.js | pick ghost blobs (pickNewest), apply limits, parse ls-tree (parseLsTree), call the seance | pickNewest and parseLsTree yes |
| src/wards.js | ward refs and ward message parsing | parser yes |
| src/gc-time.js | parse gc expiry values, time left, state | yes |
| src/object-time.js | clock start for an object: loose mtime, cruft mtime, pack mtime | no |
| src/pack-index.js | find a sha in a .idx v2 file and return its position | yes |
| src/pack-mtimes.js | read the mtime at a position from a pack-*.mtimes file | yes |
| src/changes.js | parse --raw --numstat, files and totals per grave | parser yes |
| src/diffs.js | full patch of one grave, ghost header rewrite, blob as new file | rewrite yes |
| src/time-left.js | read the two gc settings, set timeLeft and state on every grave | no |
| src/ids.js | assign unique ids, resolve an id or sha prefix | yes |
| src/scan.js | run the pipeline, nothing else | no |
| src/filters.js | --big, --dying, --sort | yes |
| src/format.js | text output for scan and show headers, --json records | yes |
| src/args.js | parse arguments into a command and options; UsageError | yes |
| src/show.js | resolve an id, build the show text | no |
| src/cli.js | run a command, map errors to exit codes | no |

bin/graveyard.js only calls cli.run(process.argv.slice(2)) and exits with its code.

## Grave data model

```js
{
  id: 'c:1a2b3c4',          // c: lost or deleted branch, s: stash, g: ghost, w: ward
  key: '<full sha>',        // tip, stash commit, blob; ward: commit sha
  kind: 'lost-commits' | 'deleted-branch' | 'dropped-stash' | 'ghost-file'
      | 'ward-snapshot',
  headline: 'Add payment retries',
  origin: 'main' | null,
  killer: 'reset: moving to HEAD~3',
  diedAt: 1790000000000 | null,      // ms since epoch
  diedAtLabel: 'last seen' | null,   // deleted branches only (R2.8)
  seenAt: { label: 'stashed at' | 'staged at' | 'committed at', at: ms } | null,
  commits: [{ sha, subject, author, date }],              // newest first
  files: [{ path, status: 'added' | 'modified' | 'deleted' | 'untracked',
            added, removed, binary }],
  totals: { files, added, removed },
  timeLeft: { ms: number | null,     // null means never
              clock: 'reflog' | 'object' | 'cruft' | 'pack' | 'never',
              rough: boolean, estimate: true },
  state: 'fresh' | 'fading' | 'dying',   // --json prints 'raised' when raisedOn is set
  raisedOn: string | null,           // graveyard/<kind>-<sha7> branch made by revive
  guess: { path, score } | null,     // ghosts only, score is a whole percent
  source: { pairs: [[from, to, label]] }  // what to diff; internal, not in --json
}
```

scan() fills diedAtLabel, seenAt, guess and raisedOn with null when a kind does not set them,
so every record has every field. A ward sets its own id (w:<last ref segment>); ids.js
keeps it and assigns the others.

source.pairs by kind:
- lost commits, deleted branch, dangling: one pair [base, tip, 'tracked']. base is
  the first parent of the oldest commit in the chain, null for a root commit. A
  dangling commit made with commit-tree can have a tree unlike its parent, so its
  diff shows the missing files as deleted.
- stash: [parent1, stash, 'tracked'] and, with a third parent, [null, parent3,
  'untracked']. null means the empty tree.
- ghost: one pair [headBlob, blob, label]. headBlob is the blob of the guessed
  file in HEAD, or null with no guess. label is the guessed path, or 'unknown'.
  The two ends are blobs, not trees.
- ward: [firstParent, wardCommit, 'tracked'], null parent for a root commit.

files are sorted by path. A file from the untracked pair has status 'untracked'.
A ghost has one file: the guessed path, or "(unknown file)", with status
'modified' (a guess) or 'added'.

--json prints the records without source, with times as ISO 8601 strings.

## Git commands

Every call goes through git.js with cwd set to the repo and this env: LC_ALL=C,
GIT_OPTIONAL_LOCKS=0 (R10.2), GIT_TERMINAL_PROMPT=0, GIT_PAGER=cat,
GIT_NO_REPLACE_OBJECTS=1 (replace refs would hide the real objects). Before the
subcommand it passes -c color.ui=never -c diff.noprefix=false
-c diff.relative=false, so the user's config cannot change output we parse.
Output is parsed with -z or %x1f and %x1e separators, never with spaces.

| Command | Why |
|---|---|
| git rev-parse --git-dir --git-common-dir --show-toplevel --show-object-format | find the repo and its paths; exit 128 means not a repo (R8.11) |
| git rev-parse --git-path objects | objects dir, right for linked worktrees too |
| git for-each-ref --format=%(objectname)%1f%(*objectname)%1f%(refname)%1e | live refs, tags peeled; ward refs are picked from the same output (R5.1) |
| git for-each-ref --format=%(refname)%1f%(objectname)%1f%(trailers:key=Graveyard-Revived,valueonly,unfold)%1e refs/heads/graveyard/ | tips and Graveyard-Revived trailers of revived branches (raised.js, revive R11). Values print one per line; no separator option is needed |
| git rev-parse --verify -q HEAD | HEAD; empty on an unborn branch |
| git worktree list --porcelain | HEAD of every linked worktree (R1.11) |
| git log -g --all --date=unix --no-show-signature --format=%H%x1f%gD%x1f%gs%x1e | every reflog entry: new sha, ref with entry time, subject (R1.1) |
| git cat-file --batch-check=%(objectname) %(objecttype) %(objectsize) | which reflog commits still exist; blob sizes for the 512 KB limit |
| git cat-file --batch | raw commits, trees and blobs, many per process (R11.1) |
| git rev-list --stdin --parents | stdin: one candidate sha per line, then one ^<sha> line per live ref sha (no --not word); prints L with parents in one call |
| git fsck --unreachable --no-reflogs --connectivity-only --no-progress | unreachable commits, trees and blobs (R3.1, R4.1, R1.12) |
| git config --get gc.reflogExpireUnreachable | reflog clock length (R7.1) |
| git config --get gc.pruneExpire | object clock length (R7.2) |
| git ls-tree -r -z --long HEAD | text files in HEAD and their sizes for the seance (R4.4) |
| git hash-object -t tree --stdin | empty tree id for root commits and untracked parents; no -w, writes nothing |
| git diff-tree -r -z --raw --numstat --no-renames <from> <to> | files and line counts per grave (R6.6) |
| git diff --numstat <blob> <blob> | line counts for a ghost against its guessed file |
| git diff-tree -r -p --no-color --no-ext-diff --no-textconv --no-renames <from> <to> | full diff for show (R9.1) |
| git diff -p --no-color --no-ext-diff --no-textconv <blob> <blob> | full ghost diff; headers rewritten to the guessed path (R9.3) |

Never run: gc, prune, repack, reflog expire, update-ref, stash, checkout, reset,
status, fetch or any network command. A test lists the subcommands git.js was
called with and fails on any not in this table.

Reflog facts the parser relies on, checked against git 2.54:
- git log -g --all merges all reflogs by date. Entries are grouped by ref and keep
  their output order inside a ref, which is newest first.
- %gD with --date=unix reads refs/heads/main@{1700002000}: the full ref name and
  the entry time in seconds. The entry time, not the commit date, is died-at (R1.6).
- An entry's old value is the new value of the next older entry of the same ref.
- fsck --unreachable --no-reflogs --connectivity-only lists unreachable blobs,
  both loose and in a cruft pack.
- git gc puts unreachable objects in a cruft pack with a pack-*.mtimes file. The
  pack file's own mtime is the last gc time, not the objects' age.

## How each kind is found

Lost commits from reflogs (R1). Candidates are the reflog shas that still exist,
including those of refs/stash. rev-list gives the commits reachable from the
candidates but not from live refs, with parents. The refs/stash reflog is read so
that older stashes that git stash list still shows, and their index and untracked
parents, are inside this set and stay out of the dangling path; but those entries
never seed L. L is only what the reflog commits of the other refs reach. Without
this rule the older of two listed stashes became a lost commits grave (task 6.3).

Tips are commits in L with no child in L. Each tip,
newest killer first, claims the commits of L it reaches that no earlier grave took.
For a tip, take the newest entry of each reflog that names it; the entry just
newer in the same reflog is the killer. Prefer a refs/heads/<name> reflog, which
gives origin (R1.7); else HEAD, with origin from the nearest older checkout entry
(R1.8). died-at is the killer entry time.

Remote-tracking reflogs (R1.15 to R1.17). rev-list runs once on all reflog
commits, refs/remotes/* ones included. lost.js then walks parents inside L from
the commits named by local reflogs (every reflog that is not refs/remotes/*);
what that walk reaches is local. The rest of L is remote-only. Remote-only chains
become graves only with remotes on, with origin "<remote>/<branch>" from the ref
name and the killer from the newer entry of that remote reflog. Either way they
stay in L, so the dangling path below never sees them.

Deleted branches (R2). Scan HEAD entries for "checkout: moving from <name> to".
Skip names that are a full sha (detached HEAD) and names in refs/heads. For each
other name, the newest such entry gives the tip: the new sha of the next older HEAD
entry. If the tip is in L, the branch grave claims its commits first (R2.7).
Killer "branch <name> deleted", died-at the time of that checkout entry, labeled
"last seen".

Dropped stashes (R3). For each unreachable commit from fsck, read it from the
batch. A stash has subject /^(WIP on|On) (.+?): /, 2 or 3 parents, and parent 2
with subject /^index on /. Skip it if its sha is in any reflog (R3.3). Source pairs:
parent 1 to stash commit (tracked), empty tree to parent 3 (untracked, R3.5).
Parents 2 and 3 are marked as stash parents and never become graves of their own.
The untracked files are listed by the same diff of the empty tree to parent 3 that
counts their lines, so no tree walk is needed (src/tree-walk.js, which did this
in task 6.2, was removed in task 10.2). Any unreachable commit with the stash
shape, listed or not, is kept out of the dangling path.

Dangling commits (R1.12). Unreachable commits from fsck that are not in L, not a
stash and not a stash parent. Grouped into chains like L. Killer "reflog already
expired"; seenAt is the newest commit's committer date.

Ghost files (R4). Unreachable blobs from fsck, minus every blob named by an
unreachable tree (parsed from the batch). The index and untracked trees of a
dropped stash are unreachable trees too, so they are covered by this rule. Sort by
loose mtime, newest first, packed blobs after the loose ones; keep 200 (R4.2,
pickNewest in ghosts.js). Drop blobs over 512 KB or with a NUL in the first 8000
bytes (R4.3). HEAD's files and their sizes come from git ls-tree -r -z --long
(parseLsTree in ghosts.js); files over 512 KB are skipped by size before they are
read. The seance reads the remaining HEAD text files under the same limits, builds a map from line to file ids, counts shared lines per file for each
ghost and scores shared / (ghost lines + file lines - shared). Best score of 0.40
or more is the guess (R4.5).

Ward snapshots (R5). Refs under refs/graveyard/ward/. The ward code writes the
subject "ward: <command>", "ward snapshot: <reason>" or "ward snapshot", and a body
line "on branch <name>" or "detached at <sha7>". The scanner reads all of them
(wards.js parseWard). The killer is the command, else "ward snapshot"; the headline
is "Saved before <command>", else "Ward snapshot: <reason>", else "Ward snapshot";
origin is the branch, else null (null for "detached at"). died-at
is the committer date. Files come from the diff to the first parent (the empty tree
for a root commit). A ward ref whose commit is missing is skipped. The ward grave
sets timeLeft (never) and state (fresh) itself; time-left.js leaves it alone.

## Time left

gc-time.js parses "<n>.<unit>.ago" (second to year, singular or plural; month is
30 days, year 365), "never", "false" and "now". Anything else falls back to the
default with one warning on stderr (R7.7).

| Grave | Clock start | Length | clock |
|---|---|---|---|
| lost commits, deleted branch | newest reflog entry naming any of its commits | gc.reflogExpireUnreachable, 30 days | reflog |
| dangling commits, stash, ghost, loose | object file mtime | gc.pruneExpire, 2 weeks | object |
| same, in a cruft pack | the object's mtime from pack-*.mtimes | gc.pruneExpire | cruft |
| same, in a pack with no .mtimes | mtime of the pack file | gc.pruneExpire | pack, rough |
| ward | none | none | never |

Which row a grave takes: lost commits and deleted branches without a seenAt use the
reflog row, with the newest entry of any reflog (remote-tracking ones too) that names
any commit of the grave. Every grave with a seenAt (dangling, stash, ghost) uses the
object rows, keyed by its key sha (tip, stash commit or blob). When no loose file or
pack holds that sha, the start is now and the time is marked rough.

The two gc settings are read with git config --get; an unset or empty one takes the
default without a warning, an unreadable one takes it with the warning, written
through the warn option of scan() (stderr by default).

object-time.js stats objects/<2>/<rest>. When the file is missing it searches each
objects/pack/*.idx with pack-index.js, which returns the sha's position in the
index. If pack-<hash>.mtimes sits next to that .idx, pack-mtimes.js reads the
mtime at that position: clock cruft, not rough (R7.3). Otherwise the pack file's
mtime is used, rough (R7.11). When no pack holds the sha it uses the oldest pack,
still rough. time left = start + length - now, floored at 0. State: dying at 3
days or less, fading at 10 days or less, else fresh (R7.8).

The CLI shows time left rounded up to whole days, hours or minutes. Rounding up
keeps the label in step with the state: the label says 3 days or fewer exactly when
the state is dying. Rounding down would show a grave with 2 days and a few
seconds' drift as 1 day.

The .mtimes format: 4 bytes "MTME", a 4-byte version (1), a 4-byte hash id
(1 sha1, 2 sha256), then one 4-byte big-endian mtime in seconds per object, in
.idx order, then the pack checksum and the file checksum. pack-mtimes.js checks
the magic, version and length and throws on a mismatch; object-time.js then falls
back to the pack file's mtime, rough.

## Errors

| Case | Output | Exit |
|---|---|---|
| git not on PATH (ENOENT) | git not found on PATH. Install git and try again. | 1 |
| not inside a repo | not a git repository: <dir>. Run graveyard from inside a repo. | 1 |
| unknown option | unknown option <x>. Valid: --json, --big, --dying, --remotes, --no-ghosts, --sort | 1 |
| unknown or missing sort value | unknown sort <x>. Valid: newest, dying, biggest, or --sort needs a value. Valid: ... | 1 |
| unknown command, extra word | unknown command <x>. Valid: scan, show, or unexpected argument <x>. ... | 1 |
| show with no id, unknown id | usage: graveyard show <id>. Run graveyard scan to list ids. Or: no grave matches <id>. Run graveyard scan to list graves. | 1 |
| ambiguous id | <id> matches: <ids>. Use more characters. | 1 |
| bad gc value | warning: gc.pruneExpire=<v> not understood, using 2 weeks. | none |
| reflog sha whose object is gone | skipped silently, it is already pruned | none |
| git fails mid-scan, batch process dies | git <subcommand> failed: <first stderr line>. Run git fsck to check the repo. | 2 |
| empty repo, unborn HEAD | no graves found | 0 |

Errors are classes in git.js (GitMissing, NotARepo, GitFailed) plus UsageError in
args.js. Only cli.js turns them into text and exit codes: UsageError, GitMissing and
NotARepo exit 1, anything else exits 2. run() takes an optional scan function, so a
test can make the scan fail.

## Testing strategy

All tests use node:test. Git tests run in repos under os.tmpdir() with
GIT_CONFIG_GLOBAL and GIT_CONFIG_SYSTEM set to /dev/null and
GIT_CEILING_DIRECTORIES set to the temp root.

test/fixtures/disasters.js exports buildDisasters({ now, dir, packed }). It sets
gc.auto=0, commits as Grave Digger, and sets GIT_COMMITTER_DATE per command, which
also stamps the reflog entry. Then it sets mtimes with fs.utimes. It returns the
expected shas and times. packed is 'none' (default), 'cruft' or 'plain'. 'cruft'
runs git repack --cruft -d after the mtimes are set, so the cruft pack carries
them (R7.3). 'plain' runs git repack -a -d -k, a pack with no .mtimes (R7.11).

The remote case makes two commits with git commit-tree, points
refs/remotes/origin/feature at the first with git update-ref -m "fetch: storing
head", then at the second with -m "fetch: forced-update". The first commit is now
named only by that remote reflog. No network and no second repo are needed.

| Disaster | Commits at | Killed at | Clock start | Left | State |
|---|---|---|---|---|---|
| reset --hard drops 3 commits | now-28d | now-27d | now-28d | 2d | dying |
| reset drops a 12-file refactor | now-21d | now-20d | now-21d | 9d | fading |
| branch -D, 2 commits | now-3d | now-2d | now-3d | 27d | fresh |
| stash with untracked file, dropped | now-1d | unknown | mtime now-1d | 13d | fresh |
| staged then discarded edit | staged now-12d | unknown | mtime now-12d | 2d | dying |
| dangling commit from commit-tree | now-5d | unknown | mtime now-5d | 9d | fading |
| detached worktree with 1 commit | now-1d | not a grave | | | |
| remote branch force-pushed | now-6d | now-4d | now-6d | 24d | only with --remotes, fresh |
| ward snapshot of a risky command | now-2h | now-2h | none | never | fresh |

Example tests: one per kind and per trap (R1.6, R2.5, R3.5, R7.3, R7.11), the
worktree case, the remote case with and without --remotes, cruft and plain packed
modes, --no-ghosts reading no trees, ids and prefixes, filters and sort, CLI exit
codes, and show output.

Read-only test (R10.1): before and after scan and after show of every grave,
compare for-each-ref output, a hash of every file under .git/logs, the index
bytes, the config bytes, git status --porcelain --ignored (with
GIT_OPTIONAL_LOCKS=0), the list of files under .git, and the mtime of every work
tree file. Any change fails. It runs on the plain fixture and on a cruft packed one.
A mutation check (scan appends a newline to .git/config) proved it can fail.

Speed test (R11.2): build a chain of 100 commits with one git fast-import into a
temporary ref, delete that ref, then run one git update-ref --stdin that makes 5000
transactions (start, update, prepare, commit) on refs/heads/busy, cycling over the
100 commits and ending on the first, so the other 99 are lost. Then time
scan(dir, { ghosts: false }) under 5 seconds. The scan takes about 1 second here.

Property-based tests with fast-check, for the pure modules:

| Module | Property |
|---|---|
| gc-time.js | parse("<n>.<unit>.ago") equals n times the unit, singular and plural agree; never and false give null |
| gc-time.js | a later now never gives more time left; dying holds exactly when left is 3 days or less |
| reflog.js | formatting generated entries with the separators and parsing them back gives the same entries |
| fsck.js | parse round trip for generated lines; unknown lines are ignored |
| objects.js | generated commit and tree objects parse back to their parts |
| pack-index.js | for a generated sorted sha set written as .idx v2, every member is found at its sorted position and no other sha is |
| pack-mtimes.js | a generated mtime list written as a .mtimes file reads back the same mtime at every position; a bad magic, version or length throws |
| lost.js | on generated DAGs, every lost commit lands in exactly one grave; a linear chain gives one grave |
| lost.js | a commit is local exactly when it is reachable inside L from a local reflog commit; remote-only commits never reach the dangling path |
| branches.js | for generated checkout histories and ref sets, an existing branch is never reported and the killer is always "branch <name> deleted" |
| stash.js | generated subjects and parent counts: only the stash shape is recognized |
| seance.js | Jaccard is symmetric, in [0, 1], 1 for equal sets, 0 for disjoint; the inverted index gives the same scores as the naive loop; trailing whitespace and empty lines do not change the result |
| ids.js | ids are unique for any sha set, including shared 7-char prefixes; every id and every unique prefix resolves to its grave; an ambiguous prefix never resolves |
| changes.js | --raw --numstat output round trip, binary lines included |
| filters.js | filters return a subset that passes; sort returns a permutation in order, never last for dying |
| args.js | any valid flag combination parses; any unknown flag is a UsageError |

scripts/sandbox.js calls buildDisasters({ now: Date.now(), dir }) for
../graveyard-sandbox. It refuses a non-empty folder without .graveyard-sandbox,
and refuses any path inside this repo. It empties the folder, builds, writes the
marker and prints the path and the next command (R12.6 to R12.8).

The script takes an optional folder argument; the default is ../graveyard-sandbox
next to this repo. It exports buildSandbox(dir, { now }), MARKER and SandboxRefused,
and only runs main when it is the entry point. A refusal exits 1, any other error
exits 2. Output is two lines: "sandbox ready: <dir>" and "next: cd <dir> && node
<repo>/bin/graveyard.js".

## Output

graveyard scan prints one entry per grave, five lines, separated by a blank line:

```
[lost] c:17a3d5c  log failed payments
    3 commits on main, 2 files, +6 -0
    killer: reset: moving to HEAD~3
    died: 2026-10-25 04:20 UTC
    time left: about 3 days (estimate), dying
```

- Line 2: lost commits and deleted branches give the commit count and the origin;
  a stash or ward gives "on <branch>"; a ghost gives "guess: <path>, <score> percent
  match" or "guess: none, owner unknown". All end with files and +added -removed.
- Line 4: "died:" for a lost chain; "last seen:" for a deleted branch (R2.8);
  "stashed at:", "staged at:" or "committed at:" when died-at is null; "died: unknown"
  when nothing is known.
- Line 5: every time left says "estimate"; a rough one says "estimate, rough guess";
  a ward says "never (estimate)".

graveyard show <id> prints the same entry, then a "commits:" list (sha7, subject,
author, UTC date; none for a ghost), then "diff:" and the patch. A ghost with a guess
shows the guessed path in the diff headers (diffs.js renames the blob names). A ghost
with no guess shows the blob as a new file named unknown-<sha7>.

--json prints a JSON array of the records without source. Times (diedAt, seenAt.at,
commit dates) are ISO 8601 strings; timeLeft.ms stays a number or null.

## Raised graves (added by the revive build)

- raised.js marks a grave raised when its key is a Graveyard-Revived trailer value on
  the tip of a branch under refs/heads/graveyard/, or, for a ward, when its key is
  such a tip. raisedOn is the first matching branch in refname order, without the
  refs/heads/ prefix. A trailer on any other ref is ignored.
- scan() always returns raised graves, marked. filters.js drops them unless --all
  is given. show and revive call scan directly and see them.
- Lost commits, deleted branches and ghosts are not raised by trailer: the new branch
  makes their commits or blob reachable, so scan stops reporting them at all, with or
  without --all. Only stashes and wards stay in the result as raised.
- Only the tip is read, so a commit on top of a revived branch brings the stash grave
  back into the list (known limit).
- With an unborn HEAD git cannot read the HEAD reflog, so a deleted branch is listed
  as lost commits there (known limit).
- liveRefs ignores the all-zero HEAD that git worktree list prints for an unborn
  worktree.

## Changes from the first design

What the build changed, with the task that did it. Everything above already reflects
these; this list is for reading the history.

- src/reach.js holds existing() and lostSet(). The rev-list call gets the live refs
  as ^<sha> lines on stdin, not a --not word (task 4.3).
- refs/stash reflog entries are walked for reachability but never seed the lost set,
  and never become candidates for graves (task 6.3). This caught the stash bug.
- src/tree-walk.js listed the untracked files of a stash in task 6.2 and was removed
  in task 10.2, when the diff of the empty tree to parent 3 gave the same list.
- batch.js exports readCounts(), a per-type count of objects read with contents. The
  --no-ghosts test uses it to show that no tree is requested (task 8.4).
- A ghost's source pair is [headBlob, blob, path label], with blobs at both ends
  (task 8.2). Other kinds hold trees or commits.
- ghosts.js exports pickNewest and parseLsTree, so the limits can be tested without
  a repo (task 8.3).
- src/args.js was split from cli.js, and holds UsageError (task 13.3).
- src/time-left.js, src/diffs.js and src/show.js are new modules (tasks 11.5, 13.5).
- changes.js also holds fillChanges, totalsOf and emptyTreeId; lost.js holds
  chainSource, which picks the diff base of a chain (task 10.2).
- scan() accepts a warn function for gc setting warnings and returns full records
  (task 12.2).
- The fixture gained a ward snapshot and the packed modes, and test/fixtures/
  pack-files.js writes .idx v2 and .mtimes files for the property tests (tasks
  11.3, 11.4, 11.5, 12.2).
- Time left is displayed rounded up (task 15.2 check on the sandbox).
