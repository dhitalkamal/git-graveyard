# Design: ui, part 2

Continues design.md. Covers requirements.md. Numbers like R4.3 point at a
requirement criterion.

## Panel (R4, R5)

src/ui/panel.js. A side panel (right on wide screens, bottom sheet on narrow) with
two tabs.

Overview shows, from the list data (no extra fetch): headline, kind tag, branch
(origin) or "branch unknown", killer (or "unknown"), died or seen date in UTC,
`N files, +A -R`, and the estimate line. The commit list from the grave's `commits`
(`sha7 subject (author, date UTC)`), same layout as graveyard show (R5.4). For ghost
files it shows the guess line as in the CLI. Estimate wording always carries
"(estimate)" (R5.6).

Changes fetches /api/graves/<id> once, caches by id. Shows a file list; each file is
a section with the path, +A -R and the unified diff from diff-view.js: rows of
`old line | new line | mark | text`, added rows green, removed rows red, hunk
headers dimmed. The colors come with +/- marks so color is not alone. Long files
are rendered in chunks of 300 rows with a "show more" button. Truncated answers show
"diff cut: N lines left out. Run graveyard show <id> for the full diff." Binary
files show "binary file". Detail errors show inside the tab (R8.4).

diff-view.js splits into a pure function `parseUnified(text)` -> rows with line
numbers (old, new, kind, text), tested with example and property tests (row count
equals the lines of the hunks; numbers never decrease), and a DOM builder. All text
goes in with textContent. Nothing from git is ever put into innerHTML (R2 spirit;
branch and file names are untrusted).

Revive button and confirm (R4.2, R4.3, R4.7). The button opens a small in-page
dialog (a div with role="dialog", aria-modal, focus trap): "Raise <headline>? This
makes a new branch <predicted> and changes nothing else. HEAD, your files and the
index stay as they are." The predicted name comes from branch-name's base rule, which
is node side; the server sends it in the grave JSON as `branchBase`
(`graveyard/<kind>-<sha7>`), and the dialog says "branch starting with" because the
server may add a -2 suffix. Buttons: Raise (default focus) and Cancel. Escape or a
click outside cancels. Only Raise sends the POST (R4.3). The button is disabled from
send to answer (R4.7).

## list view and state (R1.3, R6, R7)

state.js is a store: { graves, generatedAt, tab, sort, picked, raised, panelTab,
detail cache }. `view()` returns the graves after tab filter and sort, using the
shared sort.js (R6.3). Setting tab or sort recomputes view; if picked is not in the
view, picked becomes null and the panel closes (R6.5). Nothing is written to the
repo or to storage: tab and sort live in memory only (R6.6).

list.js renders `<ul>` of `<li>` with a button per row: tag, headline, files and
lines, killer, died date, time left with "(estimate)", and "raised on <branch>" for
raised graves. The first slice (walking skeleton) renders only this.

Keyboard (R7.1, R7.2): rows are a roving tabindex group; Up and Down move, Home and
End jump, Enter opens the panel, Escape closes the panel and returns focus to the
row. Tabs are buttons in a role="tablist". Sort is a `<select>`. A visible focus ring
is set in style.css with a 3 px outline that has 4.5 to 1 contrast on the night
background.

Picking sync (R7.3): list focus or click sets state.picked; the scene subscribes
and moves its ring. A click on a stone sets state.picked, and the list scrolls the
row into view and sets the roving focus to it without stealing focus from the panel.

Accessibility (R7.4): the canvas holder has role="img" and an aria-label such as "3D
cemetery, N graves. The list below has the same graves." The list is the accessible
copy. aria-live="polite" on a status line for load, error, tab change counts and
copy messages.

## Empty and error states (R8)

| State | What the page shows |
|---|---|
| zero graves | "no graves found. git holds nothing it can raise." plus an empty cemetery (ground, moon, fog) |
| tab empty | "no <kind> graves. Show all." with a button for the all tab |
| /api/graves fails | "could not load graves: <message>. Run graveyard ui again." and the list is replaced by this message, scene empty |
| detail fails | message inside the Changes tab, Overview works |
| revive 403 | "this page is from an old run. Reload it." |
| revive other | the server message |
| scene fails | one line, list works |

None of these touch repo state (R8.6). A fetch with `AbortController` uses a 20 s
limit for detail and 60 s for revive, then reports the time out in the same style.

## Text and style rules

Every string in the page is ASCII. Tags are [lost], [branch], [stash], [ghost],
[ward]. The scene draws shapes, never glyphs; text in the scene is HTML only (R7.6,
R10.2). The night palette: background #0b1020, text #e6ebf5 (contrast above 12 to
1), panel #121a30 at full opacity or 94 percent over the scene, muted text #aab4c8
(above 7 to 1 on the panel). The pairs live in src/ui/palette.js (pure: it exports the pairs and a contrast
function). A test fails if a pair drops under 4.5 to 1, and checks that style.css
holds the same hex values (R10.2).

