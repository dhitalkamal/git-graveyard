import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (name) => readFileSync(new URL(`../.kiro/specs/scanner/${name}`, import.meta.url), 'utf8');

test('scanner requirements.md and design.md name raisedOn, --all and the trailer for-each-ref line', () => {
  const req = read('requirements.md');
  const design = read('design.md');
  for (const [name, text] of [['requirements.md', req], ['design.md', design]]) {
    assert.match(text, /raisedOn/, `${name} names raisedOn`);
    assert.match(text, /--all/, `${name} names --all`);
  }
  assert.match(design, /Graveyard-Revived,valueonly,unfold/);
  assert.match(design, /refs\/heads\/graveyard\//);
  assert.match(design, /raisedOn: string \| null/);
  assert.match(design, /step 10|10\. Fill the record defaults, mark raised graves/);
  assert.match(req, /raised/);
});
