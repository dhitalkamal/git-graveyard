# Tasks: ui

Build order, top to bottom. Each task is one red-green cycle: write the named test,
run it, see it fail for the right reason, write the smallest code that passes, run
npm test. R numbers point at requirements.md, "Design:" points at a section of
design.md or design-2.md.

Deadline scope: 40 tasks, submission Dec 4. Out: side-by-side diff, ward delete, the
200-grave bar beyond one InstancedMesh per shape.

One branch, feat/ui, for the whole build, one commit per task. Before task 1.1:
merge chore/ui-spec into develop with git merge --no-ff after the user says ok,
then branch feat/ui from develop. Merge feat/ui into develop once, after all tasks
pass and the user says ok.

Rules for every task:
- Tests build throwaway repos under os.tmpdir() and never touch the cwd repo or the
  user's global config. GIT_CONFIG_GLOBAL is the null device.
- Servers in tests bind port 0 and pass no browser open.
- Browser modules that hold logic stay pure (no DOM, no three) so node tests reach
  them. DOM and three code is thin and is checked by task 9.1, not by npm test.
- A test that proves a promise starts its title with the tag, such as "[R2.2] ...".
- Tick a task only after npm test is green.

## 1. Refactors with no behavior change

Existing tests pass unchanged after each one.

- [x] 1.1 move the sort comparators and SORTS to src/sort.js
  - Covers: R6.3. Design: Routes
  - First failing test: test/sort.test.js "sortGraves orders as before" and
    "filters.js still exports SORTS and sortGraves"
- [x] 1.2 move the duration text to src/duration.js
  - Covers: R5.6. Design: scene, hover card
  - First failing test: test/duration.test.js "formatDuration of 0, null, 90 minutes
    and 3 days reads as the CLI does"; property: equals the old output for any ms
- [x] 1.3 diffs.js graveDiffs returns one record per file
  - Covers: R3.2, R3.5. Design: Routes
  - First failing test: test/diffs.test.js "graveDiffs returns path, added, removed,
    binary and diff per file"; show output test stays unchanged

## 2. Walking skeleton

At the end of this section graveyard ui lists graves as plain HTML. No three.js yet.

- [x] 2.1 ui-args.js reads --port and --no-open
  - Covers: R1.4, R1.6. Design: Command line
  - First failing test: test/ui-args.test.js "default port is 4747 and open is true"
  - Then: --port 5000, --no-open, port 0, 70000 and "abc" give the usage message
    (property: any integer 1..65535 is accepted)
- [x] 2.2 args.js and cli.js route the ui command
  - Covers: R1.1. Design: Command line
  - First failing test: test/args.test.js "graveyard ui --port 5000 parses to command
    ui"; test/cli.test.js "run ui calls the injected ui starter"
- [x] 2.3 ui-server.js serves one page on 127.0.0.1
  - Covers: R1.1, R2.1. Design: Server security
  - First failing test: test/ui-server.test.js "[R2.1] the server address is
    127.0.0.1 and GET / answers 200 html"
- [x] 2.4 GET /api/graves answers the scan
  - Covers: R3.1, R3.6. Design: Routes
  - First failing test: test/ui-routes.test.js "GET /api/graves equals scan --json
    --all in a throwaway repo, with generatedAt"
- [x] 2.5 index.html and app.js write one list row per grave
  - Covers: R1.3, R5.6. Design: list view and state
  - First failing test: test/ui-static.test.js "GET /app.js answers javascript"
    and test/ui-list.test.js "rowsFor(graves) gives tag, headline, lines and an
    estimate label per grave" (pure row builder in src/ui/list-rows.js)
- [x] 2.6 ui-cli.js starts, prints the URL, stops on Ctrl-C
  - Covers: R1.1, R1.2, R1.4, R1.5, R1.6. Design: Command line
  - First failing test: test/ui-cli.test.js "outside a repo prints not a git
    repository and returns 1"
  - Then: port taken says so and names --port (returns 1); close returns 0; the
    opener is called with the URL, and not called with --no-open; an opener failure
    prints the URL and keeps running (opener is injected, ui-open.js uses execFile
    with an argument array)

## 3. Server security

