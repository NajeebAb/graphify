// The browser's copy of the company's data: loads it, keeps it fresh, and sends every change to the server (or to the demo).
import { today } from './calc.js';
export const S = { me: null, projects: [], users: [], events: [], tickets: [], expenses: [], payouts: [], settings: null, demo: false, tag: '', at: 0, online: true };
const subs = new Set();
export const onChange = (f) => { subs.add(f); return () => subs.delete(f); };
export const emit = (why = 'data') => { for (const f of [...subs]) f(why); };
export class ApiError extends Error { constructor(code, x = {}) { super(code); this.code = code; Object.assign(this, x); } }
let backend = null, index = new Map(), people = new Map(), busy = 0;
export const project = (id) => index.get(id), user = (id) => people.get(id), userName = (id) => people.get(id)?.name || '';
export const imageUrl = (p) => (p.hasSnapshot ? backend.image(p) : '');

async function http(path, body) {
  let r; try { r = await fetch('/api/team/' + path, body ? { method: 'POST', headers: { 'content-type': 'application/json', 'x-team': '1' }, body: JSON.stringify(body) } : { cache: 'no-store' }); } catch { S.online = false; emit('net'); throw new ApiError('offline'); }
  if (!S.online) { S.online = true; emit('net'); }
  if (r.status === 204) return null; const d = await r.json().catch(() => ({ error: 'server' })); if (!r.ok) throw new ApiError(d.error || 'server', d); return d;
}
export const remote = { state: (tag) => http('state' + (tag ? '?tag=' + encodeURIComponent(tag) : '')), op: async (o) => (await http('op', o)).res, image: (p) => '/api/team/image/' + encodeURIComponent(p.id), login: (b) => http('login', b), setup: (b) => http('setup', b), logout: () => http('logout', {}) };
export const use = (b, demo = false) => { backend = b; S.demo = demo; S.tag = ''; };

const reindex = () => { index = new Map(S.projects.map((p) => [p.id, p])); people = new Map(S.users.map((u) => [u.id, u])); };
export async function refresh(force = false) {
  if (busy && !force) return false; const s = await backend.state(force ? '' : S.tag); S.at = Date.now(); if (!s) return false;
  s.projects.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')); Object.assign(S, s); reindex(); emit(); return true;
}
function merge(p) { const i = S.projects.findIndex((x) => x.id === p.id); if (p.gone && i >= 0) { S.projects.splice(i, 1); } else if (i >= 0) S.projects[i] = p; else S.projects.unshift(p); reindex(); }
let soon; const later = () => { clearTimeout(soon); soon = setTimeout(() => refresh().catch(() => {}), 700); };
/** Send one change. The returned project replaces the local one at once; the rest follows from the server. */
export async function op(name, data = {}) {
  busy++; let res; try { res = await backend.op({ op: name, ...data }); } finally { busy--; }
  if (Array.isArray(res) && name === 'project.bulk') { for (const x of res) if (x.ok) merge(x.ok); emit(); later(); } else if (res?.stage && res.no) { merge(res); emit(); later(); } else await refresh(true);
  return res;
}
/** Look for colleagues' changes: every 20 seconds while the page is in view, and at once when it comes back into view. */
export function poll(onLogin) {
  const go = async () => { if (document.hidden) return; try { await refresh(); } catch (e) { if (e.code === 'login') onLogin(); } };
  setInterval(go, S.demo ? 3600e3 : 20e3); document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - S.at > 5e3) go(); }); addEventListener('online', go);
}
export { today };
