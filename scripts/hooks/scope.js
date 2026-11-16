import { readFileSync, realpathSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { writtenPathOf } from './payload.js';

export function repoRoot() {
  return (
    process.env.GRAVEYARD_ROOT ??
    path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
  );
}

// resolve symlinks through the deepest parent that exists, so a path
// that is about to be created is judged the same as one that exists
function canon(p) {
  let current = path.resolve(p);
  const rest = [];
  for (;;) {
    try {
      return path.join(realpathSync(current), ...rest);
    } catch {
      const parent = path.dirname(current);
      if (parent === current) return path.resolve(p);
      rest.unshift(path.basename(current));
      current = parent;
    }
  }
}

export function isInside(root, target) {
  if (typeof target !== 'string' || !target) return false;
  const rel = path.relative(canon(root), canon(target));
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

function mapFiles() {
  if (process.env.GRAVEYARD_SESSION_MAP) return [process.env.GRAVEYARD_SESSION_MAP];
  const files = [path.join(os.homedir(), '.kiro', 'crew', 'session_map.json')];
  if (process.env.KIROCREW_HOME) files.unshift(path.join(process.env.KIROCREW_HOME, 'session_map.json'));
  return files;
}

function sessionCwd(key, files) {
  if (typeof key !== 'string' || !key) return null;
  for (const file of files) {
    try {
      const map = JSON.parse(readFileSync(file, 'utf8'));
      for (const [k, v] of Object.entries(map)) {
        if ((k === key || k.endsWith(`:${key}`)) && typeof v?.cwd === 'string') return v.cwd;
      }
    } catch {
      continue;
    }
  }
  return null;
}

// returns null when the event is not from this repo, else the signal used and
// the directory the event ran in
export function scopeOf(payload, opts = {}) {
  const root = opts.root ?? repoRoot();
  if (isInside(root, payload?.cwd)) return { signal: 'cwd', cwd: payload.cwd };
  const files = opts.mapFile ? [opts.mapFile] : mapFiles();
  for (const key of [payload?.session_key, payload?.parent_session_key]) {
    const cwd = sessionCwd(key, files);
    if (cwd && isInside(root, cwd)) return { signal: 'session', cwd };
  }
  const input = payload?.tool_input ?? {};
  const paths = ['path', 'file_path', 'filePath'].map((k) => input[k]);
  paths.push(writtenPathOf(payload));
  for (const p of paths) {
    if (path.isAbsolute(String(p ?? '')) && isInside(root, p)) {
      return { signal: 'path', cwd: root };
    }
  }
  return null;
}
