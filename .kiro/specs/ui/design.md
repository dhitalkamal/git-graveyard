# Design: ui

Covers requirements.md. Numbers like R2.5 point at a requirement criterion. The
scanner spec (graves, ids, scan) and the revive spec (revive, next commands) are in
../scanner/ and ../revive/. This design adds no new scan code and no new git write.

## Shape

Two halves. The server is node and reads git through code that already exists. The
page is plain browser JavaScript, loaded as ES modules, with three.js only in the
scene half.

```
graveyard ui
  cli.js -> ui-cli.js (args, open browser) -> ui-server.js (http)
                                                |
        routes: ui-routes.js -> scan / showDetail / revive (existing)
        guards: ui-guard.js (Host, Origin, token)   ui-static.js (files, vendor)

browser
  index.html -> app.js -> api.js (fetch) -> state.js (tab, sort, picked)
                       -> list.js (HTML list, keyboard)   always works
                       -> panel.js (Overview, Changes, Revive, confirm)
                       -> scene.js (three) <- visual.js (pure look) <- layout.js (pure rows)
```

The list half has no import of three. If the scene fails, the rest keeps working
(R5.8).

## Walking skeleton first

The first working slice is: `graveyard ui --no-open` starts ui-server.js, which
serves one index.html and one app.js. app.js fetches /api/graves and writes one
`<li>` per grave. No scene, no panel, no token. Every later task adds to this
slice and keeps it green. The security guards are added before any POST route
exists.

## Modules

One job each. Pure modules take data and return data. Node files are under src/,
browser files under src/ui/.

| File | Job | Pure |
|---|---|---|
| src/ui-cli.js | parse ui flags result, start server, open browser, wait for Ctrl-C | no |
| src/ui-args.js | read --port and --no-open, validate the port number | yes |
| src/ui-server.js | create the http server, bind 127.0.0.1, call guard, then router | no |
| src/ui-guard.js | check Host, Origin, method, token (constant time) | yes |
| src/ui-routes.js | map a path and method to a handler, JSON in and out | no |
| src/ui-detail.js | one grave with files and unified diffs, cut at 200 KiB | no |
| src/ui-static.js | serve src/ui files and the three allowlist, set CSP headers | no |
| src/ui-open.js | open a URL with the platform opener, never through a shell | no |
| src/ui/index.html | the page shell: list, panel, tabs, canvas holder | - |
| src/ui/app.js | boot: fetch, build state, start list, then try the scene | no |
| src/ui/api.js | fetch wrappers, error text, token header | no |
| src/ui/state.js | tab, sort, picked id, raised ids; a small store with subscribe | yes |
| src/ui/list.js | render the list view, arrow keys, Enter, Escape | no |
| src/ui/panel.js | Overview, Changes, Revive button, confirm, result commands | no |
| src/ui/diff-view.js | unified diff text -> rows with line numbers, as DOM | no |
| src/ui/visual.js | visualFor(grave, now), the look | yes |
| src/ui/layout.js | sorted graves -> row and column positions | yes |
| src/ui/scene.js | three scene, instanced stones, picking, hover, camera | no |
| src/ui/effects.js | beam, rise, pulse, fog drift; skips all on reduced motion | no |
| src/ui/style.css | night theme, panel, list, focus ring | - |

Tests: one test file per src module, named after it (test/ui-guard.test.js). The
browser-pure modules (visual.js, layout.js, state.js, diff-view.js row builder) are
imported by node tests directly. They have no DOM and no three imports.

## Command line

`graveyard ui [--port N] [--no-open]` (R1). ui-args.js returns { port, open }.
Port default 4747. A port must be an integer from 1 to 65535, else a usage error:
"invalid port: <text>. Use a number from 1 to 65535." (exit 1). Port 0 is not
accepted from the user; tests start the server through the exported function with
port 0, which picks a free port.

ui-cli.js: checks the repo first (NotARepo gives the message of R1.2), starts the
server, prints `graveyard ui: http://127.0.0.1:<port>/ (Ctrl-C to stop)`, then opens
the browser unless --no-open. On EADDRINUSE it prints "port <n> is in use. Run
graveyard ui --port <other>." and returns 1. SIGINT closes the server and returns 0.
The URL printed is the URL opened. The token is not in the URL; see Token.

