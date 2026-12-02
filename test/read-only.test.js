import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { scan } from '../src/scan.js';
import { showGrave } from '../src/show.js';
import { revive } from '../src/revive.js';
import { buildDisasters } from './fixtures/disasters.js';
import { removeDir } from './fixtures/repo.js';
import { snapshot } from './fixtures/read-only-state.js';

const NOW = Date.UTC(2026, 10, 16, 12);
test('scan and show leave refs, reflogs, index, work tree and config unchanged', async () => {
  const fx = buildDisasters({ now: NOW });
  try {
    const before = snapshot(fx.dir);
    const graves = await scan(fx.dir, { now: NOW });
    assert.ok(graves.length >= 5);
    assert.deepEqual(snapshot(fx.dir), before, 'scan changed the repo');
    for (const g of graves) {
      await showGrave(fx.dir, g.id, { now: NOW });
      assert.deepEqual(snapshot(fx.dir), before, `show ${g.id} changed the repo`);
    }
  } finally {
    removeDir(fx.dir);
  }
});

test('scan in a cruft packed repo changes nothing either', async () => {
  const fx = buildDisasters({ now: NOW, packed: 'cruft' });
  try {
    const before = snapshot(fx.dir);
    await scan(fx.dir, { now: NOW });
    assert.deepEqual(snapshot(fx.dir), before);
  } finally {
    removeDir(fx.dir);
  }
});

function importsOf(file) {
  const text = readFileSync(file, 'utf8');
  return [...text.matchAll(/(?:from|import)\s*\(?\s*'(\.[^']+)'/g)].map((m) => join(file, '..', m[1]));
}

function reachable(entry) {
  const seen = new Set();
  const todo = [entry];
  while (todo.length) {
    const f = todo.pop();
    if (seen.has(f)) continue;
    seen.add(f);
    todo.push(...importsOf(f));
  }
  return seen;
}

test('no import path from scan.js or show.js to gitw.js', () => {
  const src = join(import.meta.dirname, '..', 'src');
  for (const entry of ['scan.js', 'show.js']) {
    const files = [...reachable(join(src, entry))];
    assert.ok(files.length > 5, `${entry} walk found only ${files.length} files`);
    assert.deepEqual(files.filter((f) => /gitw\.js$/.test(f)), [], entry);
  }
});

test('scan and show after a revive leave refs, index, config and work tree byte for byte unchanged', async () => {
  const fx = buildDisasters({ now: NOW });
  try {
    const graves = await scan(fx.dir, { now: NOW, warn: () => {} });
    for (const key of [fx.stash.sha, fx.ward.sha, fx.ghost.blob, fx.reset3.tip]) {
      await revive(fx.dir, graves.find((g) => g.key === key).id, { now: NOW, warn: () => {} });
    }
    const before = snapshot(fx.dir);
    const after = await scan(fx.dir, { now: NOW, warn: () => {} });
    assert.ok(after.some((g) => g.raisedOn), 'raised graves are in the scan');
    assert.deepEqual(snapshot(fx.dir), before, 'scan changed the repo');
    for (const g of after) {
      await showGrave(fx.dir, g.id, { now: NOW });
      assert.deepEqual(snapshot(fx.dir), before, `show ${g.id} changed the repo`);
    }
  } finally {
    removeDir(fx.dir);
  }
});
