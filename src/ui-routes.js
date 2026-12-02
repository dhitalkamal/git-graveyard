import { scan as scanRepo } from './scan.js';
import { toJson } from './format.js';

export function sendJson(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}

async function listGraves(res, { dir, now, scan = scanRepo }) {
  const at = now();
  const graves = await scan(dir, { now: at, warn() {} });
  sendJson(res, 200, { generatedAt: at, graves: toJson(graves) });
}

// returns true when the request was an api request and has been answered
export async function route(req, res, ctx) {
  const path = req.url.split('?')[0];
  if (req.method === 'GET' && path === '/api/graves') {
    await listGraves(res, ctx);
    return true;
  }
  return false;
}
