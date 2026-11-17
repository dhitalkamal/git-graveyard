function bad(why) {
  return new Error(`unreadable pack mtimes file: ${why}. The pack file time is used instead.`);
}

// mtime in ms of the object at a .idx position; count is the object count of that .idx
export function readMtime(buf, position, count) {
  if (buf.length < 12 || buf.toString('latin1', 0, 4) !== 'MTME') throw bad('bad magic');
  if (buf.readUInt32BE(4) !== 1) throw bad('unknown version');
  const hashBytes = buf.readUInt32BE(8) === 2 ? 32 : 20;
  if (buf.length !== 12 + count * 4 + hashBytes * 2) throw bad('wrong length');
  if (position < 0 || position >= count) throw bad('position out of range');
  return buf.readUInt32BE(12 + position * 4) * 1000;
}
