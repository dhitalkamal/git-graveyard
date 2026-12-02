import { snapshot } from '../../src/ward-snapshot.js';

// usage: node run-snapshot.js <repo dir> <guarded command>; the caller sets GRAVEYARD_NOW and the git env
const [dir, command] = process.argv.slice(2);
const r = await snapshot({ dir, guarded: command, env: process.env });
if (!r.made) {
  process.stderr.write(`nothing saved in ${dir}: ${r.why}. Put a change in the work tree first.\n`);
  process.exit(1);
}
process.stdout.write(`${JSON.stringify({ sha: r.sha, id: r.id })}\n`);
