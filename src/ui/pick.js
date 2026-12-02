import { rowsFor } from './list-rows.js';
import { kindName } from './messages.js';
import { isDying } from '../sort.js';

// the hover card lines for one grave
export function cardText(grave) {
  const [r] = rowsFor([grave]);
  return [r.headline, `${r.tag} ${kindName(grave.kind)}`, r.size, r.left, ...(isDying(grave) ? ['dying'] : [])];
}

// a raycast hit -> the grave id of that stone, or null
export function idAt(meshes, hit) {
  if (!hit || !Object.values(meshes).includes(hit.object)) return null;
  return hit.object.userData.ids[hit.instanceId] ?? null;
}

// card corner near the pointer, kept inside the window
export function cardPlace(pointer, card, win) {
  const gap = 16;
  const left = pointer.x + gap + card.w > win.w ? win.w - card.w - gap - 10 : pointer.x + gap;
  const top = pointer.y + gap + card.h > win.h ? win.h - card.h - gap - 10 : pointer.y + gap;
  return { left: Math.max(0, left), top: Math.max(0, top) };
}

// pointer hover shows the card, a click picks the stone
export function attachPicking(THREE, { canvas, camera, meshes, store, card, onHover }) {
  const ray = new THREE.Raycaster();
  const at = (ev) => {
    const box = canvas.getBoundingClientRect();
    const p = new THREE.Vector2(((ev.clientX - box.left) / box.width) * 2 - 1, -((ev.clientY - box.top) / box.height) * 2 + 1);
    ray.setFromCamera(p, camera);
    return idAt(meshes(), ray.intersectObjects(Object.values(meshes()), false)[0]);
  };
  let down = null;
  canvas.addEventListener('pointermove', (ev) => {
    const id = at(ev);
    const shown = id && store.get().graves.find((x) => x.id === id);
    canvas.style.cursor = shown ? 'pointer' : 'grab';
    onHover(id);
    if (!shown) {
      card.hidden = true;
      return;
    }
    card.replaceChildren(...cardText(shown).map((t, i) => {
      const el = document.createElement('div');
      el.textContent = t;
      if (i === 0) el.className = 'strong';
      if (t === 'dying') el.className = 'dying';
      return el;
    }));
    card.hidden = false;
    const place = cardPlace({ x: ev.clientX, y: ev.clientY }, { w: card.offsetWidth, h: card.offsetHeight },
      { w: window.innerWidth, h: window.innerHeight });
    card.style.left = `${place.left}px`;
    card.style.top = `${place.top}px`;
  });
  canvas.addEventListener('pointerleave', () => {
    card.hidden = true;
    onHover(null);
  });
  // a drag that orbits the camera is not a click
  canvas.addEventListener('pointerdown', (ev) => { down = [ev.clientX, ev.clientY]; });
  canvas.addEventListener('pointerup', (ev) => {
    if (!down || Math.hypot(ev.clientX - down[0], ev.clientY - down[1]) > 5) return;
    const id = at(ev);
    if (id) store.pick(id);
  });
}
