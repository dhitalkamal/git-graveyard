# Requirements: revive

revive raises one grave on a new branch. It is the only command besides ward that
writes to the repo, and it writes the least git allows: new objects and one new
branch ref. The scanner spec defines graves and ids. Writing wards and the browser
cemetery are separate.

## Glossary

- grave, id, kind, key: as in the scanner spec. key is the full sha of the tip, the
  stash commit, the blob or the ward commit.
- target: the commit the new branch points at.
- sha7: the first 7 characters of the grave's key.
- recovery commit: a commit revive creates for a stash or a ghost, because the grave
  has no single commit that holds what the user wants.
- temporary index: a throwaway index file named by GIT_INDEX_FILE, in a temp
  directory, never inside the repo.
- temp directory: the fresh directory under os.tmpdir() that revive creates for
  one run.
- trailer: the line "Graveyard-Revived: <full grave key>" at the end of a recovery
  commit message.
- raised: a grave that a revive already brought back on a branch.
- protected state: HEAD (the symbolic ref and its sha), the index file bytes, the
  output of git status --porcelain, and every ref other than the new branch.

## Requirement 1: lost commits, deleted branches and wards

User story: as a developer who lost commits, I want a branch at the lost work, so
that git keeps it and I can look at it.

1. WHEN the user revives a lost commits grave THE SYSTEM SHALL create a branch whose
   tip is the grave's newest commit.
2. WHEN the user revives a deleted branch grave THE SYSTEM SHALL create a branch
   whose tip is the old tip of the deleted branch.
3. WHEN the user revives a ward snapshot grave THE SYSTEM SHALL create a branch
   whose tip is the ward commit.
4. WHEN a branch is created for 1.1, 1.2 or 1.3 THE SYSTEM SHALL NOT create any new
   commit, because the target already exists. For 1.1 and 1.2 the new branch makes
   the commits reachable, so no trailer is needed. For 1.3 see 11.4.
5. WHEN the target commit object is no longer in the repo THE SYSTEM SHALL create
   nothing, say the object was pruned, and exit 1.

## Requirement 2: dropped stashes

User story: as a developer who dropped a stash, I want a branch that holds the
stashed changes, so that I can cherry-pick or diff them.

1. WHEN the user revives a dropped stash grave THE SYSTEM SHALL create a recovery
   commit whose only parent is the first parent of the stash commit, the commit the
   stash was made from.
2. WHEN THE SYSTEM builds the tree of that recovery commit THE SYSTEM SHALL start
   from the tree of the stash commit.
3. WHEN the stash commit has a third parent THE SYSTEM SHALL add every file of the
   tree of that parent, the untracked files, to the recovery tree at the same
   paths.
4. WHEN an untracked path is also in the tree of the stash commit THE SYSTEM SHALL
   keep the entry of the stash commit and SHALL NOT overwrite it.
5. WHEN the recovery commit is built THE SYSTEM SHALL build its tree with a
   temporary index and git commit-tree, and SHALL NOT read, write or lock the
   repo's real index.
6. WHEN the recovery commit is built THE SYSTEM SHALL use the subject
   "graveyard: revive stash <sha7>, <headline>", a body that names the stash
   commit's full sha, and the trailer Graveyard-Revived: <full stash commit sha>.
7. WHEN the branch is created THE SYSTEM SHALL point it at the recovery commit.
8. WHEN git diff compares the first parent of the recovery commit with the recovery
   commit THE SYSTEM SHALL show the tracked changes and the untracked files of the
   stash, and nothing else.

## Requirement 3: ghost files

User story: as a developer who staged a file and discarded it, I want the old
version saved as a commit, so that I can read it without it replacing my file.

1. WHEN the user revives a ghost grave THE SYSTEM SHALL create a recovery commit on
   top of HEAD whose tree is the tree of HEAD plus one added file holding the blob.
2. WHEN the ghost has a guessed path THE SYSTEM SHALL name the added file
   recovered/<sha7>/<guessed path>.
3. WHEN the ghost has no guessed path THE SYSTEM SHALL name the added file
   recovered/<sha7>/blob.txt.
4. WHEN the recovery commit is built THE SYSTEM SHALL build its tree with a
   temporary index and git commit-tree, and SHALL NOT read, write or lock the
   repo's real index.
