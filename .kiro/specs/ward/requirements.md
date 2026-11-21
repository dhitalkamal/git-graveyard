# Requirements: ward

git only saves what it has seen. An edit that was never staged is not in git at all,
so after reset --hard or clean -fd nothing can bring it back. A ward saves the work
tree right before a destructive git command runs. This spec covers the ward
commands, the destructive-command check, the hooks and the git shim. The scanner
spec shows wards as graves (R5 there). The revive spec raises them (R1.3 there).
This spec changes the scanner in one place (R14).

## Glossary

- ward: a commit under refs/graveyard/ward/<id> that holds the work tree as it was
  when the ward was made.
- ward id: the last segment of the ref name, such as 20261121T071500 or
  20261121T071500-2. The scanner id of the grave is w:<ward id>.
- snapshot: the act of making a ward.
- guarded command: the destructive git command a ward was made for. A manual
  snapshot has none.
- destructive: a git command that R1 answers yes for, or answers maybe for and
  R1.23 resolves to yes.
- work tree state: every tracked file as it is on disk, every untracked file that
  is not ignored, and every tracked file that was deleted on disk shown as deleted.
  Staged and unstaged edits are both in it, because disk holds both.
- throwaway index: an index file named by GIT_INDEX_FILE inside a fresh directory
  under os.tmpdir(). The ward code never reads, writes or locks the real index.
- write runner: the one module that starts git commands that write (R13).
- real git: the git program that is not the shim.
- shim: the sh script named git that R10 installs.
- reason: the free text of a manual snapshot.
- hook event: the JSON a coding agent sends to a hook command on stdin.

## Requirement 1: which commands are destructive

User story: as a developer who lets an agent run git, I want every command that can
destroy work to be caught, however it is spelled, so that no loss slips past the
ward.

The check takes the arguments of one git call (the words after the program name)
and answers yes, no or maybe. It is a pure function. Maybe is resolved by one git
call in ward run, ward hook and the shim (R1.21 to R1.23).

1. WHEN the subcommand is reset and an argument before any "--" is --hard, --merge
   or --keep THE SYSTEM SHALL answer yes. The flag may come before or after the
   revision.
2. WHEN a long option is written as an abbreviation that git accepts as the unique
   prefix of a destructive option for that subcommand (for example --har for
   --hard) THE SYSTEM SHALL treat it as that option. A test SHALL run real git on a
   throwaway repo for the shortest prefix of each option and prove that git itself
   treats it as the full option.
3. WHEN the subcommand is clean and any short flag cluster holds f (-f, -fd, -df,
   -xdf, -ffd) or --force is given THE SYSTEM SHALL answer yes.
4. WHEN a clean call also has -n or --dry-run (alone or inside a cluster such as
   -nfd) THE SYSTEM SHALL answer no, because git deletes nothing.
5. WHEN the subcommand is checkout and the arguments hold "--", or the argument "."
   THE SYSTEM SHALL answer yes. This covers checkout -- <path>, checkout . and
   checkout <revision> -- <path>.
6. WHEN the subcommand is checkout and -f or --force is given THE SYSTEM SHALL
   answer yes.
7. WHEN the subcommand is switch and --discard-changes, -f or --force is given
   (also inside a cluster such as -fc) THE SYSTEM SHALL answer yes.
8. WHEN the subcommand is restore THE SYSTEM SHALL answer yes, except when it has
   --staged (or -S) and does not have --worktree (or -W). A restore with both
   answers yes.
9. WHEN the subcommand is stash and its action is drop or clear THE SYSTEM SHALL
   answer yes.
10. WHEN the subcommand is branch and -D is given (also inside a cluster such as
    -Dr), or a delete flag (-d, --delete) is given together with -f or --force
    THE SYSTEM SHALL answer yes.
11. WHEN the subcommand is worktree, its action is remove and -f or --force is
    given (-ff counts) THE SYSTEM SHALL answer yes.
12. WHEN the subcommand is reflog and its action is expire or delete THE SYSTEM
    SHALL answer yes.
13. WHEN the subcommand is gc and --prune or --prune=<value> is given, and the value
    is not "never" THE SYSTEM SHALL answer yes.
14. WHEN the subcommand is filter-branch or filter-repo THE SYSTEM SHALL answer yes.
15. WHEN the subcommand is rm and -f or --force is given (also inside a cluster
    such as -rf or -fr) THE SYSTEM SHALL answer yes, except when --cached is
    given, or -n or --dry-run is given, which answer no. A plain rm answers no,
    because git refuses to remove a file with local changes.
