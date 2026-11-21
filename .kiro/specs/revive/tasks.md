# Tasks: revive

Build order, top to bottom. Each task is one red-green cycle: write the named test,
run it, see it fail for the right reason, write the smallest code that passes, run
npm test. R numbers point at requirements.md, "Design:" points at a section of
design.md.

One branch, feat/revive, for the whole build, one commit per task. Before task 1.1:
merge chore/revive-spec into develop with git merge --no-ff after the user says
ok, then branch feat/revive from develop. Merge feat/revive into develop once,
after all tasks pass and the user says ok.

Rules for every task:
- Tests build throwaway repos under os.tmpdir() and never touch the cwd repo or the
  user's global config (R10.1).
- Commands that write go through src/gitw.js only.
- A test that proves a promise puts its tag at the start of its title, such as
  "[R5.6] ..." (R10.2). Tasks name the tags where it matters.
- Tasks 8.x change the scanner. Task 8.11 updates its spec in the same branch.

## 1. The write runner

gitw.js is the only file that starts a git command that writes.

- [x] 1.1 gitw.js runs only the five allowlisted commands
  - Covers: R9.2, R5.3
  - First failing test: test/gitw.test.js "refuses git checkout before it starts
    git" (a fake git on PATH proves nothing was spawned)
- [x] 1.2 gitw.js index guard for read-tree, update-index and write-tree
  - Covers: R9.3
  - First failing test: test/gitw.test.js "refuses read-tree when GIT_INDEX_FILE
    is unset"
  - Then one test per case: a path in the repo, a path in os.tmpdir() outside
    the temp directory, a ".." path, a relative path, a symlinked directory, a
    symlinked index file. Each fails first, then passes.
- [x] 1.3 gitw.js puts hooks and signing off on every call
  - Covers: R5.6, R5.7
  - First failing test: test/gitw.test.js "every call starts with -c
    core.hooksPath=/dev/null and -c commit.gpgsign=false" (fake git prints its
    argv)
- [x] 1.4 gitw.js accepts update-ref in one form only
  - Covers: R4.3, R5.5, R9.2
  - First failing test: test/gitw.test.js "refuses update-ref with a non-zero
    old value"
  - Then: refuses a ref outside refs/heads/graveyard/, refuses a missing -m,
    refuses a message that does not start with "graveyard: revive ", accepts the
    exact form, and a real-git test "the new branch reflog first line is
    graveyard: revive <id>".
- [x] 1.5 gitw.js identity fallback, and no inherited GIT_INDEX_FILE
  - Covers: R8.8
  - First failing test: test/gitw.test.js "commit-tree uses Graveyard
    <graveyard@localhost> when git var fails"
  - Also: a GIT_INDEX_FILE in the caller environment never reaches commit-tree
    or update-ref.
- [x] 1.6 scan and show cannot reach gitw.js
  - Covers: R9.1
  - First failing test: test/read-only.test.js "no import path from scan.js or
    show.js to gitw.js"
  - Mutation check, as in scanner 11.5: add a temporary import of gitw.js to
    scan.js, see the test fail, remove it.

## 2. Test helpers

Shared builders in test/fixtures/, no copies in test files.

- [x] 2.1 repo-states.js builds an unborn repo, a detached repo, a bare repo, a linked worktree repo and a no-identity repo
  - Covers: R10.3
  - First failing test: test/repo-states.test.js "the unborn repo has no commits
    and HEAD names an unborn branch"
  - One builder per state, one test each. All repos live under os.tmpdir() and
    use GIT_CONFIG_GLOBAL at the null device.
- [x] 2.2 protected-state.js snapshots and compares HEAD, index bytes, status and refs
  - Covers: R5.1, R10.3
  - First failing test: test/protected-state.test.js "compare reports one
    changed index byte"
  - It runs git status once with GIT_OPTIONAL_LOCKS=0 before it records. compare
    takes an allowed list of new refs.