5. WHEN the recovery commit is built THE SYSTEM SHALL keep every other path of the
   HEAD tree unchanged, so that the recovered file cannot replace a real file.
6. WHEN HEAD already holds a path under recovered/<sha7>/ THE SYSTEM SHALL still
   add the new file, and SHALL fail with a clear message and exit 1 only when the
   exact path exists as a different object.
7. WHEN the recovery commit is built THE SYSTEM SHALL use the subject
   "graveyard: revive ghost file <sha7>, <headline>", a body that names the
   blob's full sha, and the trailer Graveyard-Revived: <full blob sha>.
8. WHEN the branch is created THE SYSTEM SHALL point it at the recovery commit.
9. WHEN revive finishes THE SYSTEM SHALL NOT have written the recovered file into
   the work tree.

## Requirement 4: the branch name

User story: as a developer, I want predictable branch names that never clash, so
that revive cannot destroy anything.

1. WHEN THE SYSTEM names a branch THE SYSTEM SHALL use graveyard/<kind>-<sha7>, with
   kind written as in the grave record: lost-commits, deleted-branch,
   dropped-stash, ghost-file or ward-snapshot.
2. WHEN refs/heads/<name> already exists THE SYSTEM SHALL try <name>-2, then <name>-3
   and so on, and use the first free name.
3. WHEN THE SYSTEM creates the ref THE SYSTEM SHALL create it only if it does not
   exist (git update-ref with an all-zero old value), so that no branch is ever
   overwritten, even when another process creates the same name first.
4. WHEN the ref creation fails because the name was taken in the meantime THE SYSTEM
   SHALL continue with the next suffix.
5. WHEN a name cannot be created because a ref is in the way, such as a branch
   called graveyard, THE SYSTEM SHALL create nothing, name the blocking ref, and
   exit 1.
6. WHEN a dropped stash or a ward is revived twice THE SYSTEM SHALL create two
   branches, the second with suffix -2. A lost commits, deleted branch or ghost
   grave is gone from scan after the first revive, so a second revive of it fails
   under 7.2.

## Requirement 5: what revive never touches

User story: as a developer in a panic, I want revive to leave my work as it is, so
that I cannot make things worse.

1. WHEN revive finishes, with success or failure, THE SYSTEM SHALL have left HEAD
   (symbolic ref and sha), the index file bytes, git status --porcelain and every
   existing ref unchanged, and a test SHALL compare them before and after.
2. WHEN revive builds a tree THE SYSTEM SHALL set GIT_INDEX_FILE to a file in a
   fresh directory under os.tmpdir() and remove that directory afterwards, also on
   failure.
3. WHEN revive runs git THE SYSTEM SHALL NOT run git checkout, switch, reset,
   restore, read-tree without a temporary index, update-index without a temporary
   index, or any command that writes the work tree or the real index.
4. WHEN revive writes objects THE SYSTEM SHALL write only the commit, tree and
   blob objects of the recovery commit.
5. WHEN revive writes refs THE SYSTEM SHALL write only the new refs/heads branch.
6. WHEN revive runs a git command that writes THE SYSTEM SHALL pass
   -c core.hooksPath=/dev/null, the null device, on every such command, because
   update-ref runs the reference-transaction hook. A test SHALL install a
   reference-transaction hook that writes a marker file, run revive for every
   grave kind, and prove the marker file does not exist.
7. WHEN revive runs git THE SYSTEM SHALL NOT sign the commit, SHALL NOT change git
   config and SHALL NOT talk to the network.
8. WHEN the user's config sets commit.gpgsign THE SYSTEM SHALL still build the
   recovery commit unsigned, and SHALL say so in the output.
9. WHEN revive fails after it wrote objects THE SYSTEM SHALL leave those objects,
   because they are unreachable and git gc removes them.

## Requirement 6: output

User story: as a developer who just revived a grave, I want to know what to type
next.

1. WHEN revive succeeds THE SYSTEM SHALL print the new branch name, the grave id,
   the grave kind and the target sha7.
2. WHEN revive succeeds THE SYSTEM SHALL print these next commands with the real
   branch name: git switch <branch>, git diff HEAD...<branch>, and
   git cherry-pick <sha> with the target sha7.
