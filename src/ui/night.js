import { COLORS, SCENE } from './palette.js';

export function nightSettings() {
  return {
    background: COLORS.night,
    fog: { color: COLORS.night, density: 0.035 },
    moon: { color: SCENE.moon, intensity: 1.6, position: [-14, 22, 10] },
    hemi: { sky: '#3a4a78', ground: SCENE.ground, intensity: 0.55 },
    ground: { color: SCENE.ground, size: 120 },
  };
}

// texture offset of the low fog layer at time t (seconds)
export function fogOffset(t, motion) {
  return motion ? [(t * 0.006) % 1, (t * 0.0025) % 1] : [0, 0];
}

// soft white noise, made in code so no image file is needed
function fogTexture(THREE) {
  const n = 128;
  const data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y += 1) {
    for (let x = 0; x < n; x += 1) {
      const v = 0.5 + 0.25 * Math.sin((x / n) * Math.PI * 6 + Math.sin((y / n) * Math.PI * 4) * 2)
        + 0.25 * Math.sin((y / n) * Math.PI * 8 + Math.cos((x / n) * Math.PI * 2) * 3);
      const i = (y * n + x) * 4;
      data.set([150, 165, 200, Math.round(Math.max(0, Math.min(1, v)) ** 2 * 34)], i);
    }
  }
  const tex = new THREE.DataTexture(data, n, n);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.needsUpdate = true;
  return tex;
}

// sky, moon, ground and low fog. returns the fog layer so effects can drift it
export function buildNight(THREE, scene, s = nightSettings()) {
  scene.background = new THREE.Color(s.background);
  scene.fog = new THREE.FogExp2(s.fog.color, s.fog.density);

  const moon = new THREE.DirectionalLight(s.moon.color, s.moon.intensity);
  moon.position.set(...s.moon.position);
  scene.add(moon, new THREE.HemisphereLight(s.hemi.sky, s.hemi.ground, s.hemi.intensity));

  const disc = new THREE.Mesh(new THREE.CircleGeometry(2.2, 48), new THREE.MeshBasicMaterial({ color: s.moon.color, fog: false }));
  disc.position.set(-18, 8, -55);
  disc.lookAt(0, 4, 11);
  scene.add(disc);

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(s.ground.size, s.ground.size),
    new THREE.MeshStandardMaterial({ color: s.ground.color, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  const fog = new THREE.Mesh(new THREE.PlaneGeometry(s.ground.size, s.ground.size),
    new THREE.MeshBasicMaterial({ map: fogTexture(THREE), transparent: true, depthWrite: false }));
  fog.rotation.x = -Math.PI / 2;
  fog.position.y = 0.25;
  scene.add(fog);
  return { fogLayer: fog };
}
