// every empty and error text the page shows
const NAMES = {
  'lost-commits': 'lost commits',
  'deleted-branch': 'deleted branch',
  'dropped-stash': 'dropped stash',
  'ghost-file': 'ghost file',
  'ward-snapshot': 'ward snapshot',
};

export const kindName = (kind) => NAMES[kind] ?? kind;

export const emptyAll = () => 'no graves found. git holds nothing it can raise.';

export const emptyTab = (kind) => ({ text: `no ${kindName(kind)} graves.`, action: 'Show all' });

// a server message ends with its own next step; a short reason gets ours
export const loadFailed = (why = 'the server did not answer') => (why.endsWith('.')
  ? `could not load graves: ${why}`
  : `could not load graves: ${why}. Run graveyard ui again.`);

export const detailFailed = (why) => `could not load the changes: ${why}. The Overview tab still works.`;

export function reviveFailed(status, serverText) {
  if (status === 403) return 'this page is from an old run. Reload it.';
  if (!status) return 'the server did not answer. Nothing was raised. Run graveyard ui again.';
  return serverText ?? `revive failed with status ${status}. Nothing was raised.`;
}

export const sceneOff = (why) => `3D view is off: ${why}. The list below has every grave.`;
