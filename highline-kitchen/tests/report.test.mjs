import test from 'node:test';
import assert from 'node:assert/strict';
import { money, monthBefore, monthReport, reportHtml, salesWorkbook } from '../scripts/report-core.mjs';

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
