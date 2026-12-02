# git-graveyard

Finds the git work you lost but git still holds, says what each piece contains, and
raises it on a new branch.

![The cemetery: seven graves from the sandbox repo, one stone per grave](docs/screenshots/ui-01-scene.png)

## The 2 AM story

At 2 AM you, or the agent you let run git, type `git reset --hard`. Three days of work
look gone. git did not delete it: the commits are still in the object store, and
graveyard lists them, shows what they hold, and raises them on a new branch.

## Try it in 60 seconds

Demo: DEMO_LINK_PLACEHOLDER (added in prompt 16)

    git clone https://github.com/dhitalkamal/git-graveyard
    cd git-graveyard
    npm install
    npm run sandbox
    cd ../graveyard-sandbox
    node ../git-graveyard/bin/graveyard.js ui

`npm run sandbox` builds a throwaway repo in `../graveyard-sandbox` with one of each
disaster: a reset that dropped commits, a deleted branch, a dropped stash, a
staged-then-discarded file and a ward. `graveyard ui` opens the cemetery on it at
http://127.0.0.1:4747/. Add `--no-open` to skip the browser.

Without a clone, from inside any repo:

    npx -y github:dhitalkamal/git-graveyard scan

Needs Node 18 or newer and git. The only runtime dependency is three.js.

## What it finds

Every grave has exactly one kind.

| Kind | Tag and id | Where git keeps it | When it may expire (estimate) |
|------|------------|--------------------|-------------------------------|
| lost commits | [lost] c:<sha7> | the HEAD reflog, or a dangling commit found by fsck | 30 days after the reflog entry (gc.reflogExpireUnreachable), then 2 weeks as an unreferenced object (gc.pruneExpire) |
| deleted branch | [branch] c:<sha7> | the tip in the HEAD reflog | same as lost commits |
| dropped stash | [stash] s:<sha7> | a dangling stash commit | 2 weeks from the object's age (gc.pruneExpire) |
| ghost file | [ghost] g:<sha7> | a dangling blob that was staged and then discarded | 2 weeks from the object's age (gc.pruneExpire) |
| ward snapshot | [ward] w:<name> | refs/graveyard/ward/<name> | never. git keeps it until you delete the ref |

graveyard reads your gc settings. "never" and "now" are understood. A value it cannot
read falls back to git's default and prints one warning. Every time left is labeled
"estimate", because gc settings and reflog expiry vary, and a rough one says "rough
guess". A grave with 3 days or less left is [dying], 10 days or less is [fading].

Each grave shows what it holds (headline, files, lines added and removed), the branch
it came from when known, when it died, and the time left.

## Commands

All examples ran in the sandbox repo made by `npm run sandbox`. The program is called
`graveyard`; in a clone, run `node /path/to/git-graveyard/bin/graveyard.js` instead.
Exit code 0 is success, 1 is a user error, 2 is an internal error.

### graveyard scan

Lists every grave. Read-only. Same as running `graveyard` with no command.

    $ graveyard scan
    [ward] w:20261202T062824  Saved before git reset --hard HEAD~1
        on main, 1 file, +1 -0
        killer: git reset --hard HEAD~1
        died: 2026-12-02 06:28 UTC
        time left: never (estimate), fresh

    [lost] c:a0840c1  log failed payments
        3 commits on main, 2 files, +6 -0
        killer: reset: moving to HEAD~3
        died: 2026-11-05 08:28 UTC
        time left: about 3 days (estimate), dying

(Two of the seven graves are shown.) Options:

- `--dying`: only graves with 3 days or less left.
- `--big`: only large graves (`graveyard scan --big --sort biggest` found the
  12-file refactor in the sandbox).
- `--sort newest|dying|biggest`: order of the list. The default is newest.
- `--remotes`: also list lost commits that a remote still has.
- `--no-ghosts`: skip ghost files.
- `--all`: also list graves you already raised, as "raised on <branch>".
- `--json`: the same data as JSON.
- `--version`: print the version.

### graveyard show

Shows one grave: commits, then the diff.

    $ graveyard show c:a0840c1
    [lost] c:a0840c1  log failed payments
        3 commits on main, 2 files, +6 -0
        killer: reset: moving to HEAD~3
        died: 2026-11-05 08:28 UTC
        time left: about 3 days (estimate), dying

    commits:
      a0840c1 log failed payments (Grave Digger, 2026-11-04 08:48 UTC)
      f574b0b add payment retries (Grave Digger, 2026-11-04 08:38 UTC)
      9d7b248 add payment client (Grave Digger, 2026-11-04 08:28 UTC)

    diff:
    diff --git a/src/log.js b/src/log.js
    ...

### graveyard revive

