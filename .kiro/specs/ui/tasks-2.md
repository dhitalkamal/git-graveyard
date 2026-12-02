# Tasks: ui, part 2 (scene polish)

Six changes after the first build, from the problems the 9.1 screenshots showed and
the two additions the user asked for. Deadline: about 2 hours. Same loop as
tasks.md: one commit per task, test first for pure logic, screenshots for three and
DOM code. Branch feat/scene-polish from develop; merge once, after the user says ok.
The first build's screenshots are in docs/screenshots/before/; the after set goes in
docs/screenshots/.

Requirements are in requirements.md, R11 to R13.

- [x] P1 frame the camera so the stones fill the view
  - Covers: R11.1. Pure: src/ui/framing.js cameraFor(places, heights, aspect)
  - First failing test: test/ui-framing.test.js "one row of 7 stones fills most of
    the width; the target is the middle of the stones"
  - Then property: every stone is inside the view for any row count and aspect
- [x] P2 a round moon with a soft halo
  - Covers: R11.2. Pure: src/ui/glow.js radialAlpha(n) for the halo texture
  - First failing test: test/ui-glow.test.js "radialAlpha is 1 at the centre, 0 at
    the edge, and never rises outward"
  - Then: the moon is a camera-facing sprite, round from any orbit angle (screenshot)
- [x] P3 a soft beam that fades out before the top of the view
  - Covers: R11.3. Pure: beamAlpha(u, v) in src/ui/glow.js
  - First failing test: test/ui-glow.test.js "beamAlpha is 0 at the side edges and
    at the top, and highest near the middle and the bottom"
- [x] P4 the panel leaves the list and the scene in view; keyboard moves keep the
      scene on screen
  - Covers: R11.4, R11.5. CSS and DOM only; checked by screenshot
- [x] P5 epitaphs from the commit subject
  - Covers: R12. Pure: src/ui/epitaph.js epitaphFor(grave)
  - First failing test: test/ui-epitaph.test.js "a lost commit shows its newest
    commit subject, wrapped to at most 3 lines of 18 characters"
  - Then property: always ASCII, at most 3 lines, each at most 18 characters, never
    empty; one InstancedMesh draws every epitaph from one texture atlas
- [x] P6 a warm lantern that follows focus
  - Covers: R13. Pure: lanternAt(place, height) in src/ui/lantern.js, and focus in
    state.js
  - First failing test: test/ui-lantern.test.js "the lantern stands beside the
    stone, at its front, below its top"
  - Then: state.js keeps focused (list focus or hover) apart from picked; the
    lantern glides with motion on and jumps with reduced motion (screenshot)
- [x] P7 refit to the visible width; tabs stay on one line
  - Covers: R11.1, R11.4. Pure: PLAQUE in src/ui/framing.js, shared with epitaph.js
  - First failing test: test/ui-framing.test.js "every stone and every plaque corner
    is inside the view with a margin"
  - Then: the camera refits when the panel opens or closes or the window resizes,
    and no longer pans to the picked stone (the pan pushed edge stones out); the
    tab row scrolls sideways instead of wrapping (screenshots ui-01, ui-02, ui-06)
