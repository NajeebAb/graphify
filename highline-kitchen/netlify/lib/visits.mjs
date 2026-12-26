// Site visits as plain daily totals: { 'YYYY-MM-DD': { visit: { instagram: 12, … }, whatsapp: { … } } }. Nothing about any one visitor is kept.
import { isStaff, SITE_ORIGINS } from './handlers.mjs';
import { day } from '../../public/js/orders-excel.js';

const KINDS = ['visit', 'design', 'whatsapp', 'call', 'order'];
const SOURCES = ['google-ads', 'google', 'instagram', 'tiktok', 'snapchat', 'facebook', 'x', 'other', 'direct', 'test']; // 'test' is for our own checks; reports leave it out
const plain = (status) => new Response(null, { status, headers: { 'cache-control': 'no-store' } });

/** store: { get(key), list(), update(key, (old|null) => new) → saved? } */
export function createVisitsHandler(store, getSecret, now = () => new Date()) {
  return async (req) => {
    const url = new URL(req.url);
    if (req.method === 'POST') {
      const origin = req.headers.get('origin');
      if (origin !== url.origin && !SITE_ORIGINS.has(origin)) return plain(403);
      let b; try { b = await req.json(); } catch { return plain(400); }
      if (!KINDS.includes(b?.e) || !SOURCES.includes(b.s)) return plain(400);
      const saved = await store.update(day(now().toISOString()), (d) => ({ ...d, [b.e]: { ...d?.[b.e], [b.s]: (d?.[b.e]?.[b.s] || 0) + 1 } }));
      return plain(saved ? 204 : 503);
    }
    if (req.method !== 'GET') return plain(405);
    if (!isStaff(req, getSecret)) return plain(401);
    const a = url.searchParams.get('from') || '', z = url.searchParams.get('to') || '9999', keys = (await store.list()).sort(), wanted = keys.filter((k) => k >= a && k <= z);
    const days = Object.fromEntries(await Promise.all(wanted.map(async (k) => [k, await store.get(k)])));
    return Response.json({ days, since: keys[0] || null }, { headers: { 'cache-control': 'no-store' } });
  };
}
