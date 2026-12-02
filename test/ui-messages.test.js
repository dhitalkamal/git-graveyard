import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as msg from '../src/ui/messages.js';
import { COLORS } from '../src/ui/palette.js';

test('[R8.1] zero graves says no graves found and git holds nothing it can raise', () => {
  assert.equal(msg.emptyAll(), 'no graves found. git holds nothing it can raise.');
});

test('[R8.2] an empty tab names the kind and offers all', () => {
  assert.deepEqual(msg.emptyTab('ward-snapshot'), { text: 'no ward snapshot graves.', action: 'Show all' });
});

test('[R8.3] a load failure says what happened and Run graveyard ui again', () => {
  assert.equal(msg.loadFailed('the server answered 500'), 'could not load graves: the server answered 500. Run graveyard ui again.');
  assert.equal(msg.loadFailed(), 'could not load graves: the server did not answer. Run graveyard ui again.');
});

test('[R8.4] [R8.5] detail and revive failures', () => {
  assert.equal(msg.detailFailed('timed out'), 'could not load the changes: timed out. The Overview tab still works.');
  assert.equal(msg.reviveFailed(403, 'bad token. Reload the page.'), 'this page is from an old run. Reload it.');
  assert.equal(msg.reviveFailed(409, 'cannot revive c:abc: object abc was pruned by git. Nothing was created.'),
    'cannot revive c:abc: object abc was pruned by git. Nothing was created.');
  assert.equal(msg.reviveFailed(0), 'the server did not answer. Nothing was raised. Run graveyard ui again.');
  assert.equal(msg.sceneOff('WebGL is not available'), '3D view is off: WebGL is not available. The list below has every grave.');
});

test('every message is ASCII', () => {
  const all = [msg.emptyAll(), msg.emptyTab('ghost-file').text, msg.loadFailed('x'), msg.detailFailed('x'),
    msg.reviveFailed(403), msg.reviveFailed(500, 'y'), msg.sceneOff('z')];
  for (const t of all) assert.match(t, /^[ -~]+$/);
});

test('[R10.2] style.css holds the same hex values as palette.js', () => {
  const css = readFileSync(new URL('../src/ui/style.css', import.meta.url), 'utf8').toLowerCase();
  const used = new Set(css.match(/#[0-9a-f]{6}\b/g));
  for (const [name, hex] of Object.entries(COLORS)) assert.ok(used.has(hex), `${name} ${hex} is in style.css`);
  for (const hex of used) assert.ok(Object.values(COLORS).includes(hex), `${hex} in style.css is in palette.js`);
});

test('[R8.3] a server message that already says what to do is not doubled', () => {
  assert.equal(msg.loadFailed('server error. Run graveyard ui again.'), 'could not load graves: server error. Run graveyard ui again.');
  assert.equal(msg.loadFailed('bad host. Open http://127.0.0.1:<port>/ in your own browser.'),
    'could not load graves: bad host. Open http://127.0.0.1:<port>/ in your own browser.');
});
