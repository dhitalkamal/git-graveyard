import { spawn } from 'node:child_process';
import { constants } from 'node:os';
import { guard as guardLine } from './ward-guard.js';

const FORWARDED = ['SIGINT', 'SIGTERM', 'SIGHUP'];

// starts the command with the same words, env, cwd and stdio; resolves with its exit code
export async function runCommand(words, { cwd = process.cwd(), env = process.env, err = process.stderr, guard = guardLine } = {}) {
  if (!words.length) {
    err.write('usage: graveyard ward run -- <command...>. Put -- before the command you want to guard.\n');
    return 1;
  }
  try {
    await guard(words, cwd, { env, warn: (line) => err.write(`${line}\n`) });
  } catch (e) {
    err.write(`graveyard: ward failed: ${String(e?.message ?? e).split('\n')[0]}. The command runs anyway.\n`);
  }
  return new Promise((resolve) => {
    const child = spawn(words[0], words.slice(1), { stdio: 'inherit', cwd, env });
    const forward = FORWARDED.map((sig) => {
      const fn = () => child.kill(sig);
      process.on(sig, fn);
      return [sig, fn];
    });
    const done = (code) => {
      for (const [sig, fn] of forward) process.off(sig, fn);
      resolve(code);
    };
    child.on('error', (e) => {
      if (e.code === 'ENOENT') err.write(`command not found: ${words[0]}. Check the name and PATH.\n`);
      else err.write(`cannot run ${words[0]}: ${e.code === 'EACCES' || e.code === 'ENOEXEC' ? 'permission denied. Check the file mode' : `${e.message}. Check the command`}.\n`);
      done(e.code === 'ENOENT' ? 127 : 126);
    });
    child.on('close', (code, signal) => done(signal ? 128 + constants.signals[signal] : code));
  });
}
