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

test('docs/build-journal.md has a ward entry that names the hooks of this repo and their run counts from hooks.json', () => {
  const journal = readFileSync(new URL('../docs/build-journal.md', import.meta.url), 'utf8');
  const at = journal.indexOf(' - ward (branch feat/ward)');
  assert.ok(at !== -1, 'no ward entry');
  const entry = journal.slice(at);
  for (const hook of ['guard-git', 'style-check', 'tests-on-stop']) assert.match(entry, new RegExp(hook));
  assert.match(entry, /hooks\.json/);
  assert.match(entry, /not built/i);
  assert.match(entry, /Kiro features used/);
});

test('docs/build-journal.md has a second ward entry that names run, hook and install, the hook run counts from hooks.json, the env -i run and what is not built', () => {
  const journal = readFileSync(new URL('../docs/build-journal.md', import.meta.url), 'utf8');
  const at = journal.indexOf('## 2026-12-01 - ward, part 2');
  assert.ok(at !== -1, 'no part 2 entry');
  const entry = journal.slice(at);
  for (const word of ['ward run', 'ward hook', 'ward install']) assert.match(entry, new RegExp(word), word);
  for (const hook of ['guard-git', 'style-check', 'tests-on-stop']) assert.match(entry, new RegExp(hook), hook);
  assert.match(entry, /hooks\.json/);
  assert.match(entry, /env -i/);
  assert.match(entry, /Not built: .*shim/s);
  assert.match(entry, /ward list/);
  assert.match(entry, /ward delete/);
  assert.match(entry, /What the tests found/);
});

test("scanner requirements.md and design.md name 'ward snapshot:' and 'detached at'", () => {
  for (const name of ['requirements.md', 'design.md']) {
    const text = read(name);
    assert.match(text, /ward snapshot:/, `${name} names the reason subject`);
    assert.match(text, /detached at/, `${name} names the detached body`);
  }
});

test('design-2.md has a Changes from the first design section that names the unreadable-files fix and the promise tag rule', () => {
  const text = readFileSync(new URL('../.kiro/specs/ward/design-2.md', import.meta.url), 'utf8');
  const at = text.indexOf('## Changes from the first design');
  assert.ok(at !== -1, 'no section');
  const section = text.slice(at);
  assert.match(section, /unreadable/);
  assert.match(section, /could not read/);
  assert.match(section, /ward-shim\.js/);
  assert.match(section, /ward-list\.js/);
  assert.match(section, /ward-exec\.js/);
  const guard = readFileSync(new URL('../.kiro/specs/ward/design.md', import.meta.url), 'utf8');
  assert.match(guard, /unreadable/);
});
