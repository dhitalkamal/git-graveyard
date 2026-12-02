import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cardText, idAt, cardPlace } from '../src/ui/pick.js';

const DAY = 86400000;
const grave = (over = {}) => ({
  id: 'c:abc1234', kind: 'lost-commits', headline: 'add payment retries', killer: 'git reset --hard',
  diedAt: '2026-11-16T10:30:00.000Z', seenAt: null, totals: { files: 2, added: 30, removed: 4 },
  timeLeft: { ms: 10 * DAY }, ...over,
});

test('[R5.2] [R5.6] cardText has headline, kind tag, files and lines, and the estimate label', () => {
  assert.deepEqual(cardText(grave()), [
    'add payment retries', '[lost] lost commits', '2 files, +30 -4', 'time left: about 10 days (estimate)',
  ]);
});

test('[R10.4] dying graves say dying; raised graves say raised on the branch', () => {
  assert.deepEqual(cardText(grave({ timeLeft: { ms: DAY } })).slice(3), ['time left: about 1 day (estimate)', 'dying']);
  assert.deepEqual(cardText(grave({ raisedOn: 'graveyard/x', state: 'raised', timeLeft: { ms: DAY } })).slice(3), ['raised on graveyard/x']);
});

test('instanceId and shape give back the grave id', () => {
  const meshes = { slab: { userData: { ids: ['c:1', 'c:2'] } }, urn: { userData: { ids: ['s:9'] } } };
  assert.equal(idAt(meshes, { object: meshes.slab, instanceId: 1 }), 'c:2');
  assert.equal(idAt(meshes, { object: meshes.urn, instanceId: 0 }), 's:9');
  assert.equal(idAt(meshes, { object: meshes.urn, instanceId: 4 }), null);
  assert.equal(idAt(meshes, { object: {}, instanceId: 0 }), null);
  assert.equal(idAt(meshes, null), null);
});

test('the card stays inside the window', () => {
  assert.deepEqual(cardPlace({ x: 100, y: 100 }, { w: 200, h: 80 }, { w: 1000, h: 800 }), { left: 116, top: 116 });
  assert.deepEqual(cardPlace({ x: 990, y: 790 }, { w: 200, h: 80 }, { w: 1000, h: 800 }), { left: 774, top: 694 });
});
