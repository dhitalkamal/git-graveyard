import { parseCommit, parseTree } from './objects.js';

// every file path under a commit's tree, read through the batch
export async function listFiles(cat, commitSha, hashBytes = 20) {
  const commit = await cat.get(commitSha);
  if (!commit) return [];
  const paths = [];
  const walk = async (treeSha, prefix) => {
    const tree = await cat.get(treeSha);
    if (!tree) return;
    for (const e of parseTree(tree.data, hashBytes)) {
      if (e.mode === '40000') await walk(e.sha, `${prefix}${e.name}/`);
      else paths.push(`${prefix}${e.name}`);
    }
  };
  await walk(parseCommit(commit.data).tree, '');
  return paths.sort();
}
