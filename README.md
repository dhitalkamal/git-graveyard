# git-graveyard

Shows the git work you lost but can still get back, and raises it on a new branch.

Status: setup only. No features yet.

## Wards

A ward saves your work tree before a destructive git command. git only keeps what it
has seen, so an edit that was never staged is gone after reset --hard or clean -fd.
A ward is a commit under refs/graveyard/ward/<YYYYMMDDTHHMMSS> (UTC) that holds every
tracked, staged, unstaged and untracked file that is not ignored. It never touches
your index, your files, HEAD or any branch.

Built:

    graveyard ward snapshot [reason]

saves the work tree now. The commit subject is "ward snapshot: <reason>", or
"ward snapshot" with no reason, and the body says "on branch <name>" or
"detached at <sha7>". When the work tree matches HEAD it makes no ward and says so.
When the same work is already saved it says that too. graveyard scan lists wards as
[ward] graves, and graveyard revive w:<id> raises one on a new branch. A ward has
no expiry: git keeps it until you delete its ref. Any time estimate that graveyard
prints for other graves is an estimate, because gc settings vary.

Planned, not built yet: ward run (snapshot, then run a command), ward hook (for Kiro
and Claude Code hooks), ward install, ward list, ward delete and ward shim (a git
wrapper on PATH). The destructive-command check they share is built and tested
(src/destructive.js), including "git checkout <path>" with no "--".

GRAVEYARD_NOW (epoch seconds) fixes the clock of the ref name and the commit dates.
It exists for tests.

Limits: git aliases that hide reset --hard, scripts that call git, shell variables
such as "git $CMD", and the abort commands (merge --abort, rebase --abort,
cherry-pick --abort, am --abort) are not guarded. A sparse checkout saves the paths
outside it as deleted. Clean and smudge filters of your config run while files are
read, as they do for git add.