ui-open.js uses execFile with an argument array: `open` on darwin, `xdg-open` on
linux, `cmd /c start "" <url>` is avoided on win32; it uses `rundll32
url.dll,FileProtocolHandler <url>`. A failure, or a missing opener, is swallowed
after one line: "could not open a browser. Open <url> yourself." (R1.6).

cli.js gets one branch for the ui command and one import. No logic is added there.

## Server security (R2)

ui-server.js: `server.listen(port, '127.0.0.1')`. Never a host-less listen.

Every request goes through ui-guard.js before the router:

1. Host. The header must equal `127.0.0.1:<port>` or `localhost:<port>`, with the
   real bound port. Anything else is 403 `{"error":"bad host"}` with no body read,
   and the router is not called. This stops DNS rebinding (R2.2).
2. Method. GET and HEAD are read routes. POST is allowed on one route. Other
   methods give 405 with an Allow header (R2.6).
3. For POST: Origin, when present, must equal `http://<Host>`. A missing Origin is
   allowed only when the token is right (fetch from the page always sends it).
4. For POST: header `X-Graveyard-Token` must match. The compare uses
   crypto.timingSafeEqual on equal-length buffers; a length mismatch is a failure
   without comparing (R2.3). 403 with `{"error":"bad token"}`.
5. For POST: Content-Type must be application/json or the body must be empty. The
   body is read up to 1 KiB, then 413. The revive route needs no body.

Token. ui-server.js makes it with crypto.randomBytes(32).toString('hex') at start.
GET / sends index.html with the token in a `<meta name="graveyard-token">` tag,
filled by replacing one fixed marker in the file. A page from another origin cannot
read it: cross-origin fetch of / is blocked by the browser, and the Host check
stops rebinding. The token is never logged and never in a URL.

Headers on every answer: `Content-Security-Policy: default-src 'self'; script-src
'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; object-src
'none'; base-uri 'none'; frame-ancestors 'none'`, `X-Content-Type-Options: nosniff`,
`Referrer-Policy: no-referrer`, `Cache-Control: no-store` for /api (R2.8). No inline
script or style anywhere, so no importmap and no style attributes in index.html. The
scene sets styles through the DOM style property, which CSP allows.

Vendor files (R2.5, R2.7). ui-static.js holds a fixed table:

| URL | File |
|---|---|
| /vendor/three/three.module.js | node_modules/three/build/three.module.js |
| /vendor/three/three.core.js | node_modules/three/build/three.core.js |
| /vendor/three/OrbitControls.js | node_modules/three/examples/jsm/controls/OrbitControls.js |

The lookup is an exact string match on the raw request path, with the query cut
off. A path with "..", "%", a backslash or a null byte never reaches the table: it
is 404 without touching the disk. Only table hits read a file. node_modules is found
with createRequire(import.meta.url).resolve('three/package.json'), then the fixed
sub-paths are joined to it.

OrbitControls.js imports the bare name 'three'. Without an import map, the server
rewrites that one specifier while serving: the string `from 'three'` becomes
`from '/vendor/three/three.module.js'`. A test checks the rewrite and that the
served file has no other bare import. The rewrite is the reason there is no inline
importmap, which CSP would block.

The app files under src/ui are served the same way: a fixed list of names (index.html,
app.js, api.js, ...), exact match, no directory walk. A new browser file must be added
to the list; a test compares the list with the files in src/ui so none is missed.

## Routes (R3, R4)

All answers are JSON except / and the static files. Errors are
`{"error": "<what happened. what to do>"}`.

| Method and path | Answer |
|---|---|
| GET / | index.html with the token |
| GET /app.js, /style.css, ... | static files from the list |
| GET /vendor/three/<name> | the allowlist |
| GET /api/graves | scan --json --all shape, one scan per request |
| GET /api/graves/<id> | one grave plus `files` with diffs |
| POST /api/graves/<id>/revive | { branch, id, kind, target, next } |

Anything else is 404. No ward delete route exists (out of scope).

GET /api/graves. Calls scan(dir, { remotes: false, ghosts: true }), then toJson
(format.js) and sortGraves is NOT applied: sorting is the page's job (R6.3), done by
the same pure comparators. To keep one order for CLI and page, filters.js exports its
comparators already; src/ui/ cannot import node-side src files that import node
modules, so a small file src/sort.js moves the three comparators and SORTS out of
filters.js with no logic change, and both filters.js and the page import it.
filters.js re-exports, so existing tests and callers keep working. The page gets the
file from the static list as /sort.js. A test compares the page order with
sortGraves for random graves (property test).

