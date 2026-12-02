// the warm lantern that stands at the stone the user is on. the first three are pure

export function lanternAt(place, height) {
  return [place.x + 0.8, Math.min(0.75, height * 0.7), place.z + 0.35];
}

// a focused row or hovered stone wins; else the picked stone; else no lantern
export const lanternFor = (focused, picked) => focused ?? picked ?? null;

// focus is kept out of the page store so moving it does not redraw the list
export function createFocus() {
  let id = null;
  const subs = new Set();
  return {
    get: () => id,
    set(next) {
      if (next === id) return;
      id = next;
      subs.forEach((fn) => fn(id));
    },
    subscribe: (fn) => subs.add(fn),
  };
}

export function makeLantern(THREE) {
  const group = new THREE.Group();
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 1, 8), new THREE.MeshStandardMaterial({ color: '#1d2029' }));
  post.position.y = -0.5;
  const cage = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.2, 0.16),
    new THREE.MeshStandardMaterial({ color: '#ffcf8a', emissive: '#ffb45a', emissiveIntensity: 1.6 }));
  const light = new THREE.PointLight('#ffb45a', 6, 5, 1.6);
  group.add(post, cage, light);
  group.visible = false;
  return group;
}
