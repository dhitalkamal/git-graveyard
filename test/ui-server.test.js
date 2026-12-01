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

test('[R2.1] the server address is 127.0.0.1 and GET / answers 200 html', async () => {
  assert.equal(ui.server.address().address, '127.0.0.1');
  const r = await get(ui.port, '/', { headers: { Host: `127.0.0.1:${ui.port}` } });
  assert.equal(r.status, 200);
  assert.match(r.headers['content-type'], /^text\/html/);
  assert.match(r.text, /<title>git-graveyard<\/title>/);
});

test('[R2.7] only ui-server.js imports a network module, and it never calls listen without 127.0.0.1', async () => {
  const { readdirSync, readFileSync } = await import('node:fs');
  const src = new URL('../src/', import.meta.url);
  for (const f of readdirSync(src).filter((n) => n.endsWith('.js'))) {
    const text = readFileSync(new URL(f, src), 'utf8');
    const net = /(?:from|import) '(?:node:)?(?:http|https|net|dns|tls|dgram)'/.test(text);
    assert.equal(net, f === 'ui-server.js', f);
  }
  assert.match(readFileSync(new URL('ui-server.js', src), 'utf8'), /listen\(port, '127\.0\.0\.1'/);
});
