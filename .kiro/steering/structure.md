---
inclusion: always
name: structure
description: Folder layout and file size limits for git-graveyard.
---

# Structure

## Layout
- bin/graveyard.js: thin. It only parses arguments and calls src/. No logic.
- src/<module>.js: all logic, one responsibility per file.
- src/ui/: browser files (html, css, js for the cemetery).
- test/<module>.test.js: one test file per src module.
- test/fixtures/: shared by tests and by scripts. Do not duplicate fixtures.
- scripts/: dev tools, not shipped (package.json files lists only bin and src).
- docs/: build-journal.md (index), journal/ (one file per part) and screenshots.
- .kiro/: steering, hooks and specs. Always committed.

## Size limits
- Soft limit 300 lines per file. Past it, look for a second responsibility.
- Hard limit 500 lines. Never exceed it. Split the file first.
- Reason: small files keep each change reviewable and keep the agent's context small.

## Rules
- One responsibility per file. If a file name needs "and", split it.
- A module exports functions. No module runs code on import.
- Name test files after the module they test: src/scan.js -> test/scan.test.js.
- Do not put logic in bin/. If bin/graveyard.js grows past argument parsing,
  move the logic to src/.
