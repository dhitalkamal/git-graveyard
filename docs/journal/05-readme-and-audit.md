# Build journal: readme and audit

## 2026-12-02 - readme (branch chore/readme)

Wrote README.md in the 11 sections asked for and filled in package.json (version 0.1.0,
description, keywords, repository, homepage, bugs). Docs only; no src change.

Every command in the README was run in ../graveyard-sandbox (rebuilt with npm run
sandbox) before it was written down: scan and its flags, show, revive (text, --json, bad
id), ward snapshot, ward run, ward hook, ward install --kiro and --claude, ui --no-open
(GET / gave 200, a wrong Host header gave 403), and the manual ward delete with
git update-ref -d. The outputs in the README are those outputs.

What the run found:
- graveyard ward list and graveyard ward shim print nothing and exit 0. The args parser
  accepts them and no code handles them. graveyard ward delete prints a usage line.
  They are not built; the README says so. Not fixed here.
- graveyard ward snapshot prints "Kept until you run graveyard ward delete <id>", but
  ward delete is not built. Not fixed here.
- The GitHub main branch is the old build (11 files in src, different scan output).
  npx github:dhitalkamal/git-graveyard and a plain git clone get that build, not
  develop. Both lines in the README only match this README after develop reaches main
  and is pushed.
- The task asked for screenshots in docs/screenshots/after/. That folder does not
  exist; the after set is docs/screenshots/ui-*.png, so the README uses ui-01-scene.png.
- The demo link in the README is a placeholder until prompt 16.

Hooks: counts not re-read in this step. The README quotes the last counts in this
journal (guard-git 1790, style-check 1416, tests-on-stop 37).

test/readme.test.js pinned the old README layout (a "Planned, not built yet" paragraph
and a "## Cemetery" heading), so two tests went red when the README was rewritten. They
now check the new layout: the Wards section, the "Git shim" and "Limits" subsections,
the "graveyard ui" subsection, and a new test for the section order and the screenshot
before the story. npm test: 630 of 630, three runs in a row in the agent's own shell
and once under env -i HOME=... PATH=... TMPDIR=/tmp. Run it once in your plain shell.

Two fixes before the merge, test first:
- ward list, ward delete, ward shim and ward unshim now print "graveyard ward <action>
  is not built yet. See README, Wards." on stderr and exit 1 (they used to print nothing
  and exit 0, or a usage line). ward-args.js returns the bare action for them and no
  longer parses their arguments; ward-cli.js prints the line. The old parsers for
  --dir and delete <id> are removed and come back with sections 11 and 12.
- ward snapshot's last line is now "Remove it with: git update-ref -d
  refs/graveyard/ward/<id>", plain git that works today. It replaces the "Kept until
  you run graveyard ward delete" line, which pointed at a command that is not built.
  README, requirements-2.md R6.9, design-2.md and tasks.md quote the new line.
The two "not fixed here" items above are fixed by these.

## 2026-12-02 - hostile audit and fixes (branches fix/journal-split, fix/ward-tasks-note)

A reviewer pass over the whole repo, run in a fresh clone of develop in a scratch
folder. Report first, no change until the report was done. npm ci reached the
registry, so node_modules was not copied. There is no git remote and nothing was
pushed. The git shim is not built, so the destructive commands ran through
graveyard ward run -- and through graveyard ward hook payloads.

Final table, after the two fixes:

