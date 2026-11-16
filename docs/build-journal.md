# Build journal

One entry per step. Newest at the bottom.

## 2026-11-16 - foundation

What this step set up:
- git repo with main, develop and chore/foundation. main holds only LICENSE
  (MIT) and a README stub.
- Five steering files in .kiro/steering/: product, tech, structure, style, git.
- package.json (three, fast-check), .gitignore, npm test script.
- First behavior by TDD: graveyard --version prints the package.json version.
  The test failed first because bin/graveyard.js did not exist, then passed
  once the minimal bin was added.

Kiro features used:
- Steering files with inclusion: always, so every session starts with the
  product promises, test method and git rules.

## 2026-11-16 - agent hooks

What this step set up (branch chore/agent-hooks):
- scripts/hooks/guard-git.js (PreToolUse). Exit 2 with a one-line reason for:
  force push, push to main or develop, git commit on main or develop, and .kiro
  added to .gitignore. Merges and everything else exit 0.
- scripts/hooks/style-check.js (PostToolUse). Runs scripts/check-style.js on the
  written file. Non-ASCII characters and files over 500 lines exit 1 with
  file:line messages. Files over 300 lines print a warning and exit 0.
- scripts/hooks/tests-on-stop.js (Stop). Runs npm test. On failure it prints
  {"decision":"block","reason":"tests fail: <name>. fix it before ending the turn"}.
  On success it prints nothing.
- .kiro/hooks/<name>.json (schema v1) for each hook, and
  .kiro/agents/graveyard-builder.json (kiro-cli schema, steering as resources,
  the same three hooks in camelCase, allowedTools limited to read and search).
- Every hook has a test written first. Each test file failed first with
  ERR_MODULE_NOT_FOUND, then passed once the script existed. 37 tests pass.
  Rules in git-rules.js and check-style.js also have fast-check properties.

Where each hook fires:
- Kiro IDE and Kiro CLI: from .kiro/hooks and .kiro/agents. Not run here.
- Kiro Crew chat (backend kas): only hooks saved on the Hooks page fire in this
  chat. The agent spec in .kiro/agents is read from the user level on kas, and
  this chat runs the kirocrew agent, so graveyard-builder does not fire here.
  Registering the three on the Hooks page is a manual step, see below.

Proof:
- node scripts/prove-hooks.js runs each hook once with a passing and once with a
  blocking or flagging payload. Results: guard-git exits 0 for a push to a feature
  branch and a merge on main, and exits 2 for --force, push to main, commit on
  main and .kiro in .gitignore. style-check exits 0 for ASCII and 1 for a file with
  U+00E9 and U+2014. tests-on-stop prints nothing for a green project and the
  block JSON for a red one.
- Hooks page Test button: pending, see the next entry.

Kiro features used:
- Agent hooks (PreToolUse, PostToolUse, Stop), hook files in .kiro/hooks, a
  custom agent spec in .kiro/agents, steering loaded as agent resources.

## 2026-11-16 - scope hooks to this repo

Why: hooks saved on the Hooks page apply to every Kiro Crew chat in every project.
Without a scope check, tests-on-stop would run these tests in other projects, and
guard-git would block a first commit on main in any new repo.

What changed:
- scripts/hooks/scope.js. Each hook exits 0 with no output unless the event
  happened inside this repo. Signals, in order:
  1. payload cwd is inside the repo (Kiro IDE, Kiro CLI, agent spec hooks).
  2. payload session_key or parent_session_key maps to a cwd inside the repo in
     ~/.kiro/crew/session_map.json.
  3. an absolute tool_input path is inside the repo.
  No signal means out of scope, so the hook does nothing.
- Found in the Kiro Crew source: for Hooks page hooks, payload cwd is the gateway's
  own working directory, not the chat's project. Stop carries no cwd and no tool
  input. It carries session_key when the gateway knows it. That is why signal 2
  exists, and why a hook uses the mapped session cwd (not payload cwd) to look up
  the git branch and to resolve relative file paths.
- GRAVEYARD_ROOT overrides the repo root and GRAVEYARD_SESSION_MAP overrides the
  session map path. Tests and scripts/prove-hooks.js use them.
- The tool kind is now also guessed from the payload shape, because the Hooks page
  can send a title in tool_name.
- Risk: session_map.json is a Kiro Crew internal file. If its shape changes, hooks
  go quiet (out of scope), they never fire in the wrong project.

Proof: scripts/prove-hooks.js now has an OTHER row for each hook. 47 tests pass.
