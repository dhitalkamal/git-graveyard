import { git } from './git.js';

export const DIFF_FLAGS = ['-p', '--no-color', '--no-ext-diff', '--no-textconv'];

function newFile(name, blob, text) {
  const lines = text.length ? text.replace(/\n$/, '').split('\n') : [];
  const body = lines.map((l) => `+${l}`).join('\n');
  const tail = text.length && !text.endsWith('\n') ? '\n\\ No newline at end of file' : '';
  return [
    `diff --git a/${name} b/${name}`, 'new file mode 100644', `index 0000000..${blob.slice(0, 7)}`,
    '--- /dev/null', `+++ b/${name}`, `@@ -0,0 +1,${lines.length} @@`,
  ].join('\n') + `\n${body}${tail}\n`;
}

// a blob diff names the blobs in its headers; show the guessed path instead
export function renameHeaders(diff, path) {
  const at = diff.indexOf('\n@@');
  const head = (at === -1 ? diff : diff.slice(0, at))
    .replace(/^diff --git .*$/m, `diff --git a/${path} b/${path}`)
    .replace(/^--- a\/.*$/m, `--- a/${path}`)
    .replace(/^\+\+\+ b\/.*$/m, `+++ b/${path}`);
  return at === -1 ? head : head + diff.slice(at);
}

async function ghostDiff(repo, cat, grave) {
  const [head, blob] = grave.source.pairs[0];
  if (head) {
    const out = await git(['diff', ...DIFF_FLAGS, head, blob], { cwd: repo.dir, baseEnv: repo.baseEnv });
    return renameHeaders(out, grave.guess.path);
  }
  const obj = await cat.get(blob);
  const name = grave.guess?.path ?? `unknown-${blob.slice(0, 7)}`;
  return newFile(name, blob, obj ? obj.data.toString('utf8') : '');
}

// the full patch of one grave; built only when show asks for it
export async function fullDiff(repo, cat, grave, emptyTree) {
  if (grave.kind === 'ghost-file') return ghostDiff(repo, cat, grave);
  const parts = [];
  for (const [from, to] of grave.source.pairs) {
    parts.push(await git(['diff-tree', '-r', ...DIFF_FLAGS, '--no-renames', from ?? emptyTree, to], {
      cwd: repo.dir, baseEnv: repo.baseEnv,
    }));
  }
  return parts.join('');
}

const HEAD = /^diff --git (?:"?a\/(.*?)"? "?b\/(.*?)"?)$/;

function describe(diff) {
  const lines = diff.split('\n');
  const m = lines[0].match(HEAD);
  const path = m ? m[2] : lines[0].replace(/^diff --git /, '');
  const at = lines.findIndex((l) => l.startsWith('@@'));
  const body = at === -1 ? [] : lines.slice(at + 1);
  const binary = at === -1 && lines.some((l) => /^Binary files .* differ$|^GIT binary patch/.test(l));
  return {
    path,
    binary,
    added: body.filter((l) => l.startsWith('+')).length,
    removed: body.filter((l) => l.startsWith('-')).length,
    diff,
  };
}

// one record per file; the diff fields joined give the original text
export function splitDiff(text) {
  if (!text) return [];
  const starts = [...text.matchAll(/^diff --git /gm)].map((m) => m.index);
  return starts.map((s, i) => describe(text.slice(s, starts[i + 1] ?? text.length)));
}

export async function graveDiffs(repo, cat, grave, emptyTree) {
  return splitDiff(await fullDiff(repo, cat, grave, emptyTree));
}
