import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const SHELL_TOOLS = new Set(['shell', 'execute_bash', 'bash', 'run_command']);
const WRITE_TOOLS = new Set([
  'write', 'fs_write', 'edit', 'multiedit', 'str_replace', 'create', 'apply_patch',
]);
const PATH_KEYS = ['path', 'file_path', 'filePath', 'filename', 'target_file'];
const OLD_KEYS = new Set(['old_str', 'oldStr', 'old_string', 'oldString', 'path', 'file_path', 'filePath']);

export function readPayload() {
  try {
    const text = readFileSync(0, 'utf8');
    return text.trim() ? JSON.parse(text) : null;
  } catch {
    return null;
  }
}

export function toolKind(payload) {
  const name = String(payload?.tool_name ?? '').toLowerCase();
  if (SHELL_TOOLS.has(name)) return 'shell';
  if (WRITE_TOOLS.has(name)) return 'write';
  const input = payload?.tool_input ?? {};
  if (typeof input.command === 'string' && !pathOf(payload)) return 'shell';
  if (pathOf(payload) && addedTextOf(payload)) return 'write';
  return 'other';
}

export function commandOf(payload) {
  const c = payload?.tool_input?.command;
  return typeof c === 'string' ? c : '';
}

export function pathOf(payload) {
  const input = payload?.tool_input ?? {};
  for (const key of PATH_KEYS) {
    if (typeof input[key] === 'string' && input[key]) return input[key];
  }
  return '';
}

export function addedTextOf(payload) {
  const input = payload?.tool_input ?? {};
  const parts = [];
  for (const [key, value] of Object.entries(input)) {
    if (OLD_KEYS.has(key) || key === 'command') continue;
    if (typeof value === 'string') parts.push(value);
  }
  return parts.join('\n');
}

export function cwdOf(payload) {
  return typeof payload?.cwd === 'string' && payload.cwd ? payload.cwd : process.cwd();
}

export function resolveFrom(payload, file) {
  return path.resolve(cwdOf(payload), file);
}

export function isMain(metaUrl) {
  return process.argv[1] !== undefined && fileURLToPath(metaUrl) === path.resolve(process.argv[1]);
}
