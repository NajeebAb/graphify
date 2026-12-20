import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createOrdersHandler, createLoginHandler } from '../netlify/lib/handlers.mjs';

const memStore = () => { const m = new Map(); return {
  m, get: async (k) => (m.has(k) ? structuredClone(m.get(k)) : null), set: async (k, v) => void m.set(k, structuredClone(v)),
  delete: async (k) => void m.delete(k), list: async () => [...m.keys()] }; };
const req = (method, body, token) => new Request('http://x/api/orders', { method,
  headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) },
  body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) });
const order = { name: 'سارة', phone: '0551234567', city: 'جدة', snapshot: 'data:image/jpeg;base64,AAAA',
  design: { style: 'modern', layout: 'u', cabinet: 'white', counter: 'marble' } };

test('full order lifecycle', async () => {
  const store = memStore(); const secret = () => 'pw123';
  const orders = createOrdersHandler(store, secret); const login = createLoginHandler(secret);

  let r = await orders(req('POST', order));
  assert.equal(r.status, 201);
  const { id } = await r.json();
  assert.match(id, /^HK-/);

  assert.equal((await orders(req('GET'))).status, 401);
  assert.equal((await login(new Request('http://x', { method: 'POST', body: '{"password":"nope"}' }))).status, 401);
  r = await login(new Request('http://x', { method: 'POST', body: '{"password":"pw123"}' }));
  const { token } = await r.json();

  r = await orders(req('GET', undefined, token));
  const list = (await r.json()).orders;
  assert.equal(list.length, 1); assert.equal(list[0].status, 'new');
  assert.equal(list[0].snapshot, undefined); assert.equal(list[0].hasSnapshot, true);

  r = await orders(req('GET', undefined, token), { id });
  assert.equal((await r.json()).order.snapshot, 'data:image/jpeg;base64,AAAA');

  r = await orders(req('PATCH', { status: 'contacted', staffNotes: 'تم' }, token), { id });
  assert.equal((await r.json()).order.status, 'contacted');
  assert.equal(store.m.get(id).status, 'contacted');
  assert.equal((await orders(req('PATCH', { status: 'x' }, token), { id })).status, 400);

  assert.equal((await orders(req('DELETE', undefined, token), { id: 'HK-000000-ZZZZ' })).status, 404);
  assert.equal((await orders(req('DELETE', undefined, token), { id: '../etc' })).status, 404);
  assert.equal((await orders(req('DELETE', undefined, token), { id })).status, 200);
  assert.equal(store.m.size, 0);
});

test('bad input rejected', async () => {
  const orders = createOrdersHandler(memStore(), () => 'pw');
  assert.equal((await orders(req('POST', 'not json'))).status, 400);
  const r = await orders(req('POST', { name: 'x' }));
  assert.equal(r.status, 400);
  assert.ok((await r.json()).fields.includes('phone'));
});

test('login not configured without secret', async () => {
  const login = createLoginHandler(() => undefined);
  assert.equal((await login(new Request('http://x', { method: 'POST', body: '{"password":""}' }))).status, 503);
});

test('orders from the company domain (site hosted elsewhere) are accepted, others get no CORS', async () => {
  const orders = createOrdersHandler(memStore(), () => 'pw123');
  const from = (origin, method = 'POST', body = order) => new Request('http://x/api/orders', { method,
    headers: { 'content-type': 'application/json', origin }, body: method === 'POST' ? JSON.stringify(body) : undefined });

  let r = await orders(from('https://highline-kitchen.com', 'OPTIONS'));
  assert.equal(r.status, 204);
  assert.equal(r.headers.get('access-control-allow-origin'), 'https://highline-kitchen.com');
  assert.match(r.headers.get('access-control-allow-methods'), /POST/);
  assert.match(r.headers.get('access-control-allow-headers'), /content-type/i);

  r = await orders(from('https://www.highline-kitchen.com'));
  assert.equal(r.status, 201);
  assert.equal(r.headers.get('access-control-allow-origin'), 'https://www.highline-kitchen.com');

  r = await orders(from('https://evil.example', 'OPTIONS'));
  assert.equal(r.headers.get('access-control-allow-origin'), null);
  r = await orders(from('https://evil.example'));
  assert.equal(r.headers.get('access-control-allow-origin'), null);
  // the dashboard API never gets cross-site access
  r = await orders(new Request('http://x/api/orders', { headers: { origin: 'https://highline-kitchen.com' } }));
  assert.equal(r.status, 401);
  assert.equal(r.headers.get('access-control-allow-origin'), null);
});
