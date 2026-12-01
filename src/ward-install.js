import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { openWardRepo } from './ward-read.js';
import { UsageError } from './usage-error.js';
import { InstallFailed } from './ward-errors.js';

const COMMAND = 'graveyard ward hook || true';

const KIRO_FILE = {
  version: 'v1',
  hooks: [{
    name: 'graveyard-ward',
    description: 'Save the work tree before a destructive git command. Never blocks.',
    trigger: 'PreToolUse',
    matcher: 'shell',
    action: { type: 'command', command: COMMAND },
    timeout: 30,
  }],
};

const CLAUDE_ENTRY = { matcher: 'Bash', hooks: [{ type: 'command', command: COMMAND }] };

// two-space indent, a final newline, non-ASCII escaped so the file is ASCII
const serialize = (value) => `${JSON.stringify(value, null, 2).replace(/[^\x20-\x7e\n]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`)}\n`;

// a temp file in the same folder, then a rename, so a reader never sees half a file
function writeAtomic(path, text) {
  mkdirSync(dirname(path), { recursive: true });
  const temp = `${path}.${process.pid}.tmp`;
  try {
    writeFileSync(temp, text);
    renameSync(temp, path);
  } catch (e) {
    rmSync(temp, { force: true });
    throw e;
  }
}

const hasHook = (entries) => entries.some((e) => (e?.hooks ?? []).some((h) => String(h?.command).includes('graveyard ward hook')));

const kindOf = (v) => (Array.isArray(v) ? 'an array' : v === null ? 'null' : typeof v === 'object' ? 'an object' : `a ${typeof v}`);

// the parsed settings with hooks.PreToolUse in place; throws InstallFailed and writes nothing on a wrong shape
function readSettings(path) {
  let settings = {};
  if (existsSync(path)) {
    try {
      settings = JSON.parse(readFileSync(path, 'utf8'));
    } catch (e) {
      throw new InstallFailed(path, e.message);
    }
  }
  const plain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  if (!plain(settings)) throw new InstallFailed(path, `the top value is ${kindOf(settings)}, not an object`);
  if (settings.hooks !== undefined && !plain(settings.hooks)) throw new InstallFailed(path, `"hooks" is ${kindOf(settings.hooks)}, not an object`);
  settings.hooks ??= {};
  if (settings.hooks.PreToolUse !== undefined && !Array.isArray(settings.hooks.PreToolUse)) throw new InstallFailed(path, `"hooks.PreToolUse" is ${kindOf(settings.hooks.PreToolUse)}, not an array`);
  settings.hooks.PreToolUse ??= [];
  return settings;
}

// dir: any directory in the repo. Returns [{ path, result }]
export async function install({ dir, kiro = false, claude = false, env = process.env }) {
  if (!kiro && !claude) throw new UsageError('usage: graveyard ward install --kiro --claude. Give --kiro, --claude or both.');
  const repo = await openWardRepo(dir, { env });
  const done = [];
  if (kiro) {
    const path = join(repo.top, '.kiro', 'hooks', 'graveyard-ward.json');
    const text = serialize(KIRO_FILE);
    const had = existsSync(path) ? readFileSync(path, 'utf8') : null;
    if (had === text) done.push({ path, result: 'already installed' });
    else {
      writeAtomic(path, text);
      done.push({ path, result: had === null ? 'installed' : 'updated' });
    }
  }
  if (claude) {
    const path = join(repo.top, '.claude', 'settings.json');
    const settings = readSettings(path);
    if (hasHook(settings.hooks.PreToolUse)) done.push({ path, result: 'already installed' });
    else {
      settings.hooks.PreToolUse.push(CLAUDE_ENTRY);
      writeAtomic(path, serialize(settings));
      done.push({ path, result: 'installed' });
    }
  }
  return done;
}
