import { guard as guardLine } from './ward-guard.js';
import { parsePayload } from './ward-payload.js';

// reads a stream to the end; returns the text
async function readAll(stream) {
  const chunks = [];
  for await (const c of stream) chunks.push(Buffer.from(c));
  return Buffer.concat(chunks).toString('utf8');
}

// stdin: what the agent sends. Output goes to stderr only. Resolves with the exit code, always 0
export async function runHook({ stdin, cwd = process.cwd(), env = process.env, err = process.stderr, guard = guardLine }) {
  const payload = parsePayload(await readAll(stdin));
  if (payload) await guard(payload.command, payload.cwd ?? cwd, { env, warn: (line) => err.write(`${line}\n`) });
  return 0;
}
