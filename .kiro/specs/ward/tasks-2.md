# Tasks: ward, part 2

Continues tasks.md. The rules and the build order there hold here.

## 8. Judge, guard and run

- [x] 8.1 ward-judge.js picks targets from a line
  - Covers: R2.6, R2.8
  - First failing test: test/ward-judge.test.js "cd app && git -C sub reset --hard
    targets <cwd>/app/sub; two destructive calls in one work tree give one target
    with the first call's text"
- [x] 8.2 ward-judge.js passes --git-dir and --work-tree on
  - Covers: R2.6
  - First failing test: test/ward-judge.test.js "git --git-dir=x/.git
    --work-tree=x reset --hard gives a target whose env holds GIT_DIR and
    GIT_WORK_TREE, resolved against the directory"
- [x] 8.3 ward-judge.js resolves maybe
  - Covers: R1.23
  - First failing test: test/ward-judge.test.js "git checkout src/app.js gives a
    target and git checkout main gives none, in a temp repo with a main branch"
  - Then a remote-only branch name gives a target, and an old git (fake) that fails
    the rev-parse gives a target.
- [x] 8.4 ward-judge.js targets the worktree being removed
  - Covers: R2.7
  - First failing test: test/ward-judge.test.js "worktree remove --force <linked>
    targets the linked worktree; a path that is not a worktree targets the current
    one"
- [x] 8.5 ward-judge.js skips a directory that is not a repo
  - Covers: R8.7
  - First failing test: test/ward-judge.test.js "a destructive call in a directory
    that is not a repo and a cd into a missing directory give no target and no error"
- [x] 8.6 ward-guard.js saves and prints one line
  - Covers: R7.2, R7.3, R7.4
  - First failing test: test/ward-guard.test.js "a destructive call makes a ward and
    prints 'graveyard: saved w:<id> before <text>. Raise it with: graveyard revive
    w:<id>' once; nothing to save and already saved print nothing"
- [x] 8.7 ward-guard.js warns and returns on failure
  - Covers: R12.1
  - First failing test: test/ward-guard.test.js "a failing snapshot prints 'graveyard:
    ward failed: <what happened>. The command runs anyway.' and the guard returns"
- [x] 8.8 ward-guard.js has a deadline
  - Covers: R8.9, R12.4
  - First failing test: test/ward-guard.test.js "with GRAVEYARD_WARD_TIMEOUT_MS=50
    and the slow git the guard returns within a second and warns that it took
    longer than the limit"
  - Then "a value that is not a positive integer is ignored", "the temp directory is
    gone", "the timer does not keep the process alive".
- [x] 8.9 ward-guard.js never throws
  - Covers: R12.6
  - First failing test: test/ward-guard.test.js "an error thrown inside judge is
    caught, warned about and returned"
- [x] 8.10 ward-run.js passes the command through
  - Covers: R7.5, R7.6
  - First failing test: test/ward-run.test.js "[R7.5] the command gets the same
    words, environment, cwd and stdio; its exit code and a signal (128 plus the
    number) come back"
- [x] 8.11 ward-run.js snapshots first
  - Covers: R7.1, R7.2, R7.10
  - First failing test: test/ward-run.test.js "run -- git reset --hard HEAD~1 makes
    a ward before the reset, and the ward holds the unstaged edit the reset removes"
  - Then "git starts for the snapshot only before the command, never after".
- [x] 8.12 ward-run.js handles a command that cannot start
  - Covers: R7.7
  - First failing test: test/ward-run.test.js "an unknown program prints 'command not
    found: <program>. Check the name and PATH.' and returns 127; a file without the
    execute bit returns 126"
- [x] 8.13 ward-run.js needs a command
  - Covers: R7.8
  - First failing test: test/ward-run.test.js "run -- with no words prints the usage
    and returns 1"
- [x] 8.14 ward-run.js starts no git for a command that is not destructive
  - Covers: R7.9
  - First failing test: test/ward-run.test.js "[R7.9] run -- git status and run --
    ls make no snapshot and a logging git sees only the command's own call"
  - Then "git checkout main costs one rev-parse and no snapshot".