## 3. Pure parts

No git in these tasks.

- [x] 3.1 branch-name.js builds graveyard/<kind>-<sha7>
  - Covers: R4.1
  - First failing test: test/branch-name.test.js "property: the base name passes
    git check-ref-format for every kind and sha"
- [x] 3.2 branch-name.js lists suffix candidates
  - Covers: R4.2
  - First failing test: test/branch-name.test.js "candidates are base, base-2,
    base-3 in order and never repeat"
- [x] 3.3 branch-name.js recoveredPath
  - Covers: R3.2, R3.3, R8.10
  - First failing test: test/branch-name.test.js "a guessed path goes under
    recovered/<sha7>/"
  - Then: no guess gives blob.txt; a guess with "..", a leading "/", a ".git"
    part or a NUL gives blob.txt; property: the result never leaves
    recovered/<sha7>/ and keeps spaces, newlines and a leading dash.
- [x] 3.4 revive-plan.js plans lost commits, deleted branch and ward
  - Covers: R1.1, R1.2, R1.3, R1.4
  - First failing test: test/revive-plan.test.js "a lost commits plan targets
    the newest commit and builds no commit"
- [x] 3.5 revive-plan.js plans stash and ghost, with message and trailer
  - Covers: R2.1, R2.6, R3.7
  - First failing test: test/revive-plan.test.js "a stash message ends with
    Graveyard-Revived: <full stash sha> as its own paragraph"
  - Property: git interpret-trailers --parse on the message returns exactly the
    one trailer.

## 4. Branch creation

Real git in a throwaway repo; hooks and signing are off through gitw.js.

- [x] 4.1 branch-write.js creates the branch at the target
  - Covers: R4.3
  - First failing test: test/branch-write.test.js "creates
    refs/heads/graveyard/lost-commits-1a2b3c4 at the target with the reflog
    message"
- [x] 4.2 branch-write.js takes the next free suffix
  - Covers: R4.2
  - First failing test: test/branch-write.test.js "a taken name gives -2, then
    -3"
- [x] 4.3 branch-write.js survives a name taken between tries
  - Covers: R4.4
  - First failing test: test/branch-write.test.js "a ref created after the first
    try makes it use -2" (the runner is wrapped to create the ref just before
    the first update-ref)
  - Also: the existing branch keeps its old sha.
- [x] 4.4 branch-write.js reports a blocking ref
  - Covers: R4.5
  - First failing test: test/branch-write.test.js "a branch called graveyard
    blocks the name and the error names it"
- [x] 4.5 branch-write.js stops after 1000 names
  - Covers: Design: Branch creation
  - First failing test: test/branch-write.test.js "gives NoFreeName when 1000
    candidates are taken" (fake runner that always says taken)

## 5. Recovery commits

recovery.js, with a temporary index. Each test also checks that the temp directory is the only place the index lived.

- [x] 5.1 ghost commit: HEAD tree plus one file, parent HEAD
  - Covers: R3.1, R3.5
  - First failing test: test/recovery.test.js "the ghost commit tree is the HEAD
    tree plus recovered/<sha7>/<path>"
  - Check with git diff-tree: exactly one added path, every other path
    unchanged.
- [x] 5.2 ghost commit leaves the work tree alone
  - Covers: R3.9
  - First failing test: test/recovery.test.js "the recovered file is not written
    to the work tree"
- [x] 5.3 ghost commit refuses a clashing path
  - Covers: R3.6
  - First failing test: test/recovery.test.js "fails with PathClash when HEAD
    has the path with other content and creates nothing"
  - Then: a file where a directory must go, a tree at the full path, and the
    same blob at the same path (allowed).
- [x] 5.4 ghost commit on an unborn HEAD is a root commit
  - Covers: R8.3
  - First failing test: test/recovery.test.js "an unborn HEAD gives a root
    commit with only the recovered file"
