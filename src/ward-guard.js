import { judge } from './ward-judge.js';
import { snapshot as takeSnapshot } from './ward-snapshot.js';
import { formatUnreadable } from './ward-format.js';

const toStderr = (line) => process.stderr.write(`${line}\n`);
const DEFAULT_MS = 20000;

// GRAVEYARD_WARD_TIMEOUT_MS when it is a positive integer, else the default
export function timeoutOf(env) {
  const v = env.GRAVEYARD_WARD_TIMEOUT_MS;
  return /^[1-9]\d*$/.test(v ?? '') ? Number(v) : DEFAULT_MS;
}

// first line of the message, at most 200 characters, no final period
const whatHappened = (e) => [...String(e?.message ?? e).split('\n')[0]].slice(0, 200).join('').replace(/\.$/, '');

// input: a shell line or a word list. Saves each work tree a destructive call would hit
export async function guard(input, cwd, { env = process.env, timeoutMs = timeoutOf(env), warn = toStderr, snapshot = takeSnapshot } = {}) {
  const saved = [];
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  timer.unref();
  try {
    for (const t of await judge(input, cwd, { env, signal: ctl.signal })) {
      const r = await snapshot({ dir: t.dir, guarded: t.text, env: { ...env, ...t.env }, signal: ctl.signal });
      if (r.unreadable?.length) warn(formatUnreadable(r.unreadable).trimEnd());
      if (!r.made) continue;
      saved.push(r);
      warn(`graveyard: saved w:${r.id} before ${t.text}. Raise it with: graveyard revive w:${r.id}`);
    }
  } catch (e) {
    const why = ctl.signal.aborted ? `it took longer than ${timeoutMs / 1000} seconds` : whatHappened(e);
    warn(`graveyard: ward failed: ${why}. The command runs anyway.`);
  } finally {
    clearTimeout(timer);
  }
  return { saved };
}
