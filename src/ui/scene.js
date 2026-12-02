import * as THREE from '/vendor/three/three.module.js';
import { sceneLabel } from './scene-boot.js';
import { visualFor } from './visual.js';
import { layoutFor } from './layout.js';
import { instanceData, makeStones } from './stones.js';
import { buildNight } from './night.js';

// thin three code: draws what the pure modules return
export function createScene(holder, store) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  holder.append(renderer.domElement);

  const scene = new THREE.Scene();
  const night = buildNight(THREE, scene);
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 200);
  camera.position.set(0, 4.2, 11);
  camera.lookAt(0, 1, 0);
  const uniforms = { uPulse: { value: 0 } };

  let stones = {};
  const rebuild = () => {
    for (const mesh of Object.values(stones)) {
      scene.remove(mesh);
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    const shown = store.view();
    const places = layoutFor(shown);
    const now = store.get().generatedAt;
    stones = makeStones(THREE, instanceData(shown.map((g) => ({ id: g.id, look: visualFor(g, now), place: places.get(g.id) }))), uniforms);
    for (const mesh of Object.values(stones)) scene.add(mesh);
  };

  const draw = () => renderer.render(scene, camera);
  const resize = () => {
    const { clientWidth: w, clientHeight: h } = holder;
    renderer.setSize(w, h, false);
    camera.aspect = w / Math.max(1, h);
    camera.updateProjectionMatrix();
    draw();
  };
  new ResizeObserver(resize).observe(holder);

  const update = () => {
    holder.setAttribute('aria-label', sceneLabel(store.view().length));
    rebuild();
    draw();
  };
  store.subscribe(update);
  update();
  resize();
  return { scene, camera, renderer, draw, uniforms, night, stones: () => stones };
}
