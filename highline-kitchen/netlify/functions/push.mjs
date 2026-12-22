import { createPush } from '../lib/push.mjs';
import { blobs } from '../lib/blobs.mjs';

const push = createPush(blobs('push'), () => Netlify.env.get('ADMIN_PASSWORD'));

export default async (req) => push.handle(req);

export const config = { path: '/api/push' };
