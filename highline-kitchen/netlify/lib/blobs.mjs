// A named Netlify Blobs store with the few calls the handlers need.
import { getStore } from '@netlify/blobs';

/** update(key, (old|null) => new): safe when several people write at once. False when it could not be saved. */
export const updater = (store, tries = 25) => async (k, fn) => {
  for (let i = 0; i < tries; i++) {
    const old = await store().getWithMetadata(k, { type: 'json' });
    if ((await store().setJSON(k, fn(old?.data ?? null), old ? { onlyIfMatch: old.etag } : { onlyIfNew: true })).modified) return true;
    await new Promise((r) => setTimeout(r, Math.random() * 40 * (i + 1)));
  }
  return false;
};

export function blobs(name) {
  const store = () => getStore({ name, consistency: 'strong' });
  return {
    get: (k) => store().get(k, { type: 'json' }),
    set: (k, v) => store().setJSON(k, v),
    add: async (k, v) => (await store().setJSON(k, v, { onlyIfNew: true })).modified,
    update: updater(store),
    delete: (k) => store().delete(k),
    list: async () => (await store().list()).blobs.map((b) => b.key),
  };
}
