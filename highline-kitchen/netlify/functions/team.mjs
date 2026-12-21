import { createTeamHandler } from '../lib/team.mjs';
import { blobDb, orderSource } from '../lib/team-store.mjs';

const handle = createTeamHandler(blobDb(), orderSource(), () => Netlify.env.get('ADMIN_PASSWORD'));
export default (req, context) => handle(req, new URL(req.url).pathname.replace(/^\/api\/team\/?/, ''), context.ip);
export const config = { path: '/api/team/*' };
