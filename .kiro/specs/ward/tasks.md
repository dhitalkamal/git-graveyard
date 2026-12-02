# Tasks: ward

Build order, top to bottom. Each task is one red-green cycle: write the named test,
run it, see it fail for the right reason, write the smallest code that passes, run
npm test. R numbers point at requirements.md and requirements-2.md, "Design:" points
at design.md and design-2.md. This file holds the first part of the build and
tasks-2.md the rest. Numbers keep their section; the file order is the build order.

One branch, feat/ward, for the whole build, one commit per task. Before task 0.1:
merge chore/ward-spec into develop with git merge --no-ff after the user says ok,
then branch feat/ward from develop. Merge feat/ward into develop once, after all
tasks pass and the user says ok.

Build order (set by the user, not the file order). Section 11 is the cut line: if
time runs out, the build stops before it and the README says the shim is planned.

1. 0, 1, 2, 3, 4, 5, 6, 7
2. 13.1 and 13.2, so that graveyard ward snapshot runs
3. 8, 9, 10
4. 13.3 to 13.5, 14, 15.1, 15.3
5. 12 (list and delete)
6. 11 (the shim), last
7. 15.2 (README) and 15.4 (journal) at the very end, after what was built

Rules for every task:
- Tests build throwaway repos under os.tmpdir(). They never touch the cwd repo, the
  real home, ~/.claude or ~/.graveyard. Every test that runs ward code uses
  ward-env.js (task 0.2) so HOME is a temp folder (R15.1, R15.2).
- Commands that write go through src/ward-write.js only.
- A test that proves a promise puts its tag at the start of its title, such as
  "[R5.1] ..." (R15.7). Tasks name the tags where it matters.
- Tasks 4.8 to 4.10 and 15.1 change the scanner. Task 15.1 updates its spec in the
  same branch.
- Each report says whether npm test ran in a plain shell or under env -i.

## 0. Shared pieces

- [x] 0.1 index-guard.js holds checkIndex and IndexGuard, moved out of gitw.js
  - Covers: R13.4
  - First failing test: test/index-guard.test.js "refuses when GIT_INDEX_FILE is
    unset" (the module does not exist yet)
  - Then one test per case: a path in the repo, a path in os.tmpdir() outside the
    temp directory, a ".." path, a relative path, a symlinked directory, a symlinked
    index file. test/gitw.test.js stays green.
- [x] 0.2 test/fixtures/ward-env.js makes the temp HOME, a separate GRAVEYARD_HOME and env
  - Covers: R15.1, R15.2
  - First failing test: test/ward-env.test.js "makeWardEnv gives a temp HOME,
    a separate GRAVEYARD_HOME and GIT_CONFIG_GLOBAL at the null device"
  - Then "assertHomeEmpty throws when a file appears in HOME".
- [x] 0.3 test/fixtures/ward-fakes.js: fake git, slow git, fake node, fake real git
  - Covers: R12.1, R10.12
  - First failing test: test/ward-fakes.test.js "the fake git prints its arguments
    NUL separated and exits with the code it was given"
  - Then "the slow git waits until it is killed", "the fake node records its
    arguments", "the fake real git prints its environment".
- [x] 0.4 hook-payloads.js gains the Claude Code shape
  - Covers: R8.11
  - First failing test: test/ward-payload.test.js "claudeBash builds hook_event_name
    PreToolUse, tool_name Bash and tool_input.command"
- [x] 0.5 protected-state.js gains workTreeDigest
  - Covers: R5.1, R15.9
  - First failing test: test/protected-state.test.js "workTreeDigest changes when a
    file's bytes or its mtime change, and ignores .git"
- [x] 0.6 repo-states.js gains a sha-256 repo builder
  - Covers: R15.8
  - First failing test: test/repo-states.test.js "sha256Repo reports object format
    sha256" (skips with a note when git cannot make one)


## 1. Option tables and calls

- [x] 1.1 git-options.js matches a destructive long option by any prefix
  - Covers: R1.2
  - First failing test: test/git-options.test.js "--har and --h match the hard
    option of reset"
- [x] 1.2 git-options.js matches an override option only by a unique prefix
  - Covers: R1.2, R1.4
  - First failing test: test/git-options.test.js "a prefix of an override option
    that two options share does not match"
