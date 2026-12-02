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

const CSP = "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'";

test('[R2.8] every answer has the Content-Security-Policy header with default-src self', async () => {
  const host = { Host: `127.0.0.1:${ui.port}` };
  for (const [path, opts] of [['/', {}], ['/app.js', {}], ['/api/graves', {}], ['/nope', {}], ['/', { headers: { Host: 'evil' } }],
    ['/api/graves', { method: 'DELETE' }], ['/vendor/three/three.core.js', {}]]) {
    const r = await get(ui.port, path, { headers: host, ...opts });
    assert.equal(r.headers['content-security-policy'], CSP, path);
    assert.equal(r.headers['x-content-type-options'], 'nosniff', path);
    assert.equal(r.headers['referrer-policy'], 'no-referrer', path);
  }
});

test('[R2.3] GET / carries the token in a meta tag and two runs give two tokens', async () => {
  const page = (await get(ui.port, '/', { headers: { Host: `127.0.0.1:${ui.port}` } })).text;
  assert.match(ui.token, /^[0-9a-f]{64}$/);
  assert.ok(page.includes(`<meta name="graveyard-token" content="${ui.token}">`));
  assert.doesNotMatch(page, /__GRAVEYARD_TOKEN__/);
  const other = await startServer({ dir, port: 0 });
  try {
    assert.notEqual(other.token, ui.token);
  } finally {
    await other.close();
  }
});

test('[R2.7] [R2.8] page files hold no inline script, no style attribute, no remote address and only ASCII', async () => {
  const { readdirSync, readFileSync } = await import('node:fs');
  const dirUrl = new URL('../src/ui/', import.meta.url);
  for (const f of readdirSync(dirUrl)) {
    const text = readFileSync(new URL(f, dirUrl), 'utf8');
    assert.doesNotMatch(text, /https?:\/\//, f);
    assert.match(text, /^[\n -~]*$/, f);
    if (f.endsWith('.html')) {
      assert.doesNotMatch(text, /<script(?![^>]*\bsrc=)[^>]*>/, f);
      assert.doesNotMatch(text, /\sstyle=|\son[a-z]+=|<style/i, f);
      assert.doesNotMatch(text, /importmap/, f);
    }
    if (f.endsWith('.js')) assert.doesNotMatch(text, /innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval\(|new Function/, f);
  }
});
