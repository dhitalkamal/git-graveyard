import { judge } from './ward-judge.js';
import { snapshot as takeSnapshot } from './ward-snapshot.js';

const toStderr = (line) => process.stderr.write(`${line}\n`);

// first line of the message, at most 200 characters, no final period
const whatHappened = (e) => [...String(e?.message ?? e).split('\n')[0]].slice(0, 200).join('').replace(/\.$/, '');

// input: a shell line or a word list. Saves each work tree a destructive call would hit
export async function guard(input, cwd, { env = process.env, warn = toStderr, snapshot = takeSnapshot } = {}) {
  const saved = [];
  try {
    for (const t of await judge(input, cwd, { env })) {
      const r = await snapshot({ dir: t.dir, guarded: t.text, env: { ...env, ...t.env } });
      if (!r.made) continue;
      saved.push(r);
      warn(`graveyard: saved w:${r.id} before ${t.text}. Raise it with: graveyard revive w:${r.id}`);
    }
  } catch (e) {
    warn(`graveyard: ward failed: ${whatHappened(e)}. The command runs anyway.`);
  }
  return { saved };
}