- [x] 1.3 git-options.js scans short clusters
  - Covers: R1.3, R1.7, R1.10
  - First failing test: test/git-options.test.js "-xdf holds f, -efoo stops at the
    value letter e, -fc holds f before the value letter c, -D is not -d"
- [x] 1.4 git-call.js finds the subcommand after global options
  - Covers: R1.16
  - First failing test: test/git-call.test.js "-C, -c and --git-dir are skipped with
    their value and the subcommand is found"
- [x] 1.5 git-call.js returns dirs, gitDir and workTree
  - Covers: R2.6
  - First failing test: test/git-call.test.js "every -C comes back in order, and
    --git-dir and --work-tree in both forms; a missing value gives sub null"
- [x] 1.6 property: global options never change the subcommand or the args
  - Covers: R1.16, R15.5
  - First failing test: test/git-call.test.js "any global options in any order leave
    sub and args unchanged" (fast-check)


## 2. The destructive check

- [x] 2.1 destructive.js: reset
  - Covers: R1.1, R1.17
  - First failing test: test/destructive.test.js "reset --hard HEAD~1 is yes, reset
    HEAD~1 --hard is yes, reset -- --hard is no"
  - Then --merge and --keep.
- [x] 2.2 destructive.js: clean
  - Covers: R1.3, R1.4
  - First failing test: test/destructive.test.js "clean -fd, -df, -xdf, -ffd and
    --force are yes; clean -n, -nfd and --dry-run are no"
- [x] 2.3 destructive.js: checkout yes forms
  - Covers: R1.5, R1.6
  - First failing test: test/destructive.test.js "checkout -- file, checkout . and
    checkout main -- file are yes; checkout -f main is yes"
- [x] 2.4 destructive.js: checkout maybe
  - Covers: R1.21
  - First failing test: test/destructive.test.js "checkout src/app.js is maybe with
    word src/app.js, and checkout main is maybe with word main"
  - Then "checkout -b x, -B x and --orphan x are no", "--conflict diff3 file: the
    value is not a word", "checkout with no word is no".
- [x] 2.5 destructive.js: checkout with two words or a pathspec file
  - Covers: R1.22
  - First failing test: test/destructive.test.js "checkout HEAD src/app.js is yes
    and checkout --pathspec-from-file list.txt is yes"
- [x] 2.6 destructive.js: switch
  - Covers: R1.7
  - First failing test: test/destructive.test.js "switch --discard-changes main, -f
    main, --force main and -fc new are yes; switch main and switch -c new are no"
- [x] 2.7 destructive.js: restore
  - Covers: R1.8
  - First failing test: test/destructive.test.js "restore file is yes, restore
    --staged file is no, restore --staged --worktree file is yes, restore -S -W is
    yes"
- [x] 2.8 destructive.js: stash and branch
  - Covers: R1.9, R1.10
  - First failing test: test/destructive.test.js "stash drop and stash clear are
    yes; stash, stash push, pop, apply and list are no"
  - Then "branch -D x and -Dr x are yes; branch -d -f x and --delete --force x are
    yes; branch -d x and branch --list are no".
- [x] 2.9 destructive.js: worktree and reflog
  - Covers: R1.11, R1.12
  - First failing test: test/destructive.test.js "worktree remove --force path and
    -ff are yes with worktreePath; worktree add, list and remove path are no"
  - Then "reflog expire and reflog delete are yes; reflog and reflog show are no".
- [x] 2.10 destructive.js: gc, filter-branch, filter-repo
  - Covers: R1.13, R1.14
  - First failing test: test/destructive.test.js "gc --prune=now and gc --prune are
    yes; gc, gc --no-prune and gc --prune=never are no"
  - Then "filter-branch and filter-repo are yes".
- [x] 2.11 destructive.js: rm
  - Covers: R1.15
  - First failing test: test/destructive.test.js "rm -f, --force, -rf and -fr are
    yes; rm, rm --cached file, rm -n file and rm -rf --cached are no"
- [x] 2.12 destructive.js: the whole no-list of R1.18
  - Covers: R1.18
  - First failing test: test/destructive.test.js "every form of the no-list answers
    no, and checkout main answers maybe" (one table, one assertion per row)
