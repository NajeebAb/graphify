// The owner's month (or week) at a glance, worked out from the orders alone. No I/O here.
import { STATUS, day, localPhone, wanted } from '../public/js/orders-excel.js';
import { workbook } from '../public/js/xlsx.js';
import { describeOrderDesigns, TYPE_NAME } from '../public/js/designs.js';

const HOUR = 36e5, DAY = 24 * HOUR;
export const PROMISE = 48; // hours: what the site promises the customer
const NAMES = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
export const monthName = (m) => `${NAMES[+m.slice(5) - 1]} ${m.slice(0, 4)}`;
export const monthBefore = (m) => { const [y, n] = m.split('-').map(Number); return n === 1 ? `${y - 1}-12` : `${y}-${String(n - 1).padStart(2, '0')}`; };
const shift = (d, n) => new Date(Date.parse(d + 'T12:00Z') + n * DAY).toISOString().slice(0, 10);
const long = (d, year = true) => `${+d.slice(8, 10)} ${NAMES[+d.slice(5, 7) - 1]}${year ? ' ' + d.slice(0, 4) : ''}`;

/** What a report covers: which days are in it, which came before, and how to say it. */
const monthPeriod = (m) => ({ from: m + '-01', to: m + '-31', priorFrom: monthBefore(m) + '-01', has: (iso) => day(iso).slice(0, 7) === m, prior: (iso) => day(iso).slice(0, 7) === monthBefore(m), name: monthName(m), file: monthName(m).replace(' ', '-'),
  of: 'الشهر', this: 'هالشهر', prev: 'الشهر اللي قبله', none: 'ما فيه شهر قبله للمقارنة', older: 'من شهور قبل' });
/** The working week, Friday to Thursday, named by its last day (YYYY-MM-DD). */
const weekPeriod = (last) => {
  const from = shift(last, -6), within = (a, b) => (iso) => { const d = day(iso); return d >= a && d <= b; };
  return { week: true, from, to: last, priorFrom: shift(last, -13), has: within(from, last), prior: within(shift(last, -13), shift(last, -7)), name: `الأسبوع من ${long(from, from.slice(0, 4) !== last.slice(0, 4))} إلى ${long(last)}`, file: `أسبوع-${last}`,
    of: 'الأسبوع', this: 'هالأسبوع', prev: 'الأسبوع اللي قبله', none: 'ما فيه أسبوع قبله للمقارنة', older: 'من أسابيع قبل' };
};
/** The last Thursday that is over. */
export const lastWeekEnd = (now = new Date()) => { let d = shift(day(now.toISOString()), -1); while (new Date(d + 'T12:00Z').getUTCDay() !== 4) d = shift(d, -1); return d; };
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

export const monthReport = (orders, month, now) => periodReport(orders, monthPeriod(month), now);
export const weekReport = (orders, last, now) => periodReport(orders, weekPeriod(last), now);

function periodReport(orders, period, now = new Date()) {
  const t = +now, got = orders.filter((o) => period.has(o.createdAt)), before = orders.filter((o) => period.prior(o.createdAt)).length;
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

  const done = orders.filter((o) => o.status === 'closed' && period.has(since(o))).map((o) => ({ o, at: since(o), ...money(o.staffNotes) }));
  const odd = done.filter((d) => d.price && (d.price < 500 || (d.paid || 0) > d.price)), priced = done.filter((d) => d.price && !odd.includes(d)); // an odd price is asked about, not added up
  const sum = (k) => priced.reduce((a, d) => a + (d[k] || 0), 0), sales = { done: done.length, priced: priced.length, price: sum('price'), paid: sum('paid') };
  sales.left = sales.price - sales.paid;
  const coming = orders.filter((o) => o.status === 'scheduled' && visit(o) > t).sort((a, b) => visit(a) - visit(b));
  // what the staff did in these days: each order they moved, with every step
  const moved = orders.map((o) => ({ o, steps: (o.history || []).filter((h) => period.has(h.at)) })).filter((m) => m.steps.length).sort((a, b) => b.steps.at(-1).at.localeCompare(a.steps.at(-1).at));
  return { period, got, moved, before, byStatus, byType, byCity: count(got.map((o) => o.city)), reply, follow, done, sales, odd, unpriced: done.filter((d) => !d.price), cancelled: orders.filter((o) => o.status === 'cancelled' && period.has(since(o))).length, coming };
}

