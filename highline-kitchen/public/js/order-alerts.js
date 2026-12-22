// The dashboard's "new order" notifications on this phone or computer: switch on, switch off, and what is missing if they cannot work yet.
const bytes = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const worker = () => navigator.serviceWorker.register('/admin-sw.js', { scope: '/admin' }).then(async (r) => { if (!r.active) await new Promise((ok) => { const w = r.installing || r.waiting; if (!w) return ok(); w.addEventListener('statechange', () => w.state === 'activated' && ok()); }); return r; });

/** 'on' | 'off' | 'blocked' (refused in the browser) | 'install' (iPhone: add to the home screen first) | 'none' (this browser has no notifications) */
export async function alertsState() {
  if (ios && !installed) return 'install';
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'none';
  if (Notification.permission === 'denied') return 'blocked';
  const reg = await navigator.serviceWorker.getRegistration('/admin'), sub = reg && await reg.pushManager.getSubscription();
  return sub && Notification.permission === 'granted' ? 'on' : 'off';
}

/** Must be called from a tap. api(path, options) is the dashboard's own signed-in call. */
export async function alertsOn(api) {
  if (await Notification.requestPermission() !== 'granted') throw new Error('blocked');
  const reg = await worker(), { key } = await api('/api/push'), want = bytes(key); let sub = await reg.pushManager.getSubscription();
  const same = sub?.options?.applicationServerKey && String(new Uint8Array(sub.options.applicationServerKey)) === String(want);
  if (sub && !same) { await sub.unsubscribe(); sub = null; }
  sub ||= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: want });
  try { await api('/api/push', { method: 'POST', body: JSON.stringify({ subscription: sub }) }); } catch (e) { await sub.unsubscribe().catch(() => {}); throw e; }
}

export async function alertsOff(api) {
  const reg = await navigator.serviceWorker.getRegistration('/admin'), sub = reg && await reg.pushManager.getSubscription(); if (!sub) return;
  await api('/api/push', { method: 'DELETE', body: JSON.stringify({ subscription: sub }) }).catch(() => {}); await sub.unsubscribe();
}

/** Opened from a notification, or an order came in while the dashboard is open. */
export function onAlert(open, refresh) {
  navigator.serviceWorker?.addEventListener('message', (e) => { if (e.data?.type === 'open' && e.data.id) open(e.data.id); else if (e.data?.type === 'refresh') refresh(); });
}
