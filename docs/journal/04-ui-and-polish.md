# Build journal: cemetery ui and scene polish

## 2026-12-02 - cemetery ui (branch feat/ui)

Built tasks 1.1 to 9.2 of .kiro/specs/ui/tasks.md, one commit per task, test first.
graveyard ui serves the page on 127.0.0.1:4747 with a Host check, a per-run token,
CSP headers and a fixed file list; three.js comes from node_modules. The page is a
plain list first (the walking skeleton), then a three.js scene drawn only from
visualFor, a pure function with property tests. Revive goes through an in-page
confirm, a beam and a rise, then shows the next commands from the server.

What the tests and screenshots found:
- Two ward promise tests broke once src/ui/ existed: one read the folder as a file,
  one banned node:http everywhere in src. Both are scoped now; only ui-server.js may
  import a network module, and a test checks that.
- The detail and revive routes refused ward ids. The id check now takes w:<name>.
- Stones never glowed. In the fragment shader three defines USE_COLOR for instance
  colors, not USE_INSTANCING_COLOR, so the glow and the red pulse were skipped. Seen
  only in a screenshot; the fix is in stones.js.
- The load failure line said "Run graveyard ui again" twice. Test first, then fixed.
- The picked stone sat under the side panel. The view now shifts and the camera
  target glides to the stone.
- A 4.2 mutation check (no stop after a cut file) passed at first; a property test
  was added that fails on it.
- Tests that passed first time got a mutation check, and each one failed after that.

Screenshots: docs/screenshots/before/ui-00 to ui-13 (moved there on 2026-12-02), taken with a headless Chromium driven
over the DevTools protocol from a scratch script, against npm run sandbox, an empty
repo and a repo whose .git was removed under a running server. The Kiro browser tool
could not start (its Chromium is not installed), and the system Chrome crashed in
the agent sandbox, so the shots use the Playwright headless shell with --no-sandbox.
Not checked by a human eye in a real browser yet.

Design drift is listed in design-2.md under "Changes from the first design".

Test runs: npm test gave 613 of 613 in the agent's own shell, and 613 of 613 under
env -i HOME=... PATH=... TMPDIR=/tmp. Run it once in your plain shell.

Hooks: run counts in ~/.kiro/crew/hooks.json when read at the end of this build:
guard-git 1638, style-check 1316, tests-on-stop 36, last status ok for all three.
The counts at the start of this build were not read, so the part of these runs that
belongs to feat/ui is not known. I read these from the file, not from the chat.

## 2026-12-02 - scene polish (branch feat/scene-polish)

Six changes from .kiro/specs/ui/tasks-2.md, after feat/ui was merged into develop as
e1b91f8. The first build's screenshots moved to docs/screenshots/before/; the after
set is in docs/screenshots/.

- P1 framing.js fits the camera to the shown stones (property test: every stone is
  in view for any count and aspect).
- P2 and P3 share one commit: the moon is two camera-facing sprites with a soft
  halo, and the beam is two camera-facing planes with an alpha map that softens the
  sides and fades the top. Both alpha maps are made in code (glow.js).
- P4 the panel pads the page on wide screens, so the list and scene sit beside it,
  and the scene is sticky, so arrow keys in the list keep it on screen.
- P5 epitaphs: the newest commit subject (or the headline) on a plaque at each
  stone, wrapped to 3 lines of 18 ASCII characters, one texture atlas and one
  InstancedMesh for all text.
- P6 a warm lantern walks to the focused row or hovered stone, else the picked one.

What the screenshots and tests found:
- Alpha maps came out as solid squares: three reads an alpha map from the green
  channel, and the code had put the alpha only in the alpha channel.
- Two page scripts had a duplicate name (moon in night.js, focus in scene.js) that
  broke the whole 3D view. A new test parses every page script with node --check;
  it caught the second one before a screenshot did.
- P4 hid the hover card behind the sticky scene. Fixed with z-index in bc2a61f.
- With the panel open the scene is about 720 pixels wide, so the stones and the
  epitaphs get small again, and the tabs wrap to two lines.
- The beam's bottom edge is still a straight line where it meets the ground.

Test runs: npm test gave 628 of 628 in the agent's own shell.

Hooks: run counts in ~/.kiro/crew/hooks.json at the end: guard-git 1790,
style-check 1416, tests-on-stop 37, all ok (at the end of feat/ui: 1638, 1316, 36).
guard-git refused one commit on develop during this work, before feat/scene-polish
existed. I read these from the file, not from the chat.

P7, added before the merge: the fit now includes the plaques, with a 5 percent margin
(property test, red first: plaque corners fell outside). The scene refits whenever
its width changes, so opening or closing the panel keeps every stone and plaque in
view. The pan to the picked stone is gone, because it pushed edge stones out; the
ring and the lantern mark the picked stone instead. The tabs stay on one line and
scroll sideways. Retook ui-01, ui-02 and ui-06.

After the merge of feat/scene-polish (18ac188), npm test on develop failed once: the
new framing property found a case (seed 464956680: two stones, aspect 0.73, one 3.6
tall) where the top of a tall stone sat at the edge of the view. The fit ignored the
lean, which moves a stone's top sideways by up to height * sin(MAX_LEAN). The test
now checks the leaning top and pins that seed (red first), and framing.js fits it.
Fixed on fix/framing-lean; ui-01, ui-02 and ui-06 retaken.
