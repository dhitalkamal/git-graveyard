---
inclusion: always
name: style
description: Text, comment and message style rules for git-graveyard code and docs.
---

# Style

## Characters
- ASCII only in every file: code, docs, tests, steering, commit messages.
- Forbidden: em dash, en dash, smart quotes, unicode arrows, the ellipsis
  character, emoji, box-drawing characters. Use -, ", ', ->, ... instead.
- Reason: the output must be safe in any terminal and any font.
- Check with: LC_ALL=C grep -n '[^ -~]' on changed files. It must print nothing.
- UI output may draw with three.js shapes, never with unicode glyphs in text.

## Docs and output
- No decorative banners such as === or ***** lines.
- No marketing words (powerful, seamless, blazing, revolutionary, effortless).
  State what the thing does.
- CLI tags are plain ASCII such as [grave] or [ward].

## Comments
- Comment only what is not obvious from the code. Keep it rare.
- Plain lowercase, one short line. No block banners, no commented-out code.

## Error messages
- Say what happened, then what to do next.
- Good: "not a git repository: /tmp/x. Run graveyard from inside a repo."
- Bad: "fatal error" or "invalid input".
- Exit code 0 on success, 1 on a user error, 2 on an internal error.
