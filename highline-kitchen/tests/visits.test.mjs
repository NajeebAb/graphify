import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createVisits, sourceOf } from '../public/js/visits.js';
import { createVisitsHandler } from '../netlify/lib/visits.mjs';
import { signToken } from '../netlify/lib/auth.mjs';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148';
const from = (o) => sourceOf({ search: '', referrer: '', ua: IPHONE, host: 'highline-kitchen.com', ...o });

test('where a visitor came from is read from the ad click, the app they are in, or the page before', () => {
  assert.equal(from({ search: '?gclid=abc', referrer: 'https://www.google.com/' }), 'google-ads');
  assert.equal(from({ search: '?wbraid=abc' }), 'google-ads');
  assert.equal(from({ referrer: 'https://www.google.com.sa/' }), 'google');
  assert.equal(from({ ua: IPHONE + ' Instagram 300.0.0' }), 'instagram', 'the in-app browser often gives no page before');
  assert.equal(from({ referrer: 'https://l.instagram.com/?u=x' }), 'instagram');
  assert.equal(from({ ua: IPHONE + ' musical_ly_34.0 BytedanceWebview/d8a21c6' }), 'tiktok');
  assert.equal(from({ ua: IPHONE + ' Snapchat/12.9' }), 'snapchat');
  assert.equal(from({ referrer: 'https://lm.facebook.com/' }), 'facebook');
  assert.equal(from({ referrer: 'https://t.co/abc' }), 'x');
  assert.equal(from({ search: '?utm_source=tiktok' }), 'tiktok');
  assert.equal(from({ referrer: 'https://example.org/' }), 'other');
  assert.equal(from({ referrer: 'https://notgoogle.com/' }), 'other');
  assert.equal(from({}), 'direct');
  assert.equal(from({ referrer: 'https://highline-kitchen.com/design' }), 'direct', 'our own pages are not a source');
});

const page = (o = {}) => {
  const sent = [], kept = o.kept || new Map();
  const win = { location: { hostname: 'highline-kitchen.com', search: '', pathname: '/', ...o.location }, document: { referrer: o.referrer || '' },
    navigator: { userAgent: o.ua || IPHONE, webdriver: !!o.webdriver }, localStorage: o.storage || { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => void kept.set(k, v) },
    fetch: async (url, init) => { sent.push([url, JSON.parse(init.body)]); assert.equal(init.keepalive, true, 'a click that leaves the page is still counted'); assert.equal(init.mode, 'no-cors'); return {}; } };
  return { win, sent, kept };
};
const at = (iso) => () => new Date(iso);

test('a person counts once a day, on however many pages, and keeps the source they came with', () => {
  const a = page({ referrer: 'https://l.instagram.com/' });
  createVisits('https://api.example', a.win, at('2026-12-26T10:00:00Z'));
  assert.deepEqual(a.sent, [['https://api.example/api/visits', { e: 'visit', s: 'instagram' }]]);

  const b = page({ kept: a.kept, referrer: 'https://highline-kitchen.com/', location: { pathname: '/design' } }), v = createVisits('https://api.example', b.win, at('2026-12-26T10:05:00Z'));
  v.hit('whatsapp'); v.hit('whatsapp'); v.hit('order');
  assert.deepEqual(b.sent.map((x) => x[1]), [{ e: 'design', s: 'instagram' }, { e: 'whatsapp', s: 'instagram' }, { e: 'order', s: 'instagram' }]);

  const c = page({ kept: a.kept }); createVisits('', c.win, at('2026-12-26T21:30:00Z'));
  assert.deepEqual(c.sent, [['/api/visits', { e: 'visit', s: 'direct' }]], 'a new day has begun in Riyadh');
});

test('what the phone keeps is only the day, the source and what was counted: no visitor number', () => {
  const p = page(); createVisits('', p.win, at('2026-12-26T10:00:00Z'));
  assert.deepEqual([...p.kept.values()].map((x) => JSON.parse(x)), [{ d: '2026-12-26', s: 'direct', done: ['visit'] }]);
});

test('robots, test browsers, local copies and the staff copy on Netlify are not counted', () => {
  for (const o of [{ ua: 'Mozilla/5.0 (compatible; Googlebot/2.1)' }, { ua: 'facebookexternalhit/1.1' }, { webdriver: true }, { location: { hostname: 'localhost' } }, { location: { hostname: 'highline-kitchen.netlify.app' } }]) {
    const p = page(o); createVisits('', p.win).hit('call'); assert.deepEqual(p.sent, [], JSON.stringify(o));
  }
});

