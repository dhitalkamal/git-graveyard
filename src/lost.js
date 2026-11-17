// nodes: Map of sha -> parent shas, holding only lost commits.
// first: shas that claim before the structural tips (deleted branches, newest
// killers). returns [{ tip, commits }], commits from the tip back to the oldest.
export function groupChains(nodes, first = []) {
  const hasChild = new Set();
  for (const parents of nodes.values()) for (const p of parents) if (nodes.has(p)) hasChild.add(p);
  const tips = [...nodes.keys()].filter((s) => !hasChild.has(s));
  const claimers = [...new Set([...first.filter((s) => nodes.has(s)), ...tips])];
  const claimed = new Set();
  const groups = [];
  for (const tip of claimers) {
    if (claimed.has(tip)) continue;
    const commits = [];
    const stack = [tip];
    while (stack.length) {
      const sha = stack.pop();
      if (claimed.has(sha) || !nodes.has(sha)) continue;
      claimed.add(sha);
      commits.push(sha);
      const parents = nodes.get(sha);
      for (let i = parents.length - 1; i >= 0; i--) stack.push(parents[i]);
    }
    groups.push({ tip, commits });
  }
  return groups;
}