- [x] 8.15 a failing snapshot does not stop the command
  - Covers: R12.1
  - First failing test: test/ward-run.test.js "[R12.1] with GRAVEYARD_REAL_GIT set to
    a missing file, a read-only objects folder and a timeout, the command runs and
    its exit code comes back, and one warning line is printed"
- [x] 8.16 the command is never changed
  - Covers: R12.2, R12.3
  - First failing test: test/ward-run.test.js "the arguments, environment, cwd, stdio
    and exit code are unchanged; GRAVEYARD_SHIM_ACTIVE is not in the command's
    environment"
- [x] 8.17 a snapshot starts no ward
  - Covers: R12.5, R5.8
  - First failing test: test/ward-run.test.js "with the shim folder first on PATH,
    the snapshot's own git calls make no second ward"
- [x] 8.18 an unexpected error runs the command
  - Covers: R12.6
  - First failing test: test/ward-run.test.js "an error thrown before the spawn is
    caught, warned about, and the command runs"


## 9. graveyard ward hook

- [x] 9.1 ward-payload.js reads both shapes
  - Covers: R8.2, R8.3, R8.11
  - First failing test: test/ward-payload.test.js "the Kiro shape and the Claude Code
    shape for the same command give the same { command, cwd }"
  - Then "shell, execute_bash, bash and run_command in any case are shells; write
    tools, other events, empty text, bad JSON and arrays give null".
- [x] 9.2 ward-hook.js snapshots and prints one line
  - Covers: R8.4, R8.5
  - First failing test: test/ward-hook.test.js "a Kiro event with git reset --hard
    makes a ward, prints one line on stderr and nothing on stdout"
  - Then the same with the Claude Code event.
- [x] 9.3 ward-hook.js ignores events it does not guard
  - Covers: R8.3
  - First failing test: test/ward-hook.test.js "a git status event, a write event, an
    empty stdin and a payload that is not JSON make no ward and print nothing"
- [x] 9.4 ward-hook.js always exits 0
  - Covers: R8.6, R8.7, R8.8
  - First failing test: test/ward-hook.test.js "[R8.6] the exit code is 0 for a bad
    payload, a missing repo, a missing cwd, a missing git and a failed snapshot"
  - Then "a failed snapshot prints one warning that says the command runs anyway".
- [x] 9.5 ward-hook.js has a deadline and a size limit
  - Covers: R8.1, R8.9
  - First failing test: test/ward-hook.test.js "a payload over 1 MiB does nothing,
    and the slow git ends the hook with a warning and exit 0 within the limit"
- [x] 9.6 ward-hook.js touches only the repo and the temp directory
  - Covers: R8.10
  - First failing test: test/ward-hook.test.js "after a hook run the temp HOME is
    empty and the temp directory of the run is gone"


## 10. graveyard ward install

- [x] 10.1 install --kiro
  - Covers: R9.1, R9.13
  - First failing test: test/ward-install.test.js "install --kiro writes
    .kiro/hooks/graveyard-ward.json with name graveyard-ward, trigger PreToolUse,
    matcher shell, timeout 30, two-space indent, a final newline, ASCII only"
- [x] 10.2 install --claude
  - Covers: R9.2, R9.6
  - First failing test: test/ward-install.test.js "install --claude merges one
    PreToolUse entry with matcher Bash and keeps every other key and every other
    entry; it creates .claude/settings.json and its folder when missing"
- [x] 10.3 the command text
  - Covers: R9.3
  - First failing test: test/ward-install.test.js "both files hold the command
    'graveyard ward hook || true'"
- [x] 10.4 install is idempotent
  - Covers: R9.4, R9.8
  - First failing test: test/ward-install.test.js "a second install prints 'already
    installed' and leaves the bytes and the mtime of both files"
  - Then "an existing entry whose command holds 'graveyard ward hook' counts as
    installed".
