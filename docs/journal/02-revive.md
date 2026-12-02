# Build journal: revive

## 2026-11-21 - revive

What was built (branch feat/revive, from chore/revive-spec, one commit per task):
- src/gitw.js is the only file that runs a git command that writes. It allows five
  commands, in exact forms: read-tree <commit-ish>, update-index -z --index-info,
  write-tree, commit-tree and update-ref -m "graveyard: revive <id>" with an all-zero
  old id. Every call carries core.hooksPath=/dev/null and signing off. The temporary
  index must sit directly in the run's own temp directory, checked by real path.
- src/recovery.js builds the stash commit (stash tree plus untracked files, parent is
  the stash's first parent) and the ghost commit (HEAD tree plus one file under
  recovered/<sha7>/), both on a temporary index.
- src/branch-write.js creates graveyard/<kind>-<sha7>, then -2, -3, up to 1000.
- src/revive.js, revive-plan.js, revive-format.js, revive-errors.js, raised.js and the
  graveyard revive command with --json.
- Scanner: raisedOn on every record, one for-each-ref over refs/heads/graveyard/,
  --all, "raised on <branch>".
- 320 tests pass. They ran in a clean environment (env -i, TMPDIR=/tmp), not in a
  terminal of mine, so run npm test once in your own shell.

Tests that passed before any code change (broken on purpose to prove they can fail):
1.2 (realpath check removed), 1.5 (GIT_INDEX_FILE left in env), 1.6 (gitw import added
to scan.js), 4.3, 5.2, 5.4, 5.7, 5.8, 6.2, 6.5, 6.6, 6.7, 6.11, 6.12, 6.13 (git add
allowed), 6.14 (extra commit), 6.15 (hooksPath removed), 6.16, 6.18, 6.20, 6.21, 6.22,
6.23, 7.5, 8.7, 8.8, 8.9, 8.10, 9.1, 9.2 (scan writes a ref), 9.3.
Four mutations did not fail the first time, so the test was weak and I rebuilt it:
- 6.16: git commit-tree ignores commit.gpgsign, so removing that flag changed
  nothing. Adding -S to commit-tree on purpose made the gpg marker test fail.
- 6.18: the detached repo had main on the same commit as HEAD. Main now moves on.
- 6.20: both worktrees had the same HEAD. The linked one now has its own commit.
- 6.11: my first test blocked itself with a branch named graveyard, which clashes
  with the stash branch. The test was wrong, not the code.

Bugs and surprises:
- Scan crashed in a repo with an unborn HEAD: git worktree list prints an all-zero
  HEAD and rev-list got "^000...". Fixed in refs.js with its own test (task 6.18a).
- Git cannot read the HEAD reflog while HEAD is unborn, so a deleted branch there is
  listed as lost commits. Revive works. Recorded as a known limit.
- The trailer for-each-ref atom printed "%1d" literally with separator=%1d on git
  2.54. The separator option was dropped; values come one per line.
- One commit (6.11) went in with a red test because my tick script did not run the
  suite. The script now refuses to commit on red; the commit was amended before
  anything else was built on it.
- The property test of 8.1 hit the null-prototype objects of fast-check again, as in
  the scanner. The test now compares with a JSON round trip.

Request versus spec: asked that each revivable kind show "raised on <branch>" with
--all. Only a stash and a ward do. A revived lost commits, deleted branch or ghost
grave makes its commits or blob reachable, so scan stops reporting it at all, as R11.7
and R11.8 say.

Sandbox run (npm run sandbox, then graveyard revive in ../graveyard-sandbox): one
grave of each kind was revived. After each one HEAD (950ab3b on main), the index
hash and git status --porcelain were identical to the values before. The stash was
revived twice and gave graveyard/dropped-stash-db3e87a and ...-2 with different tips.
Plain scan then listed only the 3 remote and dangling lost graves; scan --all added
the stash and the ward as "raised on <branch>". The recovered ghost file is
recovered/e9f9617/src/cart.js on graveyard/ghost-file-e9f9617.

Hooks: guard-git, style-check and tests-on-stop ran on every git call, file write
and stop during this build, and none blocked anything. Run counts in
~/.kiro/crew/hooks.json since the scanner journal: guard-git 560 -> 805,
style-check 461 -> 702, tests-on-stop 15 -> 23, last status ok for all three.

Spec drift fixed in revive/design.md ("Changes from the first design") and in the
scanner requirements.md and design.md (raisedOn, --all, the trailer line, step 10).
Also added to tasks.md: 6.18a and 7.7a.

Kiro features used:
- Spec-driven work: requirements.md, design.md and tasks.md in .kiro/specs/revive,
  one box ticked per commit.
- Steering files with inclusion: always for the style, tech, structure and git rules.
