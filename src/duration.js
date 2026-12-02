const DAY = 86400000;
const HOUR = 3600000;
const MINUTE = 60000;

function plural(n, word) {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

export function formatDuration(ms) {
  if (ms === null) return 'never';
  if (ms === 0) return 'none, gc may prune it now';
  if (ms >= DAY) return `about ${plural(Math.ceil(ms / DAY), 'day')}`;
  if (ms >= HOUR) return `about ${plural(Math.ceil(ms / HOUR), 'hour')}`;
  return `about ${plural(Math.ceil(ms / MINUTE), 'minute')}`;
}