3. WHEN the grave is a lost commits or deleted branch grave with more than one
   commit THE SYSTEM SHALL print git cherry-pick <oldest>^..<newest> as well.
4. WHEN the grave is a ghost THE SYSTEM SHALL print the path of the recovered file,
   so that the user can find it.
5. WHEN revive succeeds THE SYSTEM SHALL NOT print a time left.
6. WHEN revive succeeds THE SYSTEM SHALL exit 0.
7. WHEN the user runs graveyard revive with --json THE SYSTEM SHALL print only one
   JSON object with branch, id, kind, target and next, and nothing else on stdout.

## Requirement 7: finding the grave

User story: as a developer, I want a mistyped id to fail clearly, so that I raise
the right grave.

1. WHEN the user runs graveyard revive <id> THE SYSTEM SHALL scan the repo with
   remotes on, ghosts on and raised graves included (the --all of 11.2), resolve
   the id as in the scanner spec (R6.4) and revive that grave, so that any id that
   graveyard scan --remotes --all printed can be revived.
2. WHEN the id matches no grave THE SYSTEM SHALL print "no grave matches <id>. Run
   graveyard scan to list graves." and exit 1.
3. WHEN the id matches more than one grave THE SYSTEM SHALL print the matching ids,
   each with its kind and headline, and exit 1, creating nothing.
4. WHEN revive is given no id THE SYSTEM SHALL print its usage and exit 1.
5. WHEN revive is given more than one id THE SYSTEM SHALL print its usage and exit
   1, because one run raises one grave.
6. WHEN revive is given an unknown option THE SYSTEM SHALL name it, list the valid
   ones and exit 1.
7. WHEN the scan prints a warning THE SYSTEM SHALL pass it to stderr as scan does.

## Requirement 8: repository states

User story: as a developer in an odd repo, I want revive to work or to say why not.

1. WHEN HEAD is detached THE SYSTEM SHALL revive as usual, and a ghost recovery
   commit SHALL sit on top of the detached commit without moving HEAD.
2. WHEN HEAD is unborn, a repo with no commits, THE SYSTEM SHALL revive lost commits,
   deleted branches, stashes and wards as usual.
3. WHEN HEAD is unborn and the grave is a ghost THE SYSTEM SHALL build the recovery
   commit as a root commit with a tree that holds only the recovered file, and
   SHALL NOT create or move the unborn branch.
4. WHEN the command runs in a linked worktree THE SYSTEM SHALL create the branch in
   the shared refs, SHALL leave the HEAD, index and work tree of that worktree and
   of the main worktree unchanged, and SHALL build ghost commits on the HEAD of
   the worktree it runs in.
5. WHEN the repo is bare THE SYSTEM SHALL create nothing and print "bare
   repository: <dir>. Run graveyard revive from a repo with a work tree." and exit
   1.
6. WHEN the current directory is not in a git repository THE SYSTEM SHALL print
   "not a git repository: <dir>. Run graveyard from inside a repo." and exit 1.
7. WHEN git is not on PATH THE SYSTEM SHALL print "git not found on PATH. Install
   git and try again." and exit 1.
8. WHEN the repo has no author identity THE SYSTEM SHALL build recovery commits as
   "Graveyard <graveyard@localhost>" through environment variables, and SHALL NOT
   write to config.
9. WHEN the repo uses sha-256 object names THE SYSTEM SHALL work with the object
   format reported by rev-parse and SHALL NOT assume 40 characters.
10. WHEN a path contains spaces, newlines or a leading dash THE SYSTEM SHALL pass
    it to git without a shell and without argument injection, so that the
    recovered file keeps its exact name.

## Requirement 9: scan stays read-only

User story: as the developer of git-graveyard, I want the write code kept apart, so
that the scanner promise still holds.

1. WHEN scan or show runs THE SYSTEM SHALL still be limited to the read commands of
   the scanner spec (R10.3 there). The write commands of revive SHALL live in their
   own runner that scan and show cannot import.
2. WHEN revive runs THE SYSTEM SHALL use an allowlist of write commands:
   commit-tree, write-tree, read-tree and update-index with a temporary index,
   hash-object -w, mktree, and update-ref with an all-zero old value. Any other
   command SHALL throw before it starts.