All guards come before any POST route.

- [x] 3.1 ui-guard.js checks Host
  - Covers: R2.2. Design: Server security
  - First failing test: test/ui-guard.test.js "[R2.2] Host evil.com:4747 is refused"
  - Then: 127.0.0.1:port and localhost:port pass; the wrong port, no Host and a
    trailing dot fail; a server test shows no git ran for a refused request
- [x] 3.2 ui-guard.js checks method, Origin and token
  - Covers: R2.3, R2.4, R2.6. Design: Server security
  - First failing test: test/ui-guard.test.js "[R2.3] POST with no token is 403"
  - Then: wrong token, wrong length token, wrong Origin, DELETE and PUT (405),
    right token and Origin pass; a spy shows timingSafeEqual is used
- [x] 3.3 ui-static.js serves the fixed list and refuses anything else
  - Covers: R2.5. Design: Server security
  - First failing test: test/ui-static.test.js "[R2.5] /vendor/three/../../package.json
    is 404 and no file was read"
  - Then one test per case: %2e%2e, %2E, backslash, null byte, double slash,
    unknown name, a directory name; and "the static list equals the files in
    src/ui"
- [x] 3.4 vendor files come from node_modules, OrbitControls import is rewritten
  - Covers: R2.5, R2.7. Design: Server security
  - First failing test: test/ui-static.test.js "OrbitControls.js has no bare
    import of three after the rewrite"
  - Then: three.module.js and three.core.js answer 200 with javascript
- [x] 3.5 CSP headers, token meta tag, no inline code, no remote address
  - Covers: R2.7, R2.8. Design: Server security
  - First failing test: test/ui-server.test.js "[R2.8] every answer has the
    Content-Security-Policy header with default-src 'self'"
  - Then: index.html and every src/ui file hold no inline script, no style
    attribute, no http:// or https:// text, and only ASCII; GET / carries the token
    in the meta tag, and two runs give two tokens

## 4. Detail and revive routes

- [x] 4.1 GET /api/graves/<id> answers one grave with its files
  - Covers: R3.2, R3.3, R3.7. Design: Routes
  - First failing test: test/ui-detail.test.js "returns files with unified diffs
    for a lost commits grave"
  - Then: 404 for no match, 409 naming the ids for an ambiguous id, 500 with a short
    message and no stack when scan throws, and a bad id text is 404
- [x] 4.2 detail cuts big diffs and marks binary files
  - Covers: R3.4, R3.5. Design: Routes
  - First failing test: test/ui-detail.test.js "a 300 KiB diff is cut near 200 KiB
    with truncated and omittedLines"
  - Then: a binary file gives binary true and diff null; property: the diff text
    in the answer never exceeds the cap
- [x] 4.3 GET routes write nothing
  - Covers: R3.6. Design: Routes
  - First failing test: test/ui-routes.test.js "[R3.6] refs, HEAD, config, index
    and status are the same after every GET route"
- [x] 4.4 POST /api/graves/<id>/revive raises a branch
  - Covers: R4.1, R4.7. Design: Routes
  - First failing test: test/ui-revive.test.js "POST with the token answers branch,
    id, kind, target and next equal to nextCommands"
  - Then: "[R4.8] HEAD, index bytes and git status are the same after the POST";
    the grave JSON carries branchBase
- [x] 4.5 revive errors map to status codes, one revive at a time
  - Covers: R4.6, R3.7. Design: Routes
  - First failing test: test/ui-revive.test.js "a pruned grave answers 409 with the
    revive message and creates nothing"
  - Then: no match 404; a second POST during a slow revive gets 409 "already
    running"; an unknown error gives the short message and no stack

## 5. The look

Pure files under src/ui/, no three, no DOM.

- [x] 5.1 visual.js height and shape
  - Covers: R9.1, R9.2, R9.3. Design: visualFor
  - First failing test: test/ui-visual.test.js "height at 0, 1, 100, 2000 and 10^6
    lines is 0.8, then rising, then 3.2"
  - Then: the five kinds give the five shapes; ward sets shield true
  - Property: more lines never give a shorter stone; the five shapes are distinct