Raises a grave on a new branch named graveyard/<kind>-<sha7>.

    $ graveyard revive c:a0840c1
    [raised] c:a0840c1 lost-commits on branch graveyard/lost-commits-a0840c1
    target: a0840c1

    next:
      git switch graveyard/lost-commits-a0840c1
      git diff HEAD...graveyard/lost-commits-a0840c1
      git cherry-pick a0840c1
      git cherry-pick c92d6d3..a0840c1

`--json` prints the branch, id, kind, target and the next commands as JSON. An id that
matches nothing exits 1:

    $ graveyard revive nope
    no grave matches nope. Run graveyard scan to list ids.

A raised lost-commits, deleted-branch or ghost grave is now reachable, so plain scan
stops listing it. A stash or ward stays listed under `scan --all`.

### graveyard ui

Starts the cemetery.

    $ graveyard ui --no-open
    graveyard ui: http://127.0.0.1:4747/ (Ctrl-C to stop)

Options: `--port N` (default 4747) and `--no-open`. The server listens on 127.0.0.1
only, answers 403 to a request with a foreign Host header (checked), and needs a token
made for each run before it raises anything. three.js is served from node_modules and
the page loads nothing from the network.

The stones in the cemetery:

- shape is the kind: slab for lost commits, cross for a deleted branch, urn for a
  dropped stash, obelisk for a ghost file, shield (blue) for a ward.
- a taller stone holds more changed lines.
- crack and lean grow as the time until gc may prune it runs out. A red pulse means
  3 days or less.
- a raised grave stands straight and lit.

Hover a stone for its headline and time left, which is labeled as an estimate. Click it, or use the list and arrow keys,
to open the side panel with Overview and Changes. Changes shows a unified diff per
file; a side-by-side view is not built. Screenshots of each state are in
docs/screenshots/. Revive asks first, then a beam raises
the stone and the panel shows the new branch and the next commands. With reduced motion
set, the animation is off. Without WebGL the list still shows every grave. The UI spec
is in `.kiro/specs/ui/`.

### graveyard ward

Wards save your work before a destructive command. See the next section.

    $ graveyard ward snapshot "before refactor"
    saved w:20261202T083705 (3 files) as refs/graveyard/ward/20261202T083705
    Raise it with: graveyard revive w:20261202T083705
    Remove it with: git update-ref -d refs/graveyard/ward/20261202T083705

## Why reviving is safe

These promises are in `.kiro/steering/product.md`. Each has a test.

| Promise | How it is kept |
|---------|----------------|
| scan is read-only | git runs through execFile with a fixed environment and a list of read-only subcommands. Tests compare refs, config and reflogs before and after. |
| revive never moves HEAD, the index or the work tree, and never overwrites a branch | `src/gitw.js` is the only file that runs a git command that writes. It allows five commands in exact forms and uses a temporary index in its own temp folder. The branch name gets -2, -3 and so on if taken. Checked in the sandbox: HEAD, index hash and `git status --porcelain` were the same before and after each revive. |
| a ward never blocks or changes the command it guards | if the ward fails or takes longer than GRAVEYARD_WARD_TIMEOUT_MS (default 20000), it prints a warning and the command runs anyway. The hook always exits 0. |
| nothing talks to the network | a test checks the import graph: only `src/ui-server.js` may import a network module, and it binds to 127.0.0.1. No telemetry, no update check, no remote fonts. |
| every time estimate is labeled as an estimate | CLI output and the UI both say "estimate". |

## Wards

git only keeps what it has seen, so an edit that was never staged is gone after
`reset --hard` or `clean -fd`. A ward is a commit under refs/graveyard/ward/ (UTC
timestamp name) that holds every tracked, staged, unstaged and untracked file that is
not ignored. It never touches your index, files, HEAD or any branch. When the work tree
equals HEAD it makes no ward.

### By hand

    $ graveyard ward snapshot "before refactor"
    saved w:20261202T083705 (3 files) as refs/graveyard/ward/20261202T083705
    Raise it with: graveyard revive w:20261202T083705
    Remove it with: git update-ref -d refs/graveyard/ward/20261202T083705

    $ graveyard ward snapshot "before refactor"
    already saved as w:20261202T083705. No new ward made.

    $ graveyard ward run -- git reset --hard
    graveyard: saved w:20261202T083706 before git reset --hard. Raise it with: graveyard revive w:20261202T083706
    HEAD is now at c92d6d3 start the shop

