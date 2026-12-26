import { test } from 'node:test';
import assert from 'node:assert/strict';
import { updater } from '../netlify/lib/blobs.mjs';

// Netlify's store: a write with onlyIfMatch is refused when someone else wrote in between
const store = () => { let v = null, n = 0; return {
  value: () => v,
  getWithMetadata: async () => { const r = v && { data: structuredClone(v), etag: String(n) }; await new Promise((ok) => setTimeout(ok, Math.random() * 3)); return r; },
  setJSON: async (_, x, o) => { const ok = o.onlyIfNew ? !v : o.onlyIfMatch === String(n); if (ok) { v = x; n++; } return { modified: ok }; } }; };

test('people arriving at the same moment are all counted', async () => {
  const s = store(), update = updater(() => s);
  const done = await Promise.all(Array.from({ length: 12 }, () => update('day', (x) => ({ n: (x?.n || 0) + 1 }))));
  assert.deepEqual(done, Array(12).fill(true)); assert.equal(s.value().n, 12);
});

test('a store that never accepts the write gives up and says so', async () => {
  assert.equal(await updater(() => ({ getWithMetadata: async () => null, setJSON: async () => ({ modified: false }) }), 3)('day', () => ({})), false);
});
