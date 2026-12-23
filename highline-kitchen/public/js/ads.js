// Google Ads result counting: orders, WhatsApp and call clicks. Off until CONFIG.googleAds.id is filled in.
// Of an order, only its number is reported; the customer's name and phone number are never sent.
export function clickKind(href, whatsapp) {
  if (!href) return '';
  if (href.startsWith(`https://wa.me/${whatsapp}`)) return 'whatsapp';
  return href.startsWith('tel:') ? 'call' : '';
}

export function createAds(cfg, win, doc) {
  const on = !!cfg?.id && !['localhost', '127.0.0.1'].includes(win.location.hostname);
  if (!on) return { track() {} };
  win.dataLayer = win.dataLayer || [];
  function gtag() { win.dataLayer.push(arguments); } // Google's tag needs the arguments object itself, not an array
  gtag('js', new Date());
  gtag('config', cfg.id);
  doc.head.append(Object.assign(doc.createElement('script'), { async: true, src: `https://www.googletagmanager.com/gtag/js?id=${cfg.id}` }));
  const done = new Set();
  return {
    track(kind, { id } = {}) {
      const label = cfg[kind];
      if (!label || (kind !== 'order' && done.has(kind))) return;
      done.add(kind);
      gtag('event', 'conversion', { send_to: `${cfg.id}/${label}`, ...(id ? { transaction_id: id } : {}) });
    },
  };
}