- [x] 5.5 stash commit: stash tree, parent is the stash first parent
  - Covers: R2.1, R2.2
  - First failing test: test/recovery.test.js "the stash recovery commit has the
    stash tree and the first parent as its only parent"
- [x] 5.6 stash commit adds the untracked files
  - Covers: R2.3, R2.8
  - First failing test: test/recovery.test.js "git diff parent..recovery lists
    the tracked changes and the untracked file, nothing else"
- [x] 5.7 stash commit keeps the tracked entry on a path clash
  - Covers: R2.4
  - First failing test: test/recovery.test.js "an untracked path equal to a
    tracked path keeps the tracked blob"
  - Then the file/directory clash both ways; the skipped count is returned.
- [x] 5.8 recovery.js never reads or locks the real index
  - Covers: R2.5, R3.4
  - First failing test: test/recovery.test.js "builds a stash commit when
    .git/index is a directory"
  - Same test for a ghost commit.

## 6. revive end to end

revive.js on the disaster fixture and the repo-states builders. Each test also runs the protected-state compare unless the task says otherwise.

- [x] 6.1 revive refuses a bare repository
  - Covers: R8.5
  - First failing test: test/revive.test.js "a bare repo gives BareRepo with the
    documented message and creates nothing"
- [x] 6.2 revive passes NotARepo and GitMissing through
  - Covers: R8.6, R8.7
  - First failing test: test/revive.test.js "outside a repo the message is not a
    git repository: <dir>. Run graveyard from inside a repo."
- [x] 6.3 revive fails clearly on an unknown or ambiguous id
  - Covers: R7.2, R7.3
  - First failing test: test/revive.test.js "an ambiguous id lists every
    candidate with kind and headline and creates nothing"
  - Then the unknown id message.
- [x] 6.4 revive a lost commits grave
  - Covers: R1.1, R1.4, R7.1
  - First failing test: test/revive.test.js "the 3-commit reset grave is revived
    on graveyard/lost-commits-<sha7> at the newest commit with no new commit"
- [x] 6.5 revive resolves ids from a scan with remotes on
  - Covers: R7.1
  - First failing test: test/revive.test.js "the id of the force-pushed remote
    grave from scan --remotes can be revived"
- [x] 6.6 revive a deleted branch grave
  - Covers: R1.2
  - First failing test: test/revive.test.js "the deleted feature branch is
    revived at its old tip"
- [x] 6.7 revive a ward snapshot grave
  - Covers: R1.3
  - First failing test: test/revive.test.js "a ward grave is revived at the ward
    commit"
- [x] 6.8 revive fails when the object was pruned
  - Covers: R1.5
  - First failing test: test/revive.test.js "a pruned target gives Pruned, exit
    1 and no branch"
- [x] 6.9 revive a dropped stash grave
  - Covers: R2.7, R2.8
  - First failing test: test/revive.test.js "the stash branch tip is the
    recovery commit and holds the untracked file"
- [x] 6.10 revive a ghost grave
  - Covers: R3.8, R3.2, R3.3
  - First failing test: test/revive.test.js "the ghost branch holds
    recovered/<sha7>/<guessed path>, and blob.txt when there is no guess"
- [x] 6.11 revive removes its temp directory
  - Covers: R5.2
  - First failing test: test/revive.test.js "the temp directory is gone after
    success and after a failure"
  - The test spies on fs.mkdtemp results through an injected tmpdir.
- [x] 6.12 revive leaves protected state alone, success and failure
  - Covers: R5.1, R5.9
  - First failing test: test/revive.test.js "HEAD, index bytes, status and refs
    are unchanged for every kind"
  - Then the failure case: BranchBlocked after the stash commit was built leaves
    the same protected state, and the recovery objects still exist.
- [x] 6.13 revive runs no forbidden git command
  - Covers: R5.3
  - First failing test: test/revive.test.js "a git shim on PATH logs no
    checkout, switch, reset, restore or index write outside GIT_INDEX_FILE"