Raised graves are included (scan always returns them, the flag only hides them in
the CLI) and marked `state: 'raised'` by toJson (R3.1). The page filters nothing out
by default; the list shows raised graves dimmed with "raised on <branch>".

Scan and the clock. The scan runs on every GET /api/graves, so the page can refresh
after a revive. `now` is read once per request and sent as `generatedAt` in a wrapper
`{ generatedAt, graves }`. The page passes `generatedAt` to visualFor as `now`, so
the look and the estimate agree.

GET /api/graves/<id>. ui-detail.js: scan, resolveGrave (409 ambiguous with the
matching ids, 404 none, R3.3), then openRepo, openBatch and the same per-file
diff code that graveyard show uses. showGrave today returns one text. The diff walk
inside it moves to a function `graveDiffs(repo, cat, grave, emptyTree)` in
diffs.js that returns `[{ path, status, added, removed, binary, diff }]`, and
fullDiff keeps its text output built from it, so show output does not change. Existing
show and diffs tests must pass unchanged; that is the check.

Answer: the grave as in /api/graves plus `files`. Per R3.4, the sum of `diff`
text is capped at 200 KiB: files are added in order until the cap, the file that
crosses it is cut at a line break, and the rest are listed with `diff: null` and
`omitted: true`. The answer carries `truncated: true` and `omittedLines: <n>`. For
a binary file `binary: true` and `diff: null` (R3.5). Diff text uses --no-color,
--no-ext-diff, --no-textconv (DIFF_FLAGS), so no user config runs a program.

Read-only (R3.6). Both GET routes use the read runner (git.js) only. The test takes a
snapshot of the repo (all refs, HEAD, config bytes, index bytes, `git status
--porcelain`, a listing of .git without objects) before and after a run of every GET
route and compares.

POST /api/graves/<id>/revive. Calls revive(dir, id) from revive.js, the same call as
the CLI (R4.1). The answer is toJson of revive-format.js: { branch, id, kind, target,
next }. `next` is the nextCommands array, so the page never builds commands (R4.5).
Errors from revive map to status codes:

| Error | Status | Message |
|---|---|---|
| no grave, ambiguous id | 404, 409 | as in GET |
| ReviveError (pruned, name clash, bare repo, ...) | 409 | its own message |
| NotARepo, GitMissing | 500 | its message |
| anything else | 500 | "revive failed. Run graveyard revive <id> in a terminal." |

A stack trace is never sent (R3.7). The route also serializes: a second POST while
one runs gets 409 "a revive is already running. Wait and try again." One revive at a
time protects the branch-name search.

The id in the path is decoded with decodeURIComponent inside try/catch and must match
the id pattern of ids.js (letter, colon, hex) or be hex only; else 404. The id is
never put in a shell or in a git argument without going through resolveGrave first.

## visualFor: the look (R9)

src/ui/visual.js exports `visualFor(grave, now)` and the constants it uses. It
reads nothing else: no Date.now, no DOM, no random. Same input, same output.

Input fields used: grave.kind, grave.totals.added, grave.totals.removed,
grave.timeLeft.ms (number or null), grave.raisedOn, grave.state, and grave.id.

Output:

```
{
  shape:   'slab' | 'cross' | 'urn' | 'obelisk' | 'shield',
  height:  number,   // in scene units, MIN_H..MAX_H
  crack:   number,   // 0..1
  lean:    number,   // radians, 0..MAX_LEAN, sign from id (see below)
  pulse:   boolean,
  risen:   boolean,
  lit:     boolean,
  shield:  boolean,
  tint:    'none' | 'warn' | 'danger' | 'raised' | 'ward'
}
```

Shapes: lost commits -> slab, deleted branch -> cross, dropped stash -> urn, ghost
file -> obelisk, ward snapshot -> shield (R9.2). The shield stone is a rounded
shield-shaped extrusion with a steady blue-white glow (shield: true, tint 'ward').
That is five shapes and five InstancedMesh objects at most (R5.1).

