import { git } from './git.js';

// the tips of refs/heads/graveyard/ with their Graveyard-Revived trailer values
export const TIPS_FORMAT = '%(refname)%1f%(objectname)%1f%(trailers:key=Graveyard-Revived,valueonly,unfold)%1e';

export function formatTips(tips) {
  return tips.map((t) => `${t.ref}\x1f${t.sha}\x1f${t.revived.map((v) => `${v}\n`).join('')}\x1e`).join('\n');
}

export function parseTips(out) {
  return out.split('\x1e').map((r) => r.replace(/^\n/, '')).filter(Boolean).map((rec) => {
    const [ref, sha, trailers = ''] = rec.split('\x1f');
    return { ref, sha, revived: trailers.split('\n').filter(Boolean) };
  });
}

const NAMESPACE = 'refs/heads/graveyard/';

// pure: returns new records with raisedOn set to a branch name or null
export function markRaised(graves, tips) {
  const own = tips.filter((t) => t.ref.startsWith(NAMESPACE)).sort((a, b) => (a.ref < b.ref ? -1 : a.ref > b.ref ? 1 : 0));
  return graves.map((grave) => {
    const hit = own.find((t) => t.revived.includes(grave.key) || (grave.kind === 'ward-snapshot' && t.sha === grave.key));
    return { ...grave, raisedOn: hit ? hit.ref.slice('refs/heads/'.length) : null };
  });
}

// one for-each-ref call, limited to the graveyard namespace
export async function readTips(repo) {
  const out = await git(['for-each-ref', `--format=${TIPS_FORMAT}`, NAMESPACE], { cwd: repo.dir, baseEnv: repo.baseEnv });
  return parseTips(out);
}
