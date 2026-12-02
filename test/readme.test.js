import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');

function section(heading, level) {
  const at = readme.indexOf(heading);
  assert.ok(at !== -1, `no ${heading} section`);
  const next = readme.slice(at + heading.length).search(new RegExp(`^#{1,${level}} `, 'm'));
  return readme.slice(at, next === -1 ? undefined : at + heading.length + next);
}

test('README.md has a Wards section that names what is built, what is not built, GRAVEYARD_NOW and the limits', () => {
  const wards = section('## Wards', 2);
  assert.match(wards, /graveyard ward snapshot/);
  assert.match(wards, /GRAVEYARD_NOW/);
  const shim = section('### Git shim', 3);
  assert.match(shim, /Not built/);
  for (const name of ['ward list', 'ward delete']) assert.match(shim, new RegExp(name), `${name} is not built`);
  for (const name of ['ward run', 'ward hook', 'ward install --kiro', 'ward install --claude']) {
    assert.match(wards, new RegExp(name), `${name} is built`);
    assert.doesNotMatch(shim, new RegExp(name), `${name} is not in the not-built part`);
  }
  assert.match(wards, /GRAVEYARD_WARD_TIMEOUT_MS/);
  assert.match(wards, /graveyard ward hook \|\| true/);
  const limits = section('### Limits', 3);
  for (const limit of ['aliases', 'scripts', 'variables', 'merge --abort', 'sparse']) assert.match(limits, new RegExp(limit), limit);
  assert.match(readme, /estimate/i);
  assert.doesNotMatch(readme, /[^\x20-\x7e\n]/);
});

test('README.md documents graveyard ui: the command, the flags, what each look means and the estimate label', () => {
  const ui = section('### graveyard ui', 3);
  for (const word of ['graveyard ui', '4747', '--port', '--no-open', '127.0.0.1', 'token', 'estimate', 'reduced motion',
    'shield', 'cross', 'urn', 'obelisk', 'taller', 'crack', 'lean', 'red', 'beam', 'docs/screenshots/', 'list']) {
    assert.ok(ui.includes(word), `ui section names ${word}`);
  }
  assert.match(ui, /side-by-side/, 'says the diff is unified only');
});

test('README.md keeps the eleven sections in the asked order', () => {
  const heads = ['# git-graveyard', '## The 2 AM story', '## Try it in 60 seconds', '## What it finds', '## Commands',
    '## Why reviving is safe', '## Wards', '## How it works', '## Built with Kiro', '## License'];
  const at = heads.map((h) => readme.indexOf(h));
  assert.ok(at.every((i) => i !== -1), `missing heading: ${heads.filter((h, i) => at[i] === -1)}`);
  assert.deepEqual(at, [...at].sort((a, b) => a - b));
  assert.ok(readme.indexOf('![') > at[0] && readme.indexOf('![') < at[1], 'screenshot sits before the story');
});
