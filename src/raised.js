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