// ---------- visitors of the site (totals per day, see netlify/lib/visits.mjs) ----------
const SOURCE = { 'google-ads': 'إعلانات قوقل', google: 'بحث قوقل', instagram: 'إنستقرام', tiktok: 'تيك توك', snapchat: 'سناب', facebook: 'فيسبوك', x: 'إكس', other: 'مواقع ثانية', direct: 'فتحوا الرابط مباشرة' };
function visitTotals(days) {
  const sum = {}, src = {};
  for (const d of days) for (const [kind, by] of Object.entries(d)) for (const [s, v] of Object.entries(by)) if (SOURCE[s]) { sum[kind] = (sum[kind] || 0) + v; if (kind === 'visit') src[s] = (src[s] || 0) + v; }
  return { count: sum.visit || 0, sources: Object.entries(src).sort((a, b) => b[1] - a[1]).map(([s, v]) => [SOURCE[s], v]), design: sum.design || 0, whatsapp: sum.whatsapp || 0, call: sum.call || 0, order: sum.order || 0 };
}
/** Adds the visitors to a report. Days before the counter began are never compared with. */
export function addVisits(r, { days, since }) {
  const { from, to, priorFrom } = r.period, pick = (a, z) => Object.keys(days).filter((d) => d >= a && d <= z).map((d) => days[d]);
  if (!since || since > to) return { ...r, visits: null };
  return { ...r, visits: { ...visitTotals(pick(from, to)), before: since <= priorFrom ? visitTotals(pick(priorFrom, shift(from, -1))).count : null, started: since > from ? since : '' } };
}
/** Every day in one line, for a quick answer. */
export const visitLines = (days) => Object.keys(days).sort().map((d) => { const v = visitTotals([days[d]]);
  return `${d}: ${v.count} زيارة | ${v.sources.map(([s, x]) => `${s} ${x}`).join('، ') || '-'} | المصمم ${v.design}، واتساب ${v.whatsapp}، اتصال ${v.call}، طلب ${v.order}`; });

const compared = (now, before, p) => (now === before ? `مثل ${p.prev}` : `${now > before ? 'أكثر' : 'أقل'} بـ ${Math.abs(now - before)} من ${p.prev}`);
function visitsHtml(r) {
  if (r.visits === undefined) return '';
  const v = r.visits, li = (l) => l.map(([k, x]) => `${k} <b>${x}</b>`).join(' • ');
  if (!v) return '<section><h2>زوار الموقع</h2><p class="l">عدّاد الزوار ما بدأ في هالفترة</p></section>';
  const note = v.started ? ` <small>بدأ العد يوم ${long(v.started, false)}</small>` : v.before === null ? '' : ` <small>${compared(v.count, v.before, r.period)}</small>`;
  return `<section><h2>زوار الموقع</h2><p class="l"><b>${v.count}</b> زيارة${note}${v.count ? `: ${li(v.sources)}` : ''}</p><p class="l">${li([['فتحوا المصمم', v.design], ['ضغطوا واتساب', v.whatsapp], ['ضغطوا اتصال', v.call], ['أرسلوا طلب', v.order]])}</p></section>`;
}

