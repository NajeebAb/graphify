// HTTP handlers with an injectable store so they can be tested without Netlify.
import { validateOrder, makeOrderId, applyUpdate } from './orders-core.mjs';
import { verifyToken, checkPassword, signToken } from './auth.mjs';

const json = (data, status = 200) => Response.json(data, { status, headers: { 'cache-control': 'no-store' } });
const ID_RE = /^HK-\d{6}-[A-Z0-9]{4}$/;
// The site may also be served from the company domain on other hosting; only placing an order and counting a visit are allowed from there.
export const SITE_ORIGINS = new Set(['https://highline-kitchen.com', 'https://www.highline-kitchen.com']);
const corsFor = (req) => {
  const origin = req.headers.get('origin');
  return SITE_ORIGINS.has(origin) ? { 'access-control-allow-origin': origin, vary: 'Origin' } : null;
};

/** Is this request from someone who signed in to the dashboard? */
export const isStaff = (req, getSecret) => verifyToken((req.headers.get('authorization') || '').replace(/^Bearer\s+/i, ''), getSecret());

/** store: { get(key) -> obj|null, set(key, obj), list() -> keys[], delete(key) }; onNew(order) is told about every new order, after it is kept */
export function createOrdersHandler(store, getSecret, onNew) {
  const authed = (req) => isStaff(req, getSecret);

  const createOrder = async (req) => {
    let body;
    try { body = await req.json(); } catch { return json({ error: 'bad_json' }, 400); }
    const r = validateOrder(body);
    if (!r.ok) return json({ error: 'invalid', fields: r.errors }, 400);
    let orderId;
    for (let i = 0; i < 5; i++) {
      orderId = makeOrderId();
      if (!(await store.get(orderId))) break;
    }
    const order = { id: orderId, ...r.order, status: 'new', staffNotes: '', measureDate: '', createdAt: new Date().toISOString() };
    await store.set(orderId, order);
    if (onNew) { try { await onNew(order); } catch (e) { console.log('onNew failed', e.message); } } // the order is safe already
    return json({ id: orderId }, 201);
  };

  return async (req, params = {}) => {
    const id = params.id;
    if (id && !ID_RE.test(id)) return json({ error: 'not_found' }, 404);

    if (req.method === 'OPTIONS' && !id) {
      const cors = corsFor(req);
      return new Response(null, { status: 204, headers: cors ? { ...cors, 'access-control-allow-methods': 'POST',
        'access-control-allow-headers': 'content-type', 'access-control-max-age': '86400' } : {} });
    }

    if (req.method === 'POST' && !id) {
      const res = await createOrder(req);
      const cors = corsFor(req);
      if (cors) for (const [k, v] of Object.entries(cors)) res.headers.set(k, v);
      return res;
    }

    if (!authed(req)) return json({ error: 'unauthorized' }, 401);

    if (req.method === 'GET' && !id) {
      const keys = await store.list();
      const orders = (await Promise.all(keys.map((k) => store.get(k)))).filter(Boolean)
        .map(({ snapshot, ...o }) => ({ ...o, hasSnapshot: !!snapshot }))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      return json({ orders });
    }

    const order = id ? await store.get(id) : null;
    if (!order) return json({ error: 'not_found' }, 404);

    if (req.method === 'GET') return json({ order });
    if (req.method === 'PATCH') {
      let patch;
      try { patch = await req.json(); } catch { return json({ error: 'bad_json' }, 400); }
      let next;
      try { next = applyUpdate(order, patch); } catch (e) { return json({ error: e.message }, 400); }
      await store.set(id, next);
      const { snapshot, ...rest } = next;
      return json({ order: rest });
    }
    if (req.method === 'DELETE') { await store.delete(id); return json({ ok: true }); }
    return json({ error: 'method' }, 405);
  };
}

export function createLoginHandler(getSecret) {
  return async (req) => {
    if (req.method !== 'POST') return json({ error: 'method' }, 405);
    const secret = getSecret();
    if (!secret) return json({ error: 'not_configured' }, 503);
    let body = {};
    try { body = await req.json(); } catch {}
    if (!checkPassword(body.password, secret)) {
      await new Promise((r) => setTimeout(r, 400)); // slow down guessing
      return json({ error: 'wrong_password' }, 401);
    }
    return json({ token: signToken(secret) });
  };
}
