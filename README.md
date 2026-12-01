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

    graveyard ward run -- <command...>

runs the command with the same arguments, environment, directory, streams and exit
code. When the command is a destructive git call (reset --hard, clean -f, checkout
of a path, branch -D, stash drop and the others the check knows), it saves the work
tree first and prints one line on stderr: "graveyard: saved w:<id> before <command>".
A command that is not destructive costs no git call. If the ward fails or takes
longer than GRAVEYARD_WARD_TIMEOUT_MS (default 20000), it prints a warning and runs
the command anyway. The check reads shell lines: cd, &&, ;, sh -c up to three deep,
sudo and env wrappers, and git -C <dir>.

    graveyard ward hook

is for the PreToolUse hook of Kiro and Claude Code. It reads the hook JSON on stdin,
saves the work tree when the shell command is destructive, prints nothing on stdout
and always exits 0, so it never blocks the agent.

    graveyard ward install --kiro

writes .kiro/hooks/graveyard-ward.json in the repo, with the command
"graveyard ward hook || true". A second run prints "already installed". With
--claude it merges the same hook into .claude/settings.json and keeps every other
setting; that file is written by the same code but has not been tried inside Claude
Code yet.

Planned, not built yet: ward shim (a git wrapper on PATH), ward list and ward delete.
Until the shim exists, a git command that you type yourself, or that a script runs,
is not guarded unless the run command or the hook above covers it. Use graveyard
scan to see wards until the list command exists.

GRAVEYARD_NOW (epoch seconds) fixes the clock of the ref name and the commit dates.
It exists for tests.

Limits: git aliases that hide reset --hard, scripts that call git, shell variables
such as "git $CMD", and the abort commands (merge --abort, rebase --abort,
cherry-pick --abort, am --abort) are not guarded. A sparse checkout saves the paths
outside it as deleted. Clean and smudge filters of your config run while files are
read, as they do for git add.
