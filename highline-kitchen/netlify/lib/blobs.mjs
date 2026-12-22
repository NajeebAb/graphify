// A named Netlify Blobs store with the few calls the handlers need.
import { getStore } from '@netlify/blobs';

export function blobs(name) {
  const store = () => getStore({ name, consistency: 'strong' });
  return {
    get: (k) => store().get(k, { type: 'json' }),
    set: (k, v) => store().setJSON(k, v),
    add: async (k, v) => (await store().setJSON(k, v, { onlyIfNew: true })).modified,
    delete: (k) => store().delete(k),
    list: async () => (await store().list()).blobs.map((b) => b.key),
  };
}
