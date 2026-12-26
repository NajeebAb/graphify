// The owner's monthly report: reads the orders and the visit totals (never changes them) and writes a one-page PDF and the Excel files.
//   HK_ADMIN_PASSWORD=… node scripts/monthly-report.mjs <out-dir> [YYYY-MM, default: last month] [orders.json instead of the live site]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ordersWorkbook, day } from '../public/js/orders-excel.js';
import { addVisits, monthBefore, monthReport, reportHtml, reportText, salesWorkbook } from './report-core.mjs';
import { connect, logo, savePdf } from './report-io.mjs';

const [out, month = monthBefore(day(new Date().toISOString()).slice(0, 7)), file] = process.argv.slice(2);
if (!out || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) { console.error('usage: monthly-report.mjs <out-dir> [YYYY-MM] [orders.json]'); process.exit(2); }

const site = file ? null : await connect(), orders = file ? JSON.parse(readFileSync(file, 'utf8')) : await site.orders(), m = monthReport(orders, month, process.env.HK_NOW ? new Date(process.env.HK_NOW) : new Date());
const r = site ? addVisits(m, await site.visits(m.period.priorFrom, m.period.to)) : m, name = r.period.file;
mkdirSync(out, { recursive: true });
const save = async (f, blob) => writeFileSync(join(out, f), Buffer.from(await blob.arrayBuffer()));
await save(`كل-الطلبات-${name}.xlsx`, ordersWorkbook(orders));
if (r.sales.done) await save(`مبيعات-${name}.xlsx`, salesWorkbook(r));
await savePdf(reportHtml(r, logo()), join(out, `تقرير-${name}.pdf`));
console.log(reportText(r));
