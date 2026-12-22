// Local dev server: serves public/ and runs the same order handlers as Netlify,
// with an in-memory store. ADMIN_PASSWORD defaults to "admin" locally.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { createOrdersHandler, createLoginHandler } from '../netlify/lib/handlers.mjs';
import { createTeamHandler } from '../netlify/lib/team.mjs';
import { memoryDb } from '../public/js/team/core.js';

const root = new URL('../public/', import.meta.url).pathname;
const mem = new Map();
const store = { get: async (k) => mem.get(k) ?? null, set: async (k, v) => void mem.set(k, v),
  delete: async (k) => void mem.delete(k), list: async () => [...mem.keys()] };
const secret = () => process.env.ADMIN_PASSWORD || 'admin';
const orders = createOrdersHandler(store, secret), login = createLoginHandler(secret);
// the company system over the same in-memory orders (values are read as objects here, as Netlify Blobs returns them)
const read = (k) => { const v = mem.get(k); return typeof v === 'string' ? JSON.parse(v) : v; };
const team = createTeamHandler(memoryDb(), {
  changed: async (seen) => { const tags = Object.fromEntries([...mem.keys()].map((k) => [k, JSON.stringify(read(k)).length + ':' + (read(k).updatedAt || '') + read(k).status])); const list = Object.keys(tags).filter((k) => seen[k] !== tags[k]).map(read).map(({ snapshot, ...o }) => ({ ...o, hasSnapshot: !!snapshot })); return { list, seen: tags, moved: Object.keys(seen).length !== mem.size }; },
  setStatus: async (id, status) => { const o = read(id); if (o) mem.set(id, typeof mem.get(id) === 'string' ? JSON.stringify({ ...o, status }) : { ...o, status }); },
  image: async (id) => read(id)?.snapshot || null,
}, secret);
const types = { '.bin': 'application/octet-stream', '.json': 'application/json',  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon' };
export const forms = [];

const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const chunks = []; for await (const c of req) chunks.push(c);
  const body = Buffer.concat(chunks);
  const toWeb = () => new Request(url, { method: req.method, headers: req.headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : body });
  const send = async (r) => { res.writeHead(r.status, Object.fromEntries(r.headers)); res.end(Buffer.from(await r.arrayBuffer())); };
  try {
    if (url.pathname === '/api/login') return send(await login(toWeb()));
    if (url.pathname.startsWith('/api/team/')) return send(await team(toWeb(), url.pathname.slice(10), '127.0.0.1'));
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
