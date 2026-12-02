import { test } from 'node:test';
import assert from 'node:assert/strict';
import { confirmText, createRaise, resultView } from '../src/ui/confirm.js';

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

test('[R4.5] after done the panel result has the branch and the commands from the server, in order', () => {
  const next = ['git switch graveyard/lost-commits-abc1234', 'git diff HEAD...graveyard/lost-commits-abc1234', 'git cherry-pick abc1234'];
  assert.deepEqual(resultView({ phase: 'done', answer: { ok: true, status: 200, body: { branch: 'graveyard/lost-commits-abc1234', next } } }), {
    line: 'raised on graveyard/lost-commits-abc1234', commands: next, error: null,
  });
});

test('[R4.6] [R8.5] a 403 gives the old run text; other failures give the server message; nothing else shows a result', () => {
  assert.deepEqual(resultView({ phase: 'failed', answer: { ok: false, status: 403, body: { error: 'bad token. Reload the page.' } } }),
    { line: null, commands: [], error: 'this page is from an old run. Reload it.' });
  assert.deepEqual(resultView({ phase: 'failed', answer: { ok: false, status: 409, body: { error: 'cannot revive c:abc: pruned.' } } }).error,
    'cannot revive c:abc: pruned.');
  assert.equal(resultView({ phase: 'failed', answer: { ok: false, status: 0, body: {} } }).error,
    'the server did not answer. Nothing was raised. Run graveyard ui again.');
  for (const phase of ['idle', 'asking', 'sending']) assert.equal(resultView({ phase, answer: null }), null);
});

test('[R4.6] a failed revive never calls the raised step', async () => {
  const raised = [];
  const raise = createRaise({ send: async () => ({ ok: false, status: 409, body: { error: 'x' } }) });
  raise.ask(grave);
  const answer = await raise.confirm();
  if (answer.ok) raised.push(1);
  assert.equal(raise.get().phase, 'failed');
  assert.deepEqual(raised, []);
});