3. WHEN the write runner is asked to run read-tree, update-index or write-tree
   THE SYSTEM SHALL refuse, before it starts git, unless GIT_INDEX_FILE is set to
   a path inside the temp directory that this revive run created. The runner
   SHALL compare real paths, so that "..", a relative path and a symlink out of
   the temp directory are refused too. Tests SHALL cover: unset, a path in the
   repo, a path in os.tmpdir() outside the temp directory, a ".." path and a
   symlink.
4. WHEN the test for 9.1 runs THE SYSTEM SHALL prove that scan and show leave the
   repo unchanged after revive exists.

## Requirement 10: tests and fixtures

User story: as the developer of git-graveyard, I want every promise proved with
the shared fixture.

1. WHEN tests run revive THE SYSTEM SHALL use the disaster fixture of the scanner
   spec (R12 there) and throwaway repos under os.tmpdir(), never the cwd repo.
2. WHEN a promise in 4.3, 5.1, 5.6, 6.2, 7.3, 9.3 or 11.1 is tested THE SYSTEM SHALL have a test
   that names the promise in its title.
3. WHEN the fixture has no bare repo, unborn repo or detached repo THE SYSTEM SHALL
   add small builders for them to test/fixtures, not copies in test files.

## Requirement 11: raised graves (changes the scanner spec)

This requirement changes the scanner, not only revive. It adds a field and an
option to scanner/requirements.md (R6, R8) and a step to scanner/design.md. The
scanner stays read-only. When this spec is built, update the scanner spec in the
same branch.

User story: as a developer who revived a grave, I want scan to stop listing it as
about to die, so that the list shows only work that is still at risk.

1. WHEN the scanner runs THE SYSTEM SHALL read the tip of every branch under
   refs/heads/graveyard/ with git for-each-ref and its trailers, and collect every
   Graveyard-Revived value. This is a read command from the scanner's allowlist.
2. WHEN a grave's key equals a collected trailer value THE SYSTEM SHALL mark the
   grave as raised, with raisedOn set to the branch name. WHEN several branches
   name the same key THE SYSTEM SHALL use the first in refname order.
3. WHEN scan or show runs without --all THE SYSTEM SHALL hide raised graves from
   scan, and show SHALL still accept the id of a raised grave.
4. WHEN a ward grave's key equals the tip of a branch under refs/heads/graveyard/
   THE SYSTEM SHALL mark it raised too, because a branch at a ward commit has no
   trailer (1.4).
5. WHEN --all is given THE SYSTEM SHALL list raised graves too, show "raised on
   <branch>" in place of time left and state, and give state "raised" in --json,
   with the field raisedOn.
6. WHEN a grave is not raised THE SYSTEM SHALL set raisedOn to null, so that every
   record keeps every field.
7. WHEN a lost commits or deleted branch grave is revived THE SYSTEM SHALL need no
   trailer, because the new branch makes the commits reachable and scan no longer
   reports them.
8. WHEN a ghost grave is revived THE SYSTEM SHALL need no scanner change, because
   the blob is reachable through the recovery tree and is no longer unreachable.
   The trailer is still written (3.7) so that the history says where the file
   came from.
9. WHEN only the trailer text on a branch outside refs/heads/graveyard/ names a
   key THE SYSTEM SHALL ignore it, so that a pasted trailer cannot hide a grave.
10. WHEN the user commits on top of a revived branch THE SYSTEM SHALL read only the
    tip, so the grave is listed again. This limit is known and accepted.
11. WHEN tests cover raised graves THE SYSTEM SHALL prove: a revived stash is hidden
    by default, listed with --all as "raised on <branch>", still resolvable by
    revive, and listed again after the branch is deleted.

## Out of scope

- Switching to the new branch, merging or cherry-picking. The user types those.
- Removing the grave. A ward ref stays. A revived stash or ward is hidden by scan
  through 11, but its object stays until git prunes it. A revived ghost's blob is
  reachable through the recovery tree, so it disappears from scan by itself.
- Reviving from the browser cemetery.
- Choosing the branch name. A --name option may come later.
- Reviving several graves in one run.
