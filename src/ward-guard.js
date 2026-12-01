import { judge } from './ward-judge.js';
import { snapshot as takeSnapshot } from './ward-snapshot.js';

const toStderr = (line) => process.stderr.write(`${line}\n`);

// input: a shell line or a word list. Saves each work tree a destructive call would hit
export async function guard(input, cwd, { env = process.env, warn = toStderr, snapshot = takeSnapshot } = {}) {
  const saved = [];
  for (const t of await judge(input, cwd, { env })) {
    const r = await snapshot({ dir: t.dir, guarded: t.text, env: { ...env, ...t.env } });
    if (!r.made) continue;
    saved.push(r);
    warn(`graveyard: saved w:${r.id} before ${t.text}. Raise it with: graveyard revive w:${r.id}`);
  }
  return { saved };
}