16. WHEN git global options come before the subcommand THE SYSTEM SHALL skip them
    and judge the real subcommand. The options are -C <dir>, -c <key=value>,
    --git-dir <dir>, --git-dir=<dir>, --work-tree (both forms), --namespace
    (both forms), --super-prefix (both forms), --config-env (both forms), --bare,
    --no-pager, -p, --paginate, --no-replace-objects, --literal-pathspecs and
    the other flags that take no value. Any number of them, in any order, SHALL
    NOT change the answer.
17. WHEN an option of a destructive command comes after "--" THE SYSTEM SHALL treat
    it as a path (git reset -- --hard answers no).
18. WHEN the call is any other command or form THE SYSTEM SHALL answer no. At least
    these answer no: status, log, diff, show, commit, push, add, reset (no flag),
    reset --soft, reset --mixed, reset HEAD <path>, checkout -b <name>,
    checkout -B <name>, checkout --orphan <name>, switch <branch>, switch -c <name>, restore --staged <path>, stash,
    stash push, stash pop, stash apply, stash list, branch, branch -d <name>,
    branch --list, clean -n, clean --dry-run, rm, rm --cached <path>,
    rm -n <path>, worktree add, worktree list,
    worktree remove <path>, reflog, reflog show, gc, gc --no-prune, gc
    --prune=never.
    checkout <word> and checkout <word> without "--" answer maybe (R1.21), and
    resolve to no when the word names a commit (checkout main).
19. WHEN the answer is yes THE SYSTEM SHALL also return the guarded command text,
    the words from the program name on, joined by single spaces, with any word that
    holds white space wrapped in single quotes, with control characters replaced
    by spaces and cut to 200 characters.
20. WHEN the answer is no THE SYSTEM SHALL return no guarded command.

21. WHEN the subcommand is checkout, no argument is "--" or ".", no -f or --force
    is given, no -b, -B or --orphan is given, and a non-option word is present
    THE SYSTEM SHALL answer maybe. This is the form git checkout src/app.js, the
    most common way to discard edits without "--". An option that takes a value
    (--conflict <style>, --pathspec-from-file <file>) does not make its value a
    non-option word. WHEN --pathspec-from-file is given THE SYSTEM SHALL answer yes.
22. WHEN a checkout call has two or more non-option words and no "--" THE SYSTEM
    SHALL answer yes, because after the first word git reads paths (git checkout
    HEAD src/app.js overwrites the file).
23. WHEN ward run, ward hook or the shim gets maybe for a call with one non-option
    word THE SYSTEM SHALL run git rev-parse --verify --quiet --end-of-options
    "<word>^{commit}" in the repo that R2.6 names, through the read runner. WHEN
    it prints a commit id and exits 0 the word is a revision and the call answers
    no. In every other case (no commit, an error, a timeout, an old git that does
    not know the option) the word is a path and the call answers yes. A word that
    git would resolve only through its remote-branch shortcut is read as a path:
    a snapshot too many is accepted, a snapshot too few is not. Tests SHALL cover
    "git checkout src/app.js" (yes) and "git checkout main" (no) in a throwaway
    repo, and a word that starts with "-" or holds a newline or a shell
    character, which SHALL reach git as one argument.

Known limit: git aliases (alias.nuke = reset --hard) and scripts that call git are
not seen. R10 and R8 cannot read them. The abort commands merge --abort, rebase
--abort, cherry-pick --abort and am --abort are not guarded, although in some
states they reset uncommitted changes. This is stated in the README when the ward
is built.

## Requirement 2: reading a shell command line

User story: as a developer whose agent runs "cd app && git reset --hard", I want the
ward to find the git call inside the line, so that a compound line is guarded too.

1. WHEN the hook gets a shell command line THE SYSTEM SHALL split it into simple
   commands at ; & && | || newlines, parentheses and backticks, honoring single
   quotes, double quotes and backslash escapes, and SHALL NOT start a shell or
   run any part of the line.
2. WHEN a simple command starts with VAR=value assignments or with sudo, command,
   exec, env or nohup THE SYSTEM SHALL skip them and judge the next word.
3. WHEN the program word has the base name git or git.exe, with or without a
   directory, THE SYSTEM SHALL judge the call with R1, including the resolution of maybe
   (R1.23).
4. WHEN a simple command is sh, bash or zsh with -c and a script word THE SYSTEM
   SHALL judge the script by the same rules, to a depth of 3.
5. WHEN a simple command is "cd <dir>" THE SYSTEM SHALL resolve later simple
   commands of the line against that directory, as the hook does today in
   scripts/hooks/git-rules.js.
6. WHEN a git call has -C <dir> (once or several times) THE SYSTEM SHALL resolve
   the repo the call acts on from the working directory and every -C in order.
   WHEN it has --git-dir or --work-tree THE SYSTEM SHALL use them for the snapshot
   too.
7. WHEN the call is worktree remove --force <path> and <path> names a linked
   worktree of the repo THE SYSTEM SHALL snapshot that worktree, because it is the
   one that is about to lose files. WHEN the path is not a worktree THE SYSTEM
   SHALL snapshot the worktree the call runs in.
