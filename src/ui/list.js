import { rowsFor } from './list-rows.js';
import { listKey } from './state.js';
import { emptyTab } from './messages.js';
import { isDying } from '../sort.js';

// the keyboard list: one button per grave, arrow keys move, Enter opens, Escape closes
export function renderList(list, store, focus) {
  let focusIndex = 0;
  const buttons = () => [...list.querySelectorAll('button[data-id]')];

  const row = (r, g, i) => {
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.id = r.id;
    b.tabIndex = i === focusIndex ? 0 : -1;
    const lines = [`${r.tag} ${r.headline}`, r.size, `killer: ${r.killer}`, r.died, r.left];
    lines.forEach((text, n) => {
      const el = document.createElement(n === 0 ? 'strong' : 'div');
      el.textContent = text;
      if (n === 4 && r.raised) el.className = 'raised';
      if (n === 4 && isDying(g)) el.className = 'dying';
      b.append(el);
    });
    if (isDying(g)) b.append(Object.assign(document.createElement('div'), { className: 'dying', textContent: 'dying' }));
    b.addEventListener('click', () => {
      focusIndex = i;
      store.pick(r.id);
    });
    li.append(b);
    return li;
  };

  const draw = (st) => {
    const view = store.view();
    const hadFocus = list.contains(document.activeElement);
    focusIndex = Math.min(focusIndex, Math.max(0, view.length - 1));
    const at = view.findIndex((g) => g.id === st.picked);
    if (at !== -1) focusIndex = at;
    list.replaceChildren();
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
    rowsFor(view).forEach((r, i) => list.append(row(r, view[i], i)));
    const current = buttons()[focusIndex];
    if (current && st.picked) current.setAttribute('aria-current', 'true');
    if (current && hadFocus) current.focus();
  };

  list.addEventListener('keydown', (ev) => {
    const all = buttons();
    const i = all.indexOf(document.activeElement);
    if (i === -1) return;
    const r = listKey(ev.key, { index: i, count: all.length });
    if (!r || ev.key === 'Enter') return;
    ev.preventDefault();
    if (r.action === 'close') {
      store.pick(null);
      return;
    }
    focusIndex = r.index;
    all.forEach((b, n) => { b.tabIndex = n === r.index ? 0 : -1; });
    all[r.index].focus();
  });

  // the lantern in the scene follows the focused row
  list.addEventListener('focusin', (ev) => focus?.set(ev.target.dataset?.id ?? null));
  list.addEventListener('focusout', (ev) => {
    if (!list.contains(ev.relatedTarget)) focus?.set(null);
  });

  store.subscribe(draw);
  draw(store.get());
  return { focusPicked: () => buttons()[focusIndex]?.focus() };
}
