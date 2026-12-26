import test from 'node:test';
import assert from 'node:assert/strict';
import { addVisits, lastWeekEnd, money, monthBefore, monthReport, reportHtml, reportText, salesWorkbook, visitLines, weekReport } from '../scripts/report-core.mjs';

const now = new Date('2027-01-01T08:00:00Z'); let k = 0;
const order = (o) => ({ id: 'HK-' + ++k, createdAt: '2026-12-10T08:00:00Z', name: 'اختبار', phone: '966500000000', city: 'جدة', status: 'new', design: { type: 'kitchen', style: 'modern' }, ...o });
const moved = (status, at, o) => order({ status, history: [{ status, at }], updatedAt: at, ...o });

test('prices are read from the notes the way staff write them', () => {
  assert.deepEqual(money('السعر 18500 المدفوع 5000'), { price: 18500, paid: 5000 });
  assert.deepEqual(money('اتصلت، السعر: ١٨٬٥٠٠ ريال\nعربون ٥ آلاف، المدفوع: ٥٠٠٠'), { price: 18500, paid: 5000 });
  assert.deepEqual(money('السعر المتفق عليه 20 ألف ودفع 7,500'), { price: 20000, paid: 7500 });
  assert.deepEqual(money('السعر 18000 مدفوع 5000\nمدفوع 9000'), { price: 18000, paid: 9000 }, 'the last mention counts');
  assert.deepEqual(money('السعر ما اتفقنا، المدفوع 500'), { price: null, paid: 500 });
  assert.deepEqual(money('يبي يعرف الأسعار، يتصل 0500000000'), { price: null, paid: null });
  assert.deepEqual(money(''), { price: null, paid: null });
});

test('the month is Riyadh\'s, and the month before January is December', () => {
  const r = monthReport([order({ createdAt: '2026-11-30T21:30:00Z' }), order({ createdAt: '2026-12-31T21:30:00Z' }), order({ createdAt: '2026-11-15T08:00:00Z' })], '2026-12', now);
  assert.equal(r.got.length, 1); assert.equal(r.before, 1); assert.equal(monthBefore('2027-01'), '2026-12');
});

test('first replies are timed against the 48 hours promised to customers', () => {
  const r = monthReport([moved('contacted', '2026-12-10T18:00:00Z'), moved('cancelled', '2026-12-13T08:00:00Z'), order({}), order({ status: 'closed' })], '2026-12', now);
  assert.deepEqual(r.reply, { known: 2, inTime: 1, hours: 41 });
});

test('only orders nobody moved are listed for follow-up, the unanswered first', () => {
  const r = monthReport([
    moved('contacted', '2026-12-20T08:00:00Z', { name: 'راكد' }), moved('contacted', '2026-12-30T08:00:00Z', { name: 'قريب' }),
    moved('scheduled', '2026-12-20T08:00:00Z', { name: 'فات', measureDate: '2026-12-28T17:00' }), moved('scheduled', '2026-12-20T08:00:00Z', { name: 'جاي', measureDate: '2027-01-03T17:00' }),
    order({ name: 'منسي' }), order({ name: 'توه', createdAt: '2026-12-31T08:00:00Z' }), moved('closed', '2026-12-20T08:00:00Z', { name: 'خلص' }), moved('cancelled', '2026-12-12T08:00:00Z', { name: 'ملغي' }),
  ], '2026-12', now);
  assert.deepEqual(r.follow.map((f) => f.o.name), ['منسي', 'فات', 'راكد']); assert.deepEqual(r.coming.map((o) => o.name), ['جاي']);
});

test('sales count the month an order was finished; a missing or odd price is named, not guessed', async () => {
  const r = monthReport([moved('closed', '2026-12-20T08:00:00Z', { createdAt: '2026-11-20T08:00:00Z', staffNotes: 'السعر 18000 المدفوع 8000' }), moved('closed', '2026-12-21T08:00:00Z', { name: 'بلا سعر' }),
    moved('closed', '2026-12-22T08:00:00Z', { name: 'غريب', staffNotes: 'السعر 18' }), moved('closed', '2027-01-01T07:00:00Z', { staffNotes: 'السعر 9000' })], '2026-12', now);
  assert.equal(r.sales.done, 3); assert.equal(r.sales.price, 18000); assert.equal(r.sales.left, 10000); assert.deepEqual(r.unpriced.map((d) => d.o.name), ['بلا سعر']); assert.deepEqual(r.odd.map((d) => d.o.name), ['غريب']);
  assert.match(Buffer.from(await salesWorkbook(r).arrayBuffer()).toString('utf8'), /<v>10000<\/v>/);
});

test('an empty month and names with markup still give a page', () => {
  assert.match(reportHtml(monthReport([], '2026-12', now)), /ما فيه طلب متأخر/);
  assert.match(reportHtml(monthReport([order({ name: '<img src=x>' })], '2026-12', now)), /&lt;img src=x&gt;/);
});

test('a week runs Friday to Thursday in Riyadh and is compared with the week before', () => {
  assert.equal(lastWeekEnd(new Date('2026-12-25T07:00:00Z')), '2026-12-24'); assert.equal(lastWeekEnd(new Date('2026-12-24T12:00:00Z')), '2026-12-17', 'a Thursday that is not over yet'); assert.equal(lastWeekEnd(new Date('2026-12-24T21:30:00Z')), '2026-12-24', 'Friday has begun in Riyadh');
  const r = weekReport([order({ name: 'أول', createdAt: '2026-12-17T21:00:00Z' }), order({ name: 'آخر', createdAt: '2026-12-24T20:59:00Z' }), order({ createdAt: '2026-12-24T21:00:00Z' }), order({ createdAt: '2026-12-17T20:59:00Z' })], '2026-12-24', new Date('2026-12-25T07:00:00Z'));
  assert.deepEqual(r.got.map((o) => o.name), ['أول', 'آخر']); assert.equal(r.before, 1); assert.equal(r.period.name, 'الأسبوع من 18 ديسمبر إلى 24 ديسمبر 2026');
  assert.equal(weekReport([], '2027-01-07', now).period.name, 'الأسبوع من 1 يناير إلى 7 يناير 2027'); assert.equal(weekReport([], '2026-12-31', now).period.has('2027-01-01T08:00:00Z'), false);
});

