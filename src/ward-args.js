import { UsageError } from './usage-error.js';

export const ACTIONS = ['snapshot', 'run', 'list', 'delete', 'hook', 'install', 'shim', 'unshim'];

function parseSnapshot(args) {
  const end = args.indexOf('--');
  const before = end === -1 ? args : args.slice(0, end);
  const after = end === -1 ? [] : args.slice(end + 1);
  const flag = before.find((a) => a.startsWith('-'));
  if (flag) throw new UsageError(`unknown option ${flag}. Put the reason after snapshot, and after -- when it starts with a dash.`);
  return { command: 'ward', action: 'snapshot', reason: [...before, ...after].join(' ') };
}

function parseRun(args) {
  const at = args.indexOf('--');
  const usage = 'usage: graveyard ward run -- <command...>. Put -- before the command you want to guard.';
  if (at !== 0 || args.length < 2) throw new UsageError(usage);
  return { command: 'ward', action: 'run', words: args.slice(1) };
}

function parseInstall(args) {
  const bad = args.find((a) => a !== '--kiro' && a !== '--claude');
  if (bad) throw new UsageError(`unknown option ${bad}. Valid: --kiro, --claude`);
  if (!args.length) throw new UsageError('usage: graveyard ward install --kiro --claude. Give --kiro, --claude or both.');
  return { command: 'ward', action: 'install', kiro: args.includes('--kiro'), claude: args.includes('--claude') };
}

function parseDir(action, args) {
  const rest = [...args];
  let dir = null;
  const at = rest.findIndex((a) => a === '--dir' || a.startsWith('--dir='));
  if (at !== -1) {
    const [flag, inline] = rest[at].split(/=(.*)/s);
    dir = inline ?? rest[at + 1];
    if (!dir) throw new UsageError(`--dir needs a folder. Run graveyard ward ${action} --dir <folder>.`);
    rest.splice(at, inline === undefined ? 2 : 1);
  }
  if (rest.length) throw new UsageError(`unexpected argument ${rest[0]}. Valid: --dir <folder>`);
  return { command: 'ward', action, dir };
}

function parseNone(action, args) {
  if (args.length) throw new UsageError(`unexpected argument ${args[0]}. Run graveyard ward ${action} with no arguments.`);
  return { command: 'ward', action };
}

function parseDelete(args) {
  if (args.length !== 1 || args[0].startsWith('-')) throw new UsageError('usage: graveyard ward delete <id>. Run graveyard ward list to see ids.');
  return { command: 'ward', action: 'delete', id: args[0] };
}

// args: the words after "ward"
export function parseWardArgs(args) {
  const [action, ...rest] = args;
  if (action === undefined) throw new UsageError(`usage: graveyard ward <${ACTIONS.join('|')}>. Run graveyard ward snapshot to save your work.`);
  if (action === 'snapshot') return parseSnapshot(rest);
  if (action === 'run') return parseRun(rest);
  if (action === 'install') return parseInstall(rest);
  if (action === 'shim' || action === 'unshim') return parseDir(action, rest);
  if (action === 'delete') return parseDelete(rest);
  if (action === 'list' || action === 'hook') return parseNone(action, rest);
  throw new UsageError(`unknown ward action ${action}. Valid: ${ACTIONS.join(', ')}`);
}
