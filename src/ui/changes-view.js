import { changesView, chunk } from './panel.js';
import { loadDetail } from './api.js';
import { detailFailed } from './messages.js';

const el = (tag, text, cls) => {
  const e = document.createElement(tag);
  if (text !== undefined && text !== null) e.textContent = text;
  if (cls) e.className = cls;
  return e;
};

const MARK = { added: '+', removed: '-', same: ' ' };

// the file title names the path, so plain header lines are left out
const KEEP_HEAD = /^(new|deleted) file mode|^rename |^similarity /;

function addRows(table, rows) {
  for (const r of rows) {
    if (r.kind === 'head' && !KEEP_HEAD.test(r.text)) continue;
    const tr = el('tr', undefined, r.kind);
    tr.append(el('td', r.old ?? '', 'num'), el('td', r.new ?? '', 'num'), el('td', `${MARK[r.kind] ?? ''}${r.text}`));
    table.append(tr);
  }
}

function fileBlock(f) {
  const box = el('section', undefined, 'file');
  box.append(el('h3', f.title));
  if (f.note) box.append(el('p', f.note, 'muted'));
  if (!f.rows.length) return box;
  const table = el('table', undefined, 'diff');
  box.append(table);
  let page = 0;
  const more = el('button', 'show more');
  more.type = 'button';
  const next = () => {
    addRows(table, chunk(f.rows, page));
    page += 1;
    if (chunk(f.rows, page).length) box.append(more);
    else more.remove();
  };
  more.addEventListener('click', next);
  next();
  return box;
}

// fetches the detail once per grave; an error stays inside this tab
export function changesTab() {
  const cache = new Map();
  return (g, body) => {
    const wait = el('p', 'loading changes', 'muted');
    const draw = (r) => {
      if (!body.contains(wait)) return;
      if (!r.ok) {
        cache.delete(g.id);
        wait.textContent = detailFailed(r.body.error ?? `the server answered ${r.status}`);
        return;
      }
      const v = changesView(r.body);
      wait.replaceWith(...(v.notice ? [el('p', v.notice, 'muted')] : []), ...v.files.map(fileBlock));
    };
    if (!cache.has(g.id)) cache.set(g.id, loadDetail(g.id));
    cache.get(g.id).then(draw);
    return [wait];
  };
}
