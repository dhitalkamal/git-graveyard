import { readFileSync } from 'node:fs';
import { scan } from './scan.js';
import { formatScan } from './format.js';

function version() {
  return JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;
}

export async function run(argv, { cwd = process.cwd(), out = process.stdout, err = process.stderr } = {}) {
  if (argv.includes('--version')) {
    out.write(`${version()}\n`);
    return 0;
  }
  const [command = 'scan'] = argv;
  if (command === 'scan') {
    try {
      out.write(formatScan(await scan(cwd)));
      return 0;
    } catch (e) {
      err.write(`${e.message}\n`);
      return 2;
    }
  }
  err.write(`unknown command ${command}. Valid: scan\n`);
  return 1;
}
