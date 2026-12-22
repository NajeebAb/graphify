// The owner's month at a glance, worked out from the orders alone. No I/O here.
import { STATUS, day, localPhone, wanted } from '../public/js/orders-excel.js';
import { workbook } from '../public/js/xlsx.js';
import { TYPE_NAME } from '../public/js/designs.js';

const HOUR = 36e5, DAY = 24 * HOUR;
export const PROMISE = 48; // hours: what the site promises the customer
const NAMES = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
export const monthName = (m) => `${NAMES[+m.slice(5) - 1]} ${m.slice(0, 4)}`;
export const monthBefore = (m) => { const [y, n] = m.split('-').map(Number); return n === 1 ? `${y - 1}-12` : `${y}-${String(n - 1).padStart(2, '0')}`; };
const monthOf = (iso) => day(iso).slice(0, 7);
/** A measuring date is wall-clock time in Riyadh. */
const visit = (o) => (o.measureDate ? Date.parse((o.measureDate.length > 10 ? o.measureDate : o.measureDate + 'T23:59') + ':00+03:00') : null);
const since = (o) => o.history?.at(-1)?.at || o.updatedAt || o.createdAt;

/**
 * What the staff wrote in an order's notes: "السعر 18500 المدفوع 5000" (Arabic digits, commas and "ألف" are fine; the last mention counts).
 * → { price, paid }, null where nothing readable was written.
 */
export function money(notes) {
  const t = String(notes || '').replace(/[\u0660-\u0669]/g, (d) => d.charCodeAt(0) - 0x660).replace(/[أإآ]/g, 'ا').replace(/(\d)[,،٬](?=\d{3}(?!\d))/g, '$1');
  const last = (words, not) => {
    let v = null;
    for (const m of t.matchAll(new RegExp(`(?<![\\u0621-\\u064a])و?(?:${words})(?![\\u0621-\\u064a])([^\\d\\n]{0,25}?)(\\d+(?:\\.\\d+)?)\\s*(الف)?`, 'g'))) if (!not.test(m[1])) v = Math.round(+m[2] * (m[3] ? 1000 : 1));
    return v;
  };
  return { price: last('السعر|سعر|بسعر', /مدفوع|دفع|عربون|باقي/), paid: last('المدفوع|مدفوع|دفع|العربون|عربون', /سعر|باقي/) };
}

export function monthReport(orders, month, now = new Date()) {
  const t = +now, got = orders.filter((o) => monthOf(o.createdAt) === month), before = orders.filter((o) => monthOf(o.createdAt) === monthBefore(month)).length;
  const count = (list) => { const m = new Map(); for (const k of list) m.set(k, (m.get(k) || 0) + 1); return [...m].sort((a, b) => b[1] - a[1]); };
  const byStatus = Object.keys(STATUS).map((s) => [STATUS[s].ar, got.filter((o) => o.status === s).length]);
  const byType = count(got.flatMap((o) => (o.designs?.length ? o.designs : [o.design || {}]).map((d) => TYPE_NAME[d.type || 'kitchen'])));

  // how fast the customer heard from us: the first change of state after the order came in
  const waits = got.map((o) => ({ o, h: o.history?.[0] ? (Date.parse(o.history[0].at) - Date.parse(o.createdAt)) / HOUR : o.status === 'new' ? null : undefined }));
  const known = waits.filter((w) => w.h != null), reply = { known: known.length, inTime: known.filter((w) => w.h <= PROMISE).length, hours: known.length ? known.reduce((a, w) => a + w.h, 0) / known.length : null };

  // everything still open that nobody moved, from any month
  const age = (ms) => Math.floor((t - ms) / DAY), follow = [];
  for (const o of orders) {
    const at = Date.parse(since(o)), v = visit(o);
    if (o.status === 'new' && t - Date.parse(o.createdAt) > PROMISE * HOUR) follow.push({ o, rank: 0, days: age(Date.parse(o.createdAt)), why: 'ما أحد تواصل معه' });
    else if (o.status === 'scheduled' && v && t - v > DAY) follow.push({ o, rank: 1, days: age(v), why: 'موعد القياس فات والحالة ما تغيّرت' });
    else if (o.status === 'scheduled' && !v) follow.push({ o, rank: 2, days: age(at), why: 'حالته موعد قياس بدون تاريخ' });
    else if (o.status === 'contacted' && t - at > 7 * DAY) follow.push({ o, rank: 3, days: age(at), why: 'تواصلوا معه وما فيه جديد' });
    else if (o.status === 'measured' && t - at > 7 * DAY) follow.push({ o, rank: 4, days: age(at), why: 'تم القياس وينتظر العرض' });
  }
  follow.sort((a, b) => a.rank - b.rank || b.days - a.days);

  const done = orders.filter((o) => o.status === 'closed' && monthOf(since(o)) === month).map((o) => ({ o, at: since(o), ...money(o.staffNotes) }));
  const odd = done.filter((d) => d.price && (d.price < 500 || (d.paid || 0) > d.price)), priced = done.filter((d) => d.price && !odd.includes(d)); // an odd price is asked about, not added up
  const sum = (k) => priced.reduce((a, d) => a + (d[k] || 0), 0), sales = { done: done.length, priced: priced.length, price: sum('price'), paid: sum('paid') };
  sales.left = sales.price - sales.paid;
  const coming = orders.filter((o) => o.status === 'scheduled' && visit(o) > t).sort((a, b) => visit(a) - visit(b));
  return { month, got, before, byStatus, byType, byCity: count(got.map((o) => o.city)), reply, follow, done, sales, odd, unpriced: done.filter((d) => !d.price), cancelled: orders.filter((o) => o.status === 'cancelled' && monthOf(since(o)) === month).length, coming };
}

