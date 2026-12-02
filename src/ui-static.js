import { readFile } from 'node:fs/promises';

const UI = new URL('./ui/', import.meta.url);
const SRC = new URL('./', import.meta.url);

const TYPES = { js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8' };

// name in src/ui -> served at /<name>. index.html is served at / by the server
export const UI_FILES = {
  'app.js': new URL('app.js', UI),
  'list-rows.js': new URL('list-rows.js', UI),
  'style.css': new URL('style.css', UI),
};

// shared pure files that the page imports from src
const SHARED = { 'duration.js': new URL('duration.js', SRC) };

// url path -> file. an exact match is the only way in; nothing is joined from the request
const FILES = new Map(Object.entries({ ...UI_FILES, ...SHARED }).map(([name, url]) => [`/${name}`, url]));

export const staticFor = (path) => FILES.get(path) ?? null;

export async function sendStatic(path, res) {
  const type = TYPES[path.split('.').pop()];
  res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(await readFile(FILES.get(path)));
}
