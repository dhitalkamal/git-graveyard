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
   Drop reflog commits whose objects are gone. Read every unreachable commit.
   Only when ghosts is on, read the unreachable trees and the blobs the seance
   needs (R4.9).
6. Compute the lost set L: commits reachable from reflog commits but not from live
   refs, with parents (lost.js).
7. Build graves, in this priority, so a commit lands in one grave only:
   deleted branches (branches.js), lost commits from reflogs (lost.js), dropped
   stashes (stash.js), dangling commits with no reflog (lost.js), ghost files
   (ghosts.js, seance.js), ward snapshots (wards.js).
8. Count files and lines per grave (changes.js).
9. Work out time left and state from now (gc-time.js, object-time.js).
10. Assign ids (ids.js). Return the graves, newest first.

show(dir, id) runs scan, resolves the id, then builds the full diff for that one
grave (changes.js). Diffs are never built during a scan (R6.8).

## Modules

One job each. Pure modules take data and return data; they never run git.

| File | Job | Pure |
|---|---|---|
| src/git.js | run git with execFile and an argument array, fixed env, typed errors | no |
| src/batch.js | one long-lived cat-file process, request in, object out | no |
| src/repo.js | find the repo, git dir, common dir, objects dir, object format | no |
| src/refs.js | live refs: for-each-ref, HEAD, worktree HEADs | no |
| src/reflog.js | read and parse git log -g --all | parser yes |
| src/fsck.js | read and parse fsck --unreachable | parser yes |
| src/objects.js | parse raw commit and tree objects | yes |
| src/lost.js | lost set, chain grouping, killer, dangling chains | grouping yes |
| src/branches.js | deleted branch detection from HEAD reflog entries | yes |
| src/stash.js | stash recognition and stash graves | recognition yes |
| src/seance.js | line sets, Jaccard, best match via an inverted index | yes |
| src/ghosts.js | pick ghost blobs, apply limits, call the seance | no |
| src/wards.js | ward refs and ward message parsing | parser yes |
| src/gc-time.js | parse gc expiry values, time left, state | yes |
| src/object-time.js | clock start for an object: loose mtime, cruft mtime, pack mtime | no |
| src/pack-index.js | find a sha in a .idx v2 file and return its position | yes |
| src/pack-mtimes.js | read the mtime at a position from a pack-*.mtimes file | yes |
| src/changes.js | parse --raw --numstat, stats per grave, full diff | parser yes |
| src/ids.js | assign unique ids, resolve an id or sha prefix | yes |
| src/scan.js | run the pipeline, nothing else | no |
| src/filters.js | --big, --dying, --sort | yes |
| src/format.js | text output for scan and show | yes |
| src/cli.js | parse arguments, run a command, map errors to exit codes | parser yes |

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
  state: 'fresh' | 'fading' | 'dying',
  guess: { path, score } | null,     // ghosts only, score is a whole percent
  source: { pairs: [[from, to, label]] }  // trees to diff; internal, not in --json
}
```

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
| git rev-parse --verify -q HEAD | HEAD; empty on an unborn branch |
| git worktree list --porcelain | HEAD of every linked worktree (R1.11) |
| git log -g --all --date=unix --no-show-signature --format=%H%x1f%gD%x1f%gs%x1e | every reflog entry: new sha, ref with entry time, subject (R1.1) |
| git cat-file --batch-check=%(objectname) %(objecttype) %(objectsize) | which reflog commits still exist; blob sizes for the 512 KB limit |
| git cat-file --batch | raw commits, trees and blobs, many per process (R11.1) |
| git rev-list --stdin --parents | stdin: reflog commits, then --not, then live refs; prints L with parents in one call |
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

Lost commits from reflogs (R1). Candidates are the reflog shas that still exist.
rev-list gives L with parents. Tips are commits in L with no child in L. Each tip,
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

Dangling commits (R1.12). Unreachable commits from fsck that are not in L, not a
stash and not a stash parent. Grouped into chains like L. Killer "reflog already
expired"; seenAt is the newest commit's committer date.

Ghost files (R4). Unreachable blobs from fsck, minus every blob named by an
unreachable tree (parsed from the batch) and by the trees of graves above. Sort by
loose mtime, packed last; keep 200 (R4.2). Drop blobs over 512 KB or with a NUL in
the first 8000 bytes (R4.3). The seance reads HEAD text files under the same
limits, builds a map from line to file ids, counts shared lines per file for each
ghost and scores shared / (ghost lines + file lines - shared). Best score of 0.40
or more is the guess (R4.5).

Ward snapshots (R5). Refs under refs/graveyard/ward/. The ward spec will write the
subject "ward: <command>" and a body line "on branch <name>". The scanner reads
both and falls back to "ward snapshot" and null.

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

object-time.js stats objects/<2>/<rest>. When the file is missing it searches each
objects/pack/*.idx with pack-index.js, which returns the sha's position in the
index. If pack-<hash>.mtimes sits next to that .idx, pack-mtimes.js reads the
mtime at that position: clock cruft, not rough (R7.3). Otherwise the pack file's
mtime is used, rough (R7.11). When no pack holds the sha it uses the oldest pack,
still rough. time left = start + length - now, floored at 0. State: dying at 3
days or less, fading at 10 days or less, else fresh (R7.8).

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
| unknown option or sort value | unknown option <x>. Valid: ... | 1 |
| show with no id, unknown id | usage, or no grave matches <id>. Run graveyard scan to list graves. | 1 |
| ambiguous id | <id> matches: <ids>. Use more characters. | 1 |
| bad gc value | warning: gc.pruneExpire=<v> not understood, using 2 weeks. | none |
| reflog sha whose object is gone | skipped silently, it is already pruned | none |
| git fails mid-scan, batch process dies | git <subcommand> failed: <first stderr line>. Run git fsck to check the repo. | 2 |
| empty repo, unborn HEAD | no graves found | 0 |

Errors are classes in git.js (GitMissing, NotARepo, GitFailed) plus UsageError in
cli.js. Only cli.js turns them into text and exit codes.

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

Example tests: one per kind and per trap (R1.6, R2.5, R3.5, R7.3, R7.11), the
worktree case, the remote case with and without --remotes, cruft and plain packed
modes, --no-ghosts reading no trees, ids and prefixes, filters and sort, CLI exit
codes, and show output.

Read-only test (R10.1): before and after scan and after show of every grave,
compare for-each-ref output, a hash of every file under .git/logs, the index
bytes, the config bytes, git status --porcelain (with GIT_OPTIONAL_LOCKS=0) and
the list of files under .git. Any change fails.

Speed test (R11.2): build 5000 reflog entries with one git fast-import and one
git update-ref --stdin running start/update/commit per entry, then time
graveyard scan --no-ghosts under 5 seconds.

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
| cli.js | any valid flag combination parses; any unknown flag is a UsageError |

scripts/sandbox.js calls buildDisasters({ now: Date.now(), dir }) for
../graveyard-sandbox. It refuses a non-empty folder without .graveyard-sandbox,
and refuses any path inside this repo. It empties the folder, builds, writes the
marker and prints the path and the next command (R12.6 to R12.8).