const n = (v) => Math.round(v).toLocaleString('en-US');
/** The month's finished orders with the prices the staff wrote. */
export function salesWorkbook(r) {
  const warn = (v) => ({ v, fill: '#FCE8D5', color: '#9A4B06' });
  return workbook({
    name: 'المبيعات', title: `مبيعات هاي لاين - ${monthName(r.month)}`, note: `الطلبات المكتملة: ${r.sales.done}   •   المبيعات: ${n(r.sales.price)} ريال   •   المدفوع: ${n(r.sales.paid)} ريال   •   الباقي: ${n(r.sales.left)} ريال`,
    cols: [{ label: 'رقم الطلب', w: 17, type: 'ltr' }, { label: 'تاريخ الإكمال', w: 14, type: 'date' }, { label: 'الاسم', w: 24, bold: true }, { label: 'الجوال', w: 14, type: 'ltr' }, { label: 'المدينة', w: 13 }, { label: 'المطلوب', w: 28 },
      { label: 'السعر', w: 13, type: 'money', bold: true }, { label: 'المدفوع', w: 13, type: 'money' }, { label: 'الباقي', w: 13, type: 'money' }, { label: 'ملاحظات الموظف', w: 44, type: 'wrap' }],
    rows: r.done.map((d) => [d.o.id, day(d.at), d.o.name, localPhone(d.o.phone), d.o.city, wanted(d.o), !d.price ? warn('ناقص') : r.odd.includes(d) ? warn(d.price) : d.price, d.price ? d.paid || 0 : d.paid, d.price ? d.price - (d.paid || 0) : '', d.o.staffNotes]),
  });
}

