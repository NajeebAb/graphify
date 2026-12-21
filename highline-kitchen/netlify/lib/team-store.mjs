// Netlify Blobs behind the company system. Records are read again only when their version tag changed.
import { getStore } from '@netlify/blobs';

const cache = new Map();
async function rows(store, name, prefix) {
  const { blobs } = await store.list(prefix ? { prefix } : {}), out = [];
  for (let i = 0; i < blobs.length; i += 40) out.push(...await Promise.all(blobs.slice(i, i + 40).map(async ({ key, etag }) => {
    const k = name + ':' + key, hit = cache.get(k); if (hit && etag && hit.etag === etag) return hit;
    const r = await store.getWithMetadata(key, { type: 'json' }); if (!r) return null; const x = { key, etag: etag || r.etag, v: r.data }; cache.set(k, x); return x;
  })));
  return out.filter(Boolean);
}
export function blobDb(name = 'company') {
  const s = () => getStore({ name, consistency: 'strong' });
  return {
    get: async (c, id) => { const r = await s().getWithMetadata(`${c}/${id}`, { type: 'json' }); return r ? { v: r.data, tag: r.etag } : null; },
    all: async (c) => (await rows(s(), name, c + '/')).map((x) => structuredClone(x.v)),
    put: async (c, id, v, { isNew, tag } = {}) => { const r = await s().setJSON(`${c}/${id}`, v, isNew ? { onlyIfNew: true } : tag ? { onlyIfMatch: tag } : {}); return r?.modified !== false; },
  };
}
/** The website's order store, read by change so the pictures inside are not downloaded over and over. */
export function orderSource() {
  const s = () => getStore({ name: 'orders', consistency: 'strong' });
  return {
    changed: async (seen) => { const { blobs } = await s().list(), next = Object.fromEntries(blobs.map((b) => [b.key, b.etag || ''])), keys = blobs.filter((b) => !b.etag || seen[b.key] !== b.etag).map((b) => b.key); const list = (await Promise.all(keys.map((k) => s().get(k, { type: 'json' })))).filter(Boolean).map(({ snapshot, ...o }) => ({ ...o, hasSnapshot: !!snapshot })); return { list, seen: next, moved: Object.keys(seen).length !== blobs.length }; },
    setStatus: async (id, status) => { const o = await s().get(id, { type: 'json' }); if (o && o.status !== status) await s().setJSON(id, { ...o, status, updatedAt: new Date().toISOString() }); },
    image: async (id) => (await s().get(id, { type: 'json' }))?.snapshot || null,
  };
}
export async function backup(keep = 60) {
  const from = getStore({ name: 'company', consistency: 'strong' }), to = getStore({ name: 'company-backups', consistency: 'strong' }), day = new Date().toISOString().slice(0, 10);
  const all = Object.fromEntries((await rows(from, 'company')).map((x) => [x.key, x.v])); if (!Object.keys(all).length) return 0;
  await to.setJSON(day, { at: new Date().toISOString(), all });
  const old = (await to.list()).blobs.map((b) => b.key).sort().slice(0, -keep); await Promise.all(old.map((k) => to.delete(k)));
  return Object.keys(all).length;
}