- [x] 5.2 visual.js crack, lean, pulse, tint
  - Covers: R9.4, R9.5. Design: visualFor
  - First failing test: test/ui-visual.test.js "null time left gives crack 0 and
    lean 0; 0 left gives crack 1 and the max lean"
  - Then: pulse agrees with isDying; tint order danger, warn, ward, none
  - Property: less time left never gives less crack or less lean
- [x] 5.3 visual.js raised graves
  - Covers: R9.6, R9.7, R9.8. Design: visualFor
  - First failing test: test/ui-visual.test.js "a raised grave is risen and lit, with
    crack 0, lean 0 and no pulse"
  - Then: same input gives the same output; every number is finite and inside its
    clamp; the look has exactly the fields of the design (no extra effect field)
- [x] 5.4 layout.js puts the sort in the front row
  - Covers: R6.4. Design: layout
  - First failing test: test/ui-layout.test.js "the first 8 graves are in row 0"
  - Then property: positions are distinct, and rows never decrease with the index
- [x] 5.5 palette.js contrast pairs
  - Covers: R10.2. Design: Text and style rules
  - First failing test: test/ui-palette.test.js "every declared text and background
    pair has contrast of at least 4.5"
  - Then: "style.css holds the same hex values as palette.js" (added when style.css
    exists, task 6.4)

## 6. Page logic

- [x] 6.1 state.js tabs, sort and picked
  - Covers: R6.1, R6.2, R6.4, R6.5, R6.6. Design: list view and state
  - First failing test: test/ui-state.test.js "tab ward shows only ward graves and
    counts per tab"
  - Then: view order equals sortGraves for newest, dying and biggest (property);
    changing the tab closes the panel when the picked grave is gone and keeps it
    when it is still shown; the store never touches storage
- [x] 6.2 state.js keyboard moves for the list
  - Covers: R7.1. Design: list view and state
  - First failing test: test/ui-state.test.js "Down from the last row stays on it;
    Home goes to row 0; Escape closes the panel"
- [x] 6.3 diff-view.js parseUnified
  - Covers: R5.5. Design: Panel
  - First failing test: test/ui-diff-view.test.js "a one-hunk diff gives rows with
    old and new line numbers and kinds"
  - Then property: line numbers never decrease; added rows have no old number;
    removed rows have no new number; the headers are marked dim
- [x] 6.4 messages.js empty and error texts, style.css, api.js
  - Covers: R8.1 to R8.6. Design: Empty and error states
  - First failing test: test/ui-messages.test.js "zero graves says no graves found
    and git holds nothing it can raise"
  - Then: empty tab offers all; load failure says Run graveyard ui again; a 403 on
    revive says "this page is from an old run. Reload it."; every text is ASCII;
    the style.css hex test from 5.5

## 7. Scene

Thin three code. Logic stays in the files above.

- [x] 7.1 scene.js starts, or says why it did not
  - Covers: R5.8, R7.4. Design: scene
  - First failing test: test/ui-scene-boot.test.js "sceneFailureText(reason) says the
    3D view is off and that the list has every grave" (pure helper in
    src/ui/scene-text.js); then wire the dynamic import in app.js
- [x] 7.2 stones.js one InstancedMesh per shape from the look
  - Covers: R5.1, R9.1, R9.7. Design: scene
  - First failing test: test/ui-stones.test.js "instanceData(looks) groups by shape
    and gives one matrix and one color per grave" (pure data builder)
  - Then: a source check that scene.js and stones.js read only the look and the id
    from a grave
- [x] 7.3 night.js moon, fog, ground, still under reduced motion
  - Covers: R10.1, R10.3. Design: scene
  - First failing test: test/ui-night.test.js "nightSettings has fog, a moon light and
    a text-safe background from the palette" (pure settings object)
- [x] 7.4 pick.js hover card and click
  - Covers: R5.2, R5.3, R5.6, R7.3. Design: scene
  - First failing test: test/ui-pick.test.js "cardText(grave, now) has headline,
    kind tag, files and lines, and the estimate label; dying graves say dying"
  - Then: "instanceId and shape give back the grave id"
