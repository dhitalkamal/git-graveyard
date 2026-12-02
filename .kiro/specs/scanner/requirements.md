# Requirements: scanner

The scanner finds work that git still holds but no ref points at, and turns each
piece into a grave. It reads only. Reviving graves and writing wards are separate
specs.

## Glossary

- grave: one piece of lost work, of one of five kinds.
- killer: the event that made the work unreachable.
- died-at: when the killer happened.
- time left: an estimate of how long until git gc may prune the grave.
- state: fresh, fading or dying, from time left.
- live refs: everything under refs/ (branches, tags, remotes, refs/stash,
  refs/graveyard/*), HEAD, and the HEAD of every linked worktree. Reflogs are
  not live refs.
- now: the time the scan measures from. The wall clock by default; tests and the
  fixture pass their own.

## Requirement 1: lost commits

User story: as a developer who ran reset --hard, rebase or commit --amend, I want
to see the commits no ref reaches any more, so that I can get them back.

1. WHEN the scanner runs THE SYSTEM SHALL read every reflog entry of every ref with
   git log -g --all.
2. WHEN a reflog entry names a commit that no live ref reaches THE SYSTEM SHALL
   report that commit as part of a lost commits grave.
3. WHEN unreachable commits form one parent chain THE SYSTEM SHALL report the chain
   as one grave holding all its commits, newest first.
4. WHEN one reset --hard HEAD~3 drops 3 commits THE SYSTEM SHALL report exactly one
   grave with 3 commits.
5. WHEN a grave is found THE SYSTEM SHALL name as killer the subject of the newer
   reflog entry that moved the ref off the chain tip, for example
   "reset: moving to HEAD~3".
6. WHEN THE SYSTEM sets died-at for a lost commits grave THE SYSTEM SHALL use the
   timestamp of the killer reflog entry, not the author date or committer date of
   any commit in the grave.
7. WHEN the chain was found in the reflog of refs/heads/<name> THE SYSTEM SHALL set
   origin branch to <name>.
8. WHEN the chain was found only in the HEAD reflog THE SYSTEM SHALL set origin
   branch from the nearest older "checkout: moving from <a> to <b>" entry (<b>), or
   to null when there is none.
9. WHEN the same commit appears in several reflogs THE SYSTEM SHALL report it in
   one grave only.
10. WHEN a grave is reported THE SYSTEM SHALL set its headline to the subject of its
    newest commit.
11. WHEN the scanner builds live refs THE SYSTEM SHALL add the HEAD of every linked
    worktree from git worktree list --porcelain, so that a commit checked out only
    in another worktree is never reported as lost.
12. WHEN git fsck --unreachable --no-reflogs lists an unreachable commit that is in
    no reflog, is not a stash or a stash parent, and is in no other grave THE
    SYSTEM SHALL report it as a lost commits grave, collapsing chains as in 1.3.
    This covers reflogs that already expired and interrupted rebases or
    cherry-picks.
13. WHEN a grave from 1.12 is reported THE SYSTEM SHALL set the killer to
    "reflog already expired", origin branch to null and died-at to null, and show
    the newest commit's committer date as "committed at".
14. WHEN a grave from 1.12 is reported THE SYSTEM SHALL estimate its time left from
    the object's mtime as in 7.2, 7.3 or 7.11, never from a reflog.
15. WHEN lost commits are reachable only from commits named by reflogs of
    refs/remotes/* THE SYSTEM SHALL NOT report them by default, because a
    teammate's force-push is not the user's lost work.
16. WHEN --remotes is given THE SYSTEM SHALL report the commits of 1.15 as lost
    commits graves with origin "<remote>/<branch>" and the newer remote reflog
    entry as killer, for example "fetch: forced-update".
17. WHEN a commit is named by any reflog entry, including one of refs/remotes/*,
    or is reachable from one, THE SYSTEM SHALL NOT report it under 1.12.

## Requirement 2: deleted branches

User story: as a developer who ran git branch -D by mistake, I want to see the
branch and its commits, so that I can raise it again.

1. WHEN the HEAD reflog has one or more entries "checkout: moving from <name> to
   <other>" THE SYSTEM SHALL take the commit HEAD pointed at just before the newest
   such entry as the last known tip of <name>.
2. WHEN refs/heads/<name> still exists THE SYSTEM SHALL NOT report a deleted
   branch grave for <name>.
3. WHEN refs/heads/<name> does not exist and its last known tip is unreachable from
   live refs THE SYSTEM SHALL report one deleted branch grave holding the commits
   from that tip back to, but not including, the first commit a live ref reaches.
4. WHEN refs/heads/<name> does not exist and its last known tip is reachable from a
   live ref THE SYSTEM SHALL NOT report a grave, because nothing is lost.
5. WHEN a deleted branch grave is reported THE SYSTEM SHALL name the killer
   "branch <name> deleted", never the subject of the checkout entry.
6. WHEN a deleted branch grave is reported THE SYSTEM SHALL set origin branch to
   <name>.
7. WHEN commits of a deleted branch would also form a lost commits grave THE SYSTEM
   SHALL report them once, as the deleted branch grave.
8. WHEN THE SYSTEM sets died-at for a deleted branch THE SYSTEM SHALL use the
   newest HEAD reflog entry that moved away from <name>, and mark it "last seen",
   because git records no time for branch -D.
9. WHEN a branch with 2 commits of its own is deleted THE SYSTEM SHALL report one
   grave with 2 commits.

## Requirement 3: dropped stashes

User story: as a developer who ran git stash drop or git stash clear, I want to see
the uncommitted changes I threw away, so that I can get them back.

1. WHEN the scanner runs THE SYSTEM SHALL list unreachable commits with
   git fsck --unreachable --no-reflogs.
2. WHEN an unreachable commit has a subject "WIP on <branch>: ..." or
   "On <branch>: ...", 2 or 3 parents, and a second parent whose subject starts
   "index on <branch>:" THE SYSTEM SHALL treat it as a stash.
3. WHEN a stash commit is still listed in the refs/stash reflog THE SYSTEM SHALL
   NOT report it, because git stash list still shows it.
4. WHEN a dropped stash is reported THE SYSTEM SHALL set the headline to
   "Uncommitted changes on <branch>" and origin branch to <branch>.
5. WHEN a stash commit has a third parent THE SYSTEM SHALL include the files of that
   parent as untracked files in the grave's files, totals and diff.
6. WHEN a dropped stash is reported THE SYSTEM SHALL count tracked changes as the
   difference between the first parent and the stash commit.
7. WHEN a dropped stash is reported THE SYSTEM SHALL set the killer to
   "stash dropped" and died-at to null, and show the stash commit date as
   "stashed at", because git records no time for a drop.

## Requirement 4: ghost files

User story: as a developer who staged a file and then threw the change away, I
want to see the staged version, so that I can get it back.

1. WHEN git fsck --unreachable --no-reflogs lists unreachable blobs THE SYSTEM SHALL
   drop every blob that appears in the tree of any other grave, including the index
   and untracked parents of stashes.
2. WHEN more than 200 ghost blobs remain THE SYSTEM SHALL keep the 200 newest by
   loose object mtime, with packed blobs after loose ones.
3. WHEN a blob is over 512 KB or has a NUL byte in its first 8000 bytes THE SYSTEM
   SHALL skip it.
4. WHEN a ghost is kept THE SYSTEM SHALL compare its line set with the line set of
   each text file in HEAD up to 512 KB, using Jaccard similarity
   (shared lines / all distinct lines), where a line set holds the lines with
   trailing whitespace removed and empty lines left out.
5. WHEN the best match scores 40 percent or more THE SYSTEM SHALL report that path
   as the guessed file and the score as a whole percent.
6. WHEN no file scores 40 percent or more THE SYSTEM SHALL report the ghost with no
   guessed file.
7. WHEN a ghost is reported THE SYSTEM SHALL set the headline to
   "Staged version of <path> (<score> percent match)", or
   "Staged file, owner unknown" when there is no guess.
8. WHEN a ghost is reported THE SYSTEM SHALL set the killer to "never committed",
   origin branch to null and died-at to null, and show the blob mtime as
   "staged at" when the blob is loose.
9. WHEN --no-ghosts is given THE SYSTEM SHALL skip ghost files and the seance, and
   SHALL NOT read unreachable trees, which only ghosts need.

## Requirement 5: ward snapshots

User story: as a developer whose work was saved by a ward, I want to see each
snapshot, so that I can raise it after a destructive command.

1. WHEN the scanner runs THE SYSTEM SHALL list refs under refs/graveyard/ward/*
   with git for-each-ref.
2. WHEN a ward ref is found THE SYSTEM SHALL report one ward grave with id
   w:<last segment of the ref name>.
3. WHEN a ward commit subject is "ward: <command>" THE SYSTEM SHALL use the command
   as the killer. WHEN the subject is "ward snapshot: <reason>" or "ward snapshot"
   THE SYSTEM SHALL use "ward snapshot" as the killer and show the reason in the
   headline as "Ward snapshot: <reason>".
4. WHEN a ward commit message contains "on branch <name>" THE SYSTEM SHALL set
   origin branch to <name>, else null. WHEN the body holds "detached at <sha7>" and
   no "on branch" line THE SYSTEM SHALL set origin to null.
5. WHEN a ward grave is reported THE SYSTEM SHALL set died-at to the ward commit's
   committer date and count files as the difference from its first parent.
6. WHEN a ward grave is reported THE SYSTEM SHALL set time left to never and state
   to fresh.

## Requirement 6: the grave record

User story: as a developer choosing which grave to raise, I want each grave to say
clearly what it holds, so that I can pick the right one.

1. WHEN a grave is reported THE SYSTEM SHALL give it: id, kind, headline, origin
   branch, killer, died-at, commits, files, totals, time left, state and raisedOn.
   raisedOn is the name of the graveyard/ branch that revive made for the grave, or
   null (revive spec, R11).
2. WHEN THE SYSTEM builds an id THE SYSTEM SHALL use c:<sha7> for lost commits and
   deleted branches (the tip), s:<sha7> for stashes, g:<sha7> for ghosts and
   w:<last segment of the ward ref name> for wards.
3. WHEN two graves would get the same id THE SYSTEM SHALL lengthen the sha of both
   until the ids differ.
4. WHEN a user names a grave THE SYSTEM SHALL accept the full id, or a sha prefix of
   4 or more characters that matches exactly one grave, with or without the kind
   prefix.
5. WHEN a grave has commits THE SYSTEM SHALL list for each: sha, subject, author
   name and author date.
6. WHEN a grave has files THE SYSTEM SHALL list for each: path, status (added,
   modified, deleted or untracked), lines added and lines removed, with binary
   files flagged and given no line counts.
7. WHEN a grave is reported THE SYSTEM SHALL give totals: files, lines added, lines
   removed.
8. WHEN the scanner runs THE SYSTEM SHALL NOT build full diffs; THE SYSTEM SHALL
   load a full diff only when one grave is asked for by id.

## Requirement 7: time left

User story: as a developer, I want to know how long git keeps each grave, so that
I can raise the urgent ones first.

1. WHEN a grave is kept alive by reflog entries THE SYSTEM SHALL estimate time left
   as the time of the newest reflog entry that points at any of its commits, plus
   gc.reflogExpireUnreachable (default 30 days), minus now.
2. WHEN a grave is an unreachable object that is loose THE SYSTEM SHALL estimate
   time left as the object file's mtime plus gc.pruneExpire (default 2 weeks),
   minus now.
3. WHEN a grave's object is in a cruft pack, a pack with a pack-*.mtimes file, THE
   SYSTEM SHALL use that object's own mtime from the .mtimes file as the clock
   start, not rough, and SHALL NOT use the pack file's mtime, which is only the
   time of the last gc.
4. WHEN THE SYSTEM reads a gc setting THE SYSTEM SHALL parse "<n>.<unit>.ago" with
   units second, minute, hour, day, week, month, year in singular or plural, plus
   "never", "false" and "now".
5. WHEN a gc setting is "never" or "false" THE SYSTEM SHALL set time left to never.
6. WHEN a gc setting is "now" THE SYSTEM SHALL set time left to 0.
7. WHEN a gc setting cannot be parsed THE SYSTEM SHALL use the default and print one
   warning naming the setting and its value.
8. WHEN time left is 3 days or less THE SYSTEM SHALL set state to dying; 10 days or
   less, fading; otherwise, or never, fresh.
9. WHEN time left is shown in the CLI THE SYSTEM SHALL label it as an estimate.
10. WHEN a caller passes now to the scanner THE SYSTEM SHALL measure every time left
    and state from that value instead of the wall clock.
11. WHEN a grave's object is in a pack with no .mtimes file THE SYSTEM SHALL use
    the pack file's mtime as the clock start, mark time left as rough, and say
    "rough guess" in the output, because such packed objects have no time of
    their own.

## Requirement 8: graveyard scan

User story: as a developer who just lost work, I want one command that lists every
grave, so that I can see what I can still get back.

1. WHEN the user runs graveyard or graveyard scan THE SYSTEM SHALL print one entry
   per grave with id, kind, headline, origin, killer, died-at, totals, time left
   and state, newest first.
2. WHEN --json is given THE SYSTEM SHALL print only a JSON array of grave records
   to stdout, with no diffs.
3. WHEN --big is given THE SYSTEM SHALL keep only graves with 100 or more changed
   lines (added plus removed) or 10 or more files.
4. WHEN --dying is given THE SYSTEM SHALL keep only graves with time left of 3 days
   or less.
5. WHEN several filters are given THE SYSTEM SHALL keep only graves that pass all
   of them.
6. WHEN --sort newest is given, or no sort, THE SYSTEM SHALL sort by died-at
   descending, using "stashed at", "staged at" or "committed at" when died-at is
   null.
7. WHEN --sort dying is given THE SYSTEM SHALL sort by time left ascending, with
   never last.
8. WHEN --sort biggest is given THE SYSTEM SHALL sort by changed lines descending,
   then by files descending.
9. WHEN no grave is found THE SYSTEM SHALL print "no graves found" and exit 0.
10. WHEN an unknown option or sort value is given THE SYSTEM SHALL name it, list the
    valid ones, and exit 1.
11. WHEN the current directory is not inside a git repository THE SYSTEM SHALL
    print "not a git repository: <dir>. Run graveyard from inside a repo." and
    exit 1.
12. WHEN git is not on PATH THE SYSTEM SHALL print "git not found on PATH. Install
    git and try again." and exit 1.
13. WHEN --remotes is given THE SYSTEM SHALL include graves from remote-tracking
    reflogs (1.16).
14. WHEN a grave is raised (raisedOn is not null) and --all is not given THE SYSTEM
    SHALL leave it out of the list and out of --big, --dying and --sort results.
15. WHEN --all is given THE SYSTEM SHALL list raised graves too, print "raised on
    <branch>" in place of time left and state, and give state "raised" and the
    field raisedOn in --json. A raised grave never passes --dying and sorts with
    "never" under --sort dying. --all is a scan option; show and revive do not take
    it and always resolve raised graves.

## Requirement 9: graveyard show

User story: as a developer deciding whether to raise a grave, I want to see
everything in it, so that I know what I get back.

1. WHEN the user runs graveyard show <id> THE SYSTEM SHALL print the grave's
   summary, its commits, then its full diff.
2. WHEN the grave is a stash THE SYSTEM SHALL print the tracked diff, then each
   untracked file as a new file.
3. WHEN the grave is a ghost with a guess THE SYSTEM SHALL print the diff from the
   guessed HEAD file to the blob, with the guessed path in the diff headers and the
   score in the summary.
4. WHEN the grave is a ghost with no guess THE SYSTEM SHALL print the blob as a new
   file.
5. WHEN the id matches no grave THE SYSTEM SHALL print "no grave matches <id>. Run
   graveyard scan to list graves." and exit 1.
6. WHEN the id matches more than one grave THE SYSTEM SHALL list the matching ids
   and exit 1.
7. WHEN show is given no id THE SYSTEM SHALL print its usage and exit 1.

## Requirement 10: read-only

User story: as a developer in a panic, I want the scan to change nothing, so that
I cannot make things worse.

1. WHEN scan or show finishes THE SYSTEM SHALL have left every ref, every reflog,
   the index file, the work tree and the repo config byte for byte unchanged, and
   tests SHALL prove it.
2. WHEN THE SYSTEM runs git THE SYSTEM SHALL set GIT_OPTIONAL_LOCKS=0, so that git
   does not refresh the index.
3. WHEN THE SYSTEM runs git THE SYSTEM SHALL use only read commands and SHALL NOT
   run any command that talks to the network.

## Requirement 11: speed

User story: as a developer with a large repo, I want the scan to finish fast, so
that I use it.

1. WHEN THE SYSTEM reads object contents or headers THE SYSTEM SHALL use a
   git cat-file --batch or --batch-check process per scan, not one process per
   object.
2. WHEN a repo has 5000 reflog entries THE SYSTEM SHALL finish graveyard scan
   --no-ghosts in under 5 seconds on a developer laptop.

## Requirement 12: fixtures and sandbox

User story: as the developer of git-graveyard, I want one shared disaster repo, so
that tests and hand trials see the same graves.

1. WHEN a test calls the fixture in test/fixtures/disasters.js THE SYSTEM SHALL
   build a throwaway repo under os.tmpdir() holding: a reset --hard that drops 3
   commits, a reset that drops one commit touching 12 files, a deleted branch with
   2 commits, a dropped stash with an untracked file, a staged-then-discarded
   edit, a dangling commit in no reflog, a linked worktree on a detached HEAD
   with a commit of its own that must not be reported, and a remote-tracking ref
   whose reflog holds a commit replaced by a forced update.
2. WHEN the fixture commits THE SYSTEM SHALL use "Grave Digger
   <digger@example.com>" as author and committer and SHALL NOT read the user's
   global or system git config.
3. WHEN the fixture runs THE SYSTEM SHALL take a now value and set every commit
   date and reflog time relative to it, with each disaster's reflog time later
   than its commits' dates, so that tests can tell died-at from commit dates.
4. WHEN the fixture places graves in time THE SYSTEM SHALL spread them so that a
   scan at the same now shows at least one fresh, one fading and one dying grave,
   setting loose object mtimes with fs.utimes where git does not.
5. WHEN the fixture creates the linked worktree THE SYSTEM SHALL put it inside the
   fixture folder, in a path excluded through .git/info/exclude, so that the
   sandbox stays one folder.
6. WHEN the user runs npm run sandbox THE SYSTEM SHALL rebuild ../graveyard-sandbox
   from the same fixture with now set to the wall clock, keeping the folder and
   replacing what is inside.
7. WHEN ../graveyard-sandbox exists, is not empty and has no .graveyard-sandbox
   marker file THE SYSTEM SHALL refuse to touch it, say why and exit 1.
8. WHEN the sandbox is built THE SYSTEM SHALL print its path and the next command
   to try.
9. WHEN the fixture is built in cruft mode THE SYSTEM SHALL pack the unreachable
   objects with git repack --cruft -d, so that tests see real per-object mtimes;
   in plain mode it SHALL use git repack -a -d -k, so that tests see a pack with
   no .mtimes.

## Out of scope

- Raising graves (revive) and writing wards.
- Per-ref gc settings (gc.<pattern>.reflogExpireUnreachable).
- Reflogs of other worktrees and of submodules. Their HEADs still count as live
  refs (1.11).
- The browser cemetery.
