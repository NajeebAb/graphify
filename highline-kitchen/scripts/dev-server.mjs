// Local dev server: serves public/ and runs the same order handlers as Netlify,
// with an in-memory store. ADMIN_PASSWORD defaults to "admin" locally.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { createOrdersHandler, createLoginHandler } from '../netlify/lib/handlers.mjs';
import { createVisitsHandler } from '../netlify/lib/visits.mjs';
import { createPush, orderMessage } from '../netlify/lib/push.mjs';

const root = new URL('../public/', import.meta.url).pathname;
const mem = new Map();
const store = { get: async (k) => mem.get(k) ?? null, set: async (k, v) => void mem.set(k, v),
  delete: async (k) => void mem.delete(k), list: async () => [...mem.keys()] };
const secret = () => process.env.ADMIN_PASSWORD || 'admin';
const mem2 = new Map(), push = createPush({ get: async (k) => mem2.get(k) ?? null, set: async (k, v) => void mem2.set(k, v), add: async (k, v) => !mem2.has(k) && !!mem2.set(k, v), delete: async (k) => void mem2.delete(k), list: async () => [...mem2.keys()] }, secret);
const mem3 = new Map(), visits = createVisitsHandler({ get: async (k) => mem3.get(k) ?? null, list: async () => [...mem3.keys()], update: async (k, fn) => !!mem3.set(k, fn(mem3.get(k) ?? null)) }, secret);
const orders = createOrdersHandler(store, secret, (o) => push.notify(orderMessage(o))), login = createLoginHandler(secret);
const types = { '.bin': 'application/octet-stream', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon' };
export const forms = [];

const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const chunks = []; for await (const c of req) chunks.push(c);
  const body = Buffer.concat(chunks);
  const toWeb = () => new Request(url, { method: req.method, headers: req.headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : body });
  const send = async (r) => { res.writeHead(r.status, Object.fromEntries(r.headers)); res.end(Buffer.from(await r.arrayBuffer())); };
  try {
    if (url.pathname === '/api/push') return send(await push.handle(toWeb()));
    if (url.pathname === '/api/visits') return send(await visits(toWeb()));
    if (url.pathname === '/api/login') return send(await login(toWeb()));
    const m = url.pathname.match(/^\/api\/orders(?:\/([^/]+))?$/);
    if (m) return send(await orders(toWeb(), m[1] ? { id: decodeURIComponent(m[1]) } : {}));
    if (req.method === 'POST') { forms.push(Object.fromEntries(new URLSearchParams(body.toString()))); console.log('[form]', forms.at(-1)['form-name'], forms.at(-1).orderId); res.writeHead(200); return res.end('ok'); }
    let p = url.pathname === '/' ? '/index.html' : /^\/[a-z0-9-]+$/.test(url.pathname) ? url.pathname + '.html' : url.pathname;
    const file = normalize(join(root, p));
    if (!file.startsWith(root)) { res.writeHead(403); return res.end(); }
    const data = await readFile(file);
    res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream' }); res.end(data);
  } catch (e) { res.writeHead(e.code === 'ENOENT' ? 404 : 500); res.end(String(e.code || e.message)); }
});
const port = Number(process.env.PORT || 8888);
server.listen(port, () => console.log(`dev server http://localhost:${port}`));