const n = (v) => Math.round(v).toLocaleString('en-US');
/** The month's finished orders with the prices the staff wrote. */
export function salesWorkbook(r) {
  const warn = (v) => ({ v, fill: '#FCE8D5', color: '#9A4B06' });
  return workbook({
    name: 'المبيعات', title: `مبيعات هاي لاين - ${r.period.name}`, note: `الطلبات المكتملة: ${r.sales.done}   •   المبيعات: ${n(r.sales.price)} ريال   •   المدفوع: ${n(r.sales.paid)} ريال   •   الباقي: ${n(r.sales.left)} ريال`,
    cols: [{ label: 'رقم الطلب', w: 17, type: 'ltr' }, { label: 'تاريخ الإكمال', w: 14, type: 'date' }, { label: 'الاسم', w: 24, bold: true }, { label: 'الجوال', w: 14, type: 'ltr' }, { label: 'المدينة', w: 13 }, { label: 'المطلوب', w: 28 },
      { label: 'السعر', w: 13, type: 'money', bold: true }, { label: 'المدفوع', w: 13, type: 'money' }, { label: 'الباقي', w: 13, type: 'money' }, { label: 'ملاحظات الموظف', w: 44, type: 'wrap' }],
    rows: r.done.map((d) => [d.o.id, day(d.at), d.o.name, localPhone(d.o.phone), d.o.city, wanted(d.o), !d.price ? warn('ناقص') : r.odd.includes(d) ? warn(d.price) : d.price, d.price ? d.paid || 0 : d.paid, d.price ? d.price - (d.paid || 0) : '', d.o.staffNotes]),
  });
}

const days = (d) => (d <= 0 ? 'اليوم' : d === 1 ? 'يوم' : d === 2 ? 'يومين' : d <= 10 ? `${d} أيام` : `${d} يوم`);
export const span = (h) => (h < 1 ? 'أقل من ساعة' : h < 48 ? `${Math.round(h)} ساعة` : days(Math.round(h / 24)));
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const hour = new Intl.DateTimeFormat('ar', { timeZone: 'Asia/Riyadh', numberingSystem: 'latn', timeStyle: 'short' }), weekday = new Intl.DateTimeFormat('ar', { timeZone: 'Asia/Riyadh', weekday: 'long' });
const moment = (iso) => `${weekday.format(new Date(iso))} ${long(day(iso), false)}، ${hour.format(new Date(iso))}`;
const visitText = (o) => (visit(o) ? (o.measureDate.length > 10 ? moment(new Date(visit(o)).toISOString()) : long(o.measureDate, false)) : '');
/** Everything known about one order, in the order the owner reads it. */
export const orderFacts = (o) => [['الجوال', localPhone(o.phone)], ['المدينة', [o.city, o.district].filter(Boolean).join(' - ')], ['وقت الطلب', moment(o.createdAt)], ['يناسبه التواصل', o.contactTime], ['المساحة', o.area ? `${o.area} م²` : ''],
  ['التصميم', describeOrderDesigns(o).replace(/^—$/, '')], ['ملاحظة العميل', o.notes], ['موعد القياس', visitText(o)], ['ملاحظات الموظف', o.staffNotes]].filter(([, v]) => v);

