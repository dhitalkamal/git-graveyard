import { guard as guardLine } from './ward-guard.js';
import { parsePayload } from './ward-payload.js';

const LIMIT = 1024 * 1024;

// reads a stream to the end; null when it is over the size limit or does not end in time
async function readAll(stream, ms) {
  const chunks = [];
  let size = 0;
  const read = (async () => {
    for await (const c of stream) {
      size += c.length;
      if (size > LIMIT) return null;
      chunks.push(Buffer.from(c));
    }
    return Buffer.concat(chunks).toString('utf8');
  })();
  let timer;
  const late = new Promise((resolve) => { timer = setTimeout(resolve, ms, null); });
  timer.unref();
  try {
    return await Promise.race([read, late]);
  } finally {
    clearTimeout(timer);
  }
}

// stdin: what the agent sends. Output goes to stderr only. Resolves with the exit code, always 0
export async function runHook({ stdin, cwd = process.cwd(), env = process.env, err = process.stderr, guard = guardLine, readMs = 5000 }) {
  try {
    const payload = parsePayload(await readAll(stdin, readMs) ?? '');
    if (payload) await guard(payload.command, payload.cwd ?? cwd, { env, warn: (line) => err.write(`${line}\n`) });
  } catch (e) {
    try {
      err.write(`graveyard: ward failed: ${String(e?.message ?? e).split('\n')[0]}. The command runs anyway.\n`);
    } catch { /* stderr may be closed; the exit code still has to be 0 */ }
  }
  return 0;
}
