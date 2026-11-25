import { UsageError } from './usage-error.js';

export const ACTIONS = ['snapshot'];

function parseSnapshot(args) {
  const end = args.indexOf('--');
  const before = end === -1 ? args : args.slice(0, end);
  const after = end === -1 ? [] : args.slice(end + 1);
  const flag = before.find((a) => a.startsWith('-'));
  if (flag) throw new UsageError(`unknown option ${flag}. Put the reason after snapshot, and after -- when it starts with a dash.`);
  return { command: 'ward', action: 'snapshot', reason: [...before, ...after].join(' ') };
}

// args: the words after "ward"
export function parseWardArgs(args) {
  const [action, ...rest] = args;
  if (action === undefined) throw new UsageError(`usage: graveyard ward <${ACTIONS.join('|')}>. Run graveyard ward snapshot to save your work.`);
  if (action === 'snapshot') return parseSnapshot(rest);
  throw new UsageError(`unknown ward action ${action}. Valid: ${ACTIONS.join(', ')}`);
}
