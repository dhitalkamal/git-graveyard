import { baseName } from './branch-name.js';

// turns a grave into data; nothing here runs git
export function planRevive(grave) {
  const plan = { kind: grave.kind, id: grave.id, key: grave.key, headline: grave.headline, base: baseName(grave.kind, grave.key) };
  if (grave.kind === 'lost-commits' || grave.kind === 'deleted-branch') {
    return { ...plan, type: 'ref', target: grave.commits[0]?.sha ?? grave.key, builds: false };
  }
  if (grave.kind === 'ward-snapshot') return { ...plan, type: 'ref', target: grave.key, builds: false };
  throw new Error(`no plan for grave kind ${grave.kind}`);
}
