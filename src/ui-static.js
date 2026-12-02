import { readFile } from 'node:fs/promises';

const UI = new URL('./ui/', import.meta.url);
const SRC = new URL('./', import.meta.url);

const TYPES = { js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', html: 'text/html; charset=utf-8' };

// url path -> file. an exact match is the only way in; nothing is joined from the request
const FILES = new Map([
  ['/app.js', new URL('app.js', UI)],
  ['/list-rows.js', new URL('list-rows.js', UI)],
  ['/style.css', new URL('style.css', UI)],
  ['/duration.js', new URL('duration.js', SRC)],
]);

export function hasStatic(path) {
  return FILES.has(path);
}

export async function sendStatic(path, res) {
  const file = FILES.get(path);
  const type = TYPES[path.split('.').pop()];
  res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(await readFile(file));
}
