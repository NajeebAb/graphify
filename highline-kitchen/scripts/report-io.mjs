// Shared by the owner's scripts: signing in to the live orders, and printing a page to PDF.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

/** Signs in with HK_ADMIN_PASSWORD → { orders(), order(id), visits(from, to), told(id) } */
export async function connect(site = process.env.HK_SITE || 'https://highline-kitchen.netlify.app') {
  const call = async (path, init = {}) => { const r = await fetch(site + path, init); if (!r.ok) throw new Error(`${path}: ${r.status}`); return r.json(); };
  const { token } = await call('/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password: process.env.HK_ADMIN_PASSWORD || '' }) });
  const auth = { authorization: 'Bearer ' + token, 'content-type': 'application/json' };
  return {
    orders: async () => (await call('/api/orders', { headers: auth })).orders,
    order: async (id) => (await call('/api/orders/' + id, { headers: auth })).order,
    visits: (from, to) => call(`/api/visits?from=${from}&to=${to}`, { headers: auth }),
    /** Remember that the owner heard about this order. Nothing else in it changes. */
    told: (id) => call('/api/orders/' + id, { method: 'PATCH', headers: auth, body: JSON.stringify({ told: true }) }),
  };
}

export const logo = () => 'data:image/png;base64,' + readFileSync(new URL('../public/img/site/logo-mark.png', import.meta.url)).toString('base64');

export async function savePdf(html, path) {
  const { chromium } = createRequire(import.meta.url)('playwright'), browser = await chromium.launch(process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY } } : {});
  try {
    const page = await browser.newPage(); await page.setContent(html, { waitUntil: 'networkidle' }); await page.evaluate(() => document.fonts.ready);
    await page.pdf({ path, printBackground: true, preferCSSPageSize: true });
  } finally { await browser.close(); }
}
