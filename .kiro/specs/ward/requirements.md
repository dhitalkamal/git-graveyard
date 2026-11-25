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

Requirements 6 to 15 and the out-of-scope list are in requirements-2.md. The numbers run on across both files.