Height (R9.3): `lines = added + removed`; `h = MIN_H + (MAX_H - MIN_H) *
clamp(log10(1 + lines) / log10(1 + LINES_AT_MAX), 0, 1)` with MIN_H 0.8, MAX_H 3.2
and LINES_AT_MAX 2000. Monotonic in lines by construction.

Urgency (R9.4): one number `u` in 0..1 from time left.
- timeLeft.ms null (never) or not a finite number: u = 0.
- otherwise `u = 1 - clamp(ms / HORIZON, 0, 1)` with HORIZON 30 days. Zero left gives
  1, thirty days or more gives 0.
- crack = u (steps of 1/16 so the texture atlas has 16 levels: the function
  returns the stepped value, `Math.round(u * 16) / 16`, still monotonic).
- lean = MAX_LEAN * u, MAX_LEAN 0.28 rad (about 16 degrees). The side of the lean
  comes from the scene (a fixed hash of grave.id), not from visualFor, so lean in
  the look stays a non-negative magnitude and the property test stays simple.

Dying (R9.5): `pulse = grave is not raised && ms !== null && ms <= 3 days`, the same
rule as isDying in filters.js. visual.js imports isDying from src/sort.js (the
shared pure file) rather than copy it. tint 'danger' when pulse.

Raised (R9.6): when grave.raisedOn or state 'raised': risen true, lit true,
crack 0, lean 0, pulse false, tint 'raised'. Height and shape still follow the
kind and lines, so the stone is recognizable.

tint order: raised, then danger (pulse), then warn (u >= 0.5), then ward for a ward
shield, else none. Raised and danger cannot both hold.

Property tests (R9.8, test/ui-visual.test.js, fast-check):
1. For two graves equal except timeLeft.ms a <= b, crack and lean of a are >= those
   of b. Null counts as infinity.
2. For equal graves with lines a <= b, height(a) <= height(b).
3. The five kinds give five distinct shapes; ward is the only one with shield true.
4. Same input twice gives deep-equal output.
5. Every number is finite and inside MIN_H..MAX_H, 0..1, 0..MAX_LEAN.
6. A raised grave always gives crack 0, lean 0, pulse false, risen, lit.
7. pulse agrees with isDying for non-raised graves.

Example tests pin the exact numbers at lines 0, 1, 100, 2000, 10^6, and at time left
0, 3 days, 30 days, null.

The scene may only read the look. A test greps scene.js and effects.js for reads of
grave fields other than id (and the stone index): picking and the hover card use the
grave from state, drawing uses the look only (R9.1, R9.7).

## layout: rows and the front row (R6.4)

src/ui/layout.js exports `layoutFor(sortedGraves, { perRow = 8, gapX = 2.4, gapZ =
3 })`. It returns, per grave id, `{ x, z, row }`.

Rule: index i in the sorted list goes to row `floor(i / perRow)`, column `i %
perRow`. Row 0 is the front row, at the largest z (nearest the camera at +z). Columns
are centred on x = 0. Alternate rows shift by half a gap so stones do not hide each
other. The camera looks at the cemetery from the front. So the sort decides who
stands in front: newest puts the newest first, dying the closest to prune, biggest
the most lines.

Properties (test/ui-layout.test.js): all positions are distinct; the first perRow
graves are in row 0; row of grave i never decreases as i grows; the same input gives
the same output; an empty list gives an empty map.

On a sort or tab change the scene gets a new layout. Stones glide from the old place
to the new one in 400 ms with an ease-out. With reduced motion they jump (R6.4).

## scene (R5, R10)

src/ui/scene.js builds with three. It is loaded by app.js through a dynamic
`import('/vendor/three/three.module.js')` inside try/catch. On a failure, or when
WebGL is missing (a probe canvas `getContext('webgl2')` returns null), the scene is
skipped and one line is shown in the holder: "3D view is off: <reason>. The list
below has every grave." (R5.8).

Stones. For each shape there is one InstancedMesh with a geometry made from three
shapes (BoxGeometry, ExtrudeGeometry from a Shape, CylinderGeometry, LatheGeometry,
ConeGeometry): no image files. Per instance: a matrix from the look (scale y by
height, rotate z by lean times the side of the id hash) and a color attribute from
tint. The crack level is an instance attribute read by a small ShaderMaterial
onBeforeCompile patch that darkens thin lines with a hash noise above a threshold
that grows with crack, so no texture file is needed. One mesh per shape, five at
most, so draw calls do not grow with the count (R5.1).