- [x] 6.14 revive writes only the recovery objects and one ref
  - Covers: R5.4, R5.5
  - First failing test: test/revive.test.js "a stash revive adds exactly one
    commit, the new trees, and one ref"
  - Count objects with count-objects -v and git rev-list --objects --all before
    and after.
- [x] 6.15 revive runs no hook
  - Covers: R5.6
  - First failing test: test/revive.test.js "[R5.6] a reference-transaction hook
    that writes a marker file never runs"
  - Run all five kinds. Control: a plain git update-ref in the same repo does
    write the marker, so the test cannot pass because the hook is broken.
- [x] 6.16 revive changes no config and signs nothing
  - Covers: R5.7
  - First failing test: test/revive.test.js "config bytes are unchanged and a
    gpg.program that writes a marker is never run"
  - Set commit.gpgsign=true and gpg.program to a script that writes a marker.
- [x] 6.17 revive says when the recovery commit is unsigned
  - Covers: R5.8
  - First failing test: test/revive.test.js "with commit.gpgsign=true the result
    has unsigned true"
- [x] 6.18 revive on a detached HEAD
  - Covers: R8.1
  - First failing test: test/revive.test.js "a ghost on a detached HEAD sits on
    the detached commit and HEAD does not move"
- [x] 6.18a scan skips the all-zero HEAD of an unborn worktree
  - Covers: R8.2 (the scan fix that 6.19 asked for)
  - First failing test: test/refs.test.js "an unborn worktree HEAD of all zeros
    is not a live sha"
- [x] 6.19 revive on an unborn HEAD
  - Covers: R8.2
  - First failing test: test/revive.test.js "lost commits, deleted branch, stash
    and ward are revived in a repo whose HEAD is unborn"
  - Scan must work there too; if it does not, fix scan first in its own task.
- [x] 6.20 revive in a linked worktree
  - Covers: R8.4
  - First failing test: test/revive.test.js "the branch lands in the shared refs
    and both worktrees keep HEAD, index and status"
- [x] 6.21 revive with no author identity
  - Covers: R8.8
  - First failing test: test/revive.test.js "a stash revive in a repo with no
    identity is authored by Graveyard <graveyard@localhost>"
- [x] 6.22 revive in a sha-256 repo
  - Covers: R8.9
  - First failing test: test/revive.test.js "a sha-256 repo gets a 64 character
    zero old id and a working branch"
  - Skip with a clear message when the installed git cannot make sha-256 repos.
- [x] 6.23 revive keeps odd file names exact
  - Covers: R8.10
  - First failing test: test/revive.test.js "a ghost whose guessed path has a
    space, a newline and a leading dash is recovered under that exact name"

## 7. Output and CLI

- [x] 7.1 args.js parses revive
  - Covers: R7.4, R7.5, R7.6
  - First failing test: test/args.test.js "revive with no id is a UsageError
    with the usage line"
  - Then two ids, and an unknown option naming it and listing --json.
- [x] 7.2 revive-format.js prints branch, id, kind, target and the next commands
  - Covers: R6.1, R6.2
  - First failing test: test/revive-format.test.js "prints git switch, git diff
    and git cherry-pick with the real branch and target"
- [x] 7.3 revive-format.js prints the cherry-pick range for several commits
  - Covers: R6.3
  - First failing test: test/revive-format.test.js "a 3-commit grave also prints
    git cherry-pick <base7>..<newest7>"
  - A root-commit grave leaves the range line out.
- [x] 7.4 revive-format.js prints the recovered file for a ghost
  - Covers: R6.4
  - First failing test: test/revive-format.test.js "a ghost result prints
    recovered file: <path>"
- [x] 7.5 revive-format.js prints no time left
  - Covers: R6.5
  - First failing test: test/revive-format.test.js "[R6.5] the output has no
    time left, estimate or state"
