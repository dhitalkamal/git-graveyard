import { test } from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { parseCommit, parseTree } from '../src/objects.js';

const hex = fc.stringMatching(/^[0-9a-f]{40}$/);
const name = fc.stringMatching(/^[A-Za-z][A-Za-z .-]{0,20}[A-Za-z]$/);
const email = fc.stringMatching(/^[a-z]{1,8}@[a-z]{1,8}\.com$/);
const ident = fc.record({ name, email, time: fc.integer({ min: 0, max: 4e9 }) });
const line = fc.string({ minLength: 1, maxLength: 40 }).filter((s) => !s.includes('\n') && s.trim() === s && s);

function rawCommit(c) {
  const id = (k, p) => `${k} ${p.name} <${p.email}> ${p.time} +0000`;
  const head = [`tree ${c.tree}`, ...c.parents.map((p) => `parent ${p}`), id('author', c.author), id('committer', c.committer)];
  if (c.signed) head.push('gpgsig -----BEGIN SSH SIGNATURE-----', ' abc', ' -----END SSH SIGNATURE-----');
  return Buffer.from(`${head.join('\n')}\n\n${c.subject}\n${c.body ? `\n${c.body}\n` : ''}`);
}

test('property: generated commit objects parse back to their parts', () => {
  fc.assert(
    fc.property(
      fc.record({
        tree: hex, parents: fc.array(hex, { maxLength: 3 }), author: ident, committer: ident,
        subject: line, body: fc.option(line, { nil: '' }), signed: fc.boolean(),
      }),
      (c) => {
        const p = parseCommit(rawCommit(c));
        assert.equal(p.tree, c.tree);
        assert.deepEqual(p.parents, c.parents);
        assert.deepEqual({ ...p.author }, { ...c.author, time: c.author.time * 1000 });
        assert.equal(p.committer.time, c.committer.time * 1000);
        assert.equal(p.subject, c.subject);
        assert.equal(p.body, c.body);
      },
    ),
  );
});

const mode = fc.constantFrom('100644', '100755', '40000', '120000', '160000');
const fileName = fc.string({ minLength: 1, maxLength: 20 }).filter((s) => !/[\0/]/.test(s));

test('property: generated tree objects parse back to their entries', () => {
  fc.assert(
    fc.property(fc.uniqueArray(fc.record({ mode, name: fileName, sha: hex }), { selector: (e) => e.name, maxLength: 20 }), (entries) => {
      const buf = Buffer.concat(entries.map((e) => Buffer.concat([
        Buffer.from(`${e.mode} ${e.name}\0`), Buffer.from(e.sha, 'hex'),
      ])));
      assert.deepEqual(parseTree(buf).map((e) => ({ ...e })), entries.map((e) => ({ ...e })));
    }),
  );
});