- [x] 10.5 install replaces a different Kiro file
  - Covers: R9.5
  - First failing test: test/ward-install.test.js "a graveyard-ward.json with other
    content is replaced and the text says updated"
- [x] 10.6 install refuses a broken settings file
  - Covers: R9.7
  - First failing test: test/ward-install.test.js "a settings.json that is not
    JSON, or is an array, is left as it was, the message names the file and says to
    fix it, and the code is 1"
- [x] 10.7 install writes atomically
  - Covers: R9.9
  - First failing test: test/ward-install.test.js "the file is written through a
    temp file in the same folder and renamed; no temp file stays"
- [x] 10.8 install needs a target
  - Covers: R9.10
  - First failing test: test/ward-install.test.js "--kiro --claude does both;
    neither prints the usage and returns 1"
- [x] 10.9 install writes only its two paths
  - Covers: R9.11, R15.2
  - First failing test: test/ward-install.test.js "the temp HOME stays empty, no
    .gitignore is touched and no other file in the repo changes"
- [x] 10.10 install needs a repo
  - Covers: R9.12
  - First failing test: test/ward-install.test.js "outside a repo install prints the
    message of R6.5 and returns 1"


## 13. Wiring, part 2: the promises

- [x] 13.3 the write runner is out of reach of the reading code
  - Covers: R13.1, R13.2
  - First failing test: test/ward-promises.test.js "the import graph from scan.js,
    show.js, ward-list.js's reads, destructive.js and shell-split.js never reaches
    ward-write.js, gitw.js or revive.js"
  - Then "every git write in src/ward-*.js goes through ward-write.js".
- [x] 13.4 scan, show and list stay read-only
  - Covers: R13.5
  - First failing test: test/ward-readonly.test.js "scan, show and ward list leave
    the protected state unchanged with a ward present"
- [x] 13.5 the network promise
  - Covers: R13.6
  - First failing test: test/ward-promises.test.js "no src/ward-*.js,
    destructive.js, shell-split.js or git-*.js imports node:http, node:https,
    node:net or node:dns"


## 14. Fixture, sandbox and tags

- [x] 14.1 run-snapshot.js
  - Covers: R15.3
  - First failing test: test/disasters.test.js "run-snapshot.js prints the sha and
    the id as JSON for a temp repo with GRAVEYARD_NOW set"
- [x] 14.2 the fixture builds its ward with the real code
  - Covers: R15.3
  - First failing test: test/disasters.test.js "fx.ward.name looks like
    YYYYMMDDTHHMMSS, its commit message is 'ward: git reset --hard HEAD~1' then 'on
    branch main', and its committer date is fx.ward.at"
  - Then the scan and revive tests that use fx.ward pass; tests that counted files
    are updated in the same commit.
- [x] 14.3 the sandbox shows the ward
  - Covers: R15.4
  - First failing test: test/sandbox.test.js "the sandbox run lists the ward as w:
    <name> and git show <sha>:wip-notes.txt prints the saved text"
- [x] 14.4 every promise tag has a test
  - Covers: R15.7
  - First failing test: test/ward-promises.test.js "test titles with [R5.1], [R5.5],
    [R7.5], [R7.9], [R8.6], [R10.8], [R10.11], [R10.12], [R11.6], [R12.1] and
    [R13.3] exist"
- [x] 14.5 ward tests keep the home clean
  - Covers: R15.1, R15.2
  - First failing test: test/ward-promises.test.js "every test file named ward-*
    imports ward-env.js and none of them uses process.cwd() as a repo"
- [x] 14.6 the fixture builders cover the states
  - Covers: R15.8
  - First failing test: test/ward-promises.test.js "ward-snapshot.test.js uses the
    unborn, detached, bare, linked worktree and sha-256 builders of test/fixtures"


## 15. Spec sync and a real run, before the shim

- [x] 15.1 the scanner spec says what the parser does
  - Covers: R14.1, R14.4
  - First failing test: test/spec-sync.test.js "scanner requirements.md and
    design.md name 'ward snapshot:' and 'detached at'"
  - Then edit scanner/requirements.md R5.3 and scanner/design.md "Ward snapshots".
