import { scan as scanRepo } from './scan.js';
import { toJson } from './format.js';
import { readId, findOne, graveDetail } from './ui-detail.js';

export function sendJson(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}

async function listGraves(res, { dir, now, scan = scanRepo }) {
  const at = now();
  const graves = await scan(dir, { now: at, warn() {} });
  sendJson(res, 200, { generatedAt: at, graves: toJson(graves) });
}

async function oneGrave(res, raw, { dir, now, scan = scanRepo }) {
  const id = readId(raw);
  if (!id) return sendJson(res, 404, { error: 'not a grave id. Reload the page to see the graves.' });
  const found = findOne(await scan(dir, { now: now(), warn() {} }), id);
  if (!found.grave) return sendJson(res, found.status, found.body);
  return sendJson(res, 200, await graveDetail(dir, found.grave));
}

const ONE = /^\/api\/graves\/([^/]+)$/;

// returns true when the request was an api request and has been answered
export async function route(req, res, ctx) {
  const path = req.url.split('?')[0];
  if (req.method === 'GET' && path === '/api/graves') {
    await listGraves(res, ctx);
    return true;
  }
  const one = path.match(ONE);
  if (req.method === 'GET' && one) {
    await oneGrave(res, one[1], ctx);
    return true;
  }
  return false;
}