8. WHEN a line holds several destructive calls THE SYSTEM SHALL make at most one
   snapshot for each distinct repo work tree, and SHALL record the first
   destructive call of it.
9. WHEN the line cannot be parsed (an open quote) THE SYSTEM SHALL judge the
   words it could read and SHALL NOT fail.

Known limit: variables and substitutions ("git $CMD", "$(echo git) reset --hard")
are not expanded. xargs and find -exec are not followed.

## Requirement 3: what a snapshot saves

User story: as a developer, I want everything I have on disk saved, staged or not,
tracked or not, so that reset --hard and clean -fd cannot take it.

1. WHEN a snapshot runs THE SYSTEM SHALL build a commit whose tree is the work
   tree state: every tracked file as on disk, tracked files deleted on disk
   absent, every untracked file that is not ignored present.
2. WHEN a file is ignored (by .gitignore, .git/info/exclude or the user's excludes
   file) THE SYSTEM SHALL NOT save it.
3. WHEN a snapshot builds the tree THE SYSTEM SHALL start a throwaway index from
   the tree of HEAD (read-tree), add the work tree with add -A over the whole
   work tree (not only the current directory), and write the tree from that
   index.
4. WHEN a snapshot runs THE SYSTEM SHALL name the commit's parent as the commit
   HEAD points to, so that the scanner counts files as the difference from the
   parent (R5.5 there).
5. WHEN HEAD is unborn THE SYSTEM SHALL build a root commit and use an empty tree
   as the starting point.
6. WHEN HEAD is detached THE SYSTEM SHALL still snapshot.
7. WHEN the command runs in a linked worktree THE SYSTEM SHALL snapshot the work
   tree it runs in, and write the ref in the shared refs.
8. WHEN the repo uses sha-256 object names THE SYSTEM SHALL work with the object
   format that rev-parse reports, and SHALL NOT assume 40 characters.
9. WHEN a path holds spaces, newlines, quotes or a leading dash THE SYSTEM SHALL
   save it with its exact name, passing it to git without a shell.
10. WHEN some files cannot be read (permissions) THE SYSTEM SHALL save the others,
    name the unreadable ones in one warning, and still create the ward.
11. WHEN a submodule or an embedded repo is in the work tree THE SYSTEM SHALL save
    only the commit it points at, as git add does, and SHALL NOT fail.
12. WHEN a path has a staged version that differs from disk THE SYSTEM SHALL save
    the disk version. The staged blob stays in the object store and the scanner
    shows it as a ghost.
13. WHEN the ward is built THE SYSTEM SHALL create the commit with git commit-tree
    and the identity git would use, or Graveyard <graveyard@localhost> when git has
    none, through environment variables and never through config. The commit is
    unsigned.

Known limit: a sparse checkout shows the files outside it as deleted, and the
filters of the user's config (such as LFS) run as they do for git add.

## Requirement 4: ref name, message and reason

User story: as a developer who reads a list of wards, I want each to say what it
guarded and when, so that I pick the right one.

1. WHEN a ward is created THE SYSTEM SHALL name the ref
   refs/graveyard/ward/<YYYYMMDDTHHMMSS>, with the time in UTC.
2. WHEN that ref already exists THE SYSTEM SHALL try <name>-2, then -3 and so on.
3. WHEN THE SYSTEM creates the ref THE SYSTEM SHALL create it only if it does not
   exist (git update-ref with an all-zero old value), so that no ward is ever
   overwritten, and SHALL continue with the next suffix when another process took
   the name first.
4. WHEN a ward is made for a guarded command THE SYSTEM SHALL write the subject
   "ward: <guarded command>", then a blank line, then one body line. This is the
   format of the scanner (R5.3, R5.4 there) and of test/fixtures/disasters.js.
5. WHEN HEAD is on a branch (also an unborn one) THE SYSTEM SHALL write the body
   line "on branch <name>".
6. WHEN HEAD is detached THE SYSTEM SHALL write the body line "detached at <sha7>"
   and SHALL NOT write "on branch", so that the scanner shows no origin.
7. WHEN a manual snapshot is given a reason THE SYSTEM SHALL write the subject
   "ward snapshot: <reason>", with the reason cut to one line of at most 200
   characters (white space runs become one space), then the same body line as 4.5
   or 4.6.
8. WHEN a manual snapshot has no reason, or only white space THE SYSTEM SHALL write
   the subject "ward snapshot".
9. WHEN the reason or the command holds text that looks like a body line, such as
   "on branch x", THE SYSTEM SHALL keep it on the subject line, which is one line,
   so that it cannot change the body.
