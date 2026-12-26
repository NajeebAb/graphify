import { createVisitsHandler } from '../lib/visits.mjs';
import { blobs } from '../lib/blobs.mjs';

const handle = createVisitsHandler(blobs('visits'), () => Netlify.env.get('ADMIN_PASSWORD'));

export default async (req) => handle(req);

export const config = { path: '/api/visits' };