- [x] 2.13 destructive.js: guardedText
  - Covers: R1.19, R1.20
  - First failing test: test/destructive.test.js "the guarded text uses the base
    name git, quotes a word with white space, replaces control characters and cuts
    at 200 characters"
  - Then "a no answer carries no text".
- [x] 2.14 properties for the check
  - Covers: R15.5, R1.1, R1.15, R1.21
  - First failing test: test/destructive.test.js "git status never matches" (fast-check)
  - Then "every spelling of reset --hard, --merge and --keep is yes with any
    globals, revision and path", "rm -f spellings are yes and the --cached variants
    are no", "a checkout with a word and no -- is never no".
- [x] 2.15 the tables are complete for the installed git
  - Covers: R1.2
  - First failing test: test/git-options.test.js "the table of each subcommand holds
    every long option that git <sub> -h prints"
- [x] 2.16 prefixes against real git
  - Covers: R1.2
  - First failing test: test/destructive-git.test.js "the shortest prefix of each
    destructive option that git accepts is yes" (a temp repo, real git)


## 3. Shell lines

- [x] 3.1 shell-split.js splits a line into simple commands
  - Covers: R2.1
  - First failing test: test/shell-split.test.js "splits at ; && || | newline
    parentheses and backticks, and keeps quoted words whole"
- [x] 3.2 shell-split.js reads what it can of a broken line
  - Covers: R2.9
  - First failing test: test/shell-split.test.js "an open quote still gives the
    words read so far and does not throw"
- [x] 3.3 the splitter agrees with the hook splitter
  - Covers: R2.1
  - First failing test: test/shell-split.test.js "the same set of lines gives the
    same simple commands as scripts/hooks/git-rules.js"
- [x] 3.4 shell-split.js drops redirections
  - Covers: R2.1, R1.22
  - First failing test: test/shell-split.test.js "git checkout main >out has the
    words git, checkout and main"
- [x] 3.5 shell-split.js skips assignments and wrappers
  - Covers: R2.2
  - First failing test: test/shell-split.test.js "FOO=1 sudo -u me env -i X=1 git
    reset --hard is found as a git call"
- [x] 3.6 shell-split.js finds the git program by base name
  - Covers: R2.3
  - First failing test: test/shell-split.test.js "/usr/bin/git and git.exe are git
    calls, gitk and mygit are not"
- [x] 3.7 shell-split.js follows sh -c to depth 3
  - Covers: R2.4
  - First failing test: test/shell-split.test.js "bash -lc 'git reset --hard' is
    found; four nested levels are not"
- [x] 3.8 shell-split.js tracks cd
  - Covers: R2.5
  - First failing test: test/shell-split.test.js "cd app && git reset --hard has
    the call in <cwd>/app; cd $X and cd - keep the directory"
- [x] 3.9 property: any text is read without an error
  - Covers: R2.9, R15.5
  - First failing test: test/shell-split.test.js "findGitCalls never throws and
    never finds a call in a line without the word git" (fast-check)


## 4. Names, messages and the parser

- [x] 4.1 ward-name.js: the ref name
  - Covers: R4.1
  - First failing test: test/ward-name.test.js "wardName(0) is 19700101T000000 and
    uses UTC"
- [x] 4.2 ward-name.js: suffixes
  - Covers: R4.2
  - First failing test: test/ward-name.test.js "candidates give the name, then -2,
    -3 and so on, unique and in order, and stop at 1000"
  - Then a property: every candidate passes git check-ref-format.
- [x] 4.3 ward-name.js: normalizeId
  - Covers: R11.5
  - First failing test: test/ward-name.test.js "w:<name>, refs/graveyard/ward/<name>
    and <name> give the same name; ../x, a/b, the empty text and refs/heads/main
    give null"
- [x] 4.4 ward-message.js: the subject of a command
  - Covers: R4.4
  - First failing test: test/ward-message.test.js "the message of a command is
    'ward: git reset --hard HEAD~1', a blank line, 'on branch main'"
- [x] 4.5 ward-message.js: the body
  - Covers: R4.5, R4.6
  - First failing test: test/ward-message.test.js "a detached HEAD gives 'detached
    at <sha7>' and no 'on branch' line"