10. WHEN the message is written THE SYSTEM SHALL pass it to git as an argument
    array, never through a shell.
11. WHEN GRAVEYARD_NOW is set to epoch seconds THE SYSTEM SHALL use that time for
    the ref name and the commit dates. This is for tests only and is named in the
    README as such.

## Requirement 5: what a snapshot never touches

User story: as a developer in a panic, I want the snapshot to leave my repo as it
is, so that saving can never make things worse. This is the promise of the product
file for a ward.

1. WHEN a snapshot ends, with success or failure, THE SYSTEM SHALL have left HEAD
   (symbolic ref and sha), the index file bytes, git status --porcelain, the bytes
   and the modification times of every work tree file, the config and every
   existing ref unchanged, and a test SHALL compare them before and after.
2. WHEN a snapshot builds a tree THE SYSTEM SHALL set GIT_INDEX_FILE to a file in a
   fresh directory under os.tmpdir() and remove that directory afterwards, also on
   failure.
3. WHEN a snapshot runs git THE SYSTEM SHALL NOT run checkout, switch, reset,
   restore, stash, clean or any command that writes the work tree or the real
   index.
4. WHEN a snapshot writes refs THE SYSTEM SHALL write only the new ward ref. WHEN
   ward delete runs THE SYSTEM SHALL remove only a ref under refs/graveyard/ward/.
5. WHEN a snapshot runs a git command that writes THE SYSTEM SHALL pass
   -c core.hooksPath=/dev/null (the null device), -c gc.auto=0 and
   -c commit.gpgsign=false on every such command, because update-ref runs the
   reference-transaction hook. A test SHALL install a reference-transaction hook
   that writes a marker file, run a snapshot, and prove the marker file does not
   exist.
6. WHEN a snapshot runs THE SYSTEM SHALL NOT change git config, SHALL NOT sign and
   SHALL NOT talk to the network.
7. WHEN a snapshot fails after it wrote objects THE SYSTEM SHALL leave them. They
   are unreachable and git gc removes them.
8. WHEN git runs as a ward's own call (the snapshot and the rev-parse of R1.23)
   THE SYSTEM SHALL use the program named by GRAVEYARD_REAL_GIT when it is set,
   else git on PATH, and SHALL set GRAVEYARD_SHIM_ACTIVE=1 in the environment of
   that call only, so that the shim cannot catch a call of the ward. The ward
   SHALL NOT put GRAVEYARD_SHIM_ACTIVE in the environment of the user's command.

## Requirement 6: graveyard ward snapshot

User story: as a developer about to do something risky, I want one command that
saves everything, so that I can go on without fear.

1. WHEN the user runs graveyard ward snapshot [reason...] THE SYSTEM SHALL make a
   ward as in R3 to R5, with the words after snapshot joined by single spaces as
   the reason.
2. WHEN a ward is created THE SYSTEM SHALL print one line with the ward id, the file
   count and the ref, then a line "Raise it with: graveyard revive w:<id>", and
   exit 0.
3. WHEN the tree equals the tree of HEAD (or the empty tree when HEAD is unborn)
   THE SYSTEM SHALL create no ref, print "nothing to save: the work tree matches
   HEAD. No ward made." and exit 0.
4. WHEN the tree and the parent equal those of the newest ward THE SYSTEM SHALL
   create no ref, print "already saved as w:<id>. No new ward made." and exit 0.
   The newest ward is the one with the latest committer date. This keeps a hook
   and a shim from making two wards for one command.
5. WHEN the current directory is not in a git repository THE SYSTEM SHALL print
   "not a git repository: <dir>. Run graveyard from inside a repo." and exit 1.
6. WHEN the repo is bare THE SYSTEM SHALL create nothing, print "bare repository:
   <dir>. Run graveyard ward from a repo with a work tree." and exit 1.
7. WHEN git is not on PATH THE SYSTEM SHALL print "git not found on PATH. Install
   git and try again." and exit 1.
8. WHEN a snapshot cannot finish for an internal reason THE SYSTEM SHALL say what
   happened and what to do next, and exit 2.
9. WHEN a ward prints a time left THE SYSTEM SHALL label it an estimate. A ward
   prints none: its ref keeps the commit from gc, so the output says only "kept
   until you run graveyard ward delete".
10. WHEN snapshot gets an option THE SYSTEM SHALL treat words that start with a dash
    after "--" as part of the reason, and SHALL name an unknown option before it
    and exit 1.

## Requirement 7: graveyard ward run

User story: as a developer who wants a guard around one command, I want it to save
first and then run exactly what I typed.

1. WHEN the user runs graveyard ward run -- <command...> THE SYSTEM SHALL judge the
   command with R1 and R2 (a program of base name git, or a shell -c script).
2. WHEN the command is destructive THE SYSTEM SHALL snapshot first, with the
   guarded command in the message, in the repo that R2.6 and R2.7 name.
