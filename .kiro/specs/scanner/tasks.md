# Tasks: scanner

Build order, top to bottom. Each task is one red-green cycle: write the named test,
run it, see it fail for the right reason, write the smallest code that passes, run
npm test. R numbers point at requirements.md.

One branch, feat/scanner, for the whole build, one commit per task. Merge into
develop once, after all tasks pass and the user says ok.

## 1. Running git

- [x] 1.1 git.js runs git with an argument array, the fixed env and -c flags
  - Covers: R10.2, R10.3
  - First failing test: test/git.test.js "runs git with GIT_OPTIONAL_LOCKS=0 and
    the fixed -c flags" (a fake git on PATH prints its argv and env as JSON)
- [x] 1.2 git.js turns failures into GitMissing, NotARepo and GitFailed
  - Covers: R8.11, R8.12
  - First failing test: test/git.test.js "throws GitMissing when git is not on PATH"
- [x] 1.3 git.js refuses any subcommand not in the design table
  - Covers: R10.3
  - First failing test: test/git.test.js "refuses to run git gc"
- [x] 1.4 batch.js serves many objects through one cat-file process
  - Covers: R11.1
  - First failing test: test/batch.test.js "reads 3 objects through one process"

## 2. Fixture and repo basics

- [ ] 2.1 disasters.js builds a repo with now-relative dates and the 3-commit reset
  - Covers: R12.1, R12.2, R12.3
  - First failing test: test/disasters.test.js "commits as Grave Digger and the
    reset entry is later than the commit dates"
- [ ] 2.2 repo.js finds the git dir, common dir, objects dir and object format
  - Covers: R8.11
  - First failing test: test/repo.test.js "returns the common objects dir from a
    linked worktree"
- [ ] 2.3 refs.js collects live refs, peeled tags, HEAD and worktree HEADs
  - Covers: R1.11
  - First failing test: test/refs.test.js "includes the HEAD of a detached linked
    worktree"

## 3. Parsers

- [ ] 3.1 reflog.js parses log -g output
  - Covers: R1.1
  - First failing test: test/reflog.test.js "property: format then parse returns
    the same entries"
- [ ] 3.2 reflog.js reads all reflogs, grouped by ref, newest first, with entry times
  - Covers: R1.1, R1.6
  - First failing test: test/reflog.test.js "the reset entry time comes from the
    reflog, not the commit date"
- [ ] 3.3 fsck.js parses and runs fsck --unreachable
  - Covers: R3.1, R4.1, R1.12
  - First failing test: test/fsck.test.js "property: parse round trip, unknown
    lines ignored"
- [ ] 3.4 objects.js parses raw commits and trees
  - Covers: R3.2, R4.1
  - First failing test: test/objects.test.js "property: generated commit objects
    parse back to their parts"

## 4. Lost commits

- [ ] 4.1 lost.js groups the lost set into chains, one grave per commit
  - Covers: R1.3, R1.9
  - First failing test: test/lost.test.js "property: every lost commit lands in
    exactly one grave"
- [ ] 4.2 lost.js picks killer, origin, died-at and headline
  - Covers: R1.5, R1.6, R1.7, R1.8, R1.10
  - First failing test: test/lost.test.js "the killer is the next newer entry of
    the same reflog"
- [ ] 4.3 lost commits from the fixture: rev-list on reflog commits --not live refs
  - Covers: R1.2, R1.4, R1.6
  - First failing test: test/scan-lost.test.js "one reset --hard HEAD~3 is one
    grave with 3 commits"
- [ ] 4.4 walking skeleton: bin -> cli.js -> scan.js -> format.js
  - graveyard and graveyard scan print the graves found so far, one plain text
    entry each. No filters, no --json. --version moves into cli.js, so bin only
    calls cli.run and exits with its code. Every later grave kind shows up in this
    output as soon as scan.js returns it.
  - Covers: R8.1
  - First failing test: test/cli.test.js "graveyard scan in the fixture prints the
    3-commit grave"
