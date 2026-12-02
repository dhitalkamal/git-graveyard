import * as THREE from '/vendor/three/three.module.js';
import { sceneLabel } from './scene-boot.js';

// thin three code: draws what the pure modules return
export function createScene(holder, store) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  holder.append(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#0b1020');
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 200);
  camera.position.set(0, 7, 18);
  camera.lookAt(0, 1, 0);

  const draw = () => renderer.render(scene, camera);
  const resize = () => {
    const { clientWidth: w, clientHeight: h } = holder;
    renderer.setSize(w, h, false);
    camera.aspect = w / Math.max(1, h);
    camera.updateProjectionMatrix();
    draw();
  };
  new ResizeObserver(resize).observe(holder);

  const label = () => holder.setAttribute('aria-label', sceneLabel(store.view().length));
  store.subscribe(label);
  label();
  resize();
  return { scene, camera, renderer, draw };
}