`ward run` runs the command with the same arguments, directory, streams and exit code.
It saves first only when the command is destructive (reset --hard, clean -f, checkout of
a path, branch -D, stash drop and others). It reads cd, &&, ;, sh -c up to three deep,
sudo and env wrappers, and git -C <dir>. If the ward fails or takes longer than
GRAVEYARD_WARD_TIMEOUT_MS (default 20000), it prints a warning and the command runs
anyway. GRAVEYARD_NOW (epoch seconds) fixes the clock of the ward name and commit
dates. It exists for tests.

### Kiro hook

    $ graveyard ward install --kiro
    installed: <repo>/.kiro/hooks/graveyard-ward.json

It writes a PreToolUse hook that runs `graveyard ward hook || true`. A second run
prints "already installed". The hook reads the tool JSON on stdin, saves the work tree
when the shell command is destructive, and exits 0.

    $ graveyard ward hook < payload.json
    graveyard: saved w:20261202T083707 before git clean -fd. Raise it with: graveyard revive w:20261202T083707

This needs `graveyard` on your PATH.

### Claude Code hook

    $ graveyard ward install --claude
    installed: <repo>/.claude/settings.json

It merges the same hook into `.claude/settings.json` (matcher Bash) and keeps your other
settings. The file is written by tested code, but it has not been tried inside Claude
Code yet.

### Git shim

Not built. A git wrapper on PATH is planned. Until then, a git command you type
yourself, or that a script runs, is not guarded. Only the commands above and an agent
hook save your work first.

`ward list`, `ward delete`, `ward shim` and `ward unshim` are not built. Each prints
"graveyard ward <action> is not built yet. See README, Wards." on stderr and exits 1.
`graveyard scan` lists wards. To delete one yourself:

    git update-ref -d refs/graveyard/ward/<name>

## How it works

1. Scan reads the reflog, dangling objects from `git fsck`, refs, the stash reflog and
   refs/graveyard/ward/. One `git cat-file --batch` process serves the
   objects.
2. It keeps what no branch or tag reaches, names the killer from the reflog message,
   counts files and lines with diff-tree, and estimates time left from your gc settings.
3. Ghost files are dangling blobs matched to a file in HEAD by Jaccard score; the
   "75 percent match" in the output is that score.
4. Revive builds a commit with plumbing on a temporary index, then creates a new branch.
5. `src/` holds one module per job, with tests in `test/`. Property tests use fast-check.

### Limits

- git deletes unreachable objects after gc. Once pruned, nothing can bring them back.
- Edits that were never staged or committed are lost by `reset --hard` unless a ward
  saved them first. Scan cannot find them.
- Ward hooks cannot see aliases that hide `reset --hard`, scripts that call git, shell
  variables such as `git $CMD`, or the abort commands (merge --abort, rebase --abort,
  cherry-pick --abort, am --abort).
- A sparse checkout saves paths outside it as deleted.
- In a repo with an unborn HEAD, git cannot read the HEAD reflog, so a deleted branch
  there shows as lost commits.
- Time left is an estimate. A different gc setup on another machine changes it.
- Ghost file matching is a guess.
- `ward shim`, `ward list` and `ward delete` are not built.

## Built with Kiro

The step-by-step record, with test counts and hook run counts, is in
[docs/build-journal.md](docs/build-journal.md).

**Steering.** Five files in [.kiro/steering/](.kiro/steering/) (product, tech,
structure, style, git) load in every session. They hold the promises above, the
test-first method, the 500 line limit, the ASCII-only rule and the branch rules.

**Specs.** Four features were written as requirements, design and tasks before any code:
[scanner](.kiro/specs/scanner/), [revive](.kiro/specs/revive/),
[ward](.kiro/specs/ward/) and [ui](.kiro/specs/ui/). Each task is one commit with the
test written first. The journal lists where the code drifted from the design and how
the design was fixed.

**Hooks.** Three hooks in [.kiro/hooks/](.kiro/hooks/) run scripts from
`scripts/hooks/`: [guard-git](.kiro/hooks/guard-git.json) blocks force pushes and
commits on main or develop, [style-check](.kiro/hooks/style-check.json) flags non-ASCII
text and long files, and [tests-on-stop](.kiro/hooks/tests-on-stop.json) runs `npm test`
when a turn ends. The Kiro Crew Hooks page counted their runs in
`~/.kiro/crew/hooks.json`; the journal records the counts. At the last reading (scene
polish entry) guard-git had run 1790 times, style-check 1416 and tests-on-stop 37, all
with last status ok. guard-git blocked a real `git push --force` on 2026-11-16.

**Custom agent.** [.kiro/agents/graveyard-builder.json](.kiro/agents/graveyard-builder.json)
holds a builder agent with the steering as resources and the same hooks. It was not run
in Kiro IDE or Kiro CLI during this build. The hooks ran through the Kiro Crew Hooks
page.

## License

MIT. See [LICENSE](LICENSE).
