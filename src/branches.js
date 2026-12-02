const CHECKOUT = /^checkout: moving from (.+) to (.+)$/;
const SHA = /^[0-9a-f]{40,64}$/;

// head: HEAD reflog entries, newest first, linked with older. branches: names
// that exist now. the tip is where HEAD stood just before the newest checkout
// away from the branch.
export function findDeletedBranches(head, branches) {
  const found = [];
  const done = new Set();
  for (const entry of head) {
    const m = entry.subject.match(CHECKOUT);
    if (!m) continue;
    const name = m[1];
    if (done.has(name)) continue;
    done.add(name);
    if (SHA.test(name) || branches.has(name) || !entry.older) continue;
    found.push({ name, tip: entry.older.sha, lastSeen: entry.time, killer: `branch ${name} deleted` });
  }
  return found;
}
