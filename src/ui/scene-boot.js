import { sceneOff } from './messages.js';

// the reason the 3D view cannot run, or null when it can
export function sceneFailure({ webgl, error }) {
  if (!webgl) return sceneOff('WebGL is not available in this browser');
  if (error) return sceneOff('the 3D code did not load');
  return null;
}

export function sceneLabel(n) {
  const count = n === 0 ? 'no graves' : `${n} grave${n === 1 ? '' : 's'}`;
  return `3D cemetery, ${count}. The list below has the same graves.`;
}

function hasWebgl() {
  try {
    return Boolean(document.createElement('canvas').getContext('webgl2'));
  } catch {
    return false;
  }
}

// starts the scene, or writes one line saying why not; the list works either way
export async function bootScene(holder, note, store, focus) {
  const webgl = hasWebgl();
  let scene = null;
  let error = null;
  if (webgl) {
    try {
      scene = (await import('./scene.js')).createScene(holder, store, focus);
    } catch (e) {
      error = e;
    }
  }
  const why = sceneFailure({ webgl, error });
  if (why) {
    holder.hidden = true;
    note.textContent = why;
  }
  return scene;
}
