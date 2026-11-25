const WITH_VALUE = new Set(['-C', '-c', '--git-dir', '--work-tree', '--namespace', '--super-prefix', '--config-env']);

// words: everything after the program name of one git call
export function parseCall(words) {
  const out = { sub: null, args: [], dirs: [], gitDir: null, workTree: null };
  let i = 0;
  while (i < words.length && words[i].startsWith('-')) {
    const w = words[i];
    const eq = w.startsWith('--') ? w.indexOf('=') : -1;
    const name = eq === -1 ? w : w.slice(0, eq);
    if (!WITH_VALUE.has(name)) { i++; continue; }
    let value;
    if (eq !== -1) { value = w.slice(eq + 1); i++; } else {
      if (i + 1 >= words.length) return out;
      value = words[i + 1];
      i += 2;
    }
    if (name === '-C') out.dirs.push(value);
    else if (name === '--git-dir') out.gitDir = value;
    else if (name === '--work-tree') out.workTree = value;
  }
  if (i < words.length) {
    out.sub = words[i];
    out.args = words.slice(i + 1);
  }
  return out;
}
