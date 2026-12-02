import { readFileSync } from 'node:fs';
import { scan as scanRepo } from './scan.js';
import { formatScan, toJson } from './format.js';
import { parseArgs, UsageError } from './args.js';
import { filterGraves, sortGraves } from './filters.js';
import { showGrave } from './show.js';
import { GitMissing, NotARepo } from './git.js';
import { revive as reviveGrave } from './revive.js';
import { formatRevive, formatReviveJson } from './revive-format.js';
import { ReviveError } from './revive-errors.js';

function version() {
  return JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;
}

async function runScan(options, { cwd, out, err, scan }) {
  const { remotes, noGhosts, big, dying, sort, json, all } = options;
  const found = await scan(cwd, { remotes, ghosts: !noGhosts, warn: (w) => err.write(`${w}\n`) });
  const graves = sortGraves(filterGraves(found, { big, dying, all }), sort);
  out.write(json ? `${JSON.stringify(toJson(graves), null, 2)}\n` : formatScan(graves));
}

async function runRevive(args, { cwd, out, err, revive }) {
  const result = await revive(cwd, args.id, { warn: (w) => err.write(`${w}\n`) });
  out.write(args.options.json ? formatReviveJson(result) : formatRevive(result));
}

export async function run(argv, {
  cwd = process.cwd(), out = process.stdout, err = process.stderr, scan = scanRepo, revive = reviveGrave, env = process.env, ui = null,
} = {}) {
  if (argv.includes('--version')) {
    out.write(`${version()}\n`);
    return 0;
  }
  try {
    const args = parseArgs(argv);
    if (args.command === 'ward') return await (await import('./ward-cli.js')).runWard(args, { cwd, out, err, env });
    if (args.command === 'ui') {
      const start = ui ?? (await import('./ui-cli.js')).startUi;
      return await start({ cwd, out, err, ...args.options });
    }
    if (args.command === 'show') out.write(await showGrave(cwd, args.id, { warn: (w) => err.write(`${w}\n`) }));
    else if (args.command === 'revive') await runRevive(args, { cwd, out, err, revive });
    else await runScan(args.options, { cwd, out, err, scan });
    return 0;
  } catch (e) {
    err.write(`${e.message}\n`);
    return e instanceof UsageError || e instanceof ReviveError || e instanceof GitMissing || e instanceof NotARepo ? 1 : 2;
  }
}
