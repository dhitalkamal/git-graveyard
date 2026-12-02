import { TABS } from './state.js';
import { SORTS } from '../sort.js';
import { kindName } from './messages.js';

const label = (tab) => (tab === 'all' ? 'all' : kindName(tab));

// tab buttons with counts and the sort select; both only change the store
export function renderControls(box, store) {
  const tabs = document.createElement('div');
  tabs.setAttribute('role', 'tablist');
  tabs.setAttribute('aria-label', 'grave kinds');
  const buttons = TABS.map((tab) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('role', 'tab');
    b.addEventListener('click', () => store.setTab(tab));
    tabs.append(b);
    return [tab, b];
  });
  const sortLabel = document.createElement('label');
  sortLabel.textContent = 'sort ';
  const sort = document.createElement('select');
  for (const s of SORTS) sort.append(new Option(s, s));
  sort.addEventListener('change', () => store.setSort(sort.value));
  sortLabel.append(sort);
  box.replaceChildren(tabs, sortLabel);

  const update = (st) => {
    const counts = store.counts();
    for (const [tab, b] of buttons) {
      b.textContent = `${label(tab)} (${counts[tab]})`;
      b.setAttribute('aria-selected', String(st.tab === tab));
    }
    sort.value = st.sort;
  };
  store.subscribe(update);
  update(store.get());
}
