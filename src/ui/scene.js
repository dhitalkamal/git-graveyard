import * as THREE from '/vendor/three/three.module.js';
import { OrbitControls } from '/vendor/three/OrbitControls.js';
import { sceneLabel } from './scene-boot.js';
import { visualFor } from './visual.js';
import { layoutFor, gliding, glideAt } from './layout.js';
import { instanceData, makeStones, placeStones, RISE } from './stones.js';
import { buildNight, fogOffset, placeMoon } from './night.js';
import { beamTexture } from './glow.js';
import { createLoop, pulseValue, raisePlan } from './effects.js';
import { SCENE } from './palette.js';
import { attachPicking } from './pick.js';
import { motionOn, onMotionChange } from './motion.js';
import { cameraFor } from './framing.js';
import { epitaphFor, makeEpitaphs } from './epitaph.js';
import { lanternAt, lanternFor, makeLantern } from './lantern.js';

const GLIDE_MS = 400;

// thin three code: draws what the pure modules return
export function createScene(holder, store, focus) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  holder.append(renderer.domElement);

  const scene = new THREE.Scene();
  const night = buildNight(THREE, scene);
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 200);
  camera.position.set(0, 4.2, 11);
  const orbit = new OrbitControls(camera, renderer.domElement);
  orbit.target.set(0, 1, 0);
  orbit.maxPolarAngle = Math.PI * 0.47;
  orbit.minDistance = 4;
  orbit.maxDistance = 40;
  orbit.enableDamping = false;
  orbit.update();
  const uniforms = { uPulse: { value: 0 } };

  let stones = {};
  let epitaphs = null;
  let data = null;
  let places = new Map();
  let key = '';
  let glide = null;
  let lastPicked = null;
  const ring = (color, opacity) => {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.78, 40), new THREE.MeshBasicMaterial({ color, transparent: true, opacity }));
    m.rotation.x = -Math.PI / 2;
    m.visible = false;
    scene.add(m);
    return m;
  };
  const pickRing = ring('#ffd166', 0.95);
  const hoverRing = ring('#e6ebf5', 0.45);
  const placeRing = (m, id) => {
    const p = id && places.get(id);
    m.visible = Boolean(p);
    if (p) m.position.set(p.x, 0.3, p.z);
  };

  const draw = () => renderer.render(scene, camera);

  // slide the orbit target to the picked stone; the camera keeps its angle
  let pan = null;
  const focusOn = (id) => {
    const p = id && places.get(id);
    if (!p) return;
    const to = new THREE.Vector3(p.x, 1, p.z);
    if (!motionOn()) {
      camera.position.add(to.clone().sub(orbit.target));
      orbit.target.copy(to);
      orbit.update();
      return;
    }
    pan = { from: orbit.target.clone(), to, start: performance.now() };
    requestAnimationFrame(function step(now) {
      if (!pan) return;
      const t = Math.min(1, (now - pan.start) / GLIDE_MS);
      const k = 1 - (1 - t) ** 3;
      const next = pan.from.clone().lerp(pan.to, k);
      camera.position.add(next.clone().sub(orbit.target));
      orbit.target.copy(next);
      orbit.update();
      if (t < 1) requestAnimationFrame(step);
      else pan = null;
    });
  };

  // stones at the places of this moment of the glide
  const placeAt = (t) => {
    const at = new Map(glide.moves.map((m) => [m.id, glideAt(m, t)]));
    for (const list of Object.values(data)) for (const s of list) Object.assign(s, at.get(s.id) ?? {});
    placeStones(THREE, stones, data);
    epitaphs?.place(data);
  };
  const tick = (now) => {
    if (!glide) return;
    const t = (now - glide.start) / GLIDE_MS;
    placeAt(t);
    if (t >= 1) glide = null;
    draw();
    if (glide) requestAnimationFrame(tick);
  };

  // the camera fits the shown stones whenever the set of stones or the size changes
  let framedFor = null;
  const frame = (which) => {
    if (which === framedFor) return;
    framedFor = which;
    const list = Object.values(data).flat();
    const cam = cameraFor(list.map((x) => ({ x: x.x, z: x.z })), list.map((x) => x.scaleY + x.y), camera.aspect);
    orbit.target.set(...cam.target);
    camera.position.set(...cam.position);
    orbit.update();
    camera.updateMatrixWorld();
    placeMoon(THREE, night.moon, camera);
  };

  const rebuild = () => {
    for (const mesh of Object.values(stones)) {
      scene.remove(mesh);
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    const shown = store.view();
    const before = places;
    places = layoutFor(shown);
    const now = store.get().generatedAt;
    data = instanceData(shown.map((g) => ({ id: g.id, look: visualFor(g, now), place: places.get(g.id) })));
    stones = makeStones(THREE, data, uniforms);
    for (const mesh of Object.values(stones)) scene.add(mesh);
    if (epitaphs) {
      scene.remove(...epitaphs.meshes);
      epitaphs.dispose();
    }
    epitaphs = makeEpitaphs(THREE, shown.map((g) => ({ id: g.id, lines: epitaphFor(g) })));
    epitaphs.place(data);
    scene.add(...epitaphs.meshes);
    frame(shown.map((g) => g.id).join(' '));
    const moves = gliding(before, places);
    glide = moves.length && motionOn() ? { moves, start: performance.now() } : null;
    if (glide) {
      placeAt(0);
      requestAnimationFrame(tick);
    }
  };

  const resize = () => {
    const { clientWidth: w, clientHeight: h } = holder;
    renderer.setSize(w, h, false);
    camera.aspect = w / Math.max(1, h);
    framedFor = null;
    if (data) frame(store.view().map((g) => g.id).join(' '));
    if (store.get().picked) focusOn(store.get().picked);
    camera.updateProjectionMatrix();
    draw();
  };
  new ResizeObserver(resize).observe(holder);
  orbit.addEventListener('change', draw);

  // rebuild only when what is drawn changes, not on every pick
  const update = (st) => {
    const view = store.view();
    const next = JSON.stringify([st.generatedAt, view.map((g) => [g.id, visualFor(g, st.generatedAt)])]);
    if (next !== key) {
      key = next;
      holder.setAttribute('aria-label', sceneLabel(view.length));
      rebuild();
    }
    if (st.picked !== lastPicked) {
      lastPicked = st.picked;
      focusOn(st.picked);
    }
    placeRing(pickRing, st.picked);
    moveLantern();
    draw();
  };
  store.subscribe(update);
  attachPicking(THREE, {
    canvas: renderer.domElement,
    camera,
    meshes: () => stones,
    store,
    card: document.getElementById('hover'),
    onHover: (id) => {
      placeRing(hoverRing, id === store.get().picked ? null : id);
      focus?.set(id);
      draw();
    },
  });
  // the beam of light over a stone that is being raised
  // two planes that turn to the camera; the alpha map softens the sides and fades the top
  const beamMap = beamTexture(THREE);
  const beamPart = (w) => {
    const g = new THREE.PlaneGeometry(w, 12);
    g.translate(0, 6, 0);
    return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: SCENE.beam, transparent: true, opacity: 0,
      alphaMap: beamMap, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  };
  const beam = new THREE.Group();
  const beamParts = [[beamPart(3.2), 0.5], [beamPart(1.2), 0.8]];
  for (const [m] of beamParts) beam.add(m);
  beam.visible = false;
  scene.add(beam);

  const stoneOf = (id) => Object.values(data ?? {}).flat().find((x) => x.id === id);
  const loop = createLoop({
    frame: (fn) => requestAnimationFrame(fn),
    motionOn,
    onTick: (t, raises) => {
      const motion = motionOn();
      uniforms.uPulse.value = pulseValue(t, motion);
      night.fogLayer.material.map.offset.set(...fogOffset(t / 1000, motion));
      for (const [id, r] of raises) {
        r.start ??= t;
        const now = r.plan.at(t - r.start);
        const st = stoneOf(id);
        if (st) {
          st.base ??= { y: st.y, tilt: st.tilt };
          st.y = st.base.y + RISE * now.rise;
          st.tilt = st.base.tilt * (1 - now.rise);
          placeStones(THREE, stones, data);
          epitaphs?.place(data);
          beam.visible = now.beam > 0;
          for (const [m, peak] of beamParts) m.material.opacity = peak * now.beam;
          beam.position.set(st.x, 0, st.z);
          beam.rotation.y = Math.atan2(camera.position.x - st.x, camera.position.z - st.z);
        }
        if (now.done) {
          r.done = true;
          beam.visible = false;
          r.onDone();
        }
      }
      draw();
    },
  });
  onMotionChange(() => loop.start());

  // the lantern walks to the focused or picked stone; it jumps with reduced motion
  const lantern = makeLantern(THREE);
  scene.add(lantern);
  let walk = null;
  const moveLantern = () => {
    const id = lanternFor(focus?.get() ?? null, store.get().picked);
    const s = id && Object.values(data ?? {}).flat().find((x) => x.id === id);
    if (!s) {
      lantern.visible = false;
      walk = null;
      draw();
      return;
    }
    const to = new THREE.Vector3(...lanternAt({ x: s.x, z: s.z }, s.scaleY + s.y));
    if (!lantern.visible || !motionOn()) {
      lantern.visible = true;
      lantern.position.copy(to);
      walk = null;
      draw();
      return;
    }
    const first = !walk;
    walk = { from: lantern.position.clone(), to, start: performance.now() };
    if (!first) return;
    requestAnimationFrame(function step(now) {
      if (!walk) return;
      const t = Math.min(1, (now - walk.start) / 300);
      lantern.position.lerpVectors(walk.from, walk.to, 1 - (1 - t) ** 3);
      draw();
      if (t < 1) requestAnimationFrame(step);
      else walk = null;
    });
  };
  focus?.subscribe(moveLantern);

  update(store.get());
  resize();
  loop.start();
  return {
    raise: (id) => new Promise((done) => loop.run(id, raisePlan(motionOn()), done)), scene, camera, renderer, draw, uniforms, night, stones: () => stones, data: () => data, places: () => places };
}
