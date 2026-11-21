const short = (sha) => sha.slice(0, 7);

// the commands the user types next, as plain strings
export function nextCommands(r) {
  const target = short(r.target);
  if (r.unborn) return [`git switch ${r.branch}`, `git log ${r.branch}`];
  return [
    `git switch ${r.branch}`,
    `git diff HEAD...${r.branch}`,
    `git cherry-pick ${target}`,
    ...(r.commitCount > 1 && r.base ? [`git cherry-pick ${short(r.base)}..${target}`] : []),
  ];
}

function skippedLine(n) {
  if (n === 1) return ['skipped 1 untracked path that clashes with a tracked one'];
  return n > 1 ? [`skipped ${n} untracked paths that clash with tracked ones`] : [];
}

export function formatRevive(r) {
  const lines = [
    `[raised] ${r.id} ${r.kind} on branch ${r.branch}`,
    `target: ${short(r.target)}`,
    ...(r.path ? [`recovered file: ${r.path}`] : []),
    ...skippedLine(r.skipped ?? 0),
    ...(r.unsigned ? ['recovery commit is unsigned.'] : []),
    '',
    'next:',
    ...nextCommands(r).map((c) => `  ${c}`),
  ];
  return `${lines.join('\n')}\n`;
}

export function toJson(r) {
  return { branch: r.branch, id: r.id, kind: r.kind, target: r.target, next: nextCommands(r) };
}

export function formatReviveJson(r) {
  return `${JSON.stringify(toJson(r), null, 2)}\n`;
}