3. WHEN a ward is created THE SYSTEM SHALL print one line to stderr: "graveyard:
   saved w:<id> before <guarded command>. Raise it with: graveyard revive w:<id>".
4. WHEN there is nothing to save, or the work is already saved THE SYSTEM SHALL
   print nothing of its own.
5. WHEN the command runs THE SYSTEM SHALL start it with the same words, the same
   environment, the same working directory and inherited stdin, stdout and
   stderr, without a shell.
6. WHEN the command ends THE SYSTEM SHALL exit with its exit code, or with 128
   plus the signal number when a signal ended it.
7. WHEN the program cannot be started THE SYSTEM SHALL print "command not found:
   <program>. Check the name and PATH." and exit 127, or 126 when it cannot be
   executed.
8. WHEN no command follows "--" THE SYSTEM SHALL print the usage and exit 1.
9. WHEN the check answers no THE SYSTEM SHALL make no snapshot and run no git of
   its own, and the user's command still runs. The only git call before a command
   is the rev-parse of R1.23, and only for maybe.
10. WHEN graveyard ward run starts git itself for the snapshot THE SYSTEM SHALL do
    so before the command and SHALL NOT start it again after.

## Requirement 8: graveyard ward hook

User story: as a developer who lets an agent run git, I want the agent's shell
calls guarded, so that a reset --hard by the agent still leaves a ward.

1. WHEN the hook runs THE SYSTEM SHALL read one JSON object from stdin, at most
   1 MiB, and judge it.
2. WHEN the event has hook_event_name preToolUse (Kiro) or PreToolUse (Claude
   Code), a shell tool name (shell, execute_bash, bash or run_command, in any
   letter case) and a string tool_input.command THE SYSTEM SHALL judge that command
   with R2, starting in the directory named by cwd.
3. WHEN the payload is any other event or tool, empty, not JSON or not an object
   THE SYSTEM SHALL do nothing.
4. WHEN a command is destructive THE SYSTEM SHALL snapshot as in R7.2.
5. WHEN a ward is created THE SYSTEM SHALL print one line to stderr as in R7.3, and
   nothing to stdout.
6. WHEN the hook ends THE SYSTEM SHALL exit 0 in every case, including a parse
   failure, a missing repo, a missing git, a failed snapshot and a timeout. It
   SHALL NOT exit 2, because 2 blocks the agent's command.
7. WHEN the directory is not in a git repository, or cwd does not exist THE SYSTEM
   SHALL exit 0 and print nothing.
8. WHEN the snapshot fails THE SYSTEM SHALL print one warning line to stderr that
   says the command runs anyway, and exit 0.
9. WHEN the snapshot has not finished after GRAVEYARD_WARD_TIMEOUT_MS (default
   20000) THE SYSTEM SHALL stop its git calls, remove its temp directory, print
   the warning of 8.8 and exit 0.
10. WHEN the hook runs THE SYSTEM SHALL NOT read or write anything outside the repo
    it guards and the temp directory.
11. WHEN the hook is given a payload of Kiro shape and one of Claude Code shape
    for the same command THE SYSTEM SHALL do the same for both. Tests SHALL use the
    fixtures of test/fixtures/hook-payloads.js and add the Claude Code shape there.

## Requirement 9: graveyard ward install

User story: as a developer, I want one command that wires the hook into my agent,
so that I do not edit JSON by hand.

1. WHEN the user runs graveyard ward install --kiro THE SYSTEM SHALL write
   .kiro/hooks/graveyard-ward.json in the top directory of the repo that holds the
   current directory, with one hook named graveyard-ward, trigger PreToolUse,
   matcher shell, a command that runs graveyard ward hook, and a timeout of 30.
2. WHEN the user runs graveyard ward install --claude THE SYSTEM SHALL merge one
   PreToolUse entry with matcher Bash and a command hook that runs graveyard ward
   hook into .claude/settings.json in the same top directory, keeping every other
   key and every other hook entry as they are.
3. WHEN THE SYSTEM writes the command of either hook THE SYSTEM SHALL write it as
   "graveyard ward hook || true", so that a missing graveyard program cannot make
   the hook fail.
4. WHEN the same install runs again THE SYSTEM SHALL change nothing, leave the file
   bytes as they are and print "already installed".
5. WHEN graveyard-ward.json exists with other content THE SYSTEM SHALL replace it
   with the current content and print "updated".
6. WHEN .claude/settings.json does not exist THE SYSTEM SHALL create it, with the
   folder.
7. WHEN .claude/settings.json is not valid JSON or its top value is not an object
   THE SYSTEM SHALL write nothing, name the file and the problem, say to fix the
   file, and exit 1.