- [ ] 15.3 a real run
  - Status: not done. It needs the shim from section 11, which is not built. The hook
    and the revive were run by hand in a temp repo instead. See docs/journal/03-ward.md.
  - Covers: R7.2, R10.9
  - First failing test: test/sandbox.test.js "the sandbox script runs ward run --
    git reset --hard in a temp copy, and the work lost by the reset is in the new
    ward"
  - Then run it by hand in graveyard-sandbox with the shim installed in a temp
    folder, and report what scan shows.


## 12. List and delete

Status: not built. The build order put section 12 after the guarded paths, and time
ran out before it. ward list and ward delete print "not built yet. See README, Wards."
and exit 1. To delete a ward, README, Wards gives git update-ref -d. The tasks stay
unticked on purpose.

- [ ] 12.1 ward list prints one line per ward
  - Covers: R11.1
  - First failing test: test/ward-list.test.js "two wards print two lines, newest
    first, with [ward], w:<id>, the UTC time, the command or 'snapshot: <reason>',
    the branch and the file count"
- [ ] 12.2 ward list with no wards
  - Covers: R11.2
  - First failing test: test/ward-list.test.js "no wards prints 'no wards. Run
    graveyard ward snapshot to make one.' and returns 0"
- [ ] 12.3 ward list is read-only
  - Covers: R11.3
  - First failing test: test/ward-list.test.js "the protected state is the same
    before and after list"
- [ ] 12.4 ward list skips a missing commit
  - Covers: R11.4
  - First failing test: test/ward-list.test.js "a ward ref whose commit is gone is
    skipped with one warning on stderr"
- [ ] 12.5 ward delete takes three forms
  - Covers: R11.5
  - First failing test: test/ward-list.test.js "delete <id>, w:<id> and
    refs/graveyard/ward/<id> each delete the ward"
- [ ] 12.6 ward delete refuses what is not a ward
  - Covers: R11.6
  - First failing test: test/ward-list.test.js "[R11.6] refs/heads/main, main,
    ../heads/main, w:../heads/main, refs/graveyard/ward, refs/graveyard/ward/a/b
    and the empty id delete nothing and return 1; every ref is the same after"
- [ ] 12.7 ward delete result and undo
  - Covers: R11.7, R11.8
  - First failing test: test/ward-list.test.js "delete prints the id, the sha and
    'Undo: git update-ref refs/graveyard/ward/<id> <sha>'; running that line brings
    the ward back; the commit object still exists"
- [ ] 12.8 ward delete usage
  - Covers: R11.9
  - First failing test: test/ward-args.test.js "delete with no id or two ids throws
    a usage error"


## 11. The shim

Status: not built. Section 11 is the cut line set in tasks.md: the build order put it
last, and it stopped before it. README, Wards says the git shim is planned. Its tasks
stay unticked on purpose.

- [ ] 11.1 ward-shim.js writes the script
  - Covers: R10.1, R10.2
  - First failing test: test/ward-shim.test.js "shim --dir D writes D/git with mode
    0755 that starts with #!/bin/sh and the marker line, prints D and the PATH line,
    and writes nothing else"
  - Then "GRAVEYARD_HOME/bin is the default folder and the folder is created".
- [ ] 11.2 shim and unshim guard foreign files
  - Covers: R10.3, R10.4
  - First failing test: test/ward-shim.test.js "shim refuses a git file without the
    marker and changes nothing; unshim removes a shim, keeps a foreign file with
    exit 1, and prints 'no shim in <dir>' for a missing file with exit 0"
- [ ] 11.3 the shim finds real git
  - Covers: R10.5
  - First failing test: test/ward-shim-run.test.js "the shim skips its own folder, a
    symlink to it, a second PATH entry for it and a copy of itself, and runs the
    first real git"
  - Then "a PATH that loops back never loops in the shim" (bounded by a timeout).
