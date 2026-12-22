// Phone notifications for new orders (Web Push). No I/O of its own: the store and fetch are passed in.
// The site's key pair is made once and stays in the site's own storage.
import { createHash } from 'node:crypto';
import webpush from 'web-push';
import { localPhone, wanted } from '../../public/js/orders-excel.js';
import { isStaff } from './handlers.mjs';

const json = (data, status = 200) => Response.json(data, { status, headers: { 'cache-control': 'no-store' } });
const SUBJECT = 'https://highline-kitchen.netlify.app', MAX_PHONES = 20;
// Only the browsers' own notification services: an address given by a visitor is never called otherwise.
const SERVICES = /^(fcm\.googleapis\.com|([a-z0-9-]+\.)*push\.apple\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)+notify\.windows\.com)$/;
const cut = (s, n) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s);
const taken = (status) => status >= 200 && status < 300;
const keyOf = (endpoint) => 'phone-' + createHash('sha256').update(endpoint).digest('hex').slice(0, 32);

/** What the phone shows for an order: who, what, where, the number, and when to call. */
export function orderMessage(o) {
  return {
    title: `طلب جديد: ${cut(o.name, 40)}`, id: o.id, url: '/admin#' + o.id,
    body: [[wanted(o), o.area ? `${o.area} م²` : ''].filter(Boolean).join('، '), [o.city, o.district].filter(Boolean).join(' - '), localPhone(o.phone),
      o.contactTime ? `يناسبه التواصل: ${o.contactTime}` : '', o.notes ? `ملاحظته: ${cut(o.notes.replace(/\s+/g, ' '), 160)}` : ''].filter(Boolean).join('\n'),
  };
}

function cleanSubscription(s) {
  let u; try { u = new URL(s.endpoint); } catch { return null; }
  if (u.protocol !== 'https:' || u.port || !SERVICES.test(u.hostname) || s.endpoint.length > 1000) return null;
  const k = s.keys || {};
  return /^[\w-]{86,88}=?$/.test(k.p256dh || '') && /^[\w-]{21,24}={0,2}$/.test(k.auth || '') ? { endpoint: s.endpoint, keys: { p256dh: k.p256dh, auth: k.auth } } : null;
}

/** store: { get, set, add(key, obj) → false when it is already there, delete, list } */
export function createPush(store, getSecret, call = fetch) {
  const keys = async () => {
    const have = await store.get('keys'); if (have) return have;
    const made = webpush.generateVAPIDKeys();
    return (await store.add('keys', made)) ? made : store.get('keys');
  };
  /** Send to one phone → the service's answer; 2xx when it was taken. A phone that switched notifications off is forgotten. */
  const send = async (name, phone, message, k) => {
    const r = webpush.generateRequestDetails(phone.sub, JSON.stringify(message), { vapidDetails: { subject: SUBJECT, ...k }, TTL: 86400, urgency: 'high' });
    const res = await call(r.endpoint, { method: r.method, headers: r.headers, body: r.body, signal: AbortSignal.timeout(5000) });
    if (res.status === 404 || res.status === 410) await store.delete(name);
    else if (!res.ok) console.log('push refused', new URL(r.endpoint).hostname, res.status);
    return res.status;
  };
  /** Tell every phone. Never throws: an order must be kept whatever happens here. */
  const notify = async (message) => {
    try {
      const names = (await store.list()).filter((n) => n.startsWith('phone-')); if (!names.length) return 0;
      const k = await keys(), done = await Promise.allSettled(names.map(async (n) => { const p = await store.get(n); return p ? send(n, p, message, k) : 0; }));
      return done.filter((d) => taken(d.value)).length;
    } catch (e) { console.log('push failed', e.message); return 0; }
  };

  const handle = async (req) => {
    if (!isStaff(req, getSecret)) return json({ error: 'unauthorized' }, 401);
    if (req.method === 'GET') return json({ key: (await keys()).publicKey });
    let body; try { body = await req.json(); } catch { return json({ error: 'bad_json' }, 400); }
    const sub = cleanSubscription(body?.subscription || {}); if (!sub) return json({ error: 'bad_subscription' }, 400);
    const name = keyOf(sub.endpoint);
    if (req.method === 'DELETE') { await store.delete(name); return json({ ok: true }); }
    if (req.method !== 'POST') return json({ error: 'method' }, 405);
    if (!(await store.get(name)) && (await store.list()).filter((n) => n.startsWith('phone-')).length >= MAX_PHONES) return json({ error: 'too_many' }, 409);
    const phone = { sub, at: new Date().toISOString() }; await store.set(name, phone);
    // the first notification is the proof that this phone really gets them
    let answer = 0; try { answer = await send(name, phone, { title: 'تنبيهات الطلبات شغّالة', body: 'أي طلب جديد من الموقع يوصلك هنا بتفاصيله.', id: 'ready', url: '/admin' }, await keys()); } catch (e) { console.log('push failed', e.message); }
    if (!taken(answer)) { await store.delete(name); return json({ error: 'not_delivered', answer }, 502); }
    return json({ ok: true });
  };
  return { handle, notify };
}
