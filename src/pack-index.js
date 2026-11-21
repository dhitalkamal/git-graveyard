const MAGIC = 0xff744f63;

// position of a hex id in a pack .idx version 2 file, -1 when it is not there
export function findInIndex(buf, sha, hashBytes = 20) {
  if (buf.length < 8 + 1024 || buf.readUInt32BE(0) !== MAGIC || buf.readUInt32BE(4) !== 2) {
    throw new Error('not a version 2 pack index. Run git gc to rewrite it, or ignore this pack.');
  }
  const want = Buffer.from(sha, 'hex');
  const first = want[0];
  const fan = (b) => buf.readUInt32BE(8 + b * 4);
  let lo = first === 0 ? 0 : fan(first - 1);
  let hi = fan(first);
  const names = 8 + 1024;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    const at = names + mid * hashBytes;
    const cmp = Buffer.compare(buf.subarray(at, at + hashBytes), want);
    if (cmp === 0) return mid;
    if (cmp < 0) lo = mid + 1;
    else hi = mid;
  }
  return -1;
}

// number of objects the index lists, from the last fanout entry
export function indexCount(buf) {
  return buf.readUInt32BE(8 + 255 * 4);
}
