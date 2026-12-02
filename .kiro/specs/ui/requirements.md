# Requirements: ui

graveyard ui serves a local web page that shows graves and raises one on a new
branch. The scanner spec defines graves, ids and kinds. The revive spec defines
revive. This spec adds a read-only HTTP server, one write route (revive) and the
browser page. Deadline scope: the submission is Dec 4, so this spec stays near 40
tasks.

## Out of scope

- side-by-side diff. The Changes tab is unified only.
- the ward delete button and POST /api/wards/:id/delete. Ward delete is not built.
- a 200-grave performance bar. The only rule is one InstancedMesh per stone shape.
- the git shim, ghost names beyond what scan gives, and any hosted demo.

## Glossary

- server: the node http server that graveyard ui starts.
- page: the single html page the server serves at /.
- list view: the plain HTML list of graves. It is the first thing built and it
  stays as the keyboard and fallback view.
- scene: the three.js 3D cemetery.
- token: a random string made once per run, given to the page, required for POST.
- stone: one tombstone in the scene, one per grave.
- panel: the side panel opened by a click or by Enter on a list row.
- tab: one of the filter tabs: all, lost commits, deleted branch, dropped stash,
  ghost file, ward snapshot.
- look: the record visualFor returns for one stone: shape, height, crack, lean,
  pulse, risen, lit and shield.
- unified diff: old and new lines in one column, with +/- marks and line numbers.

## Requirement 1: server and walking skeleton

User story: as a developer, I want graveyard ui to open a page that lists my graves,
so that I can see them before any 3D loads.

1. WHEN the user runs graveyard ui inside a repo THE SYSTEM SHALL start the server,
   print the URL, and keep running until Ctrl-C.
2. WHEN the user runs graveyard ui outside a repo THE SYSTEM SHALL print "not a git
   repository: <path>. Run graveyard from inside a repo." and exit 1.
3. WHEN the page loads THE SYSTEM SHALL fetch /api/graves and render every grave as
   a row in the list view, with no three.js loaded.
4. WHEN --port is not given THE SYSTEM SHALL use port 4747, so the URL is the same
   on every run. WHEN --port is given THE SYSTEM SHALL use that port instead. WHEN
   the port is taken THE SYSTEM SHALL say so, name --port, and exit 1.
5. WHEN the user presses Ctrl-C THE SYSTEM SHALL close the server and exit 0.
6. WHEN the server is ready THE SYSTEM SHALL open the URL in the default browser.
   WHEN --no-open is given THE SYSTEM SHALL NOT open a browser. WHEN the browser
   cannot be opened THE SYSTEM SHALL print the URL and keep running. Tests SHALL
   always pass --no-open.

## Requirement 2: server security

User story: as a developer, I want the server to be reachable only by me, so that
no website or other machine can read my graves or raise one.

1. THE SYSTEM SHALL bind to 127.0.0.1 only, with the address passed explicitly.
2. WHEN a request has a Host header that is not 127.0.0.1:<port> or
   localhost:<port> THE SYSTEM SHALL answer 403 and SHALL NOT run any git command.
3. WHEN a POST request has no token, or a wrong token, THE SYSTEM SHALL answer 403
   and SHALL NOT run revive. The token SHALL be compared in constant time.
4. WHEN a POST request has an Origin header that is not the server's own origin THE
   SYSTEM SHALL answer 403.
5. WHEN a request path asks for a file under /vendor/three/ THE SYSTEM SHALL serve
   only files on a fixed allowlist. WHEN the path has "..", an encoded dot, a
   backslash, a null byte or any name not on the list THE SYSTEM SHALL answer 404
   and SHALL NOT read the disk for it.
6. WHEN a method other than GET or POST is used, or a POST goes to any route but
   the revive route, THE SYSTEM SHALL answer 405 or 404.
7. THE SYSTEM SHALL load three from node_modules through the server. THE SYSTEM
   SHALL NOT use a CDN, a remote font or any network address, and SHALL send no
   request off the machine.
8. THE SYSTEM SHALL send Content-Security-Policy with default-src 'self', and
   SHALL NOT use inline scripts.

## Requirement 3: graves and detail routes

User story: as the page, I want graves and the changes of one grave as JSON, so that
the page can draw them.

1. WHEN GET /api/graves is called THE SYSTEM SHALL answer the same graves as
   graveyard scan --json --all, including raised graves marked raised.
2. WHEN GET /api/graves/<id> is called THE SYSTEM SHALL answer the grave with its
   file list and the unified diff of each file, as graveyard show would read it.
3. WHEN the id matches no grave THE SYSTEM SHALL answer 404 with JSON that says what
   happened. WHEN the id is ambiguous THE SYSTEM SHALL answer 409 and name the
   matching ids.
4. WHEN a diff is larger than 200 KiB THE SYSTEM SHALL cut it, mark it truncated,
   and say how many lines were left out.
5. WHEN a file is binary THE SYSTEM SHALL say "binary file" and send no diff text.
6. THE SYSTEM SHALL answer GET routes without writing anything to the repo, not
   even refs or config. A test SHALL compare the repo before and after.