test('a browser that keeps nothing, or a counter that is down, never breaks the page', async () => {
  const p = page({ storage: { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } } });
  createVisits('', p.win).hit('call'); assert.deepEqual(p.sent.map((x) => x[1].e), ['visit', 'call']);
  const inside = page({ storage: p.win.localStorage, referrer: 'https://highline-kitchen.com/' }); createVisits('', inside.win);
  assert.deepEqual(inside.sent, [], 'the second page is not a second visitor');
  const down = page(); down.win.fetch = async () => { throw new Error('offline'); }; createVisits('', down.win).hit('call');
  await new Promise((r) => setTimeout(r, 5));
  const odd = page({ kept: new Map([['hl-visit', 'not json']]) }); createVisits('', odd.win); assert.equal(odd.sent.length, 1);
});

// ---------- server ----------
const memStore = () => { const m = new Map(); return { m, get: async (k) => structuredClone(m.get(k) ?? null), list: async () => [...m.keys()],
  update: async (k, fn) => { m.set(k, fn(structuredClone(m.get(k) ?? null))); return true; } }; };
const hit = (body, origin = 'https://highline-kitchen.com') => new Request('https://highline-kitchen.netlify.app/api/visits', { method: 'POST', headers: origin ? { origin } : {}, body: typeof body === 'string' ? body : JSON.stringify(body) });
const read = (q = '', token) => new Request('https://highline-kitchen.netlify.app/api/visits' + q, { headers: token ? { authorization: 'Bearer ' + token } : {} });

test('the server adds up each day by source, and only staff can read it', async () => {
  const store = memStore(), h = createVisitsHandler(store, () => 'pw', at('2026-12-26T21:30:00Z'));
  for (const b of [{ e: 'visit', s: 'instagram' }, { e: 'visit', s: 'instagram' }, { e: 'visit', s: 'direct' }, { e: 'whatsapp', s: 'instagram' }]) assert.equal((await h(hit(b))).status, 204);
  assert.deepEqual([...store.m], [['2026-12-27', { visit: { instagram: 2, direct: 1 }, whatsapp: { instagram: 1 } }]]);
  assert.equal((await h(read())).status, 401);
  store.m.set('2026-12-20', { visit: { google: 4 } });
  assert.deepEqual(await (await h(read('?from=2026-12-21&to=2026-12-27', signToken('pw')))).json(), { days: { '2026-12-27': { visit: { instagram: 2, direct: 1 }, whatsapp: { instagram: 1 } } }, since: '2026-12-20' });
});

test('hits from elsewhere, or with anything we did not define, are dropped', async () => {
  const store = memStore(), h = createVisitsHandler(store, () => 'pw');
  assert.equal((await h(hit({ e: 'visit', s: 'direct' }, 'https://evil.example'))).status, 403);
  assert.equal((await h(hit({ e: 'visit', s: 'direct' }, null))).status, 403);
  for (const b of ['not json', 'null', { e: 'visit' }, { e: '__proto__', s: 'direct' }, { e: 'visit', s: 'constructor' }, { e: 'x', s: 'direct' }]) assert.equal((await h(hit(b))).status, 400, JSON.stringify(b));
  assert.equal(store.m.size, 0);
  assert.equal((await h(hit({ e: 'visit', s: 'direct' }, 'https://highline-kitchen.netlify.app'))).status, 403, 'only the company domain counts');
  assert.equal((await h(new Request('https://x/api/visits', { method: 'DELETE' }))).status, 405);
});

test('our own check of the live counter is kept apart, so it never looks like the first day of counting', async () => {
  const store = memStore(), h = createVisitsHandler(store, () => 'pw', at('2026-12-26T10:00:00Z')), all = async () => (await h(read('', signToken('pw')))).json();
  assert.equal((await h(hit({ e: 'visit', s: 'test' }))).status, 204);
  assert.deepEqual(await all(), { days: {}, since: null }); assert.deepEqual(store.m.get('test'), { visit: { test: 1 } });
  await h(hit({ e: 'visit', s: 'tiktok' })); assert.equal((await all()).since, '2026-12-26');
});

test('the counter is wired on the pages and the order form', () => {
  const file = (f) => readFileSync(new URL('../public/js/' + f, import.meta.url), 'utf8');
  assert.match(file('common.js'), /createVisits\(CONFIG\.api, window\)/); assert.match(file('common.js'), /visits\.hit\(k\)/);
  assert.match(file('design.js'), /visits\.hit\('order'\)/);
});
