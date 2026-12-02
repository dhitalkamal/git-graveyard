import { git } from './git.js';

export async function openRepo(dir, { baseEnv } = {}) {
  const out = await git([
    'rev-parse', '--path-format=absolute', '--git-dir', '--git-common-dir',
    '--show-toplevel', '--show-object-format', '--git-path', 'objects',
  ], { cwd: dir, baseEnv });
  const [gitDir, commonDir, top, format, objectsDir] = out.trim().split('\n');
  return { dir, top, gitDir, commonDir, format, objectsDir, baseEnv };
}
