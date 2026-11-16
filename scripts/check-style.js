#!/usr/bin/env node
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const SOFT_LIMIT = 300;
export const HARD_LIMIT = 500;
const SKIP_NAMES = new Set(['package-lock.json']);
const SKIP_DIRS = ['node_modules', '.git'];
const BINARY = /\.(png|jpe?g|gif|webp|ico|woff2?|ttf|pdf|zip|gz)$/i;

export function checkText(text) {
  const rows = text.split('\n');
  const lines = text.endsWith('\n') ? rows.length - 1 : rows.length;
  const nonAscii = [];
  rows.forEach((row, i) => {
    for (const ch of row) {
      const cp = ch.codePointAt(0);
      if (cp > 127) {
        nonAscii.push({ line: i + 1, code: `U+${cp.toString(16).toUpperCase().padStart(4, '0')}` });
      }
    }
  });
  const level = lines > HARD_LIMIT ? 'error' : lines > SOFT_LIMIT ? 'warn' : 'ok';
  return { lines, nonAscii, level };
}

export function shouldSkip(file) {
  const parts = file.split(path.sep);
  return (
    SKIP_NAMES.has(path.basename(file)) ||
    BINARY.test(file) ||
    SKIP_DIRS.some((d) => parts.includes(d))
  );
}

export function checkFile(file) {
  if (shouldSkip(file) || !existsSync(file)) return { errors: [], warnings: [] };
  const r = checkText(readFileSync(file, 'utf8'));
  const errors = r.nonAscii.map(
    (f) => `${file}:${f.line}: non-ASCII ${f.code}. Replace it with plain ASCII.`,
  );
  const warnings = [];
  if (r.level === 'error') {
    errors.push(`${file}: ${r.lines} lines, hard limit ${HARD_LIMIT}. Split the file by responsibility.`);
  } else if (r.level === 'warn') {
    warnings.push(`warn: ${file}: ${r.lines} lines, soft limit ${SOFT_LIMIT}. Check for a second responsibility.`);
  }
  return { errors, warnings };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const errors = [];
  const warnings = [];
  for (const file of process.argv.slice(2)) {
    const r = checkFile(file);
    errors.push(...r.errors);
    warnings.push(...r.warnings);
  }
  if (warnings.length) console.log(warnings.join('\n'));
  if (errors.length) {
    console.error(errors.join('\n'));
    process.exit(1);
  }
}