| Check | Result | Evidence |
|-------|--------|----------|
| npm ci | pass | 0 vulnerabilities |
| npm test, env -i, not the user's shell | pass | 635 of 635, three runs in a row |
| sandbox, scan, show | pass | 7 graves of 5 kinds, estimates labeled |
| revive one grave of each kind | pass | HEAD, branch, index, status and file hashes the same before and after |
| ui screenshot | pass | 4 stones, plaques and list |
| .kiro committed, not ignored | pass | 26 tracked files, git check-ignore finds nothing |
| specs, steering, hooks, custom agent | pass | 4 specs, 5 steering files, 3 hooks, 1 agent |
| tasks ticked or explained | pass, fixed | ward tasks-2.md now says why 11.x, 12.x and 15.3 are unticked |
| LICENSE MIT, package.json agrees | pass | license field is MIT |
| first commit on or after 2026-10-30 | pass | ff6ffc5, 2026-11-16 |
| no file over 500 lines | pass, fixed | build-journal.md was 535 lines, now an index plus five parts, the longest 225 |
| style check, ASCII only | pass | check-style.js exits 0 |
| no home paths or personal emails in files | pass, fixed | the /Users path in the journal is now <repo>/... ; @example.com addresses in tests are fake |
| no network in src/ except 127.0.0.1 | pass | only src/ui-server.js imports node:http |
| npm pack contents | pass | LICENSE, README, bin, package.json, src |
| ward run catches five destructive commands | pass | reset --hard, clean -fd, checkout -- ., stash clear, branch -D; revive restored the unstaged edit and the untracked file |
| ward hook catches the same five | pass | same result; the hook exits 0 and the command still ran |
| ui refuses bad requests | pass | wrong Host 403 (three forms), no token 403, bad token 403, bad Origin 403, five ../ and %2e%2e paths 404, tested with node http.request |
| scan with 2,101 reflog entries | pass | 0.36 s, three runs |
| commit subjects at most 72 characters | waived | c9e8fd3 (75) and 2906493 (77); the user chose not to rewrite history |

What was changed:
- docs/build-journal.md is now an index. The parts are in docs/journal/. A diff of the
  old file against all parts showed one changed line, the path. Three new tests in
  spec-sync.test.js check the index, the entry order and the absence of home paths.
- ward tasks-2.md has a status note under sections 11 and 12 and task 15.3. One new
  test checks the three notes.

Left as is, by the user's decision:
- README lines 18 and 32 and the package.json URLs name a GitHub repo. There is no
  remote yet; the repo is published later.
- Not built: the shim, ward list and ward delete.
- git config has commit and tag signing on. Signing of the v0.1.0 tag was not tried.

Hooks: hook run counts were not read for this entry, so it makes no claim about them.

## 2026-12-02 - publish (branch chore/publish)

Published the build to GitHub. Each step was asked for and run one at a time.

URLs:
- Repo: https://github.com/dhitalkamal/git-graveyard
- Release: https://github.com/dhitalkamal/git-graveyard/releases/tag/v0.1.0
- Old build, renamed and archived, not deleted: https://github.com/dhitalkamal/git-graveyard-v0
- Demo video: not given yet. README line 16 still says DEMO_LINK_PLACEHOLDER.

| Step | Result |
|------|--------|
| 0 rename and archive old repo | git-graveyard-v0, isArchived true, public |
| 1 gh repo create, no push | public, description is the README pitch, 26 .kiro files tracked |
| 2 push | 16 chore/feat/fix branches and tag v0.1.0 pushed by the agent. main and develop were blocked by the agent's push policy and pushed by the user. No force. |
| 3 topics and license | cli, git, git-recovery, kiro, kiroween, threejs. GitHub detects MIT. Default branch main. |
| 4 GitHub Pages | skipped, the demo site was not built |
| 5 npm publish | skipped by the user |
| 6 README | npx line now uses -y so npm does not wait at its install prompt |
| 7 release v0.1.0 | created from the signed tag, not a draft |
| 8 judge run | see below |

Judge run, README quick start word for word in a new temp dir (node 26.5.1, git 2.54.0):
- git clone, npm install (3 packages, 0 vulnerabilities), npm run sandbox: all worked.
- graveyard ui --no-open printed its URL and GET / gave 200.
- graveyard scan listed 5 graves: ward, stash, branch, lost, ghost.
- npx --yes github:dhitalkamal/git-graveyard scan hung in the agent shell and was killed
  at 100 s. The npm log stops after config load. The user ran the line in a plain
  terminal and it worked after answering y at the install prompt. The cause of the
  hang in the agent shell was not found.

Hooks: hook run counts were not read for this entry, so it makes no claim about them.