- [x] 7.6 revive-format.js --json
  - Covers: R6.7
  - First failing test: test/revive-format.test.js "json is one object with
    branch, id, kind, target and next"
- [x] 7.7 revive-format.js unborn and unsigned variants
  - Covers: R5.8, Design: Output
  - First failing test: test/revive-format.test.js "an unborn HEAD prints git
    log <branch> and no git diff or cherry-pick line"
  - Then the line "recovery commit is unsigned.".
- [x] 7.7a revive returns commitCount, base and unborn for the formatter
  - Covers: R6.3, Design: Output
  - First failing test: test/revive.test.js "the result carries the commit count,
    the base of the range and the unborn flag"
- [x] 7.8 cli.js runs revive
  - Covers: R6.6, R7.7, R7.4
  - First failing test: test/cli.test.js "graveyard revive <id> in the fixture
    prints the branch and exits 0"
  - Then: a scan warning reaches stderr; no id exits 1; ReviveError exits 1;
    IndexGuard and GitRefused exit 2 (Design: Errors).

## 8. Scanner changes (R11)

These tasks change the scanner. Each ends with the scanner tests still green.

- [x] 8.1 raised.js parses the for-each-ref trailer output
  - Covers: R11.1
  - First failing test: test/raised.test.js "property: format then parse returns
    the same refs, shas and trailer values"
- [x] 8.2 raised.js marks raised graves
  - Covers: R11.2, R11.4, R11.6, R11.9
  - First failing test: test/raised.test.js "a grave whose key is in a trailer
    gets raisedOn the first branch in refname order"
  - Then: ward matched by tip; a trailer on a branch outside
    refs/heads/graveyard/ is ignored; unmatched graves get raisedOn null;
    property: marking changes no other field.
- [x] 8.3 scan.js reads the raised refs with one call
  - Covers: R11.1, R11.6
  - First failing test: test/scan-raised.test.js "scan marks a stash raised when
    a graveyard branch tip carries its trailer, using one extra for-each-ref"
  - The branch is built by hand with commit-tree in the test. Every record has
    raisedOn.
- [x] 8.4 filters.js hides raised graves unless all
  - Covers: R11.3
  - First failing test: test/filters.test.js "raised graves are dropped without
    all and kept with it"
  - Then: a raised grave never passes dying; sort dying puts it with never.
- [x] 8.5 args.js and format.js: --all and "raised on <branch>"
  - Covers: R11.5
  - First failing test: test/args.test.js "scan accepts --all, show and revive
    do not"
  - Then test/format.test.js "a raised grave prints raised on <branch> in place
    of time left and state" and "json state is raised and raisedOn is the
    branch".
- [x] 8.6 show resolves a raised grave
  - Covers: R11.3
  - First failing test: test/show.test.js "show <id> of a raised stash prints
    it"
- [x] 8.7 lost commits and deleted branches vanish from scan after revive
  - Covers: R11.7
  - First failing test: test/scan-raised.test.js "after revive the 3-commit
    grave and the deleted branch grave are not listed even with --all"
- [x] 8.8 a revived ghost vanishes from scan
  - Covers: R11.8
  - First failing test: test/scan-raised.test.js "after revive the ghost blob is
    reachable and is not listed"
- [ ] 8.9 the raised cycle for a stash
  - Covers: R11.2, R11.11
  - First failing test: test/scan-raised.test.js "a revived stash is hidden,
    listed with --all as raised on <branch>, revivable again, and listed as
    dying again after the branch is deleted"
- [ ] 8.10 a commit on top of a revived branch brings the grave back
  - Covers: R11.10
  - First failing test: test/scan-raised.test.js "after a commit on the revived
    branch the stash grave is listed again (known limit)"
