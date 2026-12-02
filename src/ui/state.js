import { sortGraves, SORTS } from '../sort.js';

export const TABS = ['all', 'lost-commits', 'deleted-branch', 'dropped-stash', 'ghost-file', 'ward-snapshot'];

// page state in memory only. nothing here is saved anywhere
export function createStore() {
  const st = { graves: [], generatedAt: 0, tab: 'all', sort: 'newest', picked: null, panelTab: 'overview' };
  const subs = new Set();
  const emit = () => subs.forEach((fn) => fn(st));

  const view = () => sortGraves(st.tab === 'all' ? st.graves : st.graves.filter((g) => g.kind === st.tab), st.sort);

  // a picked grave that left the view closes the panel
  const settle = () => {
    if (st.picked && !view().some((g) => g.id === st.picked)) st.picked = null;
    emit();
  };

  return {
    get: () => st,
    view,
    subscribe(fn) {
      subs.add(fn);
      return () => subs.delete(fn);
    },
    counts() {
      return Object.fromEntries(TABS.map((t) => [t, t === 'all' ? st.graves.length : st.graves.filter((g) => g.kind === t).length]));
    },
    load({ graves, generatedAt }) {
      st.graves = graves;
      st.generatedAt = generatedAt;
      settle();
    },
    setTab(tab) {
      if (!TABS.includes(tab)) throw new Error(`unknown tab ${tab}. Valid: ${TABS.join(', ')}`);
      st.tab = tab;
      settle();
    },
    setSort(sort) {
      if (!SORTS.includes(sort)) throw new Error(`unknown sort ${sort}. Valid: ${SORTS.join(', ')}`);
      st.sort = sort;
      settle();
    },
    pick(id) {
      st.picked = id;
      st.panelTab = 'overview';
      emit();
    },
    setPanelTab(tab) {
      st.panelTab = tab;
      emit();
    },
    markRaised(id, branch) {
      st.graves = st.graves.map((g) => (g.id === id ? { ...g, raisedOn: branch, state: 'raised' } : g));
      emit();
    },
  };
}

// one key press in the list -> the new row index and an optional action
export function listKey(key, { index, count }) {
  if (!count) return null;
  const last = count - 1;
  const moves = {
    ArrowDown: () => ({ index: Math.min(last, index + 1) }),
    ArrowUp: () => ({ index: Math.max(0, index - 1) }),
    Home: () => ({ index: 0 }),
    End: () => ({ index: last }),
    Enter: () => ({ index, action: 'open' }),
    Escape: () => ({ index, action: 'close' }),
  };
  return moves[key] ? moves[key]() : null;
}
