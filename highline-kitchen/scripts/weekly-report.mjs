// The owner's weekly report: reads the orders and the visit totals (never changes them) and writes a full PDF (the week at a glance, then every new order with its picture) and the Excel files.
//   HK_ADMIN_PASSWORD=… node scripts/weekly-report.mjs <out-dir> [YYYY-MM-DD, the week's last day; default: the last Thursday that is over] [orders.json instead of the live site]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ordersWorkbook } from '../public/js/orders-excel.js';
import { addVisits, lastWeekEnd, reportHtml, reportText, salesWorkbook, weekReport } from './report-core.mjs';
import { connect, logo, savePdf } from './report-io.mjs';

const now = process.env.HK_NOW ? new Date(process.env.HK_NOW) : new Date(), [out, last = lastWeekEnd(now), file] = process.argv.slice(2);
if (!out || !/^\d{4}-\d{2}-\d{2}$/.test(last) || isNaN(Date.parse(last))) { console.error('usage: weekly-report.mjs <out-dir> [YYYY-MM-DD] [orders.json]'); process.exit(2); }

const site = file ? null : await connect(), orders = file ? JSON.parse(readFileSync(file, 'utf8')) : await site.orders(), week = weekReport(orders, last, now), r = site ? addVisits(week, await site.visits(week.period.priorFrom, week.period.to)) : week, pics = {};
for (const o of r.got) pics[o.id] = o.snapshot || (site && o.hasSnapshot ? (await site.order(o.id)).snapshot : '');
mkdirSync(out, { recursive: true });
const save = async (f, blob) => writeFileSync(join(out, f), Buffer.from(await blob.arrayBuffer()));
await save(`كل-الطلبات-${r.period.file}.xlsx`, ordersWorkbook(orders));
if (r.sales.done) await save(`مبيعات-${r.period.file}.xlsx`, salesWorkbook(r));
await savePdf(reportHtml(r, logo(), pics), join(out, `تقرير-${r.period.file}.pdf`));
console.log(reportText(r));
