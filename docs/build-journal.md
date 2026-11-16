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
