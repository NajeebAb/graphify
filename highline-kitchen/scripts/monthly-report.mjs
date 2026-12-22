// The owner's monthly report: reads the orders (never changes them) and writes a one-page PDF and the Excel files.
//   HK_ADMIN_PASSWORD=… node scripts/monthly-report.mjs <out-dir> [YYYY-MM, default: last month] [orders.json instead of the live site]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { ordersWorkbook, day } from '../public/js/orders-excel.js';
import { monthBefore, monthName, monthReport, reportHtml, reportText, salesWorkbook } from './report-core.mjs';

const [out, month = monthBefore(day(new Date().toISOString()).slice(0, 7)), file] = process.argv.slice(2);
if (!out || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) { console.error('usage: monthly-report.mjs <out-dir> [YYYY-MM] [orders.json]'); process.exit(2); }

async function live() {
  const site = process.env.HK_SITE || 'https://highline-kitchen.netlify.app';
  const get = async (path, init) => { const r = await fetch(site + path, init); if (!r.ok) throw new Error(`${path}: ${r.status}`); return r.json(); };
  const { token } = await get('/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password: process.env.HK_ADMIN_PASSWORD || '' }) });
  return (await get('/api/orders', { headers: { authorization: 'Bearer ' + token } })).orders;
}
const orders = file ? JSON.parse(readFileSync(file, 'utf8')) : await live(), r = monthReport(orders, month, process.env.HK_NOW ? new Date(process.env.HK_NOW) : new Date()), name = monthName(month).replace(' ', '-');
mkdirSync(out, { recursive: true });
const save = async (f, blob) => writeFileSync(join(out, f), Buffer.from(await blob.arrayBuffer()));
await save(`كل-الطلبات-${name}.xlsx`, ordersWorkbook(orders));
if (r.sales.done) await save(`مبيعات-${name}.xlsx`, salesWorkbook(r));

const { chromium } = createRequire(import.meta.url)('playwright'), logo = 'data:image/png;base64,' + readFileSync(new URL('../public/img/site/logo-mark.png', import.meta.url)).toString('base64');
const browser = await chromium.launch(process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY } } : {});
try {
  const page = await browser.newPage(); await page.setContent(reportHtml(r, logo), { waitUntil: 'networkidle' }); await page.evaluate(() => document.fonts.ready);
  await page.pdf({ path: join(out, `تقرير-${name}.pdf`), printBackground: true, preferCSSPageSize: true });
} finally { await browser.close(); }
console.log(reportText(r));
