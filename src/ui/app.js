import { rowsFor } from './list-rows.js';
import { createStore } from './state.js';
import { loadGraves } from './api.js';
import { emptyAll, emptyTab, loadFailed } from './messages.js';
import { renderControls } from './controls.js';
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
  const view = store.view();
  const st = store.get();
  if (!view.length && st.graves.length) {
    const e = emptyTab(st.tab);
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = e.action;
    b.addEventListener('click', () => store.setTab('all'));
    li.append(e.text, ' ', b);
    list.append(li);
  }
  rowsFor(view).forEach((r) => addRow(list, r));
}

async function boot() {
  const r = await loadGraves();
  if (!r.ok) {
    $('status').textContent = loadFailed(r.body.error ?? `the server answered ${r.status}`);
    return;
  }
  store.subscribe(renderList);
  renderControls($('controls'), store);
  store.load(r.body);
  $('status').textContent = r.body.graves.length ? `${r.body.graves.length} graves` : emptyAll();
  await bootScene($('scene'), $('scene-note'), store);
}

boot();