8. WHEN an entry of PreToolUse already has a command that contains "graveyard ward
   hook" THE SYSTEM SHALL count it as installed.
9. WHEN a file is written THE SYSTEM SHALL write a temp file in the same folder and
   rename it over the target.
10. WHEN both --kiro and --claude are given THE SYSTEM SHALL do both. WHEN neither
    is given THE SYSTEM SHALL print the usage and exit 1.
11. WHEN install runs THE SYSTEM SHALL write only the two paths above, SHALL NOT
    read or write the user's home, ~/.claude or ~/.kiro, and SHALL NOT edit
    .gitignore.
12. WHEN the current directory is not in a repo THE SYSTEM SHALL print the message of
    6.5 and exit 1.
13. WHEN the installed files are written THE SYSTEM SHALL use ASCII only, with
    two-space JSON indent and a final newline.

## Requirement 10: the git shim

User story: as a developer whose tools call git without a hook, I want a git on my
PATH that guards the same commands, so that nothing runs unwarded.

1. WHEN the user runs graveyard ward shim THE SYSTEM SHALL write an executable sh
   script named git (mode 0755) into <GRAVEYARD_HOME or ~/.graveyard>/bin, or into
   D when --dir D is given. It SHALL create the folder if needed.
2. WHEN the shim is written THE SYSTEM SHALL print the folder and the line to put it
   first on PATH, and SHALL NOT edit any shell startup file.
3. WHEN the target file exists and is not a graveyard shim (it lacks the marker
   line of the shim) THE SYSTEM SHALL refuse, change nothing and exit 1. WHEN it is
   a shim THE SYSTEM SHALL replace it.
4. WHEN the user runs graveyard ward unshim THE SYSTEM SHALL remove the shim from
   the same folder, and only when it is a graveyard shim. A foreign file stays and
   exits 1. A missing file prints "no shim in <dir>" and exits 0. The folder stays.
5. WHEN the shim runs THE SYSTEM SHALL find real git by walking PATH, skipping every
   entry whose physical path equals the shim's folder, and skipping every git file
   that holds the marker line, and SHALL run the first real git it finds.
6. WHEN no real git is found THE SYSTEM SHALL print "git not found on PATH. Install
   git and try again." and exit 127.
7. WHEN the shim runs a git call THE SYSTEM SHALL skip the global options (as in
   R1.16) and read the subcommand in pure shell, without starting Node.
8. WHEN the subcommand is not one of reset, clean, checkout, switch, restore, rm,
   stash, branch, worktree, reflog, gc, filter-branch or filter-repo THE SYSTEM SHALL
   replace itself with real git (exec), with the arguments unchanged. No Node
   starts. Every call that R1 answers yes or maybe for SHALL be in the set above, and a
   property test SHALL prove it.
9. WHEN the subcommand is in the set THE SYSTEM SHALL run graveyard ward run --
   <real git> <arguments> through the node and bin paths written at install time.
   The exact check of R1 happens there.
10. WHEN the node or bin path no longer exists THE SYSTEM SHALL run real git directly,
    so that a broken shim never blocks git.
