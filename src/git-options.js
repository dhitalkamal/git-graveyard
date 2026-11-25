// the long name of a token like --har or --hard=1, or null
function longName(token) {
  if (typeof token !== 'string' || !token.startsWith('--') || token.length < 3) return null;
  const eq = token.indexOf('=');
  return token.slice(2, eq === -1 ? undefined : eq);
}

// a destructive option matches by any prefix; a prefix git calls ambiguous costs one extra snapshot
export function matchesLong(token, name) {
  const x = longName(token);
  return x !== null && x.length > 0 && name.startsWith(x);
}
