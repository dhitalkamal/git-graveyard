import { baseName, recoveredPath } from './branch-name.js';

const oneLine = (text) => String(text ?? '').replace(/\s+/g, ' ').trim();

function message(noun, what, grave) {
  const sha7 = grave.key.slice(0, 7);
  return `graveyard: revive ${noun} ${sha7}, ${oneLine(grave.headline)}\n\nRevived from ${what} ${grave.key}.\n\nGraveyard-Revived: ${grave.key}\n`;
}

// turns a grave into data; nothing here runs git
export function planRevive(grave) {
  const plan = { kind: grave.kind, id: grave.id, key: grave.key, headline: grave.headline, base: baseName(grave.kind, grave.key) };
  if (grave.kind === 'lost-commits' || grave.kind === 'deleted-branch') {
    return { ...plan, type: 'ref', target: grave.commits[0]?.sha ?? grave.key, builds: false };
  }
  if (grave.kind === 'ward-snapshot') return { ...plan, type: 'ref', target: grave.key, builds: false };
  if (grave.kind === 'dropped-stash') {
    return { ...plan, type: 'stash', source: grave.key, builds: true, message: message('stash', 'stash commit', grave) };
  }
  if (grave.kind === 'ghost-file') {
    return { ...plan, type: 'ghost', blob: grave.key, path: recoveredPath(grave), builds: true, message: message('ghost file', 'blob', grave) };
  }
  throw new Error(`no plan for grave kind ${grave.kind}`);
}