- [ ] 4.5 add the 12-file refactor to the fixture
  - Covers: R12.1
  - First failing test: test/scan-lost.test.js "the dropped refactor is one grave
    with 12 files"
- [ ] 4.6 add the detached worktree to the fixture; its commit is not a grave
  - Covers: R1.11, R12.5
  - First failing test: test/scan-lost.test.js "a commit checked out only in a
    linked worktree is not a grave"
- [ ] 4.7 lost.js splits local from remote-only commits
  - Covers: R1.15, R1.17
  - First failing test: test/lost.test.js "property: a commit is local exactly when
    a local reflog commit reaches it inside the lost set"
- [ ] 4.8 add the force-pushed remote to the fixture; show it only with remotes
  - Covers: R1.15, R1.16, R12.1
  - First failing test: test/scan-lost.test.js "a force-pushed remote commit is not
    a grave by default"

## 5. Deleted branches

- [ ] 5.1 branches.js finds deleted branch tips from HEAD checkout entries
  - Covers: R2.1, R2.2, R2.5
  - First failing test: test/branches.test.js "property: an existing branch is
    never reported"
- [ ] 5.2 add branch -D to the fixture; it becomes one grave that claims its commits
  - Covers: R2.3, R2.4, R2.6, R2.7, R2.8, R2.9
  - First failing test: test/scan-branches.test.js "a deleted branch with 2 commits
    is one grave with killer 'branch feature/payments deleted'"

## 6. Dropped stashes

- [ ] 6.1 stash.js recognizes the stash shape
  - Covers: R3.2
  - First failing test: test/stash.test.js "property: only the stash shape is
    recognized"
- [ ] 6.2 add the dropped stash with an untracked file to the fixture
  - Covers: R3.3, R3.4, R3.5, R3.6, R3.7
  - First failing test: test/scan-stash.test.js "the untracked file from the third
    parent is in the files list"
- [ ] 6.3 a stash still in git stash list is not a grave
  - Covers: R3.3
  - First failing test: test/scan-stash.test.js "a stash still listed is not a
    grave"

## 7. Dangling commits

- [ ] 7.1 add a commit-tree commit to the fixture; it is a lost commits grave
  - Covers: R1.12, R1.13, R1.14, R1.17
  - First failing test: test/scan-dangling.test.js "a commit in no reflog has killer
    'reflog already expired'"

## 8. Ghost files

- [ ] 8.1 seance.js scores line sets with Jaccard through an inverted index
  - Covers: R4.4, R4.5
  - First failing test: test/seance.test.js "property: the inverted index gives the
    same scores as the naive loop"
- [ ] 8.2 add the staged-then-discarded edit to the fixture; it is a ghost
  - Covers: R4.1, R4.5, R4.7, R4.8
  - First failing test: test/scan-ghosts.test.js "the discarded edit is a ghost of
    its file with its score"
- [ ] 8.3 ghosts.js applies the 200, 512 KB and binary limits
  - Covers: R4.2, R4.3, R4.6
  - First failing test: test/ghosts.test.js "a blob with a NUL byte is skipped"
- [ ] 8.4 --no-ghosts skips ghosts and reads no unreachable trees
  - Covers: R4.9
  - First failing test: test/scan-ghosts.test.js "with ghosts off no tree object is
    requested from the batch"

## 9. Ward snapshots