## Testing plan

| Part | How |
|---|---|
| ui-args, visual, layout, sort, duration, diff-view parse, state, palette | example tests plus fast-check properties |
| ui-guard | table of Host, Origin, method, token cases, including wrong length token |
| ui-static | traversal list: "..", "%2e%2e", "%2E", "\\", "%00", "//", unknown name; asserts no fs read via a spy on the read function |
| ui-server, ui-routes | real server on port 0 with --no-open style start, over a throwaway repo (fixtures shared with the scanner tests); http requests with node:http, Host header set by hand |
| read-only | repo snapshot before and after every GET |
| revive from POST | HEAD, index bytes and status unchanged; the branch exists; the answer next equals nextCommands |
| other-project hook | not relevant: this spec adds no hook |
| page | node tests of the pure browser modules. A smoke test loads index.html text and checks: no inline script, no inline style, no http or https URL, ASCII only |
| browser | one manual run with a headless screenshot per state, named in tasks, not in npm test |

No test reads or writes the cwd repo or the real home. Tests set GIT_CONFIG_GLOBAL to
the null device, as the rules say.

## Size and the 500 line cap

src/ui/scene.js is the file most likely to grow. Stone geometry goes to
src/ui/stones.js, the night set (moon, fog, ground) to src/ui/night.js, and picking
to src/ui/pick.js when scene.js reaches 300 lines. Tasks name these files from the
start so the cap holds. scripts/check-size.mjs is run by the last task.

## Changes to existing code

| File | Change | Why |
|---|---|---|
| src/cli.js | one branch for the ui command | R1 |
| src/args.js | parse the ui command with --port and --no-open | R1.4, R1.6 |
| src/filters.js | comparators and SORTS move to src/sort.js and are re-exported | one order for CLI and page |
| src/format.js | duration text moves to src/duration.js and is imported | same text in CLI and page |
| src/diffs.js | graveDiffs returns per-file records; fullDiff uses it | R3.2 |
| src/revive-format.js | none | its toJson is reused |
| package.json | files keeps bin and src; src/ui ships inside src | no build step |

Each move is a refactor with no behavior change: the existing tests for filters,
format, show and diffs must pass unchanged before the next task starts.

## Decisions

| Decision | Why | Cost |
|---|---|---|
| list first, scene second | the product works without WebGL, and the first slice is testable | the page code is split in two views |
| pure visualFor | the visuals can be tested without a GPU | the scene cannot do ad hoc effects |
| rewrite one import in OrbitControls | CSP blocks an inline import map | one string replace, covered by a test |
| token in a meta tag, not the URL | no token in history or logs | the page is only valid for one run |
| one revive at a time | branch-name search is not safe in parallel | a second click waits |
| unified diff only | deadline scope | no side-by-side |
| no ward delete route | not built | the panel has no delete button |

## Changes from the first design

Found while building feat/ui. The code is the source of truth for these.

| Design said | Built | Why |
|---|---|---|
| ids are letter, colon, hex | ward ids w:<name> are allowed too | ward ids are names like w:20261116T103000; the detail and revive routes refused them |
| branchBase from branch-name in the server | built in src/ui-detail.js pageGraves, from baseName | one place adds it for list and detail |
| src/ui/scene-text.js for the 3D off line | src/ui/scene-boot.js (sceneFailure, sceneLabel) and messages.js | one file boots the scene and owns its text |
| effects.js reads matchMedia | src/ui/motion.js is the one reader; effects.js and scene.js call motionOn | the glide needed it before effects.js existed |
| idle bob and sway of stones | not built | deadline; R10.3 is kept since nothing idles |
| hover rim highlight on the instance | a faint ring at the base of the hovered stone | a per-instance rim needs another shader path |
| fog layer drawn with fog off | the fog layer takes the scene fog | its far edge showed as a hard line |
| pick sync only moves the ring | the orbit target also glides to the picked stone, and the view shifts left while the panel covers the right side | the picked stone was hidden under the panel |
| app.js holds the list | src/ui/list.js (keyboard list), controls.js (tabs, sort), panel-view.js, changes-view.js, raise-view.js, result-view.js | one job per file, all under 220 lines |
| raised graves stay as risen stones | after a reload, raised lost commits and deleted branches are gone from the page | scan drops them by design (scanner R11.7, R11.8); stashes and wards stay and say raised on <branch> |
| scripts/check-size.mjs runs in 9.2 | no such script in this repo; sizes were read with wc -l | the largest file is src/ui/scene.js at 213 lines |
