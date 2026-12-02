# Build journal

One entry per step. Newest at the bottom.

## 2026-11-16 - foundation

What this step set up:
- git repo with main, develop and chore/foundation. main holds only LICENSE
  (MIT) and a README stub.
- Five steering files in .kiro/steering/: product, tech, structure, style, git.
- package.json (three, fast-check), .gitignore, npm test script.
- First behavior by TDD: graveyard --version prints the package.json version.
  The test failed first because bin/graveyard.js did not exist, then passed
  once the minimal bin was added.

Kiro features used:
- Steering files with inclusion: always, so every session starts with the
  product promises, test method and git rules.

## 2026-11-16 - agent hooks

What this step set up (branch chore/agent-hooks):
- scripts/hooks/guard-git.js (PreToolUse). Exit 2 with a one-line reason for:
  force push, push to main or develop, git commit on main or develop, and .kiro
  added to .gitignore. Merges and everything else exit 0.
- scripts/hooks/style-check.js (PostToolUse). Runs scripts/check-style.js on the
  written file. Non-ASCII characters and files over 500 lines exit 1 with
  file:line messages. Files over 300 lines print a warning and exit 0.
- scripts/hooks/tests-on-stop.js (Stop). Runs npm test. On failure it prints
  {"decision":"block","reason":"tests fail: <name>. fix it before ending the turn"}.
  On success it prints nothing.
- .kiro/hooks/<name>.json (schema v1) for each hook, and
  .kiro/agents/graveyard-builder.json (kiro-cli schema, steering as resources,
  the same three hooks in camelCase, allowedTools limited to read and search).
- Every hook has a test written first. Each test file failed first with
  ERR_MODULE_NOT_FOUND, then passed once the script existed. 37 tests pass.
  Rules in git-rules.js and check-style.js also have fast-check properties.

Where each hook fires:
- Kiro IDE and Kiro CLI: from .kiro/hooks and .kiro/agents. Not run here.
- Kiro Crew chat (backend kas): only hooks saved on the Hooks page fire in this
  chat. The agent spec in .kiro/agents is read from the user level on kas, and
  this chat runs the kirocrew agent, so graveyard-builder does not fire here.
  Registering the three on the Hooks page is a manual step, see below.

Proof:
- node scripts/prove-hooks.js runs each hook once with a passing and once with a
  blocking or flagging payload. Results: guard-git exits 0 for a push to a feature
  branch and a merge on main, and exits 2 for --force, push to main, commit on
  main and .kiro in .gitignore. style-check exits 0 for ASCII and 1 for a file with
  U+00E9 and U+2014. tests-on-stop prints nothing for a green project and the
  block JSON for a red one.
- Hooks page Test button: pending, see the next entry.

Kiro features used:
- Agent hooks (PreToolUse, PostToolUse, Stop), hook files in .kiro/hooks, a
  custom agent spec in .kiro/agents, steering loaded as agent resources.

## 2026-11-16 - scope hooks to this repo

Why: hooks saved on the Hooks page apply to every Kiro Crew chat in every project.
Without a scope check, tests-on-stop would run these tests in other projects, and
guard-git would block a first commit on main in any new repo.

What changed:
- scripts/hooks/scope.js. Each hook exits 0 with no output unless the event
  happened inside this repo. Signals, in order:
  1. payload cwd is inside the repo (Kiro IDE, Kiro CLI, agent spec hooks).
  2. payload session_key or parent_session_key maps to a cwd inside the repo in
     ~/.kiro/crew/session_map.json.
  3. an absolute tool_input path is inside the repo.
  No signal means out of scope, so the hook does nothing.
- Found in the Kiro Crew source: for Hooks page hooks, payload cwd is the gateway's
  own working directory, not the chat's project. Stop carries no cwd and no tool
  input. It carries session_key when the gateway knows it. That is why signal 2
  exists, and why a hook uses the mapped session cwd (not payload cwd) to look up
  the git branch and to resolve relative file paths.
