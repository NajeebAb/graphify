import { getStore } from '@netlify/blobs';
import { createOrdersHandler } from '../lib/handlers.mjs';

const blobStore = () => getStore({ name: 'orders', consistency: 'strong' });
const store = {
  get: (k) => blobStore().get(k, { type: 'json' }),
  set: (k, v) => blobStore().setJSON(k, v),
  delete: (k) => blobStore().delete(k),
  list: async () => (await blobStore().list()).blobs.map((b) => b.key),
};
const handle = createOrdersHandler(store, () => Netlify.env.get('ADMIN_PASSWORD'));

export default async (req, context) => handle(req, context.params);

export const config = { path: ['/api/orders', '/api/orders/:id'] };
