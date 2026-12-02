import { lstatSync, realpathSync } from 'node:fs';
import { basename, dirname, isAbsolute } from 'node:path';

export class IndexGuard extends Error {
  constructor(file, why) {
    super(`refused index file ${file ?? '(unset)'}: ${why}. Revive only uses an index inside its own temp directory.`);
    this.name = 'IndexGuard';
  }
}

// the index file must sit directly in the temp directory this run created
export function checkIndex(file, tempDir) {
  if (!file) throw new IndexGuard(file, 'GIT_INDEX_FILE is not set');
  if (!isAbsolute(file)) throw new IndexGuard(file, 'the path is not absolute');
  const name = basename(file);
  if (name === '.' || name === '..') throw new IndexGuard(file, 'the path has no file name');
  let dir;
  try {
    dir = realpathSync(dirname(file));
  } catch {
    throw new IndexGuard(file, 'the directory does not exist');
  }
  if (dir !== realpathSync(tempDir)) throw new IndexGuard(file, 'the file is outside the temp directory');
  let st = null;
  try {
    st = lstatSync(file);
  } catch { /* a new file is fine */ }
  if (st && !st.isFile()) throw new IndexGuard(file, 'the file is not a regular file');
}