Night (R10.1). Background color and FogExp2 in a deep blue. One DirectionalLight as
the moon (cold white, low angle, soft shadows off for speed), one HemisphereLight at
low strength, a pale moon disc mesh far away, and a ground plane with a dark grass
color and a few instanced small grass tufts (no per-stone cost). The fog drifts as a
slow offset on a second, low, transparent plane layer of noise, drawn with a
generated DataTexture (no image).

Raised stones use an emissive color and a small PointLight pool: not one light per
stone. Instead the emissive material makes them glow, and a single bloom-free soft
sprite (a plane with a radial gradient DataTexture, additive) sits behind each lit
stone as a second InstancedMesh. Total meshes stay below ten.

Camera. PerspectiveCamera and OrbitControls (R5.7), target at the cemetery centre,
polar angle clamped so the camera never goes under the ground, distance clamped. The
initial camera view frames the front row. OrbitControls comes from
/vendor/three/OrbitControls.js (rewritten import, see Server security).

Picking (R5.2, R5.3). A Raycaster against the five instanced meshes gives
`instanceId`; a table instanceId -> grave id per mesh maps back. On hover: set the
hover card text (an HTML element in the page, not in the canvas, so text is real
text, R10.2) and a rim highlight on that instance. On click: state.pick(id). The
picked stone also gets a ring mesh at its base (R7.3). When state.picked changes from
the list, the same ring moves and the camera target eases to the stone.

Hover card. HTML, not canvas. It follows the pointer, stays inside the window, and
shows: headline, kind tag as text ([lost], [branch], [stash], [ghost], [ward] as in
the CLI), `N files, +A -R`, and `time left: <duration> (estimate)` or `raised on
<branch>`. The duration text uses the same function as the CLI. format.js is node
side, so the duration function moves to src/duration.js (pure, no node imports) and
format.js imports it; the page imports /duration.js. Output must be equal to the CLI;
a test compares them over random ms values.

Dying graves also show the word "dying" in the card (R10.4).

Render loop. requestAnimationFrame runs only when something changes or an effect is
active (pulse, beam, glide, fog). With reduced motion and no input, the loop is
idle: no continuous frames (R10.3). The loop stops while the tab is hidden.

Resize and cleanup. A ResizeObserver sets the renderer size and pixel ratio capped
at 2. There is no teardown need before the page closes, but dispose() frees
geometries and materials when the scene is rebuilt after a refresh.

## effects (R4.4, R10.3)

src/ui/effects.js owns time. The scene calls `effects.tick(dt)`.

| Effect | What it does | Reduced motion |
|---|---|---|
| pulse | dying stones' emissive red goes between 0.2 and 0.9 at 1.2 s per cycle | off, steady red tint at 0.6 |
| fog drift | the fog layer offset moves slowly | off, fog stays still |
| idle | a tiny bob and sway of stones | off |
| beam | a light cylinder, additive, fades in over 250 ms, holds 700 ms, fades over 400 ms | off, no beam |
| rise | the stone moves up 0.6 and the lean eases to 0 over 900 ms, color turns raised | off, the final look at once |
| glide | stones move to new layout places in 400 ms | off, jump |

Reduced motion is read once from `matchMedia('(prefers-reduced-motion: reduce)')`
and updated by its change event. Every effect asks one function `motionOn()`; no
other place reads the media query. A test with a fake matchMedia checks that with
motion off no effect keeps a timer or a frame request.

Raise sequence (R4.4, R4.5), run by app.js after POST succeeds:
1. The confirm closes. The Revive button stays disabled.
2. effects.raise(id): beam on, then the rise, then the look is rebuilt with the
   grave marked raised (visualFor now returns risen, lit).
3. When the rise ends (or at once on reduced motion), the panel shows the result
   block: `raised on <branch>` and the `next` commands from the server, each in a
   button that copies its text (navigator.clipboard when allowed; else the text is
   selected). A short "copied" label shows for 1.5 s and is also set as aria-live.
4. The page re-fetches /api/graves so the list and tabs match the server. If that
   fails, the local mark stays and a small notice says the list is not refreshed.

If the POST fails: no effect runs, the stone is unchanged, the message from the
server is shown in the panel (R4.6). A 403 shows "this page is from an old run.
Reload it." (R8.5).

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
