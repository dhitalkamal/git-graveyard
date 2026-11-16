---
inclusion: always
name: tech
description: Runtime, dependencies, test method and git-execution rules for git-graveyard.
---

# Tech

## Stack
- Node 18 or newer. ESM only ("type": "module"). Plain JavaScript, no build step,
  no TypeScript. Reason: the package runs as shipped.
- Runtime dependency: three, and nothing else. Do not add another without asking.
- Dev dependency: fast-check. Nothing else.
- Tests use node:test and node:assert. Run with npm test.

## Running git
- Use execFile or execFileSync with an argument array. Never build a shell string,
  never pass shell: true. Reason: branch and file names are untrusted input.
- Never rely on the user's config for parsing. Pass explicit formats and use
  separators that cannot appear in names (%x1f, %x1e).
- Set LC_ALL=C for git calls that are parsed.

## Tests
- Tests build throwaway repos under os.tmpdir() with fs.mkdtemp and remove them after.
- Tests never read or write a real repo, the cwd repo or the user's global config.
  Set GIT_CONFIG_GLOBAL to the null device and set an author in the test repo.
- TDD for every behavior change, in this order:
  1. Write a failing test.
  2. Run it and read the failure. It must fail for the right reason, not a typo.
  3. Write the smallest code that passes.
  4. Run all tests.
- Property-based tests with fast-check for pure logic: parsers, classifiers,
  scoring, time estimates. Example-based tests cover git integration.

## Dependencies on the browser side
- three is served from node_modules by the local server. No CDN links.
