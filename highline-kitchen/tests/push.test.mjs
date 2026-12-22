import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createECDH, randomBytes } from 'node:crypto';
import { createRequire } from 'node:module';
import { createOrdersHandler } from '../netlify/lib/handlers.mjs';
import { createPush, orderMessage } from '../netlify/lib/push.mjs';
import { applyUpdate } from '../netlify/lib/orders-core.mjs';
import { signToken } from '../netlify/lib/auth.mjs';

const ece = createRequire(createRequire(import.meta.url).resolve('web-push'))('http_ece');
const memStore = () => { const m = new Map(); return { m, get: async (k) => (m.has(k) ? structuredClone(m.get(k)) : null), set: async (k, v) => void m.set(k, structuredClone(v)),
  add: async (k, v) => !m.has(k) && !!m.set(k, structuredClone(v)), delete: async (k) => void m.delete(k), list: async () => [...m.keys()] }; };
const secret = () => 'pw', token = signToken('pw');
const req = (method, body, t = token) => new Request('http://x/api/push', { method, headers: t ? { authorization: 'Bearer ' + t } : {}, body: body && JSON.stringify(body) });
/** A phone: it can read what is sent to it. */
function phone(host = 'fcm.googleapis.com') {
  const ecdh = createECDH('prime256v1'); ecdh.generateKeys(); const auth = randomBytes(16).toString('base64url'), endpoint = `https://${host}/send/${randomBytes(8).toString('hex')}`;
  return { sub: { endpoint, keys: { p256dh: ecdh.getPublicKey('base64url'), auth } }, read: (body) => JSON.parse(ece.decrypt(Buffer.from(body), { version: 'aes128gcm', privateKey: ecdh, authSecret: auth }).toString()) };
}
const order = { name: 'سارة', phone: '0551234567', city: 'جدة', district: 'السلامة', area: 14, contactTime: 'المساء', notes: 'أبي جزيرة\nكبيرة', design: { type: 'kitchen', style: 'modern', layout: 'u' } };

test('a phone that switched notifications on gets every new order with its details', async () => {
  const store = memStore(), a = phone(), b = phone('web.push.apple.com'), sent = [], push = createPush(store, secret, async (url, o) => { sent.push([url, o]); return new Response(null, { status: 201 }); });
  for (const p of [a, b]) assert.equal((await push.handle(req('POST', { subscription: p.sub }))).status, 200);
  assert.match(a.read(sent[0][1].body).title, /شغّالة/, 'a first notification proves it works'); sent.length = 0;

  const r = await createOrdersHandler(memStore(), secret, (o) => push.notify(orderMessage(o)))(new Request('http://x/api/orders', { method: 'POST', body: JSON.stringify(order) }));
  assert.equal(r.status, 201); const { id } = await r.json(); assert.equal(sent.length, 2);
  const m = a.read(sent.find(([u]) => u === a.sub.endpoint)[1].body);
  assert.equal(m.title, 'طلب جديد: سارة'); assert.equal(m.url, '/admin#' + id);
  for (const part of ['مطبخ', '14 م²', 'جدة - السلامة', '0551234567', 'المساء', 'أبي جزيرة كبيرة']) assert.ok(m.body.includes(part), part);
  assert.deepEqual(b.read(sent.find(([u]) => u === b.sub.endpoint)[1].body), m);
  assert.match(sent[0][1].headers.Authorization, /^vapid t=/); assert.equal(sent[0][1].headers.Urgency, 'high');
});

test('an order is kept and answered whatever happens to the notification', async () => {
  const kept = memStore(), store = memStore(), p = phone(); let ok = true;
  const push = createPush(store, secret, async () => { if (ok) return new Response(null, { status: 201 }); throw new Error('no network'); });
  await push.handle(req('POST', { subscription: p.sub })); ok = false;
  for (const tell of [(o) => push.notify(orderMessage(o)), () => { throw new Error('x'); }]) assert.equal((await createOrdersHandler(kept, secret, tell)(new Request('http://x/api/orders', { method: 'POST', body: JSON.stringify(order) }))).status, 201);
  assert.equal(kept.m.size, 2); assert.equal(store.m.size, 2, 'a passing failure does not forget the phone');
});

test('phones that switched off are forgotten; one that cannot be reached is not saved', async () => {
  const store = memStore(), p = phone(); let status = 201; const push = createPush(store, secret, async () => new Response(null, { status }));
  await push.handle(req('POST', { subscription: p.sub })); status = 410; assert.equal(await push.notify({ title: 'x' }), 0); assert.deepEqual([...store.m.keys()], ['keys']);
  status = 403; const no = await push.handle(req('POST', { subscription: p.sub })); assert.equal(no.status, 502); assert.equal((await no.json()).answer, 403, 'the reason is passed on'); assert.deepEqual([...store.m.keys()], ['keys']);
  status = 201; await push.handle(req('POST', { subscription: p.sub })); assert.equal((await push.handle(req('DELETE', { subscription: p.sub }))).status, 200); assert.deepEqual([...store.m.keys()], ['keys']);
});

test('only signed-in staff, and only real notification services', async () => {
  const push = createPush(memStore(), secret, async () => assert.fail('nothing may be called')), k = phone().sub.keys;
  for (const m of ['GET', 'POST', 'DELETE']) assert.equal((await push.handle(req(m, m === 'GET' ? undefined : { subscription: phone().sub }, ''))).status, 401);
  for (const endpoint of ['http://fcm.googleapis.com/x', 'https://fcm.googleapis.com:8080/x', 'https://evil.com/fcm.googleapis.com', 'https://fcm.googleapis.com.evil.com/x', 'https://localhost/x', 'nope']) assert.equal((await push.handle(req('POST', { subscription: { endpoint, keys: k } }))).status, 400, endpoint);
  assert.equal((await push.handle(req('POST', { subscription: { endpoint: phone().sub.endpoint, keys: { p256dh: 'x', auth: 'y' } } }))).status, 400);
  const [x, y] = await Promise.all([push.handle(req('GET')), push.handle(req('GET'))]); assert.equal((await x.json()).key, (await y.json()).key, 'one key pair, even when asked twice at once');
});

test('marking an order as told to the owner is not a staff edit', () => {
  const o = { id: 'x', status: 'contacted', updatedAt: '2026-12-01T00:00:00Z', history: [] }, t = applyUpdate(o, { told: true });
  assert.ok(t.toldAt); assert.equal(t.updatedAt, o.updatedAt); assert.equal(applyUpdate(t, { told: true }).toldAt, t.toldAt); assert.equal(applyUpdate(o, { told: 'x' }).toldAt, undefined);
});