- [x] 4.6 ward-message.js: the subject of a reason
  - Covers: R4.7, R4.8
  - First failing test: test/ward-message.test.js "a reason gives 'ward snapshot:
    <reason>' with white space runs as one space and a cut at 200; white space only
    gives 'ward snapshot'"
- [x] 4.7 ward-message.js: always one subject line
  - Covers: R4.9
  - First failing test: test/ward-message.test.js "a reason 'x\n\non branch evil'
    stays on the subject line" (then a property: no newline in any subject)
- [x] 4.8 wards.js reads the subject of a reason
  - Covers: R14.1, R14.2, R14.5
  - First failing test: test/wards.test.js "'ward snapshot: before the demo' gives
    headline 'Ward snapshot: before the demo' and killer 'ward snapshot'"
  - Then "a reason 'ward: x' stays a reason", "'ward snapshot' alone gives headline
    'Ward snapshot'".
- [x] 4.9 wards.js keeps the command subject, the detached body and old names
  - Covers: R14.3, R14.4, R14.6
  - First failing test: test/wards.test.js "'ward: git reset --hard' still gives
    'Saved before git reset --hard'; a 'detached at' body gives origin null; a ward
    ref named with epoch seconds still lists"
- [x] 4.10 round trip between writer and parser
  - Covers: R14.7
  - First failing test: test/wards.test.js "parseWard of buildMessage returns the
    command or reason that went in" (fast-check, text without newlines)


## 5. The two runners

- [x] 5.1 ward-read.js allows only read commands
  - Covers: R13.1
  - First failing test: test/ward-read.test.js "refuses git commit-tree before it
    starts git" (a fake git proves nothing spawned)
  - Then each form of the allowlist runs, and the same refusal for checkout,
    update-ref and worktree add.
- [x] 5.2 ward-read.js uses the real git program and the shim guard variable
  - Covers: R5.8
  - First failing test: test/ward-read.test.js "starts the program named by
    GRAVEYARD_REAL_GIT and sets GRAVEYARD_SHIM_ACTIVE=1 on the child only"
- [x] 5.3 openWardRepo returns the repo or says why not
  - Covers: R3.8, R6.5, R6.6
  - First failing test: test/ward-read.test.js "a bare repo throws BareRepo; a plain
    directory throws NotARepo; a sha-256 repo reports its format"
- [x] 5.4 ward-read.js resolves one word to a commit or not
  - Covers: R1.23
  - First failing test: test/ward-read.test.js "isRevision('main') is true and
    isRevision('src/app.js') is false in a temp repo; a word with a leading dash and
    a newline reach git as one argument"
  - Then "an error, a timeout and a missing git give false".
- [x] 5.5 ward-write.js allows only the forms of R13.3
  - Covers: R13.3
  - First failing test: test/ward-write.test.js "[R13.3] refuses git checkout before
    it starts git" (a fake git proves nothing spawned)
  - Then read-tree with a flag, add with another flag, update-ref with a ref
    outside refs/graveyard/ward/, and every other command.
- [x] 5.6 ward-write.js update-ref rules
  - Covers: R13.3, R4.3
  - First failing test: test/ward-write.test.js "update-ref refuses a non-zero old
    value, a wrong id length and a ref name with a slash or a dot"
  - Then "update-ref -d needs the old id and the same ref pattern".
- [x] 5.7 ward-write.js turns hooks, gc, signing and fsmonitor off
  - Covers: R5.5, R5.6
  - First failing test: test/ward-write.test.js "every call starts with -c
    core.hooksPath=<null device>, -c gc.auto=0, -c commit.gpgsign=false and -c
    core.fsmonitor=false" (fake git prints its argv)
- [x] 5.8 ward-write.js applies the index guard
  - Covers: R13.4
  - First failing test: test/ward-write.test.js "refuses read-tree, add and
    write-tree when GIT_INDEX_FILE is unset or outside the temp directory"
  - Then commit-tree and update-ref run with GIT_INDEX_FILE removed from the env.
- [x] 5.9 ward-write.js returns the exit code of add
  - Covers: R3.10
  - First failing test: test/ward-write.test.js "add exit 1 returns code and stderr
    and does not throw; add exit 128 throws"