- GRAVEYARD_ROOT overrides the repo root and GRAVEYARD_SESSION_MAP overrides the
  session map path. Tests and scripts/prove-hooks.js use them.
- The tool kind is now also guessed from the payload shape, because the Hooks page
  can send a title in tool_name.
- Risk: session_map.json is a Kiro Crew internal file. If its shape changes, hooks
  go quiet (out of scope), they never fire in the wrong project.

Proof: scripts/prove-hooks.js now has an OTHER row for each hook. 47 tests pass.

## 2026-11-16 - hook PATH and symlinked temp dirs

Two problems found after registering guard-git and style-check on the Hooks page.

1. PATH. Hooks run with the gateway PATH, /usr/bin:/bin:/usr/sbin:/sbin. node and
   npm live in /opt/homebrew/bin, so a bare "node ..." command exits 127. On a
   PreToolUse hook any exit other than 0 or 2 denies the call, so that would block
   every tool call in every chat. Registered commands on the Hooks page:
   PATH=/opt/homebrew/bin:$PATH /opt/homebrew/bin/node /Users/kamaldhital/Projects/personal/git-graveyard/scripts/hooks/<name>.js
   The PATH prefix is needed for tests-on-stop, which starts npm, and npm starts
   node. Checked with env -i and the gateway PATH: bare node exits 127, the
   registered form exits 0 (pass) and 2 (force push blocked).
   The files in .kiro/hooks and .kiro/agents keep a bare node, because Kiro IDE
   and CLI run them with the user's PATH.

2. Symlinks. npm test failed in a normal shell, 45 pass and 2 fail, both in
   test/scope.test.js. Cause: macOS os.tmpdir() is under /var, a symlink to
   /private/var. scope.js resolved symlinks only for paths that exist, so a path
   not yet created (a file a write tool is about to create) was compared in its
   unresolved form and fell out of scope. Reproduced with
   TMPDIR=$(getconf DARWIN_USER_TEMP_DIR) npm test.
   Test first: a new test builds a symlink to the root and checks paths that do
   not exist yet. It failed, then passed after the fix. canon() in scope.js now
   resolves the deepest parent that exists and appends the rest.
   npm test: 48 pass, 0 fail, both in the sandbox temp dir and in a plain
   macOS temp dir.

tests-on-stop is not registered yet.

## 2026-11-16 - live hook check in the Kiro Crew chat

All three hooks are registered on the Hooks page.
- guard-git fired live: it blocked a git push --force from this chat with exit 2.
- tests-on-stop: Test button run ok. A live Stop with green tests prints nothing,
  so there is nothing to see.