- [ ] 9.1 wards.js reads refs/graveyard/ward/* and parses the ward message
  - Covers: R5.1, R5.2, R5.3, R5.4, R5.5, R5.6
  - First failing test: test/wards.test.js "a ward ref is a grave with id
    w:<segment> and time left never"

## 10. Files and lines

- [ ] 10.1 changes.js parses diff-tree --raw --numstat output
  - Covers: R6.6
  - First failing test: test/changes.test.js "property: raw and numstat round trip,
    binary lines included"
- [ ] 10.2 changes.js fills files and totals for every grave kind
  - Covers: R6.6, R6.7, R3.5
  - First failing test: test/changes.test.js "the stash totals count tracked and
    untracked files"

## 11. Time left

- [ ] 11.1 gc-time.js parses gc expiry values
  - Covers: R7.4, R7.5, R7.6, R7.7
  - First failing test: test/gc-time.test.js "property: <n>.<unit>.ago equals n
    times the unit"
- [ ] 11.2 gc-time.js computes time left and state from now
  - Covers: R7.1, R7.2, R7.8, R7.10
  - First failing test: test/gc-time.test.js "property: a later now never gives
    more time left"
- [ ] 11.3 pack-index.js finds a sha and its position in a .idx v2 file
  - Covers: R7.3, R7.11
  - First failing test: test/pack-index.test.js "property: every member is found at
    its sorted position"
- [ ] 11.4 pack-mtimes.js reads the mtime at a position
  - Covers: R7.3
  - First failing test: test/pack-mtimes.test.js "property: a written .mtimes file
    reads back every mtime"
- [ ] 11.5 object-time.js picks loose, cruft or pack clock; fixture packed modes
  - Covers: R7.3, R7.11, R12.9
  - First failing test: test/object-time.test.js "in cruft mode the ghost's clock
    comes from .mtimes and is not rough"

## 12. Ids and scan

- [ ] 12.1 ids.js assigns unique ids and resolves ids and sha prefixes
  - Covers: R6.2, R6.3, R6.4
  - First failing test: test/ids.test.js "property: ids are unique for sha sets
    with shared 7-char prefixes"
- [ ] 12.2 scan.js, from 4.4, returns full grave records, no diffs
  - Covers: R6.1, R6.5, R6.8
  - First failing test: test/scan.test.js "every grave has every field of the
    record"
- [ ] 12.3 the fixture at its own now shows fresh, fading and dying graves
  - Covers: R12.4
  - First failing test: test/scan.test.js "a scan at the fixture now shows at least
    one fresh, one fading and one dying grave"

## 13. CLI

These tasks extend the skeleton from 4.4. They do not create cli.js or format.js.

- [ ] 13.1 filters.js: --big, --dying and --sort
  - Covers: R8.3, R8.4, R8.5, R8.6, R8.7, R8.8
  - First failing test: test/filters.test.js "property: sort returns a permutation
    in order, never last for dying"
- [ ] 13.2 format.js prints the full scan entry and labels every time left as an
  estimate
  - Covers: R7.9, R8.1, R8.9, R7.11
  - First failing test: test/format.test.js "every time left says estimate, a rough
    one says rough guess"
- [ ] 13.3 cli.js parses every flag of scan and show
  - Covers: R8.10, R8.13
  - First failing test: test/cli.test.js "property: any unknown flag is a
    UsageError"
- [ ] 13.4 graveyard scan gains filters, --json and every exit code
  - Covers: R8.1, R8.2, R8.9, R8.11, R8.12
  - First failing test: test/cli.test.js "outside a repo it prints the message and
    exits 1"
- [ ] 13.5 graveyard show prints summary, commits and the full diff
  - Covers: R9.1, R9.2, R9.3, R9.4, R9.5, R9.6, R9.7
  - First failing test: test/show.test.js "show of the stash prints the untracked
    file as a new file"

## 14. Guarantees

- [ ] 14.1 scan and show change nothing in the repo
  - Covers: R10.1
  - First failing test: test/read-only.test.js "scan and show leave refs, reflogs,
    index, work tree and config unchanged"
- [ ] 14.2 a repo with 5000 reflog entries scans in under 5 seconds
  - Covers: R11.2
  - First failing test: test/speed.test.js "5000 reflog entries scan with
    --no-ghosts in under 5 seconds"

## 15. Sandbox

- [ ] 15.1 scripts/sandbox.js and npm run sandbox rebuild ../graveyard-sandbox
  - Covers: R12.6, R12.7, R12.8
  - First failing test: test/sandbox.test.js "refuses a non-empty folder without
    the marker"
- [ ] 15.2 build journal entry for the scanner
  - Covers: none (project rule)
  - First failing test: none; append docs/build-journal.md