- [x] 5.10 ward-write.js identity and dates
  - Covers: R3.13, R4.11
  - First failing test: test/ward-write.test.js "without an identity commit-tree
    gets Graveyard <graveyard@localhost>, and config is not written"
  - Then "GRAVEYARD_NOW with 1 to 11 digits sets both dates; other values are
    ignored".
- [x] 5.11 both runners stop on an abort signal
  - Covers: R8.9, R12.4
  - First failing test: test/ward-read.test.js "an aborted signal kills the slow git
    and rejects"; the same test for ward-write.js


## 6. The snapshot

- [x] 6.1 ward-snapshot.js saves unstaged and untracked files
  - Covers: R3.1, R3.3
  - First failing test: test/ward-snapshot.test.js "the ward tree holds an edited
    tracked file and an untracked file as they are on disk"
- [x] 6.2 ignored files are not saved
  - Covers: R3.2
  - First failing test: test/ward-snapshot.test.js "a file ignored by .gitignore,
    by .git/info/exclude and by the excludes file is not in the ward tree"
- [x] 6.3 a tracked file deleted on disk is absent
  - Covers: R3.1
  - First failing test: test/ward-snapshot.test.js "a deleted tracked file is not in
    the ward tree"
- [x] 6.4 the parent is HEAD
  - Covers: R3.4
  - First failing test: test/ward-snapshot.test.js "the ward commit has HEAD as its
    only parent"
- [x] 6.5 an unborn HEAD gives a root commit
  - Covers: R3.5
  - First failing test: test/ward-snapshot.test.js "an unborn repo with one file
    gives a root commit and the body 'on branch <name>'"
- [x] 6.6 a detached HEAD
  - Covers: R3.6, R4.6
  - First failing test: test/ward-snapshot.test.js "a detached HEAD gives a ward
    whose body says 'detached at <sha7>'"
- [x] 6.7 a linked worktree
  - Covers: R3.7
  - First failing test: test/ward-snapshot.test.js "a snapshot in a linked worktree
    saves that worktree and writes the ref in the shared refs"
- [x] 6.8 sha-256
  - Covers: R3.8
  - First failing test: test/ward-snapshot.test.js "a sha-256 repo gives a ward with
    a 64 character sha" (skips with a note when git cannot make one)
- [x] 6.9 odd paths
  - Covers: R3.9
  - First failing test: test/ward-snapshot.test.js "paths with spaces, a newline,
    quotes and a leading dash are saved with their exact names"
- [x] 6.10 unreadable files
  - Covers: R3.10
  - First failing test: test/ward-snapshot.test.js "an unreadable file is named in
    one warning and the ward still holds the other files" (skips when run as root)
- [x] 6.11 a submodule or an embedded repo
  - Covers: R3.11
  - First failing test: test/ward-snapshot.test.js "an embedded repo is saved as a
    gitlink and the snapshot does not fail"
- [x] 6.12 staged and disk differ
  - Covers: R3.12
  - First failing test: test/ward-snapshot.test.js "a file staged as A and edited to
    B on disk is saved as B, and the blob of A still exists"
- [x] 6.13 identity
  - Covers: R3.13
  - First failing test: test/ward-snapshot.test.js "a repo with no identity gives a
    ward by Graveyard and the config file is byte for byte the same"
- [x] 6.14 ref name and collisions
  - Covers: R4.1, R4.2, R4.3, R4.11
  - First failing test: test/ward-snapshot.test.js "with GRAVEYARD_NOW set, two
    different snapshots in one second give <name> and <name>-2"
  - Then "a ref created by another process between the tries is skipped".
- [x] 6.15 the message in the repo
  - Covers: R4.4, R4.5, R4.7, R4.8, R4.10
  - First failing test: test/ward-snapshot.test.js "git log -1 --format=%B of the
    ward is 'ward: git reset --hard' then 'on branch main'"
  - Then a reason, no reason, and a command with quotes and a dollar sign (no shell
    reads them).
