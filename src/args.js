import { SORTS } from './filters.js';
import { UsageError } from './usage-error.js';
import { parseWardArgs } from './ward-args.js';
import { parseUiArgs } from './ui-args.js';

export { UsageError } from './usage-error.js';

const BOOLEANS = ['--json', '--big', '--dying', '--remotes', '--no-ghosts', '--all'];
export const SCAN_FLAGS = [...BOOLEANS, '--sort'];
const COMMANDS = ['scan', 'show', 'revive', 'ward', 'ui'];

const camel = (flag) => flag.slice(2).replace(/-(.)/g, (_, c) => c.toUpperCase());

function unknown(flag) {
  return new UsageError(`unknown option ${flag}. Valid: ${SCAN_FLAGS.join(', ')}`);
}

function parseScan(args) {
  const options = Object.fromEntries(BOOLEANS.map((f) => [camel(f), false]));
  options.sort = 'newest';
  for (let i = 0; i < args.length; i++) {
    const [flag, inline] = args[i].startsWith('--') ? args[i].split(/=(.*)/s) : [args[i]];
    if (BOOLEANS.includes(flag) && inline === undefined) {
      options[camel(flag)] = true;
    } else if (flag === '--sort') {
      const value = inline ?? args[++i];
      if (value === undefined) throw new UsageError(`--sort needs a value. Valid: ${SORTS.join(', ')}`);
      if (!SORTS.includes(value)) throw new UsageError(`unknown sort ${value}. Valid: ${SORTS.join(', ')}`);
      options.sort = value;
    } else if (flag.startsWith('-')) {
      throw unknown(args[i]);
    } else {
      throw new UsageError(`unexpected argument ${args[i]}. Run graveyard scan with options only.`);
    }
  }
  return { command: 'scan', options };
}

function parseShow(args) {
  const flag = args.find((a) => a.startsWith('-'));
  if (flag) throw unknown(flag);
  if (args.length !== 1) throw new UsageError('usage: graveyard show <id>. Run graveyard scan to list ids.');
  return { command: 'show', id: args[0], options: {} };
}

function parseRevive(args) {
  const flag = args.find((a) => a.startsWith('-') && a !== '--json');
  if (flag) throw new UsageError(`unknown option ${flag}. Valid: --json`);
  const ids = args.filter((a) => !a.startsWith('-'));
  if (ids.length !== 1) throw new UsageError('usage: graveyard revive <id> [--json]. Run graveyard scan to list ids.');
  return { command: 'revive', id: ids[0], options: { json: args.includes('--json') } };
}

export function parseArgs(argv) {
  const [first, ...rest] = argv;
  if (first === undefined || first.startsWith('-')) return parseScan(argv);
  if (first === 'scan') return parseScan(rest);
  if (first === 'show') return parseShow(rest);
  if (first === 'revive') return parseRevive(rest);
  if (first === 'ward') return parseWardArgs(rest);
  if (first === 'ui') return { command: 'ui', options: parseUiArgs(rest) };
  throw new UsageError(`unknown command ${first}. Valid: ${COMMANDS.join(', ')}`);
}
