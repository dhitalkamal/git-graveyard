import { timingSafeEqual } from 'node:crypto';

const REVIVE = /^\/api\/graves\/[^/]+\/revive$/;

// the host header must name this server on its real port; this stops dns rebinding
export function checkHost(host, port) {
  return host === `127.0.0.1:${port}` || host === `localhost:${port}`;
}

function sameToken(given, want) {
  if (typeof given !== 'string') return false;
  const a = Buffer.from(given);
  const b = Buffer.from(want);
  return a.length === b.length && timingSafeEqual(a, b);
}

const refuse = (status, error, headers) => ({ status, error, ...(headers ? { headers } : {}) });

// null when the request may go on, else { status, error, headers? }
export function checkRequest({ method, path, host, origin, token }, { port, token: want }) {
  if (!checkHost(host, port)) return refuse(403, 'bad host. Open http://127.0.0.1:<port>/ in your own browser.');
  if (method === 'GET' || method === 'HEAD') return null;
  if (method !== 'POST') return refuse(405, 'method not allowed. Use GET.', { Allow: 'GET, HEAD, POST' });
  if (!REVIVE.test(path)) return refuse(404, 'not found. Open the page at /.');
  if (origin !== undefined && origin !== `http://${host}`) return refuse(403, 'bad origin. Open the page from graveyard ui.');
  if (!sameToken(token, want)) return refuse(403, 'bad token. Reload the page.');
  return null;
}