- [x] 6.16 the repo is left as it was
  - Covers: R5.1
  - First failing test: test/ward-snapshot.test.js "[R5.1] HEAD, index bytes,
    status, config, every existing ref and the digest of the work tree are the same
    after a snapshot, with one new ref"
  - Then the same after a failed snapshot.
- [x] 6.17 the temp index lives in a temp directory
  - Covers: R5.2
  - First failing test: test/ward-snapshot.test.js "GIT_INDEX_FILE is a file in a
    fresh directory under os.tmpdir() and the directory is gone after success, after
    failure and after an abort"
- [x] 6.18 no forbidden git command
  - Covers: R5.3
  - First failing test: test/ward-snapshot.test.js "a logging git sees no checkout,
    switch, reset, restore, stash or clean"
- [x] 6.19 only the ward ref is written
  - Covers: R5.4
  - First failing test: test/ward-snapshot.test.js "the set of refs after is the set
    before plus one ward ref"
- [x] 6.20 hooks stay off
  - Covers: R5.5
  - First failing test: test/ward-snapshot.test.js "[R5.5] a reference-transaction
    hook that writes a marker file does not run during a snapshot, and the same hook
    does run for a plain git update-ref (control)"
- [x] 6.21 no config change, no signing, no network
  - Covers: R5.6, R13.6
  - First failing test: test/ward-snapshot.test.js "commit.gpgsign=true in the user's
    config still gives an unsigned ward; no module in src imports node:http,
    node:https, node:net or node:dns"
- [x] 6.22 objects stay after a failure
  - Covers: R5.7
  - First failing test: test/ward-snapshot.test.js "after update-ref fails the tree
    and commit objects still exist"
- [x] 6.23 nothing to save
  - Covers: R6.3
  - First failing test: test/ward-snapshot.test.js "a clean work tree makes no ref
    and returns made false with the reason 'matches HEAD'"
  - Then the unborn repo with no files.
- [x] 6.24 already saved
  - Covers: R6.4
  - First failing test: test/ward-snapshot.test.js "a second snapshot with the same
    tree and parent makes no ref and returns the id of the first"
- [x] 6.25 the result record
  - Covers: R6.2
  - First failing test: test/ward-snapshot.test.js "the result holds id, ref, sha,
    file count and branch, and the count is the difference from the parent"


## 7. graveyard ward snapshot

- [x] 7.1 ward-args.js parses snapshot
  - Covers: R6.1, R6.10
  - First failing test: test/ward-args.test.js "snapshot before the demo gives the
    reason 'before the demo'; snapshot -- -x gives the reason '-x'; snapshot --bad
    throws a usage error that names --bad"
- [x] 7.2 ward-format.js prints the result
  - Covers: R6.2, R6.9
  - First failing test: test/ward-format.test.js "the saved text names the id, the
    file count, the ref, the revive command and 'Remove it with: git update-ref -d
    refs/graveyard/ward/<id>', and prints no time left"
  - Then the nothing-to-save and already-saved texts of R6.3 and R6.4.
- [x] 7.3 ward-cli.js maps errors for snapshot
  - Covers: R6.5, R6.6, R6.7
  - First failing test: test/ward-cli.test.js "snapshot outside a repo prints 'not a
    git repository: <dir>. Run graveyard from inside a repo.' and returns 1; a bare
    repo and a missing git give their messages and 1"
- [x] 7.4 internal errors
  - Covers: R6.8
  - First failing test: test/ward-cli.test.js "a GitRefused error and a failed
    update-ref give a message that says what to do and return 2"

# Tasks: ward, part 2

Continues tasks.md (sections 0 to 7). The rules there hold here. Sections 8 to 15.


## 13. Wiring, part 1: ward snapshot runs

- [x] 13.1 args.js accepts ward
  - Covers: R6.1, R7.1
  - First failing test: test/args.test.js "ward snapshot, run, hook, install, shim,
    unshim, list and delete parse; an unknown action names the valid ones"
  - Then "ward run needs --", "ward install needs --kiro or --claude".
- [x] 13.2 cli.js routes ward and maps exit codes
  - Covers: R6.8, R7.6, R8.6
  - First failing test: test/cli.test.js "ward snapshot in a temp repo returns 0 and
    prints the saved text; ward run returns the exit code of its command; ward hook
    returns 0 for any input"

