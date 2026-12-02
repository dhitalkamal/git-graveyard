import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { route, sendJson } from './ui-routes.js';
import { staticFor, sendStatic } from './ui-static.js';
import { randomBytes } from 'node:crypto';
import { checkRequest } from './ui-guard.js';

const INDEX = new URL('./ui/index.html', import.meta.url);

const SAFE = {
  'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; "
    + "connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
};

async function handle(req, res, ctx) {
  for (const [k, v] of Object.entries(SAFE)) res.setHeader(k, v);
  const path = req.url.split('?')[0];
  const refused = checkRequest({
    method: req.method, path, host: req.headers.host, origin: req.headers.origin, token: req.headers['x-graveyard-token'],
  }, ctx);
  if (refused) {
    if (refused.headers) for (const [k, v] of Object.entries(refused.headers)) res.setHeader(k, v);
    sendJson(res, refused.status, { error: refused.error });
    return;
  }
  if (await route(req, res, ctx)) return;
  if (req.method === 'GET' && staticFor(path)) return sendStatic(path, res);
  if (req.method === 'GET' && req.url === '/') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end((await readFile(INDEX, 'utf8')).replace('__GRAVEYARD_TOKEN__', ctx.token));
    return;
  }
  sendJson(res, 404, { error: 'not found. Open the page at /.' });
}

export function startServer({ dir = process.cwd(), port = 0, now = Date.now, scan, revive } = {}) {
  const ctx = { dir, now, scan, revive, port: 0, token: randomBytes(32).toString('hex') };
  const server = createServer((req, res) => {
    handle(req, res, ctx).catch(() => {
      sendJson(res, 500, { error: 'server error. Run graveyard ui again.' });
    });
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => {
      ctx.port = server.address().port;
      resolve({
        server,
        port: ctx.port,
        token: ctx.token,
        close: () => new Promise((done) => { server.close(() => done()); server.closeAllConnections(); }),
      });
    });
  });
}
