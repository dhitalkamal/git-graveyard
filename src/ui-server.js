import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { route, sendJson } from './ui-routes.js';
import { hasStatic, sendStatic } from './ui-static.js';

const INDEX = new URL('./ui/index.html', import.meta.url);

async function handle(req, res, ctx) {
  if (await route(req, res, ctx)) return;
  const path = req.url.split('?')[0];
  if (req.method === 'GET' && hasStatic(path)) return sendStatic(path, res);
  if (req.method === 'GET' && req.url === '/') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(await readFile(INDEX));
    return;
  }
  sendJson(res, 404, { error: 'not found. Open the page at /.' });
}

export function startServer({ dir = process.cwd(), port = 0, now = Date.now } = {}) {
  const ctx = { dir, now };
  const server = createServer((req, res) => {
    handle(req, res, ctx).catch(() => {
      sendJson(res, 500, { error: 'server error. Run graveyard ui again.' });
    });
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => {
      resolve({
        server,
        port: server.address().port,
        close: () => new Promise((done) => { server.close(() => done()); server.closeAllConnections(); }),
      });
    });
  });
}
