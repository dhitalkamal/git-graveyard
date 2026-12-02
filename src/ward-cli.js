import { snapshot as takeSnapshot } from './ward-snapshot.js';
import { formatInstall, formatSnapshot, formatUnreadable } from './ward-format.js';
import { GitMissing, NotARepo } from './git.js';
import { UsageError } from './usage-error.js';
import { WardError } from './ward-errors.js';
import { NOT_BUILT } from './ward-args.js';

const isUserError = (e) => e instanceof UsageError || e instanceof WardError || e instanceof GitMissing || e instanceof NotARepo;

// the hook answers allow in every case: it never maps errors to an exit code
async function runHookAction({ stdin, cwd, env, err }) {
  try {
    const { runHook } = await import('./ward-hook.js');
    return await runHook({ stdin, cwd, env, err });
  } catch {
    return 0;
  } finally {
    stdin.destroy?.();
  }
}

// args: from ward-args.js. Returns the exit code: 0 ok, 1 user error, 2 internal error
export async function runWard(args, { cwd = process.cwd(), out = process.stdout, err = process.stderr, env = process.env, snapshot = takeSnapshot, stdin = process.stdin } = {}) {
  if (NOT_BUILT.includes(args.action)) {
    err.write(`graveyard ward ${args.action} is not built yet. See README, Wards.\n`);
    return 1;
  }
  if (args.action === 'hook') return runHookAction({ stdin, cwd, env, err });
  try {
    if (args.action === 'snapshot') {
      const r = await snapshot({ dir: cwd, reason: args.reason, env });
      if (r.unreadable?.length) err.write(formatUnreadable(r.unreadable));
      out.write(formatSnapshot(r));
    }
    if (args.action === 'install') {
      const { install } = await import('./ward-install.js');
      out.write(formatInstall(await install({ dir: cwd, kiro: args.kiro, claude: args.claude, env })));
    }
    if (args.action === 'run') return await (await import('./ward-run.js')).runCommand(args.words, { cwd, env, err });
    return 0;
  } catch (e) {
    err.write(`${e.message}\n`);
    return isUserError(e) ? 1 : 2;
  }
}
