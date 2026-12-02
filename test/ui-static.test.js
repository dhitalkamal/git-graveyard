import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer } from '../src/ui-server.js';
import { makeRepo, removeDir } from './fixtures/repo.js';
import { get } from './fixtures/ui-http.js';

let dir;
let ui;
before(async () => {
  dir = makeRepo();
  ui = await startServer({ dir, port: 0 });
});
after(async () => {
  await ui.close();
  removeDir(dir);
});

test('GET /app.js and the files it imports answer javascript', async () => {
  for (const name of ['/app.js', '/list-rows.js', '/duration.js']) {
    const r = await get(ui.port, name);
    assert.equal(r.status, 200, name);
    assert.match(r.headers['content-type'], /^text\/javascript/, name);
  }
});

test('GET /style.css answers css and an unknown name is 404', async () => {
  assert.match((await get(ui.port, '/style.css')).headers['content-type'], /^text\/css/);
  assert.equal((await get(ui.port, '/nope.js')).status, 404);
});
