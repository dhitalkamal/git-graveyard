import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');

test('README.md has a Wards section that names what is built, what is planned, GRAVEYARD_NOW and the limits', () => {
  const at = readme.indexOf('## Wards');
  assert.ok(at !== -1, 'no Wards section');
  const wards = readme.slice(at);
  assert.match(wards, /graveyard ward snapshot/);
  assert.match(wards, /GRAVEYARD_NOW/);
  const split = wards.search(/^Planned, not built yet/m);
  assert.ok(split !== -1, 'no Planned paragraph');
  const built = wards.slice(0, split);
  const planned = wards.slice(split, wards.indexOf('\n\n', split));
  for (const name of ['ward run', 'ward hook', 'ward install --kiro']) assert.match(built, new RegExp(name), `${name} is built`);
  for (const name of ['ward run', 'ward hook', 'ward install']) assert.doesNotMatch(planned, new RegExp(name), `${name} is not planned`);
  for (const name of ['ward shim', 'ward list', 'ward delete']) assert.match(planned, new RegExp(name), `${name} is planned`);
  assert.match(built, /GRAVEYARD_WARD_TIMEOUT_MS/);
  assert.match(built, /graveyard ward hook \|\| true/);
  for (const limit of ['aliases', 'scripts', 'variables', 'merge --abort', 'sparse']) assert.match(wards, new RegExp(limit), limit);
  assert.match(wards, /estimate/i);
  assert.doesNotMatch(readme, /[^\x20-\x7e\n]/);
});

test('README.md has a Cemetery section that names the command, the flags, what each look means and the estimate label', () => {
  const at = readme.indexOf('## Cemetery');
  assert.ok(at !== -1, 'no Cemetery section');
  const end = readme.indexOf('\n## ', at + 1);
  const ui = readme.slice(at, end === -1 ? undefined : end);
  for (const word of ['graveyard ui', '4747', '--port', '--no-open', '127.0.0.1', 'token', 'estimate', 'reduced motion',
    'shield', 'cross', 'urn', 'obelisk', 'taller', 'crack', 'lean', 'red', 'beam', 'docs/screenshots/', 'list']) {
    assert.ok(ui.includes(word), `Cemetery names ${word}`);
  }
  assert.match(ui, /side-by-side/, 'says the diff is unified only');
});
