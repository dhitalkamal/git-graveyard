const DAY = 86400000;

export const UNITS = {
  second: 1000, minute: 60000, hour: 3600000, day: DAY, week: 7 * DAY, month: 30 * DAY, year: 365 * DAY,
};

const DEFAULTS = {
  'gc.reflogExpireUnreachable': { ms: 30 * DAY, label: '30 days' },
  'gc.pruneExpire': { ms: 14 * DAY, label: '2 weeks' },
};

const AGO = /^(\d+)[. ](second|minute|hour|day|week|month|year)s?[. ]ago$/;

// ms for a gc expiry value, null for never, undefined when not understood
export function parseExpiry(text) {
  const t = String(text).trim().toLowerCase();
  if (t === 'never' || t === 'false') return null;
  if (t === 'now') return 0;
  const m = t.match(AGO);
  return m ? Number(m[1]) * UNITS[m[2]] : undefined;
}

// the value of a gc setting; an unset or unreadable one falls back to git's default
export function expiryFor(name, raw, warn) {
  const dflt = DEFAULTS[name];
  if (raw === undefined || String(raw).trim() === '') return dflt.ms;
  const ms = parseExpiry(raw);
  if (ms !== undefined) return ms;
  warn(`warning: ${name}=${raw} not understood, using ${dflt.label}.`);
  return dflt.ms;
}

// time left for a grave: ms or null for never, plus where the clock came from
export function timeLeft({ start, length, now, clock, rough = false }) {
  if (length === null) return { ms: null, clock: 'never', rough: false, estimate: true };
  const ms = length === 0 ? 0 : Math.max(0, start + length - now);
  return { ms, clock, rough, estimate: true };
}

export function stateOf(ms) {
  if (ms === null) return 'fresh';
  if (ms <= 3 * DAY) return 'dying';
  if (ms <= 10 * DAY) return 'fading';
  return 'fresh';
}
