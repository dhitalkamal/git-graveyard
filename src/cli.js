import { readFileSync } from 'node:fs';
import { scan } from './scan.js';
import { formatScan } from './format.js';
import { parseArgs, UsageError } from './args.js';

function version() {
  return JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;
}

export async function run(argv, { cwd = process.cwd(), out = process.stdout, err = process.stderr } = {}) {
  if (argv.includes('--version')) {
    out.write(`${version()}\n`);
    return 0;
  }
  let args;
  try {
    args = parseArgs(argv);
  } catch (e) {
    if (!(e instanceof UsageError)) throw e;
    err.write(`${e.message}\n`);
    return 1;
  }
  try {
    const { remotes, noGhosts } = args.options;
    out.write(formatScan(await scan(cwd, { remotes, ghosts: !noGhosts })));
    return 0;
  } catch (e) {
    err.write(`${e.message}\n`);
    return 2;
  }
}
