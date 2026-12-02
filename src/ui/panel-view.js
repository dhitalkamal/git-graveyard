import { overviewFields } from './panel.js';

const el = (tag, text, cls) => {
  const e = document.createElement(tag);
  if (text !== undefined) e.textContent = text;
  if (cls) e.className = cls;
  return e;
};

function overview(g) {
  const f = overviewFields(g);
  const dl = el('dl');
  for (const [k, v] of f.rows) dl.append(el('dt', k), el('dd', v));
  const parts = [dl];
  if (f.files.length) parts.push(el('h3', 'files'), el('pre', f.files.join('\n')));
  if (f.commits.length) parts.push(el('h3', 'commits'), el('pre', f.commits.join('\n')));
  return parts;
}

// the side panel; tabs are Overview and Changes. extra parts plug in by tab name
export function renderPanel(panel, store, { onClose, tabs = {} } = {}) {
  const close = el('button', 'Close', 'close');
  close.type = 'button';
  close.addEventListener('click', () => store.pick(null));
  const title = el('h2');
  const tag = el('p', '', 'muted');
  const tabRow = el('div', undefined, 'tabs');
  tabRow.setAttribute('role', 'tablist');
  const body = el('div');
  const actions = el('div', undefined, 'actions');
  const names = ['overview', 'changes'];
  const tabButtons = names.map((name) => {
    const b = el('button', name === 'overview' ? 'Overview' : 'Changes');
    b.type = 'button';
    b.setAttribute('role', 'tab');
    b.addEventListener('click', () => store.setPanelTab(name));
    tabRow.append(b);
    return [name, b];
  });
  panel.replaceChildren(close, title, tag, actions, tabRow, body);
  panel.setAttribute('aria-label', 'grave details');

  let shown = null;
  const draw = (st) => {
    const g = st.picked && st.graves.find((x) => x.id === st.picked);
    if (!g) {
      if (!panel.hidden) {
        panel.hidden = true;
        document.body.classList.remove('panel-open');
        onClose?.();
      }
      shown = null;
      return;
    }
    const key = `${g.id}|${st.panelTab}|${g.raisedOn ?? ''}`;
    panel.hidden = false;
    document.body.classList.add('panel-open');
    if (key === shown) return;
    shown = key;
    const f = overviewFields(g);
    title.textContent = f.title;
    tag.textContent = f.tag;
    for (const [name, b] of tabButtons) b.setAttribute('aria-selected', String(st.panelTab === name));
    body.replaceChildren(...(st.panelTab === 'overview' ? overview(g) : tabs.changes?.(g, body) ?? []));
    tabs.actions?.(g, actions);
  };
  panel.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') store.pick(null);
  });
  store.subscribe(draw);
  draw(store.get());
}
