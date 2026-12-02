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

test('docs/journal/03-ward.md has a ward entry that names the hooks of this repo and their run counts from hooks.json', () => {
  const journal = readFileSync(new URL('../docs/journal/03-ward.md', import.meta.url), 'utf8');
  const at = journal.indexOf(' - ward (branch feat/ward)');
  assert.ok(at !== -1, 'no ward entry');
  const entry = journal.slice(at);
  for (const hook of ['guard-git', 'style-check', 'tests-on-stop']) assert.match(entry, new RegExp(hook));
  assert.match(entry, /hooks\.json/);
  assert.match(entry, /not built/i);
  assert.match(entry, /Kiro features used/);
});

test('docs/journal/03-ward.md has a second ward entry that names run, hook and install, the hook run counts from hooks.json, the env -i run and what is not built', () => {
  const journal = readFileSync(new URL('../docs/journal/03-ward.md', import.meta.url), 'utf8');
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

const JOURNAL_HEADINGS = [
  '## 2026-11-16 - foundation',
  '## 2026-11-16 - agent hooks',
  '## 2026-11-16 - scope hooks to this repo',
  '## 2026-11-16 - hook PATH and symlinked temp dirs',
  '## 2026-11-16 - live hook check in the Kiro Crew chat',
  '## 2026-11-21 - scanner (branch feat/scanner)',
  '## 2026-11-21 - revive',
  '## 2026-11-25 - ward (branch feat/ward)',
  '## 2026-12-01 - ward, part 2: run, hook and install (branch feat/ward)',
  '## 2026-12-02 - cemetery ui (branch feat/ui)',
  '## 2026-12-02 - scene polish (branch feat/scene-polish)',
  '## 2026-12-02 - readme (branch chore/readme)',
];

function journalParts() {
  const index = readFileSync(new URL('../docs/build-journal.md', import.meta.url), 'utf8');
  const names = [...index.matchAll(/\]\((journal\/[^)]+\.md)\)/g)].map((m) => m[1]);
  return { index, names, texts: names.map((n) => readFileSync(new URL(`../docs/${n}`, import.meta.url), 'utf8')) };
}

test('docs/build-journal.md is a short index that links the journal parts, each under 500 lines', () => {
  const { index, names, texts } = journalParts();
  assert.ok(index.split('\n').length < 60, 'index is short');
  assert.ok(names.length >= 4, 'at least four parts are linked');
  texts.forEach((t, i) => assert.ok(t.split('\n').length < 500, `${names[i]} is under 500 lines`));
});

test('the journal parts keep every entry, in order', () => {
  const all = journalParts().texts.join('\n');
  let from = 0;
  for (const h of JOURNAL_HEADINGS) {
    const at = all.indexOf(`\n${h}\n`, from);
    assert.ok(at !== -1, `missing or out of order: ${h}`);
    from = at;
  }
});

test('no docs file holds an absolute home path', () => {
  const { index, texts } = journalParts();
  for (const t of [index, ...texts]) assert.doesNotMatch(t, /\/Users\/|\/home\/[a-z]/);
});

test('ward tasks-2.md says why sections 11 and 12 and task 15.3 are unticked', () => {
  const text = readFileSync(new URL('../.kiro/specs/ward/tasks-2.md', import.meta.url), 'utf8');
  const note = (title) => {
    const at = text.indexOf(title);
    assert.ok(at !== -1, `no ${title}`);
    return text.slice(at, at + 700).split('\n').slice(0, 8).join('\n');
  };
  assert.match(note('## 11. The shim'), /Status: not built\. .*cut line/s);
  assert.match(note('## 12. List and delete'), /Status: not built\. .*(time|cut)/s);
  assert.match(note('- [ ] 15.3 a real run'), /Status: not done\. .*(shim|by hand)/s);
  assert.match(text, /README, Wards/);
});
