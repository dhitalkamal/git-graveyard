import { snapshot as takeSnapshot } from './ward-snapshot.js';
import { formatSnapshot, formatUnreadable } from './ward-format.js';
import { GitMissing, NotARepo } from './git.js';
import { UsageError } from './usage-error.js';
import { WardError } from './ward-errors.js';

const isUserError = (e) => e instanceof UsageError || e instanceof WardError || e instanceof GitMissing || e instanceof NotARepo;

// args: from ward-args.js. Returns the exit code: 0 ok, 1 user error, 2 internal error
export async function runWard(args, { cwd = process.cwd(), out = process.stdout, err = process.stderr, env = process.env, snapshot = takeSnapshot } = {}) {
  try {
    if (args.action === 'snapshot') {
      const r = await snapshot({ dir: cwd, reason: args.reason, env });
      if (r.unreadable?.length) err.write(formatUnreadable(r.unreadable));
      out.write(formatSnapshot(r));
    }
    return 0;
  } catch (e) {
    err.write(`${e.message}\n`);
    return isUserError(e) ? 1 : 2;
  }
}
