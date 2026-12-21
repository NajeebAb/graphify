// The company system's server: accounts, sessions, and the shared rules from public/js/team/core.js over Netlify Blobs.
import { createHmac, createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { applyOp, snapshot, syncOrders, firstOwner, update, OpError, mayView } from '../../public/js/team/core.js';
import { TO_ORDER, can } from '../../public/js/team/model.js';
import { checkPassword } from './auth.mjs';

const json = (d, status = 200, h = {}) => Response.json(d, { status, headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...h } });
const kdf = (pw, salt) => new Promise((ok, no) => scrypt(pw.normalize('NFKC'), salt, 32, { N: 16384, r: 8, p: 1 }, (e, k) => (e ? no(e) : ok(k))));
export const env = {
  hash: async (pw) => { const s = randomBytes(16); return `s1$${s.toString('base64url')}$${(await kdf(pw, s)).toString('base64url')}`; },
  verify: async (pw, h) => { const [, s, k] = String(h || '').split('$'); if (!s || typeof pw !== 'string' || pw.length > 200) return false; const a = Buffer.from(k, 'base64url'), b = await kdf(pw, Buffer.from(s, 'base64url')); return a.length === b.length && timingSafeEqual(a, b); },
};
const DUMMY = env.hash(randomBytes(12).toString('hex')); // unknown names take as long as known ones
const DAYS = 7, MAX_FAILS = 6, LOCK_MS = 15 * 60e3;
const lim = (k) => 'lim-' + createHash('sha256').update(k).digest('hex').slice(0, 24);