const days = (d) => (d <= 0 ? 'اليوم' : d === 1 ? 'يوم' : d === 2 ? 'يومين' : d <= 10 ? `${d} أيام` : `${d} يوم`);
export const span = (h) => (h < 1 ? 'أقل من ساعة' : h < 48 ? `${Math.round(h)} ساعة` : days(Math.round(h / 24)));
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/** One printed page. */
export function reportHtml(r, logo = '') {
  const most = Math.max(1, ...r.byStatus.map((s) => s[1])), late = r.follow.length, SHOW = 10;
  const tile = (v, l, s = '') => `<div class="t"><b>${v}</b><span>${l}</span><small>${s}</small></div>`;
  const older = r.done.filter((d) => !r.got.includes(d.o)).length, ended = [older && `منها ${older} من شهور قبل`, r.cancelled && `وانلغى ${r.cancelled}`].filter(Boolean).join('، ');
  const diff = !r.before ? 'ما فيه شهر قبله للمقارنة' : r.got.length === r.before ? 'مثل الشهر اللي قبله' : `${r.got.length > r.before ? 'أكثر' : 'أقل'} بـ ${Math.abs(r.got.length - r.before)} من الشهر اللي قبله`;
  const list = (l) => l.slice(0, 4).map(([k, v]) => `${esc(k)} <b>${v}</b>`).join(' • ') || '-';
  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>تقرير ${monthName(r.month)}</title>
<link href="https://fonts.googleapis.com/css2?family=Alexandria:wght@600;700;800&family=IBM+Plex+Sans+Arabic:wght@400;500;700&display=swap" rel="stylesheet"><style>
@page{size:A4;margin:12mm}*{box-sizing:border-box;margin:0}body{font:13px/1.65 'IBM Plex Sans Arabic',sans-serif;color:#18181a;padding:0 1px}h1,h2,.t b{font-family:Alexandria,sans-serif}
header{background:#0f1011;color:#fff;border-radius:14px;padding:18px 22px;display:flex;gap:16px;align-items:center}header img{width:48px}h1{font-size:23px;line-height:1.35}header p{color:#cfcac2;font-size:12px}
.k{display:grid;grid-template-columns:repeat(4,1fr);gap:9px;margin:12px 0 4px}.t{border:1px solid #e3ddd3;border-radius:12px;padding:11px 14px}.t b{display:block;font-size:25px;line-height:1.3}.t span{font-weight:700;font-size:13px;display:block}.t small{color:#6c6761;font-size:11px;display:block;line-height:1.5}
h2{font-size:16px;margin:17px 0 7px}.two{display:grid;grid-template-columns:1.1fr 1fr;gap:26px}.b{display:grid;grid-template-columns:82px 1fr;gap:10px;align-items:center;margin-bottom:5px}.b i{display:flex;align-items:center;gap:7px;font-style:normal;font-weight:700}.b i::before{content:'';height:13px;width:calc((100% - 30px)*var(--w));min-width:2px;background:#18181a;border-radius:4px 0 0 4px}
p.l{margin-bottom:5px}table{width:100%;border-collapse:collapse;font-size:12px}th{background:#18181a;color:#fff;text-align:start;padding:6px 10px}td{border-bottom:1px solid #e3ddd3;padding:6px 10px}td.d{white-space:nowrap;font-weight:700}td.i{direction:ltr;text-align:right;font-size:11px;white-space:nowrap}
.ok{background:#eef6f0;border-radius:11px;padding:11px 15px}.more{color:#6c6761;font-size:11.5px;margin-top:5px}section{break-inside:avoid}</style></head><body>
<header>${logo ? `<img src="${logo}" alt="">` : ''}<div><h1>تقرير ${monthName(r.month)}</h1><p>طلبات موقع هاي لاين للمطابخ</p></div></header>
<div class="k">${tile(r.got.length, 'طلب جديد', diff)}${tile(r.sales.done, 'طلب مكتمل', ended || 'ما فيه طلبات ملغية')}${tile(r.reply.known ? span(r.reply.hours) : '-', 'متوسط أول رد', r.reply.known ? `${r.reply.inTime} من ${r.reply.known} خلال ${PROMISE} ساعة` : 'ما فيه ردود مسجّلة')}${tile(late, 'يحتاج متابعة', late ? 'التفاصيل تحت' : 'كل الطلبات ماشية')}</div>
<div class="two"><section><h2>وين وصلت طلبات الشهر</h2>${r.byStatus.map(([l, v]) => `<div class="b"><span>${l}</span><i style="--w:${v / most}">${v}</i></div>`).join('')}</section>
<section><h2>وش يطلبون ومن وين</h2><p class="l">${list(r.byType)}</p><p class="l">${list(r.byCity)}</p><h2>المبيعات</h2>${r.sales.done ? `<p class="l">المجموع <b>${n(r.sales.price)} ريال</b> من ${r.sales.priced} طلب</p><p class="l">المدفوع <b>${n(r.sales.paid)}</b> • الباقي <b>${n(r.sales.left)}</b></p>${r.unpriced.length ? `<p class="l">بدون سعر: ${r.unpriced.map((d) => esc(d.o.name)).join('، ')}</p>` : ''}${r.odd.length ? `<p class="l">راجعوا السعر: ${r.odd.map((d) => esc(d.o.name)).join('، ')}</p>` : ''}` : '<p class="l">ما اكتمل أي طلب هالشهر</p>'}</section></div>
<section><h2>اسأل الموظفين عن هالطلبات</h2>${late ? `<table><tr><th>العميل</th><th>رقم الطلب</th><th>المطلوب</th><th>السبب</th><th>من متى</th></tr>${r.follow.slice(0, SHOW).map((f) => `<tr><td><b>${esc(f.o.name)}</b>، ${esc(f.o.city)}</td><td class="i">${f.o.id}</td><td>${wanted(f.o)}</td><td>${f.why}</td><td class="d">${days(f.days)}</td></tr>`).join('')}</table>${late > SHOW ? `<p class="more">و${late - SHOW} غيرها</p>` : ''}` : '<p class="ok">ما فيه طلب متأخر، كل الطلبات متابَعة.</p>'}</section>
<section><h2>مواعيد القياس الجاية</h2><p class="l">${r.coming.length ? r.coming.slice(0, 6).map((o) => `${esc(o.name)} <b>${o.measureDate.slice(8, 10)}/${o.measureDate.slice(5, 7)}</b>`).join(' • ') : 'ما فيه مواعيد مسجّلة'}</p></section></body></html>`;
}

/** The same in a few lines of text. */
export function reportText(r) {
  return [`تقرير ${monthName(r.month)}`, `طلبات جديدة: ${r.got.length} (الشهر اللي قبله: ${r.before})`, `مكتمل: ${r.sales.done} | ملغي: ${r.cancelled}`,
    `أول رد: ${r.reply.known ? `${span(r.reply.hours)} بالمتوسط، ${r.reply.inTime} من ${r.reply.known} خلال ${PROMISE} ساعة` : 'ما فيه'}`,
    `المبيعات: ${n(r.sales.price)} | المدفوع: ${n(r.sales.paid)} | الباقي: ${n(r.sales.left)} | بدون سعر: ${r.unpriced.length} | سعر يحتاج مراجعة: ${r.odd.length}`,
    `يحتاج متابعة: ${r.follow.length}`, ...r.follow.map((f) => `- ${f.o.name} (${f.o.id}): ${f.why}، ${days(f.days)}`)].join('\n');
}
