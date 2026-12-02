# git-graveyard

Shows the git work you lost but can still get back, and raises it on a new branch.

Status: scan, show, revive, ward (snapshot, run, hook, install) and ui are built.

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

## Cemetery

    graveyard ui [--port N] [--no-open]

starts a local web page with every grave as a stone in a 3D cemetery at night, and
opens it in your browser. The default port is 4747; --port picks another and
--no-open skips the browser. The server listens on 127.0.0.1 only, refuses any
request whose Host is not this server, and needs a token made for each run before
it raises anything. three.js is served from node_modules; the page loads nothing
from the network. Ctrl-C stops it.

Each look on a stone stands for one fact:

- shape is the kind: slab for lost commits, cross for a deleted branch, urn for a
  dropped stash, obelisk for a ghost file, shield for a ward (it also glows blue).
- a taller stone holds more changed lines (log scale, with a floor and a cap).
- crack and lean grow as the time until gc may prune it runs out. A grave that
  never expires stands straight and whole.
- a red pulse means 3 days or less are left (the same rule as scan --dying).
- a raised grave stands higher, straight and lit.
- the sort (newest, dying, biggest) decides which stones stand in the front row.

Hover a stone for its headline, size and time left; click it, or use the list
below the cemetery with the arrow keys and Enter, to open the side panel. Overview
shows the branch, killer, files and commits as graveyard show prints them. Changes
shows a unified diff per file; a side-by-side view is not built. Revive asks in the
page first, then a beam of light raises the stone and the panel shows the new
branch and the next git commands, each one copies on click.

Every time left is labeled as an estimate, because gc settings and reflog expiry
vary. With reduced motion set in your system, the beam, the rise, the pulse, the
fog drift and the stone glide are off and the result shows at once. Without WebGL
the page says the 3D view is off and the list still has every grave.

Screenshots of each state are in docs/screenshots/ (docs/screenshots/before/ has the first build).