7. WHEN an unexpected error happens in a route THE SYSTEM SHALL answer 500 with a
   short JSON message and SHALL NOT print a stack trace to the page.

## Requirement 4: revive from the page

User story: as a developer, I want to raise a grave with one click and a clear
confirm, so that I do not raise the wrong one by accident.

1. WHEN POST /api/graves/<id>/revive is called with a valid token THE SYSTEM SHALL
   run the same revive as graveyard revive and answer the new branch name and the
   kind.
2. WHEN the user clicks Revive in the panel THE SYSTEM SHALL show an in-page confirm
   that names the grave and the branch that will be made, and SHALL NOT use
   window.confirm.
3. WHEN the user confirms THE SYSTEM SHALL send the POST. WHEN the user cancels or
   presses Escape THE SYSTEM SHALL send nothing.
4. WHEN revive succeeds THE SYSTEM SHALL play a beam of light over the stone and
   the grave rising, then show "raised on <branch>" in the panel and the list, and
   mark the grave raised.
5. WHEN the rise ends THE SYSTEM SHALL show in the panel the new branch and the same
   next commands graveyard revive prints (git switch, git diff, git cherry-pick),
   each in a box that copies on click or Enter. The server SHALL send the commands
   in the revive answer and the page SHALL NOT build them itself.
6. WHEN revive fails THE SYSTEM SHALL keep the grave unchanged and show the revive
   message from the server in the panel.
7. WHILE a revive is running THE SYSTEM SHALL disable the Revive button so one click
   cannot send two requests.
8. THE SYSTEM SHALL keep every promise of the revive spec. A test SHALL show that
   HEAD, the index bytes and git status are the same after a revive from the page.

## Requirement 5: scene, hover card and side panel

User story: as a developer, I want a 3D cemetery where each stone is a grave, so
that I can see what is lost and what is about to be pruned.

1. THE SYSTEM SHALL draw one stone per grave from the look that visualFor returns
   (requirement 9), and SHALL group stones of one shape in one InstancedMesh per
   shape.
2. WHEN the pointer is over a stone THE SYSTEM SHALL show a hover card with the
   headline, the kind, the file and line counts, and the estimate until prune.
3. WHEN the user clicks a stone THE SYSTEM SHALL open the panel for that grave.
4. THE SYSTEM SHALL show the Overview tab first: headline, kind, branch if known,
   when it died, files, lines added and removed, and the estimate until prune.
   It SHALL also show the origin, the killer (the command that made the grave, or
   "unknown") and the list of commits, as graveyard show does.
5. WHEN the user opens the Changes tab THE SYSTEM SHALL fetch the detail route and
   show the unified diff per file, with line numbers.
6. THE SYSTEM SHALL label every time-until-prune value as an estimate, in the hover
   card, the panel and the list view.
7. THE SYSTEM SHALL support orbit, pan and zoom with the mouse.
8. WHEN WebGL is not available or three fails to load THE SYSTEM SHALL keep the list
   view working and show one line that says the 3D view is off and why.

## Requirement 6: tabs and sort

User story: as a developer, I want to filter and sort graves, so that I can find the
one I lost.

1. THE SYSTEM SHALL show a tab per kind, plus all, each with its count.
2. WHEN the user picks a tab THE SYSTEM SHALL show only graves of that kind in the
   scene and the list view.
3. THE SYSTEM SHALL offer sort by newest, dying and biggest, with the same order as
   graveyard scan --sort.
4. THE SYSTEM SHALL use the sort to place the stones: the first graves in the sorted
   order stand in the front row, nearest the camera, and the rest stand in rows
   behind. WHEN the sort changes THE SYSTEM SHALL move the stones to the new
   places, and WHEN reduced motion is on THE SYSTEM SHALL move them at once.
5. WHEN the sort or the tab changes THE SYSTEM SHALL keep the open panel if its
   grave is still shown, and close it if not.
6. THE SYSTEM SHALL keep the choice of tab and sort in the page only. It SHALL NOT
   write them to the repo.

## Requirement 7: keyboard list view and accessibility

User story: as a developer who does not use a mouse, I want to do everything from
the keyboard, so that the cemetery is not the only way in.

1. THE SYSTEM SHALL let the user move through the list rows with Tab and the arrow
   keys, open the panel with Enter, and close it with Escape.
2. THE SYSTEM SHALL make tabs, sort, Revive, the confirm and Cancel reachable by
   keyboard, with a visible focus ring.
3. WHEN a grave is picked in the list view THE SYSTEM SHALL highlight its stone in
   the scene, and the other way round.
4. THE SYSTEM SHALL give the scene an aria-label and SHALL leave the list view as
   the accessible copy of the same data.
5. WHEN the user prefers reduced motion THE SYSTEM SHALL skip the beam, the rising
   grave animation, the camera glide and the stone moves on a sort change, and show
   the result at once. Requirement 10.3 lists the rest.
6. THE SYSTEM SHALL draw with three.js shapes and SHALL use only ASCII glyphs in text.

## Requirement 8: empty and error states

User story: as a developer, I want a clear page when there is nothing to show or
something broke, so that I know what to do next.