/** One printed page; a week also lists each of its orders in full. pics: order id → picture of the customer's design. */
export function reportHtml(r, logo = '', pics = {}) {
  const p = r.period, state = (s) => { const x = STATUS[s] || STATUS.new; return `<em style="background:${x.fill};color:${x.ink}">${x.ar}</em>`; };
  const steps = !p.week ? '' : `<section><h2>وش سووا الموظفين هالأسبوع</h2>${r.moved.length ? r.moved.slice(0, 12).map(({ o, steps: s }) => `<p class="l"><b>${esc(o.name)}</b> ${s.map((h) => state(h.status)).join(' ')} <small>${moment(s.at(-1).at)}</small></p>`).join('') + (r.moved.length > 12 ? `<p class="more">و${r.moved.length - 12} غيرها</p>` : '') : '<p class="l">ما تغيّرت حالة أي طلب هالأسبوع</p>'}</section>`;
  const full = !p.week || !r.got.length ? '' : `<h2 class="new">طلبات الأسبوع بالتفصيل</h2>${r.got.map((o) => `<article>${pics[o.id] ? `<img src="${pics[o.id]}" alt="">` : ''}<div><h3>${esc(o.name)} ${state(o.status)}</h3><p class="id">${wanted(o)} <span>${o.id}</span></p><dl>${orderFacts(o).map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl></div></article>`).join('')}`;
  const most = Math.max(1, ...r.byStatus.map((s) => s[1])), late = r.follow.length, SHOW = 10;
  const tile = (v, l, s = '') => `<div class="t"><b>${v}</b><span>${l}</span><small>${s}</small></div>`;
  const older = r.done.filter((d) => !r.got.includes(d.o)).length, ended = [older && `منها ${older} ${p.older}`, r.cancelled && `وانلغى ${r.cancelled}`].filter(Boolean).join('، ');
  const diff = !r.before ? p.none : compared(r.got.length, r.before, p);
  const list = (l) => l.slice(0, 4).map(([k, v]) => `${esc(k)} <b>${v}</b>`).join(' • ') || '-';
  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>تقرير ${p.name}</title>
<link href="https://fonts.googleapis.com/css2?family=Alexandria:wght@600;700;800&family=IBM+Plex+Sans+Arabic:wght@400;500;700&display=swap" rel="stylesheet"><style>
@page{size:A4;margin:12mm}*{box-sizing:border-box;margin:0}body{font:13px/1.65 'IBM Plex Sans Arabic',sans-serif;color:#18181a;padding:0 1px}h1,h2,.t b{font-family:Alexandria,sans-serif}
header{background:#0f1011;color:#fff;border-radius:14px;padding:18px 22px;display:flex;gap:16px;align-items:center}header img{width:48px}h1{font-size:23px;line-height:1.35}header p{color:#cfcac2;font-size:12px}
.k{display:grid;grid-template-columns:repeat(4,1fr);gap:9px;margin:12px 0 4px}.t{border:1px solid #e3ddd3;border-radius:12px;padding:11px 14px}.t b{display:block;font-size:25px;line-height:1.3}.t span{font-weight:700;font-size:13px;display:block}.t small{color:#6c6761;font-size:11px;display:block;line-height:1.5}
h2{font-size:16px;margin:17px 0 7px}.two{display:grid;grid-template-columns:1.1fr 1fr;gap:26px}.b{display:grid;grid-template-columns:82px 1fr;gap:10px;align-items:center;margin-bottom:5px}.b i{display:flex;align-items:center;gap:7px;font-style:normal;font-weight:700}.b i::before{content:'';height:13px;width:calc((100% - 30px)*var(--w));min-width:2px;background:#18181a;border-radius:4px 0 0 4px}
p.l{margin-bottom:5px}table{width:100%;border-collapse:collapse;font-size:12px}th{background:#18181a;color:#fff;text-align:start;padding:6px 10px}td{border-bottom:1px solid #e3ddd3;padding:6px 10px}td.d{white-space:nowrap;font-weight:700}td.i{direction:ltr;text-align:right;font-size:11px;white-space:nowrap}
.ok{background:#eef6f0;border-radius:11px;padding:11px 15px}.more{color:#6c6761;font-size:11.5px;margin-top:5px}section{break-inside:avoid}
em{font-style:normal;font-weight:700;font-size:11px;border-radius:99px;padding:2px 10px;white-space:nowrap}.l small{color:#6c6761}h2.new{break-before:page;margin-top:0}article{display:flex;gap:16px;border:1px solid #e3ddd3;border-radius:14px;padding:13px;margin-bottom:11px;break-inside:avoid}article img{width:205px;max-height:250px;object-fit:cover;border-radius:9px;align-self:flex-start}article>div{flex:1}h3{font:700 16px/1.5 Alexandria,sans-serif;display:flex;gap:9px;align-items:center}.id{font-weight:700}.id span{color:#6c6761;font-weight:400;font-size:11px;direction:ltr;unicode-bidi:isolate}dl{display:grid;grid-template-columns:96px 1fr;gap:2px 10px;margin:6px 0 0}dt{color:#6c6761}dd{margin:0;white-space:pre-line}</style></head><body>
<header>${logo ? `<img src="${logo}" alt="">` : ''}<div><h1>تقرير ${p.name}</h1><p>طلبات موقع هاي لاين للمطابخ</p></div></header>
<div class="k">${tile(r.got.length, 'طلب جديد', diff)}${tile(r.sales.done, 'طلب مكتمل', ended || 'ما فيه طلبات ملغية')}${tile(r.reply.known ? span(r.reply.hours) : '-', 'متوسط أول رد', r.reply.known ? `${r.reply.inTime} من ${r.reply.known} خلال ${PROMISE} ساعة` : 'ما فيه ردود مسجّلة')}${tile(late, 'يحتاج متابعة', late ? 'التفاصيل تحت' : 'كل الطلبات ماشية')}</div>
${visitsHtml(r)}
<div class="two"><section><h2>وين وصلت طلبات ${p.of}</h2>${r.byStatus.map(([l, v]) => `<div class="b"><span>${l}</span><i style="--w:${v / most}">${v}</i></div>`).join('')}</section>
<section><h2>وش يطلبون ومن وين</h2><p class="l">${list(r.byType)}</p><p class="l">${list(r.byCity)}</p><h2>المبيعات</h2>${r.sales.done ? `<p class="l">المجموع <b>${n(r.sales.price)} ريال</b> من ${r.sales.priced} طلب</p><p class="l">المدفوع <b>${n(r.sales.paid)}</b> • الباقي <b>${n(r.sales.left)}</b></p>${r.unpriced.length ? `<p class="l">بدون سعر: ${r.unpriced.map((d) => esc(d.o.name)).join('، ')}</p>` : ''}${r.odd.length ? `<p class="l">راجعوا السعر: ${r.odd.map((d) => esc(d.o.name)).join('، ')}</p>` : ''}` : `<p class="l">ما اكتمل أي طلب ${p.this}</p>`}</section></div>
<section><h2>اسأل الموظفين عن هالطلبات</h2>${late ? `<table><tr><th>العميل</th><th>رقم الطلب</th><th>المطلوب</th><th>السبب</th><th>من متى</th></tr>${r.follow.slice(0, SHOW).map((f) => `<tr><td><b>${esc(f.o.name)}</b>، ${esc(f.o.city)}</td><td class="i">${f.o.id}</td><td>${wanted(f.o)}</td><td>${f.why}</td><td class="d">${days(f.days)}</td></tr>`).join('')}</table>${late > SHOW ? `<p class="more">و${late - SHOW} غيرها</p>` : ''}` : '<p class="ok">ما فيه طلب متأخر، كل الطلبات متابَعة.</p>'}</section>
<section><h2>مواعيد القياس الجاية</h2><p class="l">${r.coming.length ? r.coming.slice(0, 6).map((o) => `${esc(o.name)} <b>${o.measureDate.slice(8, 10)}/${o.measureDate.slice(5, 7)}</b>`).join(' • ') : 'ما فيه مواعيد مسجّلة'}</p></section>${steps}${full}</body></html>`;
}

/** The same in a few lines of text. */
export function reportText(r) {
  return [`تقرير ${r.period.name}`, `طلبات جديدة: ${r.got.length} (${r.period.prev}: ${r.before})`, ...(r.visits ? [`الزيارات: ${r.visits.count}${r.visits.before === null ? '' : ` (${r.period.prev}: ${r.visits.before})`}`] : []), `مكتمل: ${r.sales.done} | ملغي: ${r.cancelled}`,
    `أول رد: ${r.reply.known ? `${span(r.reply.hours)} بالمتوسط، ${r.reply.inTime} من ${r.reply.known} خلال ${PROMISE} ساعة` : 'ما فيه'}`,
    `المبيعات: ${n(r.sales.price)} | المدفوع: ${n(r.sales.paid)} | الباقي: ${n(r.sales.left)} | بدون سعر: ${r.unpriced.length} | سعر يحتاج مراجعة: ${r.odd.length}`,
    `يحتاج متابعة: ${r.follow.length}`, ...r.follow.map((f) => `- ${f.o.name} (${f.o.id}): ${f.why}، ${days(f.days)}`)].join('\n');
}
