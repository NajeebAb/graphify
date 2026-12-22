import { createOrdersHandler } from '../lib/handlers.mjs';
import { createPush, orderMessage } from '../lib/push.mjs';
import { blobs } from '../lib/blobs.mjs';

const secret = () => Netlify.env.get('ADMIN_PASSWORD'), push = createPush(blobs('push'), secret);
const handle = createOrdersHandler(blobs('orders'), secret, (order) => push.notify(orderMessage(order)));

export default async (req, context) => handle(req, context.params);

export const config = { path: ['/api/orders', '/api/orders/:id'] };
