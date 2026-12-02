import { openRepo } from './repo.js';
import { startServer } from './ui-server.js';
import { openUrl } from './ui-open.js';

const untilSigint = () => new Promise((resolve) => process.once('SIGINT', resolve));

export async function startUi({
  cwd, out, err, port, open, opener = openUrl, wait = untilSigint,
}) {
  await openRepo(cwd);
  let ui;
  try {
    ui = await startServer({ dir: cwd, port });
  } catch (e) {
    if (e.code !== 'EADDRINUSE') throw e;
    err.write(`port ${port} is in use. Run graveyard ui --port <other>.\n`);
    return 1;
  }
  const url = `http://127.0.0.1:${ui.port}/`;
  out.write(`graveyard ui: ${url} (Ctrl-C to stop)\n`);
  if (open) {
    try {
      await opener(url);
    } catch {
      err.write(`could not open a browser. Open ${url} yourself.\n`);
    }
  }
  await wait();
  await ui.close();
  return 0;
}
