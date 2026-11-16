---
inclusion: always
name: git
description: Branching, commit and merge rules for git-graveyard.
---

# Git workflow

## Branches
- Branch from develop. Names: feat/<slug>, fix/<slug>, chore/<slug>.
- Never commit on main or develop. Check git branch --show-current before commit.
- Reason: main and develop only move by reviewed merges.

## Merging
- Merge into develop with git merge --no-ff, only after npm test passes and the
  user says ok. Ask first. Do not merge on your own.
- Merge develop into main only when the user asks.

## Commits
- Small commits, one idea each.
- Message: imperative, lowercase, under 72 characters, ASCII only.
  Example: add scan for dropped stashes
- No Co-Authored-By lines. No generated-by footers.
- Do not change git config. Use the user's identity and signing as they are.
- If signing fails, stop and tell the user. Do not turn signing off.

## Never
- Never force push. Never use --force or --force-with-lease.
- Never rewrite published history. Do not run reset --hard or clean -fd
  unless the user asks. This product exists because of those commands.
- Never put .kiro in .gitignore. The hackathon requires .kiro in the repo.
- Never add .kiro/steering to a skip list or an export-ignore rule.