- style-check is not working live yet. A dashboard PostToolUse sends no
  tool_input, only the tool title and tool_response.output. style-check now also
  reads the path from write results ("Created the <path> file.", "Replaced text
  in <path>", "Appended the text to the <path> file."), tested first. A live probe
  still came back ok, so the real payload differs from that guess. Next step:
  capture one real PostToolUse payload, then fix it test first.

## 2026-11-21 - scanner (branch feat/scanner)

What was built: the read-only scanner and the scan and show commands, 49 tasks, one
commit each, test first. 204 tests pass. src has 28 files, the largest is
src/lost.js at 123 lines. Nothing is merged yet.

- Finding work: git.js runs git through execFile with a fixed env and a read-only
  subcommand list. batch.js serves objects from one cat-file process. reflog.js,
  fsck.js, objects.js, reach.js and lost.js find lost commits, split local from
  remote-only ones, and name the killer from the newer reflog entry (never the
  commit date). branches.js, stash.js, ghosts.js and seance.js find deleted
  branches, dropped stashes and ghost files (Jaccard score against HEAD files).
  wards.js reads refs/graveyard/ward/*.
- Describing work: changes.js counts files and lines with diff-tree. gc-time.js,
  pack-index.js, pack-mtimes.js, object-time.js and time-left.js estimate time left
  from the reflog, a loose file, a cruft .mtimes file or a plain pack. ids.js gives
  every grave a unique id and resolves sha prefixes.
- Faces: args.js, filters.js, format.js, show.js, diffs.js and cli.js give
  graveyard scan (--json, --big, --dying, --sort, --remotes, --no-ghosts) and
  graveyard show <id>. Unknown flags exit 1 and name the valid ones. Every time left
  says "estimate", and a rough one says "rough guess".
- Fixture and sandbox: test/fixtures/disasters.js builds one repo with a reset that
  drops 3 commits, a 12-file refactor, a deleted branch, a dropped stash with an
  untracked file, a staged-then-discarded edit, a dangling commit, a linked
  worktree that must not show, a force-pushed remote and a ward snapshot, with
  packed modes cruft and plain. npm run sandbox builds it in ../graveyard-sandbox.

Hooks. The Kiro Crew Hooks page records runs of this repo's own scripts
(scripts/hooks/*.js) during the build, all with last status ok:
- guard-git: 560 runs. style-check: 461 runs. tests-on-stop: 15 runs.
- They ran on every tool call (guard-git, style-check) and on every turn end
  (tests-on-stop), and they passed. A passing hook prints nothing.
- The only block on record is the one from 2026-11-16, before this build:
  guard-git stopped a real git push --force from the chat with exit 2. No hook
  blocked anything during the scanner tasks.
- I also ran LC_ALL=C grep -n '[^ -~]' on the changed files after each task. It
  always printed nothing, so it is a second check, not a replacement for the hook.
- I do not see the hook output in the chat when a hook passes, so I did not report
  these runs myself. The counts above come from the Hooks page.
- Two blocks came from the Kiro Crew host, not from a repo hook. A safety policy
  refused a shell heredoc because the test text contained the words of a
  destructive git command (test data, not a command that ran), and an earlier one
  refused text that looked like a git push. Both were fixed by writing the file with
  the file tool. A batch guard also declined one test run that raced a file write,
  and it was run again.

What the property tests found: no bug in src. They found one bug in the tests
twice: fast-check builds records with a null prototype, so assert.deepEqual against
plain objects failed (tasks 1 to 5, and again in task 10.1). Both were fixed in the
test by copying the records. Properties cover the reflog, fsck, objects, pack index,
pack mtimes, gc-time, lost, branches, stash, seance, ids, changes, filters, args
and format modules.

The stash bug task 6.3 caught: the older of two stashes that git stash list still
shows came back as a lost commits grave, because its commit lives only in the
refs/stash reflog. The fix: run rev-list once over every reflog commit and keep
only what the non-stash reflog commits reach. The same result feeds the dangling
path, so a stash's index and untracked parents never become "reflog already
expired" graves.

The 8.3 mutation check: task 8.3 had no red run, because task 8.2 had already built
the 200, 512 KB and binary limits. I broke isBinary on purpose, the test went red,
and I restored the file with git checkout. Later tasks used the same method when a
test passed at once: 11.5 (cruft path forced to the pack file time: the ghost test
showed 14.6 days left, not 2), 12.3 (dying state turned into fading: "no dying
grave"), 14.1 (scan appends to .git/config: both read-only tests failed) and 14.2
(a 6 second delay: "scan took 6117 ms"; the first try, one git process per
object, did not fail, because only 100 distinct shas exist).

First dogfood find: graveyard scan in this repo found the pre-amend "add typed git
errors", 994a47f. I checked it with plain git before writing this. git cat-file -t
994a47f is commit, no branch contains it, and the HEAD reflog shows "commit: add
typed git errors" at 06:19:41 +0545 and "commit (amend): add typed git errors" at
06:19:49 +0545, which made 056cfca. The scanner prints killer "commit (amend): add
typed git errors" (the whole reflog subject, which starts with "commit (amend)"),
died 2026-11-17 00:34 UTC, and about 26 days left on 2026-11-21.

End-of-build check on the sandbox (npm run sandbox, then the CLI inside it): each
fixture disaster has the right kind, killer, died-at, time left and state. I did
not trust the scanner for this. A script read the expected values with plain git:
reflog times from git log -g --date=unix, loose object times with stat, and the
30 day and 2 week lengths from the defaults, then compared them with the --json
output. All 8 disasters match, and the 2 worktree HEADs are not graves. The check
also found a real bug: time left was rounded down, so a ghost with 2 days left
read "about 1 day". Rounding up fixed it and keeps the label in step with the
dying cut-off (commit c3dc724, test first).

Spec drift fixed in design.md: src/reach.js, ^<sha> lines on stdin, refs/stash
reflog entries reachable but never candidates, src/tree-walk.js (added in 6.2,
removed in 10.2), readCounts() in batch.js, the ghost source pair with blobs at both
ends, pickNewest and parseLsTree in ghosts.js, args.js, time-left.js, diffs.js,
show.js, the output format, and the error table. requirements.md R6.2 now says the
ward id is the last ref segment.

Kiro features used:
- Spec-driven work: requirements.md, design.md and tasks.md in .kiro/specs/scanner,
  one box ticked per commit.
- Steering files with inclusion: always for the style, tech, structure and git rules.
- Hooks for git guarding, style and tests (see the record above).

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

## 2026-11-25 - ward (branch feat/ward)

The ward spec (chore/ward-spec, merged into develop as e29c862) has four files of
under 500 lines each: requirements.md and requirements-2.md, design.md and
design-2.md, then tasks.md and tasks-2.md. The first draft of the requirements and
the design were over the 500 line limit of the structure rules and were split in
b9effcc..7a61fe2. Tasks were then reordered by hand: the shim last, as the cut line.

Built on feat/ward, one task per commit, red first (sections 0 to 7 and 13.1, 13.2):
- the shared test helpers (ward-env, ward-fakes, workTreeDigest, a sha-256 repo);
- the pure check: git-options.js, git-call.js, destructive.js and shell-split.js,
  with fast-check properties and a test against real git for option prefixes;
- names and messages (ward-name.js, ward-message.js) and the scanner parser for
  "ward snapshot: <reason>" and "detached at <sha7>" (wards.js, R14);
- the two runners (ward-read.js, ward-write.js) and the snapshot (ward-snapshot.js);
- graveyard ward snapshot, wired through args.js and cli.js.
A real run in a temp repo made a ward and printed the revive line.

Not built: ward run, ward hook, ward install, ward list, ward delete, the shim, the
promise-tag and import-graph tests of 13.3 to 13.5, the fixture change of 14 and the
sandbox check. Their tasks are unticked in tasks-2.md and the README says planned.
The disaster fixture still builds its ward with plumbing and an epoch-second ref name.

What the tests found:
- Task 3.6 failed first on "git.exe": the splitter only knew the name git.
- 4.8 changed parseWard to return a reason field, so two old deepEqual tests and the
  property test in test/wards.test.js were updated in the same commit.
- A mutation of the hooksPath flag made the hook test fail (caught); a second
  mutation attempt with a relative hooksPath hung the run, so it was replaced by
  removing the flag.
- Tests that passed first time got a mutation check where one was cheap: 2.4, 2.5,
  2.12, 2.14, 3.2, 3.3, 3.9, 5.2, 5.6, 5.7, 5.8, 5.11, 6.4, 6.5, 6.6, 6.17, 6.20.
  Git-behavior tests (ignored files, gitlinks, odd paths) have no mutation.

Test runs: npm test gave 420 of 420 in the agent's own shell, not under env -i. Run
it once in your plain shell.

Hooks: guard-git, style-check and tests-on-stop ran during this build. Run counts in
~/.kiro/crew/hooks.json: guard-git 805 -> 898, style-check 702 -> 794, tests-on-stop
23 -> 28, last status ok for all three. I read these from the file, not from the chat.

Kiro features used:
- Spec-driven work: six spec files in .kiro/specs/ward, one box ticked per commit.
- Steering files with inclusion: always for the style, tech, structure and git rules.
- The three repo hooks (guard-git, style-check, tests-on-stop) on every call.

## 2026-12-01 - ward, part 2: run, hook and install (branch feat/ward)

Built on feat/ward, one task per commit, red first: sections 8 (ward-judge.js,
ward-guard.js, ward-run.js), 9 (ward-payload.js, ward-hook.js), 10 (ward-install.js),
13.3 to 13.5 (the import-graph, read-only and network tests) and 14 (the fixture ward
now comes from the real snapshot code, through test/fixtures/run-snapshot.js).
graveyard ward run, ward hook and ward install --kiro work from the CLI. Three
commits are not in tasks-2.md: wiring run, hook and install into ward-cli.js, and two
test fixes listed below. install --claude is written and tested but was not tried
inside Claude Code.

A real run in a temp repo: ward install --kiro wrote .kiro/hooks/graveyard-ward.json
and a second run printed "already installed"; ward hook with a Kiro payload and ward
run -- git reset --hard each made a ward, printed one line on stderr and exited 0 and
with the command's own code; graveyard scan listed both.

Not built: the shim (section 11), ward list and ward delete (section 12). 15.1 and
the design drift were done after this entry, before the merge. 15.3 was replaced by a
real run of the hook and the revive by hand in a temp repo. Their tasks are unticked and the
README says planned. The drift is applied: design-2.md has a "Changes from the first design" section.

What the tests found:
- 8.15 found a real gap. With a read-only .git/objects, git add skips the file, the
  tree equals HEAD, and the snapshot said "nothing to save", so the guard printed
  nothing and the reset would have destroyed the edit without a word. snapshot() now
  returns the unreadable list on the "nothing" and "saved" results too, and the guard
  prints the "could not read" line.
- The task 14.4 text wants all eleven promise tags to have a test. The shim and
  list tags (R10.8, R10.11, R10.12, R11.6) have no module yet, so the test requires
  them only once src/ward-shim.js or src/ward-list.js exists.
- The task 14.5 text says every ward-* test file imports ward-env.js. Pure parser
  tests have no git, so the check applies to files whose imports reach ward-exec.js.
  ward-read.test.js and ward-write.test.js were changed to use makeWardEnv.
- Counting graveyard-ward-* folders in the shared temp folder was flaky when other
  test files ran at once. The guard and hook tests now set a private TMPDIR.
- Under env -i with TMPDIR=/tmp the install tests failed: /tmp is a symlink on macOS
  and git reports the real path of the top. The tests now use realpath.
- The README commit 5aa06ca was committed while its test was red (the planned
  paragraph named "ward run"). 1e8f8e4 fixed the wording. tc.sh does not run tests.
- 8.10 hung first: the fake program read stdin that the test runner kept open.
- Tests that passed first time got a mutation check, and each one failed: 8.8
  (timer), 8.9, 8.14, 8.16, 8.17, 9.3, 9.6, 10.3, 10.9, 10.10, 13.3, 13.4, 13.5, 14.3,
  14.4.

Test runs: npm test gave 473 of 473 under env -i HOME=... PATH=... TMPDIR=/tmp, and
473 of 473 in the agent's own shell. Run it once in your plain shell.

Hooks: guard-git, style-check and tests-on-stop ran during this build. Run counts in
~/.kiro/crew/hooks.json when read: guard-git 898 -> 1025, style-check 794 -> 921,
tests-on-stop 28 -> 29, last status ok for all three. I read these from the file,
not from the chat.

## 2026-12-02 - cemetery ui (branch feat/ui)

Built tasks 1.1 to 9.2 of .kiro/specs/ui/tasks.md, one commit per task, test first.
graveyard ui serves the page on 127.0.0.1:4747 with a Host check, a per-run token,
CSP headers and a fixed file list; three.js comes from node_modules. The page is a
plain list first (the walking skeleton), then a three.js scene drawn only from
visualFor, a pure function with property tests. Revive goes through an in-page
confirm, a beam and a rise, then shows the next commands from the server.

What the tests and screenshots found:
- Two ward promise tests broke once src/ui/ existed: one read the folder as a file,
  one banned node:http everywhere in src. Both are scoped now; only ui-server.js may
  import a network module, and a test checks that.
- The detail and revive routes refused ward ids. The id check now takes w:<name>.
- Stones never glowed. In the fragment shader three defines USE_COLOR for instance
  colors, not USE_INSTANCING_COLOR, so the glow and the red pulse were skipped. Seen
  only in a screenshot; the fix is in stones.js.
- The load failure line said "Run graveyard ui again" twice. Test first, then fixed.
- The picked stone sat under the side panel. The view now shifts and the camera
  target glides to the stone.
- A 4.2 mutation check (no stop after a cut file) passed at first; a property test
  was added that fails on it.
- Tests that passed first time got a mutation check, and each one failed after that.

Screenshots: docs/screenshots/before/ui-00 to ui-13 (moved there on 2026-12-02), taken with a headless Chromium driven
over the DevTools protocol from a scratch script, against npm run sandbox, an empty
repo and a repo whose .git was removed under a running server. The Kiro browser tool
could not start (its Chromium is not installed), and the system Chrome crashed in
the agent sandbox, so the shots use the Playwright headless shell with --no-sandbox.
Not checked by a human eye in a real browser yet.

Design drift is listed in design-2.md under "Changes from the first design".

Test runs: npm test gave 613 of 613 in the agent's own shell, and 613 of 613 under
env -i HOME=... PATH=... TMPDIR=/tmp. Run it once in your plain shell.

Hooks: run counts in ~/.kiro/crew/hooks.json when read at the end of this build:
guard-git 1638, style-check 1316, tests-on-stop 36, last status ok for all three.
The counts at the start of this build were not read, so the part of these runs that
belongs to feat/ui is not known. I read these from the file, not from the chat.

## 2026-12-02 - scene polish (branch feat/scene-polish)

Six changes from .kiro/specs/ui/tasks-2.md, after feat/ui was merged into develop as
e1b91f8. The first build's screenshots moved to docs/screenshots/before/; the after
set is in docs/screenshots/.

- P1 framing.js fits the camera to the shown stones (property test: every stone is
  in view for any count and aspect).
- P2 and P3 share one commit: the moon is two camera-facing sprites with a soft
  halo, and the beam is two camera-facing planes with an alpha map that softens the
  sides and fades the top. Both alpha maps are made in code (glow.js).
- P4 the panel pads the page on wide screens, so the list and scene sit beside it,
  and the scene is sticky, so arrow keys in the list keep it on screen.
- P5 epitaphs: the newest commit subject (or the headline) on a plaque at each
  stone, wrapped to 3 lines of 18 ASCII characters, one texture atlas and one
  InstancedMesh for all text.
- P6 a warm lantern walks to the focused row or hovered stone, else the picked one.

What the screenshots and tests found:
- Alpha maps came out as solid squares: three reads an alpha map from the green
  channel, and the code had put the alpha only in the alpha channel.
- Two page scripts had a duplicate name (moon in night.js, focus in scene.js) that
  broke the whole 3D view. A new test parses every page script with node --check;
  it caught the second one before a screenshot did.
- P4 hid the hover card behind the sticky scene. Fixed with z-index in bc2a61f.
- With the panel open the scene is about 720 pixels wide, so the stones and the
  epitaphs get small again, and the tabs wrap to two lines.
- The beam's bottom edge is still a straight line where it meets the ground.

Test runs: npm test gave 628 of 628 in the agent's own shell.

Hooks: run counts in ~/.kiro/crew/hooks.json at the end: guard-git 1790,
style-check 1416, tests-on-stop 37, all ok (at the end of feat/ui: 1638, 1316, 36).
guard-git refused one commit on develop during this work, before feat/scene-polish
existed. I read these from the file, not from the chat.

P7, added before the merge: the fit now includes the plaques, with a 5 percent margin
(property test, red first: plaque corners fell outside). The scene refits whenever
its width changes, so opening or closing the panel keeps every stone and plaque in
view. The pan to the picked stone is gone, because it pushed edge stones out; the
ring and the lantern mark the picked stone instead. The tabs stay on one line and
scroll sideways. Retook ui-01, ui-02 and ui-06.

After the merge of feat/scene-polish (18ac188), npm test on develop failed once: the
new framing property found a case (seed 464956680: two stones, aspect 0.73, one 3.6
tall) where the top of a tall stone sat at the edge of the view. The fit ignored the
lean, which moves a stone's top sideways by up to height * sin(MAX_LEAN). The test
now checks the leaning top and pins that seed (red first), and framing.js fits it.
Fixed on fix/framing-lean; ui-01, ui-02 and ui-06 retaken.

## 2026-12-02 - readme (branch chore/readme)

Wrote README.md in the 11 sections asked for and filled in package.json (version 0.1.0,
description, keywords, repository, homepage, bugs). Docs only; no src change.

Every command in the README was run in ../graveyard-sandbox (rebuilt with npm run
sandbox) before it was written down: scan and its flags, show, revive (text, --json, bad
id), ward snapshot, ward run, ward hook, ward install --kiro and --claude, ui --no-open
(GET / gave 200, a wrong Host header gave 403), and the manual ward delete with
git update-ref -d. The outputs in the README are those outputs.

What the run found:
- graveyard ward list and graveyard ward shim print nothing and exit 0. The args parser
  accepts them and no code handles them. graveyard ward delete prints a usage line.
  They are not built; the README says so. Not fixed here.
- graveyard ward snapshot prints "Kept until you run graveyard ward delete <id>", but
  ward delete is not built. Not fixed here.
- The GitHub main branch is the old build (11 files in src, different scan output).
  npx github:dhitalkamal/git-graveyard and a plain git clone get that build, not
  develop. Both lines in the README only match this README after develop reaches main
  and is pushed.
- The task asked for screenshots in docs/screenshots/after/. That folder does not
  exist; the after set is docs/screenshots/ui-*.png, so the README uses ui-01-scene.png.
- The demo link in the README is a placeholder until prompt 16.

Hooks: counts not re-read in this step. The README quotes the last counts in this
journal (guard-git 1790, style-check 1416, tests-on-stop 37).

test/readme.test.js pinned the old README layout (a "Planned, not built yet" paragraph
and a "## Cemetery" heading), so two tests went red when the README was rewritten. They
now check the new layout: the Wards section, the "Git shim" and "Limits" subsections,
the "graveyard ui" subsection, and a new test for the section order and the screenshot
before the story. npm test: 630 of 630, three runs in a row in the agent's own shell
and once under env -i HOME=... PATH=... TMPDIR=/tmp. Run it once in your plain shell.

Two fixes before the merge, test first:
- ward list, ward delete, ward shim and ward unshim now print "graveyard ward <action>
  is not built yet. See README, Wards." on stderr and exit 1 (they used to print nothing
  and exit 0, or a usage line). ward-args.js returns the bare action for them and no
  longer parses their arguments; ward-cli.js prints the line. The old parsers for
  --dir and delete <id> are removed and come back with sections 11 and 12.
- ward snapshot's last line is now "Remove it with: git update-ref -d
  refs/graveyard/ward/<id>", plain git that works today. It replaces the "Kept until
  you run graveyard ward delete" line, which pointed at a command that is not built.
  README, requirements-2.md R6.9, design-2.md and tasks.md quote the new line.
The two "not fixed here" items above are fixed by these.
