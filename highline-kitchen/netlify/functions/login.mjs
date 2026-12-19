import { createLoginHandler } from '../lib/handlers.mjs';

export default createLoginHandler(() => Netlify.env.get('ADMIN_PASSWORD'));

export const config = { path: '/api/login' };