/** orders: { changed(seen) -> { list, seen }, setStatus(id, status), image(id) }: the website's own order store. */
export function createTeamHandler(db, orders, getAdminPassword) {
  let secret;
  const key = async () => (secret ||= (await db.get('sys', 'secret'))?.v.k || (await (async () => { await db.put('sys', 'secret', { k: randomBytes(32).toString('base64url') }, { isNew: true }); return (await db.get('sys', 'secret')).v.k; })()));
  const sign = async (body) => createHmac('sha256', await key()).update(body).digest('base64url');
  const cookie = (v, req, age) => `hl_team=${v}; Path=/api/team; HttpOnly; SameSite=Strict; Max-Age=${age}${new URL(req.url).protocol === 'https:' ? '; Secure' : ''}`;
  const session = async (u, req) => { const b = `${u.id}.${u.sv || 0}.${Date.now() + DAYS * 864e5}`; return cookie(`${b}.${await sign(b)}`, req, DAYS * 86400); };
  async function who(req) {
    const raw = /(?:^|;\s*)hl_team=([^;]+)/.exec(req.headers.get('cookie') || '')?.[1]; if (!raw) return null;
    const i = raw.lastIndexOf('.'), b = raw.slice(0, i), a = Buffer.from(raw.slice(i + 1)), c = Buffer.from(await sign(b)); if (a.length !== c.length || !timingSafeEqual(a, c)) return null;
    const [id, sv, exp] = b.split('.'); if (Number(exp) < Date.now()) return null;
    const u = (await db.get('user', id))?.v; return u && u.active !== false && String(u.sv || 0) === sv ? u : null;
  }
  const locked = async (keys) => { for (const k of keys) { const x = (await db.get('sys', lim(k)))?.v; if (x?.until > Date.now()) return Math.ceil((x.until - Date.now()) / 60e3); } return 0; };
  const miss = (keys) => Promise.all(keys.map((k) => update(db, 'sys', lim(k), (x) => { const n = (x && Date.now() - Date.parse(x.u) < LOCK_MS ? x.n : 0) + 1; return { n, until: n >= MAX_FAILS * (k.startsWith('ip:') ? 4 : 1) ? Date.now() + LOCK_MS : 0 }; })));
  async function pull() {
    const seen = (await db.get('sys', 'orders'))?.v.seen || {}, r = await orders.changed(seen); if (!r.list.length && !r.moved) return;
    await syncOrders(db, r.list); await update(db, 'sys', 'orders', () => ({ seen: r.seen }));
  }

  return async (req, path, ip = '') => {
    try {
      const body = async () => { if (!/^application\/json/.test(req.headers.get('content-type') || '') || req.headers.get('x-team') !== '1') throw new OpError('bad_request'); const t = await req.text(); if (t.length > 2e6) throw new OpError('too_long'); try { return JSON.parse(t); } catch { throw new OpError('bad_request'); } };
      if (req.method === 'POST' && (path === 'login' || path === 'setup')) {
        const b = await body(), name = String(b.username || '').trim().toLowerCase().slice(0, 40), keys = [path === 'setup' ? 'setup' : 'u:' + name, 'ip:' + ip], wait = await locked(keys); if (wait) return json({ error: 'locked', wait }, 429);
        if (path === 'setup') {
          if (!checkPassword(b.admin, getAdminPassword())) { await miss(keys); return json({ error: 'wrong_password' }, 401); }
          const u = await firstOwner(db, b, env); return json({ ok: true }, 200, { 'set-cookie': await session(u, req) });
        }
        const u = (await db.all('user')).find((x) => x.username === name), ok = await env.verify(b.password, u?.pass || (await DUMMY));
        if (!u || !ok || u.active === false) { await miss(keys); return json({ error: 'wrong_login' }, 401); }
        await update(db, 'sys', lim('u:' + name), () => ({ n: 0, until: 0 })); await update(db, 'user', u.id, (x) => ({ ...x, seen: new Date().toISOString() }));
        return json({ ok: true }, 200, { 'set-cookie': await session(u, req) });
      }
      if (req.method === 'POST' && path === 'logout') return json({ ok: true }, 200, { 'set-cookie': cookie('', req, 0) });
      const u = await who(req);
      if (!u) return json({ error: 'login', setup: !(await db.all('user')).length }, 401);
      if (req.method === 'GET' && path === 'state') {
        await pull().catch((e) => console.error('orders sync', e));
        const s = await snapshot(db, u), text = JSON.stringify(s), tag = createHash('sha1').update(text).digest('base64url');
        if (new URL(req.url).searchParams.get('tag') === tag) return new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } });
        return json({ ...s, tag, now: Date.now() });
      }
      if (req.method === 'GET' && path.startsWith('image/')) {
        const p = (await db.get('project', path.slice(6)))?.v, ev = p && !can(u, 'all') ? new Set([...(await db.all('event')), ...(await db.all('ticket'))].filter((e) => !e.gone && e.userId === u.id).map((e) => e.projectId)) : null;
        const src = p?.orderId && mayView(u, p, { assigned: ev }) ? await orders.image(p.orderId) : null, m = /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(src || '');
        return m ? new Response(Buffer.from(m[2], 'base64'), { headers: { 'content-type': m[1], 'cache-control': 'private, max-age=86400', 'x-content-type-options': 'nosniff' } }) : json({ error: 'not_found' }, 404);
      }
      if (req.method === 'POST' && path === 'op') {
        const o = await body(), res = await applyOp(db, u, o, env);
        for (const p of Array.isArray(res) ? res.map((x) => x.ok) : [res]) if (p?.orderId && p.stage) { // keep the older orders board in step
          const cur = (await db.get('project', p.id))?.v, st = TO_ORDER[p.stage];
          if (cur && cur.os !== st) { await orders.setStatus(p.orderId, st); await update(db, 'project', p.id, (x) => ({ ...x, os: st })); }
        }
        return json({ res }, 200, res?.relogin ? { 'set-cookie': await session((await db.get('user', u.id)).v, req) } : {});
      }
      return json({ error: 'not_found' }, 404);
    } catch (e) {
      if (e instanceof OpError) return json({ error: e.code, ...(e.info ? { info: e.info } : {}) }, { forbidden: 403, not_found: 404, changed: 409, busy: 409 }[e.code] || 400);
      console.error('team', e); return json({ error: 'server' }, 500);
    }
  };
}
