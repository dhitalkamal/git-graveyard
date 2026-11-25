const SUBJECT = /^ward:[ \t]*(\S.*?)[ \t]*$/;
const REASON = /^ward snapshot(?::[ \t]*(\S.*?))?[ \t]*$/;
const BRANCH = /^on branch[ \t]+(\S.*?)[ \t]*$/m;

// command and branch a ward commit message names, null when it names none
export function parseWard(subject, body) {
  const command = String(subject).match(SUBJECT);
  const reason = command ? null : String(subject).match(REASON);
  const branch = String(body).match(BRANCH);
  return { command: command ? command[1] : null, reason: reason?.[1] ?? null, branch: branch ? branch[1] : null };
}

// wards: [{ name, sha }] from refs/graveyard/ward/*; commits: Map sha -> parsed commit
export function wardGraves(wards, commits, summary) {
  const graves = [];
  for (const { name, sha } of wards) {
    const c = commits.get(sha);
    if (!c) continue;
    const { command, reason, branch } = parseWard(c.subject, c.body);
    graves.push({
      id: `w:${name.slice(name.lastIndexOf('/') + 1)}`,
      kind: 'ward-snapshot',
      key: sha,
      headline: command ? `Saved before ${command}` : reason ? `Ward snapshot: ${reason}` : 'Ward snapshot',
      origin: branch,
      killer: command ?? 'ward snapshot',
      diedAt: c.committer?.time ?? 0,
      diedAtLabel: null,
      commits: [summary(sha, c)],
      source: { pairs: [[c.parents[0] ?? null, sha, 'tracked']] },
      files: [],
      timeLeft: { ms: null, clock: 'never', rough: false, estimate: true },
      state: 'fresh',
    });
  }
  return graves;
}