- [ ] 8.11 scanner spec files updated
  - Covers: Design: Scanner changes
  - First failing test: test/spec-sync.test.js "scanner requirements.md and
    design.md name raisedOn, --all and the trailer for-each-ref line"
  - Edit scanner/requirements.md R6.1 and R8, scanner/design.md data model, git
    commands and pipeline step 10 as listed in revive/design.md.

## 9. Closing checks

- [ ] 9.1 branch names across repeated revives
  - Covers: R4.1, R4.6
  - First failing test: test/revive.test.js "a stash revived twice gets
    graveyard/dropped-stash-<sha7> then -2, the first branch unchanged"
  - Needs section 8: the second revive finds the raised grave.
- [ ] 9.2 scan and show stay read-only after revive exists
  - Covers: R9.4
  - First failing test: test/read-only.test.js "scan and show after a revive
    leave refs, index, config and work tree byte for byte unchanged"
- [ ] 9.3 promise tests carry their tags
  - Covers: R10.1, R10.2
  - First failing test: test/promises.test.js "test titles with [R4.3], [R5.1],
    [R5.6], [R6.5], [R7.3], [R9.3] and [R11.1] exist"
  - Rename the titles of the tests that prove these promises to start with the
    tag, then the test passes. R10.1 is checked by a second test: no test file
    under test/ named revive* touches process.cwd() as a repo.
- [ ] 9.4 verify: npm test green in a plain shell, style and size checks
  - First failing test: none (verification task)
  - Run npm test in a plain shell outside the agent sandbox and report it. Run
    LC_ALL=C grep -n '[^ -~]' on changed files, and scripts/check-size.mjs.
    Write the build journal entry. Then ask the user for ok before merging
    feat/revive into develop with --no-ff.

## Coverage

Every criterion of requirements.md and the tasks that cover it. A script checked that no criterion is missing.

| Requirement | Criterion: tasks |
|---|---|
| R1 | 1: 3.4, 6.4; 2: 3.4, 6.6; 3: 3.4, 6.7; 4: 3.4, 6.4; 5: 6.8 |
| R2 | 1: 3.5, 5.5; 2: 5.5; 3: 5.6; 4: 5.7; 5: 5.8; 6: 3.5; 7: 6.9; 8: 5.6, 6.9 |
| R3 | 1: 5.1; 2: 3.3, 6.10; 3: 3.3, 6.10; 4: 5.8; 5: 5.1; 6: 5.3; 7: 3.5; 8: 6.10; 9: 5.2 |
| R4 | 1: 3.1, 9.1; 2: 3.2, 4.2; 3: 1.4, 4.1; 4: 4.3; 5: 4.4; 6: 9.1 |
| R5 | 1: 2.2, 6.12; 2: 6.11; 3: 1.1, 6.13; 4: 6.14; 5: 1.4, 6.14; 6: 1.3, 6.15; 7: 1.3, 6.16; 8: 6.17, 7.7; 9: 6.12 |
| R6 | 1: 7.2; 2: 7.2; 3: 7.3; 4: 7.4; 5: 7.5; 6: 7.8; 7: 7.6 |
| R7 | 1: 6.4, 6.5; 2: 6.3; 3: 6.3; 4: 7.1, 7.8; 5: 7.1; 6: 7.1; 7: 7.8 |
| R8 | 1: 6.18; 2: 6.19; 3: 5.4; 4: 6.20; 5: 6.1; 6: 6.2; 7: 6.2; 8: 1.5, 6.21; 9: 6.22; 10: 3.3, 6.23 |
| R9 | 1: 1.6; 2: 1.1, 1.4; 3: 1.2; 4: 9.2 |
| R10 | 1: 9.3; 2: 9.3; 3: 2.1, 2.2 |
| R11 | 1: 8.1, 8.3; 2: 8.2, 8.9; 3: 8.4, 8.6; 4: 8.2; 5: 8.5; 6: 8.2, 8.3; 7: 8.7; 8: 8.8; 9: 8.2; 10: 8.10; 11: 8.9 |
