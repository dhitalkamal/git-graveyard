import { createStore } from './state.js';
import { loadGraves } from './api.js';
import { emptyAll, loadFailed } from './messages.js';
import { renderControls } from './controls.js';
import { renderList } from './list.js';
import { renderPanel } from './panel-view.js';
import { changesTab } from './changes-view.js';
import { raiseControls } from './raise-view.js';
import { renderResult } from './result-view.js';
import { bootScene } from './scene-boot.js';
import { createFocus } from './lantern.js';

const $ = (id) => document.getElementById(id);
const store = createStore();
const focus = createFocus();

async function boot() {
  const r = await loadGraves();
  if (!r.ok) {
    $('status').textContent = loadFailed(r.body.error ?? `the server answered ${r.status}`);
    $('scene').hidden = true;
    $('controls').hidden = true;
    return;
  }
  store.load(r.body);
  $('status').textContent = r.body.graves.length ? `${r.body.graves.length} graves` : emptyAll();
  renderControls($('controls'), store);
  const list = renderList($('graves'), store, focus);
  let scene = null;
  const raise = raiseControls(store, {
    dialog: $('confirm'),
    renderResult,
    onRaised: async (g, answer) => {
      if (scene) await scene.raise(g.id);
      store.markRaised(g.id, answer.branch);
    },
  });
  renderPanel($('panel'), store, { onClose: () => list.focusPicked(), tabs: { changes: changesTab(), actions: raise.actions } });
  scene = await bootScene($('scene'), $('scene-note'), store, focus);
}

boot();
