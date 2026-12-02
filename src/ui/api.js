// fetch wrappers. each answers { ok, status, body } and never throws
const token = () => document.querySelector('meta[name="graveyard-token"]')?.content ?? '';

async function call(path, { method = 'GET', ms = 20000 } = {}) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), ms);
  try {
    const headers = method === 'POST' ? { 'X-Graveyard-Token': token() } : {};
    const res = await fetch(path, { method, headers, signal: ctl.signal });
    const body = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, body };
  } catch (e) {
    const why = e.name === 'AbortError' ? `no answer after ${ms / 1000} s` : 'the server did not answer';
    return { ok: false, status: 0, body: { error: why } };
  } finally {
    clearTimeout(timer);
  }
}

export const loadGraves = () => call('/api/graves', { ms: 60000 });
export const loadDetail = (id) => call(`/api/graves/${encodeURIComponent(id)}`);
export const raiseGrave = (id) => call(`/api/graves/${encodeURIComponent(id)}/revive`, { method: 'POST', ms: 60000 });
