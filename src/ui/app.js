import { rowsFor } from './list-rows.js';

const status = document.getElementById('status');
const list = document.getElementById('graves');

function addRow(r) {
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

async function boot() {
  const res = await fetch('/api/graves');
  if (!res.ok) throw new Error(`the server answered ${res.status}`);
  const { graves } = await res.json();
  status.textContent = graves.length ? `${graves.length} graves` : 'no graves found';
  rowsFor(graves).forEach(addRow);
}

boot().catch((e) => {
  status.textContent = `could not load graves: ${e.message}. Run graveyard ui again.`;
});