1. WHEN there are no graves THE SYSTEM SHALL show "no graves found" and say that git
   holds nothing it can raise, and SHALL still draw an empty cemetery.
2. WHEN a tab has no graves THE SYSTEM SHALL say so and offer the all tab.
3. WHEN /api/graves fails or the server stops THE SYSTEM SHALL show what happened
   and "Run graveyard ui again", and SHALL NOT show a blank page.
4. WHEN the detail route fails THE SYSTEM SHALL show the error inside the Changes
   tab and keep the Overview tab usable.
5. WHEN the page was opened with a token that no longer matches the server THE
   SYSTEM SHALL say "this page is from an old run. Reload it." on a failed revive.
6. THE SYSTEM SHALL NOT change the scan result, the graves or the repo when any of
   these errors happens.

## Requirement 9: every effect encodes data

User story: as a viewer, I want each look on a stone to mean something, so that I
can read the cemetery without opening a panel.

1. THE SYSTEM SHALL have a pure function visualFor(grave, now) in its own module,
   with no three.js, no DOM and no clock read. It SHALL return the look of the
   stone, and the scene SHALL draw only what it returns.
2. THE SYSTEM SHALL give each of the five kinds its own shape: lost commits,
   deleted branch, dropped stash, ghost file and ward snapshot. WHEN the kind is
   ward snapshot THE SYSTEM SHALL also set the shield flag, so the stone looks
   protected, with a shield shape or a steady glow.
3. THE SYSTEM SHALL make the height grow with the lines added and removed, on a log
   scale, clamped between a minimum and a maximum height.
4. THE SYSTEM SHALL make crack level and lean grow as the time left runs out, from
   none to a clamped maximum. WHEN the time left is "never" or unknown THE SYSTEM
   SHALL give crack 0 and lean 0.
5. WHEN a grave is dying (the same test as graveyard scan --dying) THE SYSTEM SHALL
   set pulse and the stone SHALL pulse red.
6. WHEN a grave is raised THE SYSTEM SHALL set risen and lit, and the stone SHALL
   stand straight, with no crack, and glow. A raised grave SHALL NOT pulse.
7. THE SYSTEM SHALL NOT use a visual effect that has no field in the look.
8. Property tests with fast-check SHALL show that: less time left never gives less
   lean or less crack; more lines never give a shorter stone; the five kinds map to
   five distinct shapes; visualFor is the same for the same input; every number it
   returns is finite and inside its clamp.

## Requirement 10: night scene

User story: as a viewer, I want a night cemetery that still reads well, so that the
look helps me and does not hide the text.

1. THE SYSTEM SHALL draw the scene at night, with moonlight and fog.
2. THE SYSTEM SHALL keep all text (hover card, panel, tabs, list) in HTML over the
   scene, with a solid or near solid backing, and a contrast ratio of at least 4.5
   to 1 against it.
3. WHEN the user prefers reduced motion THE SYSTEM SHALL turn off the beam, the
   pulse, the fog movement and the idle motion of the stones. The fog and the
   moonlight SHALL stay, still. State (crack, lean, red tint, lit) SHALL still show.
4. THE SYSTEM SHALL NOT use color alone for a state. A dying stone SHALL also have
   the dying label in the hover card and the list.

## Requirement 11: scene framing and page layout

User story: as a viewer, I want the stones to fill the view and the page parts not
to cover each other, so that I can read the cemetery while I use the list and panel.

1. WHEN the graves load or the tab changes THE SYSTEM SHALL place the camera so the
   shown stones fill most of the width of the scene, with every stone in view.
2. THE SYSTEM SHALL draw the moon round from any orbit angle, with a soft halo.
3. THE SYSTEM SHALL draw the beam with soft side edges that fade to nothing before
   the top of the view.
4. WHILE the panel is open on a wide screen THE SYSTEM SHALL keep the list and the
   scene beside the panel, not under it.
5. WHEN the user moves through the list with the keyboard THE SYSTEM SHALL keep the
   scene on screen.

## Requirement 12: epitaphs

User story: as a viewer, I want each stone to carry words from the work it holds, so
that I can tell stones apart without hovering.

1. THE SYSTEM SHALL write an epitaph on each stone: the newest commit subject for
   lost commits and deleted branches, the headline for the other kinds.
2. THE SYSTEM SHALL wrap the epitaph to at most 3 lines of 18 characters and end a
   cut line with "...".
3. THE SYSTEM SHALL use ASCII only in an epitaph, and SHALL draw every epitaph with
   one texture and one InstancedMesh.

## Requirement 13: lantern

User story: as a keyboard or mouse user, I want a warm light at the stone I am on,
so that I can see where I am in the cemetery.

1. WHEN a list row has focus or the pointer is over a stone THE SYSTEM SHALL move a
   lantern with a warm light beside that stone. WHEN neither holds THE SYSTEM SHALL
   keep it at the picked stone, or hide it when nothing is picked.
2. WHEN motion is on THE SYSTEM SHALL glide the lantern; WHEN reduced motion is on
   THE SYSTEM SHALL move it at once.
