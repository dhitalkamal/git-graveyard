---
inclusion: always
name: product
description: What git-graveyard is, who it is for, the five grave kinds and the promises it keeps.
---

# Product

git-graveyard shows work that git still holds but nobody can see, says what each
item holds, and raises it on a new branch. It also saves work before destructive
git commands run.

## Users
- Developers who just lost work (reset --hard, rebase, amend, branch -D, stash drop).
- Developers who let AI agents run git and want a safety net.

## Faces
- CLI: graveyard scan, show, revive, ward, ui.
- 3D cemetery in the browser (three.js), served locally by graveyard ui.
- Hooks and a git shim that snapshot work before destructive commands.

## The five grave kinds
Every grave has exactly one kind. Do not add a sixth without updating this file.
1. lost commits: unreachable after reset --hard, rebase or commit --amend.
2. deleted branch: tip found in the reflog after branch -D.
3. dropped stash: stash commit no longer in refs/stash.
4. ghost file: a staged-then-discarded file version, a dangling blob.
5. ward snapshot: a save made by graveyard itself before a risky command.

## Promises
Each promise needs a test. Reason: users trust this tool only when they are stressed.
- scan is read-only. It writes nothing to the repo, not even refs or config.
- revive never moves HEAD, never touches the index or work tree, never
  overwrites a branch. It creates a new branch only. If the name exists, it picks
  another name or fails with a clear message.
- A ward never blocks or changes the command it guards. If the ward fails, the
  command still runs and exits as it would have.
- Nothing talks to the network. No telemetry, no update checks, no remote fonts.
- Every time estimate (for example "until gc may prune it") is labeled as an
  estimate in CLI output and in the UI. Reason: gc config and reflog expiry vary.

## Every grave shows
What it holds (headline, files, lines added and removed), where it came from
(branch, if known), when it died, and the estimate until prune.
