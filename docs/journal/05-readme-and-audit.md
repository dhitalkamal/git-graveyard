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
