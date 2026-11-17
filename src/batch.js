import { spawnGit, GitFailed } from './git.js';

const OID = /^[0-9a-f]{4,64}$/;
const counts = { commit: 0, tree: 0, blob: 0, tag: 0 };

// objects read with contents, by type, for tests and timing
export function readCounts() {
  return { ...counts };
}
const CHECK_FORMAT = '%(objectname) %(objecttype) %(objectsize)';

export function openBatch(cwd, { check = false, baseEnv } = {}) {
  const args = ['cat-file', check ? `--batch-check=${CHECK_FORMAT}` : '--batch'];
  return new Batch(spawnGit(args, { cwd, baseEnv }), check);
}

class Batch {
  constructor(child, check) {
    this.child = child;
    this.check = check;
    this.chunks = [];
    this.buf = Buffer.alloc(0);
    this.queue = [];
    this.stderr = '';
    this.done = new Promise((resolve) => child.on('close', resolve));
    child.stdout.on('data', (d) => this.onData(d));
    child.stderr.on('data', (d) => { this.stderr += d; });
    child.stdin.on('error', () => {});
    child.on('close', () => this.failAll());
    child.on('error', () => this.failAll());
  }

  get(sha) {
    if (!OID.test(sha)) return Promise.reject(new Error(`${JSON.stringify(sha)} is not an object id`));
    return new Promise((resolve, reject) => {
      this.queue.push({ resolve, reject });
      this.child.stdin.write(`${sha}\n`);
    });
  }

  async close() {
    this.child.stdin.end();
    await this.done;
  }

  onData(d) {
    this.buf = this.buf.length ? Buffer.concat([this.buf, d]) : d;
    while (this.queue.length) {
      const nl = this.buf.indexOf(10);
      if (nl === -1) return;
      const header = this.buf.subarray(0, nl).toString().split(' ');
      if (header.length < 3) {
        this.buf = this.buf.subarray(nl + 1);
        this.queue.shift().resolve(null);
        continue;
      }
      const [sha, type, sizeText] = header;
      const size = Number(sizeText);
      if (this.check) {
        this.buf = this.buf.subarray(nl + 1);
        this.queue.shift().resolve({ sha, type, size });
        continue;
      }
      if (this.buf.length < nl + 1 + size + 1) return;
      const data = Buffer.from(this.buf.subarray(nl + 1, nl + 1 + size));
      this.buf = this.buf.subarray(nl + 1 + size + 1);
      counts[type] = (counts[type] ?? 0) + 1;
      this.queue.shift().resolve({ sha, type, size, data });
    }
  }

  failAll() {
    const err = new GitFailed('cat-file', this.stderr || 'the process ended early');
    while (this.queue.length) this.queue.shift().reject(err);
  }
}
