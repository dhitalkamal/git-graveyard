import { spawn } from 'node:child_process';
import { constants } from 'node:os';

const FORWARDED = ['SIGINT', 'SIGTERM', 'SIGHUP'];

// starts the command with the same words, env, cwd and stdio; resolves with its exit code
export function runCommand(words, { cwd = process.cwd(), env = process.env } = {}) {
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
    child.on('close', (code, signal) => done(signal ? 128 + constants.signals[signal] : code));
  });
}
