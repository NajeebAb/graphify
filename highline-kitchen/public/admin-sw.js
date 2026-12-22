// Shows a phone notification for each new order, and opens that order when it is tapped.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('push', (e) => {
  let m = {}; try { m = e.data.json(); } catch {}
  e.waitUntil(Promise.all([
    self.registration.showNotification(m.title || 'طلب جديد من الموقع', { body: m.body || '', tag: m.id || 'order', icon: '/img/site/icon-192.png', badge: '/img/site/badge-96.png', dir: 'rtl', lang: 'ar', data: { url: m.url || '/admin' } }),
    self.clients.matchAll({ type: 'window' }).then((all) => all.forEach((c) => c.postMessage({ type: 'refresh' }))),
  ]));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close(); const url = e.notification.data?.url || '/admin';
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then((all) => {
    const open = all.find((c) => new URL(c.url).pathname.startsWith('/admin')); if (!open) return self.clients.openWindow(url);
    open.postMessage({ type: 'open', id: url.split('#')[1] || '' }); return open.focus();
  }));
});
