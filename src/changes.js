const STATUS = { A: 'added', M: 'modified', D: 'deleted', T: 'modified' };

// output of diff-tree -r -z --raw --numstat --no-renames: raw pairs, then numstat records
export function parseDiffTree(out) {
  const tokens = out.split('\0');
  if (tokens.at(-1) === '') tokens.pop();
  const files = [];
  let i = 0;
  while (i < tokens.length && tokens[i].startsWith(':')) {
    const letter = tokens[i].split(' ').at(-1);
    files.push({ path: tokens[i + 1], status: STATUS[letter] ?? 'modified', added: 0, removed: 0, binary: false });
    i += 2;
  }
  for (let n = 0; i < tokens.length && n < files.length; i++, n++) {
    const [added, removed] = tokens[i].split('\t');
    if (added === '-') files[n].binary = true;
    else {
      files[n].added = Number(added);
      files[n].removed = Number(removed);
    }
  }
  return files;
}
