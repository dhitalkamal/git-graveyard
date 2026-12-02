import { rowsFor } from './list-rows.js';
import { createStore } from './state.js';
import { loadGraves } from './api.js';
import { emptyAll, loadFailed } from './messages.js';
import { bootScene } from './scene-boot.js';

const $ = (id) => document.getElementById(id);
const store = createStore();

function addRow(list, r) {
  const li = document.createElement('li');
  const lines = [`${r.tag} ${r.headline}`, r.size, `killer: ${r.killer}`, r.died, r.left];
  lines.forEach((text, i) => {
    const el = document.createElement(i === 0 ? 'strong' : 'div');
    el.textContent = text;
    li.append(el);
  });
  li.dataset.id = r.id;
  list.append(li);
}

function renderList() {
  const list = $('graves');
  list.replaceChildren();
  rowsFor(store.view()).forEach((r) => addRow(list, r));
}

async function boot() {
  const r = await loadGraves();
  if (!r.ok) {
    $('status').textContent = loadFailed(r.body.error ?? `the server answered ${r.status}`);
    return;
  }
  store.subscribe(renderList);
  store.load(r.body);
  $('status').textContent = r.body.graves.length ? `${r.body.graves.length} graves` : emptyAll();
  await bootScene($('scene'), $('scene-note'), store);
}

boot();