- [x] 7.5 scene reacts to tab and sort, orbit controls work
  - Covers: R5.7, R6.2, R6.4. Design: layout, scene
  - First failing test: test/ui-layout.test.js "a tab change gives only the shown
    graves new places, and a sort change moves every grave"; then wire
    OrbitControls and the glide

## 8. Panel and raise

- [x] 8.1 panel.js Overview
  - Covers: R5.4, R5.6. Design: Panel
  - First failing test: test/ui-panel.test.js "overviewFields(grave) has origin,
    killer, died, files, lines, estimate and the commit lines as graveyard show
    prints them"
  - Then: killer unknown reads "unknown"; a ghost shows the guess line
- [x] 8.2 panel.js Changes tab
  - Covers: R5.5, R3.4, R3.5, R8.4. Design: Panel
  - First failing test: test/ui-panel.test.js "changesView(detail) lists files with
    +A -R, rows from parseUnified, and the cut notice when truncated"
  - Then: binary file says binary file; a failed fetch shows the error and leaves
    the Overview text unchanged; all text goes in with textContent (source check:
    no innerHTML in src/ui)
- [ ] 8.3 revive confirm dialog
  - Covers: R4.2, R4.3, R4.7. Design: Panel
  - First failing test: test/ui-confirm.test.js "confirmText names the grave and the
    branch base; Cancel and Escape send nothing; Raise sends once" (pure state
    machine: idle, asking, sending, done, failed)
  - Then: the Revive button is disabled while sending
- [ ] 8.4 effects.js beam, rise, pulse, fog, idle and reduced motion
  - Covers: R4.4, R7.5, R10.3. Design: effects
  - First failing test: test/ui-effects.test.js "[R10.3] with reduced motion the
    plan for raise has no beam and no rise steps, only the final look"
  - Then: motion on gives beam, rise and the 1.2 s pulse; with motion off no effect
    asks for a frame (fake matchMedia and fake frame function)
- [ ] 8.5 raise sequence and the result block
  - Covers: R4.4, R4.5, R4.6, R8.5. Design: effects, Panel
  - First failing test: test/ui-confirm.test.js "after done the panel result has
    the branch and the commands from the server, in order" and "a 403 gives the
    old run text"
  - Then: the stone is marked raised and the list says raised on <branch>; a
    failure leaves the grave unchanged

## 9. Finish

- [ ] 9.1 browser check with screenshots
  - Covers: R5, R7, R8, R10. Design: Testing plan
  - Run graveyard ui --no-open on a sandbox repo (npm run sandbox) and take one
    screenshot of: list only (scene off), scene, hover card, panel Overview, panel
    Changes, confirm, the beam, result commands, empty repo, a failed load. Run once
    with reduced motion on. Save to docs/ and list them in the journal. This task
    changes no code unless it finds a bug; a bug gets its own failing test first.
- [ ] 9.2 size, ASCII, README and journal
  - Covers: all. Design: Size and the 500 line cap
  - Run scripts/check-size.mjs (no file over 300 lines without a reason, none over
    500), the ASCII grep on every changed file, then add the ui section to README
    (command, default port 4747, --port, --no-open, what the colors mean, the
    estimate label) and a docs/build-journal.md entry. State in the journal which
    hooks ran, read from ~/.kiro/crew/hooks.json run counts.

## Coverage

| Requirement | Tasks |
|---|---|
| R1 server and skeleton | 2.1, 2.2, 2.3, 2.5, 2.6 |
| R2 security | 2.3, 3.1, 3.2, 3.3, 3.4, 3.5 |
| R3 graves and detail | 1.3, 2.4, 4.1, 4.2, 4.3 |
| R4 revive | 4.4, 4.5, 8.3, 8.5 |
| R5 scene and panel | 1.2, 7.1, 7.2, 7.4, 7.5, 8.1, 8.2 |
| R6 tabs and sort | 1.1, 5.4, 6.1, 7.5 |
| R7 keyboard and access | 6.2, 7.1, 7.4, 8.4 |
| R8 empty and error | 6.4, 8.2, 8.5 |
| R9 visualFor | 5.1, 5.2, 5.3, 7.2 |
| R10 night | 5.5, 7.3, 8.4 |