11. WHEN the shim starts graveyard ward run THE SYSTEM SHALL set GRAVEYARD_REAL_GIT
    to the real git it found, and SHALL NOT set GRAVEYARD_SHIM_ACTIVE or any other
    variable. WHEN it execs real git directly it SHALL change no variable at all.
    WHEN GRAVEYARD_SHIM_ACTIVE is 1 (only the ward's own calls carry it, R5.8)
    THE SYSTEM SHALL run real git at once.
    The shim can never call itself because of R10.5: it skips its own folder and
    every file with its marker, also through a symlink or a copy on PATH. It does
    not rely on a variable, so a git hook, a rebase -x command or a script that
    runs git again goes through the shim and is guarded. A test SHALL install a
    pre-commit hook that runs git reset --hard, run git commit through the shim
    with the shim folder first on PATH, and prove that a ward exists with the
    guarded command "git reset --hard". A second test SHALL do the same with
    git rebase -x "git reset --hard".
12. WHEN the shim passes arguments THE SYSTEM SHALL pass each one unchanged: empty
    words, spaces, quotes, dollar signs, backslashes, globs, newlines and a leading
    dash. It SHALL pass stdin, stdout, stderr and the environment through, with
    GRAVEYARD_REAL_GIT as the only change (R10.11), and exit with the exit code
    of git. A property test SHALL prove this for generated
    arguments.
13. WHEN the folder path holds spaces or quotes THE SYSTEM SHALL write the script so
    that the paths in it are quoted for sh, and a test SHALL cover such a folder.
14. WHEN the shim is installed THE SYSTEM SHALL NOT change what git prints or reads,
    except for the line of R7.3 on stderr when a ward was made.
15. WHEN shim or unshim runs in tests THE SYSTEM SHALL write only to the folder given
    by --dir or by GRAVEYARD_HOME, and never to the real home.

## Requirement 11: ward list and ward delete

User story: as a developer, I want to see my wards and remove one I no longer need.

1. WHEN the user runs graveyard ward list THE SYSTEM SHALL print one line for each
   ref under refs/graveyard/ward/, newest first, with the tag [ward], the id
   w:<ward id>, the UTC time of the commit, the guarded command or "snapshot:
   <reason>" or "snapshot", the branch when known and the file count.
2. WHEN there are no wards THE SYSTEM SHALL print "no wards. Run graveyard ward
   snapshot to make one." and exit 0.
3. WHEN list runs THE SYSTEM SHALL read only, and SHALL leave the repo unchanged.
4. WHEN a ward ref points to a commit that is missing THE SYSTEM SHALL skip it and
   warn on stderr, as the scanner does.
5. WHEN the user runs graveyard ward delete <id> THE SYSTEM SHALL accept the ward id,
   w:<ward id> or the full ref refs/graveyard/ward/<ward id>.
6. WHEN the id resolves to a ref outside refs/graveyard/ward/, to a name with a
   slash or "..", to a name that is not a valid ref name, or to a ref that does not
   exist THE SYSTEM SHALL delete nothing, say so, and exit 1. At least these SHALL
   be refused: refs/heads/main, main, ../heads/main, w:../heads/main,
   refs/graveyard/ward (no name), refs/graveyard/ward/a/b and the empty id.
7. WHEN the id is valid THE SYSTEM SHALL delete only that ref, with the old value
   given to git update-ref -d, print the ward id and the commit sha, print the
   undo line "Undo: git update-ref refs/graveyard/ward/<ward id> <sha>", and
   exit 0.
8. WHEN delete runs THE SYSTEM SHALL leave the objects. Git removes them at gc when
   nothing else reaches them.
9. WHEN delete gets no id or more than one id THE SYSTEM SHALL print the usage and
   exit 1.

## Requirement 12: a ward never blocks or changes the command

User story: as a developer, I trust a ward only if it can never get in the way.
This is the promise of the product file. Each part has a test whose title starts
with its tag.

1. WHEN a snapshot fails in ward run, ward hook or the shim THE SYSTEM SHALL print one
   warning line to stderr (what happened, and that the command runs anyway) and run
   the command. A test SHALL make the snapshot fail (read-only objects folder, a
   missing git for the snapshot, a timeout) and prove the command ran with its
   exit code.
2. WHEN the command runs THE SYSTEM SHALL pass the arguments, the environment, the
   working directory, the stdio and the exit code unchanged (R7.5, R7.6, R10.12).
   The only environment change is GRAVEYARD_REAL_GIT, set by the shim (R10.11).
3. WHEN the hook runs THE SYSTEM SHALL answer "allow" in every case, as in R8.6.
4. WHEN a ward takes longer than the time limit of R8.9 THE SYSTEM SHALL give up and
   run the command. The limit applies to run and to the shim as well.
5. WHEN a snapshot runs git THE SYSTEM SHALL NOT start another ward. Its own git
   calls are not destructive and SHALL NOT go through the shim (R5.8).
6. WHEN the ward code throws an error it did not expect THE SYSTEM SHALL catch it at
   the top of run, hook and the shim path, warn as in 12.1, and run the command.

## Requirement 13: scan and show stay read-only

User story: as the developer of git-graveyard, I want the write code kept apart, so
that the scanner promise still holds.

1. WHEN scan, show, ward list or the destructive-command check runs THE SYSTEM SHALL
   be limited to read commands, and SHALL NOT import the write runner.
2. WHEN a ward is made THE SYSTEM SHALL start every write command through one module,
   the ward write runner, which is separate from the scanner's runner and from the
   revive runner.
3. WHEN the ward write runner is asked for a command THE SYSTEM SHALL allow only:
   read-tree and add -A with a throwaway index, write-tree with a throwaway index,
   commit-tree, update-ref that creates a ref under refs/graveyard/ward/ with an
   all-zero old value, and update-ref -d of a ref under refs/graveyard/ward/ with
   the old value. Any other command SHALL throw before git starts.
4. WHEN the runner is asked for read-tree, add or write-tree THE SYSTEM SHALL refuse,
   before it starts git, unless GIT_INDEX_FILE names a file directly inside the
   temp directory this run created. The check compares real paths, so that "..", a
   relative path and a symlink are refused. Tests SHALL cover: unset, a path in the
   repo, a path in os.tmpdir() outside the temp directory, a ".." path and a
   symlink.
5. WHEN tests run THE SYSTEM SHALL prove that scan and show leave the repo unchanged
   after a ward exists, and that ward list leaves it unchanged.
6. WHEN the product promise "nothing talks to the network" is tested THE SYSTEM SHALL
   check that no ward module imports node:http, node:https, node:net or node:dns.

## Requirement 14: the scanner shows manual snapshots (changes the scanner spec)

This requirement changes the scanner. It extends R5.3 of scanner/requirements.md and
the ward step of scanner/design.md. The scanner stays read-only. When this spec is
built, update the scanner spec in the same branch (feat/ward).

User story: as a developer who made a manual snapshot, I want scan to show my
reason, so that I know which ward is which.

1. WHEN a ward commit subject is "ward snapshot: <reason>" THE SYSTEM SHALL set the
   headline to "Ward snapshot: <reason>" and the killer to "ward snapshot".
2. WHEN a ward commit subject is "ward snapshot" THE SYSTEM SHALL keep the headline
   "Ward snapshot" and the killer "ward snapshot".
3. WHEN a ward commit subject is "ward: <command>" THE SYSTEM SHALL keep the headline
   "Saved before <command>" and the killer <command>. This does not change.
4. WHEN the body holds "detached at <sha7>" and no "on branch" line THE SYSTEM SHALL
   set origin to null, as R5.4 says today.
5. WHEN the scanner reads a subject THE SYSTEM SHALL tell "ward: <command>" from
   "ward snapshot: <reason>" by the text before the first colon, so that a reason
   cannot pass as a command.
6. WHEN a ward ref has an old name (epoch seconds, as the fixture had before) THE
   SYSTEM SHALL still list it, because the scanner takes the id from any last
   segment.
7. WHEN tests cover this THE SYSTEM SHALL prove all four subjects and the detached
   body with a property test on the parser (the parsed command and reason equal
   what the writer put in, for generated text without newlines).

## Requirement 15: tests and fixtures

User story: as the developer of git-graveyard, I want every promise proved with the
shared fixture and with throwaway paths only.

1. WHEN tests run ward code THE SYSTEM SHALL use throwaway repos under os.tmpdir(),
   GIT_CONFIG_GLOBAL set to the null device and an author set in the repo, and
   SHALL NOT read or write the cwd repo, the real home, ~/.claude or ~/.graveyard.
2. WHEN a path defaults to the home THE SYSTEM SHALL offer a way to set it: --dir for
   the shim and unshim, GRAVEYARD_HOME for the folder that holds bin, and the
   current directory for install (R9.11). Every ward test SHALL set HOME to a temp folder
   and prove that folder stays empty.
3. WHEN test/fixtures/disasters.js builds its ward THE SYSTEM SHALL build it with the
   real snapshot code (a file written to the work tree, a snapshot with the guarded
   command "git reset --hard HEAD~1" at the fixture time, then the file removed),
   and name the ref in the form of R4.1 from the fixture clock. The fixture
   exports the ward id, the sha, the command and the time, as it does now, and the
   tests that use fx.ward SHALL keep passing.
4. WHEN npm run sandbox runs THE SYSTEM SHALL show the ward through scan and check
   it against plain git, as it does for the other graves.
5. WHEN the destructive check is tested THE SYSTEM SHALL use fast-check over
   generated argument orders, global options and flag spellings: git status never
   matches, and every spelling of reset --hard, reset --merge and reset --keep
   always matches, with any global options before it and any revision or path
   around it, and every spelling of rm -f (-f, --force, -rf, -fr) answers yes
   while the same call with --cached answers no. A checkout with a non-option
   word and no "--" never answers no before resolution.
6. WHEN the shim is tested THE SYSTEM SHALL use fast-check to prove that any list of
   arguments reaches a fake git unchanged, and that every destructive call reaches
   the runner.
7. WHEN a promise of this spec is tested THE SYSTEM SHALL start the test title with
   its tag: [R5.1], [R5.5], [R7.5], [R8.6], [R7.9], [R10.8], [R10.11], [R10.12], [R11.6],
   [R12.1] and [R13.3]. A test SHALL fail when one of these tags has no test, as
   the revive tests do.
8. WHEN a test needs a repo state that the fixture lacks (unborn, detached, bare,
   linked worktree, sha-256) THE SYSTEM SHALL reuse the builders of test/fixtures
   that revive added and add the missing ones there.
9. WHEN tests prove the promise of 5.1 THE SYSTEM SHALL reuse
   test/fixtures/protected-state.js.

## Out of scope

- Restoring a ward over the work tree. The user raises a ward with graveyard revive
  and copies files from the branch.
- Pruning old wards by age or count. The user runs ward delete.
- Aliases and scripts that hide a git call (R1 limit).
- Saving ignored files, the content of submodules and files outside the repo.
- A ward for commands other than git.
- Showing wards in the browser cemetery beyond what the scanner gives.
- Changing the three hooks of this repo in .kiro/hooks.
