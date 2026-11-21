// writes a pack .idx version 2 for the given hex ids
export function writeIdx(shas, hashBytes = 20) {
  const sorted = [...shas].sort();
  const head = Buffer.alloc(8);
  head.writeUInt32BE(0xff744f63, 0);
  head.writeUInt32BE(2, 4);
  const fanout = Buffer.alloc(256 * 4);
  for (let b = 0; b < 256; b++) {
    const n = sorted.filter((s) => parseInt(s.slice(0, 2), 16) <= b).length;
    fanout.writeUInt32BE(n, b * 4);
  }
  const names = Buffer.concat(sorted.map((s) => Buffer.from(s, 'hex')));
  const crcs = Buffer.alloc(sorted.length * 4);
  const offsets = Buffer.alloc(sorted.length * 4);
  const trailer = Buffer.alloc(hashBytes * 2);
  return { buf: Buffer.concat([head, fanout, names, crcs, offsets, trailer]), sorted };
}

// writes a pack-*.mtimes file: header, one big-endian mtime in seconds per object, checksums
export function writeMtimes(seconds, hashId = 1) {
  const hashBytes = hashId === 2 ? 32 : 20;
  const head = Buffer.alloc(12);
  head.write('MTME', 0, 'latin1');
  head.writeUInt32BE(1, 4);
  head.writeUInt32BE(hashId, 8);
  const body = Buffer.alloc(seconds.length * 4);
  seconds.forEach((s, i) => body.writeUInt32BE(s, i * 4));
  return Buffer.concat([head, body, Buffer.alloc(hashBytes * 2)]);
}
