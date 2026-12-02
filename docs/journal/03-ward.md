# Build journal: ward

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
