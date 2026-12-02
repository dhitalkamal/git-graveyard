import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const UI = new URL('./ui/', import.meta.url);
const SRC = new URL('./', import.meta.url);

const TYPES = { js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8' };

// name in src/ui -> served at /<name>. index.html is served at / by the server
export const UI_FILES = {
  'api.js': new URL('api.js', UI),
  'app.js': new URL('app.js', UI),
  'changes-view.js': new URL('changes-view.js', UI),
  'confirm.js': new URL('confirm.js', UI),
  'controls.js': new URL('controls.js', UI),
  'diff-view.js': new URL('diff-view.js', UI),
  'effects.js': new URL('effects.js', UI),
  'epitaph.js': new URL('epitaph.js', UI),
  'framing.js': new URL('framing.js', UI),
  'glow.js': new URL('glow.js', UI),
  'lantern.js': new URL('lantern.js', UI),
  'layout.js': new URL('layout.js', UI),
  'list-rows.js': new URL('list-rows.js', UI),
  'list.js': new URL('list.js', UI),
  'messages.js': new URL('messages.js', UI),
  'motion.js': new URL('motion.js', UI),
  'night.js': new URL('night.js', UI),
  'palette.js': new URL('palette.js', UI),
  'panel-view.js': new URL('panel-view.js', UI),
  'panel.js': new URL('panel.js', UI),
  'pick.js': new URL('pick.js', UI),
  'raise-view.js': new URL('raise-view.js', UI),
  'result-view.js': new URL('result-view.js', UI),
  'scene-boot.js': new URL('scene-boot.js', UI),
  'scene.js': new URL('scene.js', UI),
  'state.js': new URL('state.js', UI),
  'stones.js': new URL('stones.js', UI),
  'style.css': new URL('style.css', UI),
  'visual.js': new URL('visual.js', UI),
};

// shared pure files that the page imports from src
const SHARED = { 'duration.js': new URL('duration.js', SRC), 'sort.js': new URL('sort.js', SRC) };

// three's exports map hides package.json; its main file sits in build/
const THREE = new URL('../', pathToFileURL(createRequire(import.meta.url).resolve('three')));
const VENDOR = {
  'vendor/three/three.module.js': new URL('build/three.module.js', THREE),
  'vendor/three/three.core.js': new URL('build/three.core.js', THREE),
  'vendor/three/OrbitControls.js': new URL('examples/jsm/controls/OrbitControls.js', THREE),
};

// the page has no import map (csp blocks inline scripts), so the one bare import is pointed at the served file
const rewrite = (text) => text.replace(/from 'three';/g, "from '/vendor/three/three.module.js';");

// url path -> file. an exact match is the only way in; nothing is joined from the request
const FILES = new Map(Object.entries({ ...UI_FILES, ...SHARED, ...VENDOR }).map(([name, url]) => [`/${name}`, url]));

export const staticFor = (path) => FILES.get(path) ?? null;

export async function sendStatic(path, res) {
  const type = TYPES[path.split('.').pop()];
  res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  const body = await readFile(FILES.get(path));
  res.end(path.endsWith('/OrbitControls.js') ? rewrite(body.toString('utf8')) : body);
}
