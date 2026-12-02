import { UsageError } from './usage-error.js';

export const DEFAULT_PORT = 4747;

function readPort(text) {
  if (!/^\d+$/.test(text ?? '') || Number(text) < 1 || Number(text) > 65535) {
    throw new UsageError(`invalid port: ${text}. Use a number from 1 to 65535.`);
  }
  return Number(text);
}

export function parseUiArgs(args) {
  const out = { port: DEFAULT_PORT, open: true };
  for (let i = 0; i < args.length; i++) {
    const [flag, inline] = args[i].startsWith('--') ? args[i].split(/=(.*)/s) : [args[i]];
    if (flag === '--no-open' && inline === undefined) {
      out.open = false;
    } else if (flag === '--port') {
      const value = inline ?? args[++i];
      if (value === undefined) throw new UsageError('--port needs a number. Use --port 4747.');
      out.port = readPort(value);
    } else if (flag.startsWith('-')) {
      throw new UsageError(`unknown option ${args[i]}. Valid: --port, --no-open`);
    } else {
      throw new UsageError(`unexpected argument ${args[i]}. Run graveyard ui with options only.`);
    }
  }
  return out;
}