test('the weekly page gives every order in full and what the staff did; the month stays one page', () => {
  const list = [order({ id: 'HK-A', name: 'سارة <b>', notes: 'أبي جزيرة', staffNotes: 'اتصلت', contactTime: 'المساء', area: 14, district: 'السلامة', createdAt: '2026-12-20T15:30:00Z', status: 'scheduled', measureDate: '2026-12-26T17:00', history: [{ status: 'contacted', at: '2026-12-21T09:00:00Z' }, { status: 'scheduled', at: '2026-12-22T09:00:00Z' }] })];
  const r = weekReport(list, '2026-12-24', new Date('2026-12-25T07:00:00Z')), h = reportHtml(r, '', { 'HK-A': 'data:image/jpeg;base64,AAAA' });
  for (const part of ['سارة &lt;b&gt;', '0500000000', 'جدة - السلامة', 'أبي جزيرة', 'اتصلت', 'المساء', '14 م²', 'مودرن', 'الأحد 20 ديسمبر، 6:30 م', 'السبت 26 ديسمبر، 5:00 م', 'data:image/jpeg;base64,AAAA', 'وش سووا الموظفين']) assert.ok(h.includes(part), part);
  assert.equal(r.moved[0].steps.length, 2); assert.ok(!h.includes('الشهر') && !h.includes('undefined')); assert.match(reportText(r), /الأسبوع اللي قبله: 0/);
  const m = reportHtml(monthReport(list, '2026-12', now)); assert.ok(!m.includes('<article>') && !m.includes('الأسبوع'));
  for (const [r2, w] of [[weekReport([], '2026-12-24', now), 'هالأسبوع'], [monthReport([], '2026-12', now), 'هالشهر']]) { const e = reportHtml(r2); assert.ok(e.includes('ما اكتمل أي طلب ' + w)); assert.ok(!/\$\{|undefined|NaN/.test(e)); }
  assert.match(reportHtml(weekReport([], '2026-12-24', now)), /ما تغيّرت حالة أي طلب هالأسبوع/);
});

const VISITS = { since: '2026-12-15', days: { '2026-12-15': { visit: { direct: 3 } }, '2026-12-18': { visit: { instagram: 9, 'google-ads': 4, test: 50 }, design: { instagram: 5 }, whatsapp: { instagram: 2, test: 1 } }, '2026-12-24': { visit: { instagram: 2 }, call: { 'google-ads': 1 }, order: { instagram: 1 } }, '2026-12-25': { visit: { direct: 100 } } } };
test('the week says how many came to the site, from where and what they did; our own checks are left out', () => {
  const r = addVisits(weekReport([], '2026-12-24', now), { ...VISITS, since: '2026-12-10' });
  assert.deepEqual(r.visits, { count: 15, before: 3, sources: [['إنستقرام', 11], ['إعلانات قوقل', 4]], design: 5, whatsapp: 2, call: 1, order: 1, started: '' });
  const h = reportHtml(r); for (const part of ['زوار الموقع', '<b>15</b> زيارة', 'أكثر بـ 12 من الأسبوع اللي قبله', 'إنستقرام <b>11</b>', 'فتحوا المصمم <b>5</b>', 'ضغطوا واتساب <b>2</b>', 'ضغطوا اتصال <b>1</b>']) assert.ok(h.includes(part), part);
  assert.match(reportText(r), /الزيارات: 15 \(الأسبوع اللي قبله: 3\)/);
});

test('a counter that began in the middle of the period, or not at all, is said, not shown as few visitors', () => {
  assert.equal(addVisits(weekReport([], '2026-12-17', now), VISITS).visits.started, '2026-12-15'); assert.match(reportHtml(addVisits(weekReport([], '2026-12-17', now), VISITS)), /بدأ العد يوم 15 ديسمبر/);
  assert.ok(!reportHtml(addVisits(weekReport([], '2026-12-24', now), { ...VISITS, since: '2026-12-18', days: { '2026-12-18': VISITS.days['2026-12-18'] } })).includes('أكثر بـ'), 'no comparison with days that were never counted');
  for (const v of [{ since: null, days: {} }, { since: '2027-01-01', days: {} }]) assert.match(reportHtml(addVisits(weekReport([], '2026-12-24', now), v)), /عدّاد الزوار ما بدأ/);
  assert.ok(!reportHtml(weekReport([], '2026-12-24', now)).includes('زوار الموقع'), 'without the numbers nothing is claimed');
  const m = addVisits(monthReport([], '2026-12', now), VISITS); assert.equal(m.visits.count, 118); assert.ok(!reportHtml(m).includes('الأسبوع'));
});

test('the numbers of each day can be read out in a line', () => {
  assert.deepEqual(visitLines(VISITS.days).slice(1, 3), ['2026-12-18: 13 زيارة | إنستقرام 9، إعلانات قوقل 4 | المصمم 5، واتساب 2، اتصال 0، طلب 0', '2026-12-24: 2 زيارة | إنستقرام 2 | المصمم 0، واتساب 0، اتصال 1، طلب 1']);
});
