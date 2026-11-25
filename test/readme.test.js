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
  for (const planned of ['ward run', 'ward hook', 'ward install', 'ward list', 'ward delete', 'ward shim']) {
    assert.match(wards, new RegExp(planned), planned);
  }
  assert.match(wards, /planned/i);
  for (const limit of ['aliases', 'scripts', 'variables', 'merge --abort', 'sparse']) assert.match(wards, new RegExp(limit), limit);
  assert.match(wards, /estimate/i);
  assert.doesNotMatch(readme, /[^\x20-\x7e\n]/);
});