- [ ] 11.4 no real git
  - Covers: R10.6
  - First failing test: test/ward-shim-run.test.js "with no real git on PATH the shim
    prints 'git not found on PATH. Install git and try again.' and exits 127"
- [ ] 11.5 non-destructive calls start no node
  - Covers: R10.7, R10.8
  - First failing test: test/ward-shim-run.test.js "[R10.8] git status, git -C d -c
    a=b log and git commit reach the fake real git with the same arguments, and the
    fake node records no call"
- [ ] 11.6 the set of subcommands covers the check
  - Covers: R10.8
  - First failing test: test/ward-shim.test.js "[R10.8] every generated call that
    classify answers yes or maybe for has its subcommand in SHIM_SUBCOMMANDS, and
    the case line of the script is built from the same list" (fast-check)
- [ ] 11.7 guarded calls reach the runner
  - Covers: R10.9
  - First failing test: test/ward-shim-run.test.js "git reset --hard, git clean -fd
    and git checkout src/app.js start the fake node with ward run -- <real git> and
    the arguments"
- [ ] 11.8 a broken install runs git
  - Covers: R10.10
  - First failing test: test/ward-shim-run.test.js "with the node path or the bin
    path gone, git reset --hard still runs real git"
- [ ] 11.9 the shim sets one variable
  - Covers: R10.11, R10.12
  - First failing test: test/ward-shim-run.test.js "[R10.12] the environment of the
    fake real git equals the input environment, plus GRAVEYARD_REAL_GIT only on the
    guarded path, and GRAVEYARD_SHIM_ACTIVE never"
  - Then "GRAVEYARD_SHIM_ACTIVE=1 in the input runs real git at once".
- [ ] 11.10 arguments pass unchanged
  - Covers: R10.12, R15.6
  - First failing test: test/ward-shim-run.test.js "[R10.12] any list of arguments
    reaches the fake real git unchanged, with its stdin and its exit code"
    (fast-check: empty words, spaces, quotes, dollar signs, backslashes, globs,
    newlines, a leading dash)
- [ ] 11.11 a folder with spaces and quotes
  - Covers: R10.13
  - First failing test: test/ward-shim-run.test.js "a shim folder and a node path
    with spaces and single quotes work"
- [ ] 11.12 the shim adds no output
  - Covers: R10.14
  - First failing test: test/ward-shim-run.test.js "stdout and stderr of a guarded
    call are those of git, plus the one line of R7.3 when a ward was made"
- [ ] 11.13 a hook that runs a destructive command is guarded
  - Covers: R10.11
  - First failing test: test/ward-shim-run.test.js "[R10.11] a pre-commit hook that
    runs git reset --hard, run through the shim by git commit, makes a ward whose
    subject is 'ward: git reset --hard'"
  - Then the same with git rebase -x "git reset --hard".
- [ ] 11.14 tests write only to their folder
  - Covers: R10.15
  - First failing test: test/ward-shim.test.js "shim and unshim with --dir or
    GRAVEYARD_HOME leave the temp HOME empty"
- [ ] 11.15 no sh
  - Covers: R10.1
  - First failing test: test/ward-shim.test.js "on a platform without sh, shim prints
    'the git shim needs sh. Use ward install --kiro or --claude instead.' and returns
    1" (the platform is a parameter)


## 15. README and journal, at the very end

- [x] 15.2 the README names the wards, the hook, the shim and the limits
  - Covers: R1.20, R5.1, R12.1
  - First failing test: test/readme.test.js "README.md has a Wards section that
    names ward snapshot, run, install, shim, list and delete, GRAVEYARD_NOW, and the
    limits: aliases, scripts, variables, the abort commands, sparse checkouts, and
    that a time estimate is an estimate"
- [x] 15.4 build journal and design drift
  - Covers: R15.4
  - First failing test: test/spec-sync.test.js "docs/journal/03-ward.md has a ward
    entry that names the hooks of this repo and the run counts read from
    ~/.kiro/crew/hooks.json"
  - Then add the entry, fix design.md and design-2.md where the build changed them
    ("Changes from the first design"), tick the boxes.

