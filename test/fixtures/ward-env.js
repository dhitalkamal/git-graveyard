import { readdirSync } from 'node:fs';
import { devNull } from 'node:os';
import { makeDir, removeDir } from './repo.js';

// a temp HOME and GRAVEYARD_HOME so ward tests never touch the real home
export function makeWardEnv(extra = {}) {
  const home = makeDir('graveyard-home-');
  const graveyardHome = makeDir('graveyard-gvhome-');
  const env = {};
  for (const [k, v] of Object.entries(process.env)) if (!k.startsWith('GIT_') && !k.startsWith('GRAVEYARD_')) env[k] = v;
  Object.assign(env, {
    HOME: home, XDG_CONFIG_HOME: home, GRAVEYARD_HOME: graveyardHome,
    GIT_CONFIG_GLOBAL: devNull, GIT_CONFIG_SYSTEM: devNull,
    GIT_AUTHOR_NAME: 'test', GIT_AUTHOR_EMAIL: 'test@example.com',
    GIT_COMMITTER_NAME: 'test', GIT_COMMITTER_EMAIL: 'test@example.com',
  }, extra);
  const assertHomeEmpty = () => {
    const left = readdirSync(home);
    if (left.length) throw new Error(`HOME is not empty: ${left.join(', ')}`);
  };
  const cleanup = () => { removeDir(home); removeDir(graveyardHome); };
  return { home, graveyardHome, env, assertHomeEmpty, cleanup };
}
