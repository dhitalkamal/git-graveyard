import { existsSync, mkdirSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative, resolve, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDisasters } from '../test/fixtures/disasters.js';

export const MARKER = '.graveyard-sandbox';
const ROOT = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '');

export class SandboxRefused extends Error {
  constructor(message) {
    super(message);
    this.name = 'SandboxRefused';
  }
}

function real(path) {
  return existsSync(path) ? realpathSync(path) : resolve(path);
}

function inside(child, parent) {
  const rel = relative(parent, child);
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
}

function check(dir) {
  if (inside(real(dir), real(ROOT))) {
    throw new SandboxRefused(`${dir} is inside this repo. Pick a folder outside it.`);
  }
  if (!existsSync(dir) || readdirSync(dir).length === 0) return;
  if (!existsSync(join(dir, MARKER))) {
    throw new SandboxRefused(`${dir} is not empty and has no ${MARKER} marker. Empty it or pick another folder.`);
  }
}

export async function buildSandbox(dir, { now = Date.now() } = {}) {
  check(dir);
  mkdirSync(dir, { recursive: true });
  for (const name of readdirSync(dir)) rmSync(join(dir, name), { recursive: true, force: true });
  buildDisasters({ now, dir });
  writeFileSync(join(dir, MARKER), 'made by npm run sandbox. Safe to empty and rebuild.\n');
  return { dir, next: `cd ${dir} && node ${join(ROOT, 'bin', 'graveyard.js')}` };
}

async function main() {
  const dir = resolve(process.argv[2] ?? join(ROOT, '..', 'graveyard-sandbox'));
  try {
    const info = await buildSandbox(dir);
    process.stdout.write(`sandbox ready: ${info.dir}\nnext: ${info.next}\n`);
  } catch (e) {
    process.stderr.write(`${e.message}\n`);
    process.exitCode = e instanceof SandboxRefused ? 1 : 2;
  }
}

if (process.argv[1] && real(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
