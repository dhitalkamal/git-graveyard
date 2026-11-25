// text as one line: white space and control characters become one space, at most 200 code points
export function line(text) {
  const one = String(text ?? '').replace(/[\s\x00-\x1f\x7f]+/g, ' ').trim();
  return [...one].slice(0, 200).join('').trim();
}

// guarded: the text of the guarded command, or null for a manual snapshot with an optional reason
export function buildMessage({ guarded = null, reason = '', branch = null, head = null }) {
  const command = line(guarded);
  const why = line(reason);
  let subject = 'ward snapshot';
  if (command) subject = `ward: ${command}`;
  else if (why) subject = `ward snapshot: ${why}`;
  const where = branch ? `on branch ${branch}` : `detached at ${String(head ?? '').slice(0, 7)}`.trim();
  return `${subject}\n\n${where}\n`;
}
