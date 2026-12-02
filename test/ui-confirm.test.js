import { test } from 'node:test';
import assert from 'node:assert/strict';
import { confirmText, createRaise } from '../src/ui/confirm.js';

const grave = { id: 'c:abc1234', headline: 'add payment retries', branchBase: 'graveyard/lost-commits-abc1234' };

test('[R4.2] confirmText names the grave and the branch base, and says what stays the same', () => {
  assert.deepEqual(confirmText(grave), {
    title: 'Raise "add payment retries"?',
    body: 'This makes a new branch starting with graveyard/lost-commits-abc1234 and changes nothing else. HEAD, your files and the index stay as they are.',
    yes: 'Raise',
    no: 'Cancel',
  });
});

function harness(answer = { ok: true, status: 200, body: { branch: 'graveyard/lost-commits-abc1234', next: ['git switch x'] } }) {
  const sent = [];
  let release;
  const gate = new Promise((r) => { release = r; });
  const states = [];
  const raise = createRaise({
    send: async (id) => { sent.push(id); await gate; return answer; },
    onChange: (s) => states.push(s.phase),
  });
  return { raise, sent, states, release };
}

test('[R4.3] Cancel and Escape send nothing', async () => {
  const h = harness();
  h.raise.ask(grave);
  assert.equal(h.raise.get().phase, 'asking');
  h.raise.cancel();
  assert.equal(h.raise.get().phase, 'idle');
  h.raise.ask(grave);
  h.raise.key('Escape');
  assert.equal(h.raise.get().phase, 'idle');
  assert.deepEqual(h.sent, []);
});

test('[R4.3] [R4.7] Raise sends once; a second Raise while sending sends nothing; the button is off while sending', async () => {
  const h = harness();
  assert.equal(h.raise.get().disabled, false);
  h.raise.ask(grave);
  const first = h.raise.confirm();
  assert.equal(h.raise.get().phase, 'sending');
  assert.equal(h.raise.get().disabled, true);
  h.raise.confirm();
  h.raise.ask(grave);
  h.raise.key('Escape');
  assert.equal(h.raise.get().phase, 'sending');
  h.release();
  await first;
  assert.deepEqual(h.sent, ['c:abc1234']);
  assert.equal(h.raise.get().phase, 'done');
  assert.equal(h.raise.get().disabled, false);
  assert.deepEqual(h.states, ['asking', 'sending', 'done']);
});

test('confirm without asking first sends nothing', async () => {
  const h = harness();
  await h.raise.confirm();
  assert.deepEqual(h.sent, []);
  assert.equal(h.raise.get().phase, 'idle');
});
