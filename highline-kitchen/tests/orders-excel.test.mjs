import test from 'node:test';
import assert from 'node:assert/strict';
import { ordersWorkbook, STATUS } from '../public/js/orders-excel.js';
import { STATUSES } from '../netlify/lib/orders-core.mjs';

/** The files inside a stored (uncompressed) zip. */
async function files(blob) {
  const b = Buffer.from(await blob.arrayBuffer()), out = {}; let p = 0;
  while (b.readUInt32LE(p) === 0x04034b50) { const n = b.readUInt16LE(p + 26), z = b.readUInt32LE(p + 18), s = p + 30 + n; out[b.toString('utf8', p + 30, s)] = b.toString('utf8', s, s + z); p = s + z; }
  return out;
}
const order = (o) => ({ id: 'HK-1', createdAt: '2026-12-21T22:30:00.000Z', name: 'اختبار', phone: '966500000000', city: 'جدة', status: 'new', design: { type: 'kitchen', style: 'modern' }, ...o });
const sheet = async (list) => (await files(ordersWorkbook(list, new Date('2026-12-22T09:00:00Z'))))['xl/worksheets/sheet1.xml'];

test('every order state has a name and colours', () => { for (const s of STATUSES) assert.ok(STATUS[s]?.ar && STATUS[s].fill && STATUS[s].ink, s); });

test('one right-to-left sheet with a frozen header and filter arrows, newest order first', async () => {
  const x = await sheet([order({ id: 'HK-OLD', createdAt: '2026-12-01T08:00:00Z' }), order({ id: 'HK-NEW' })]);
  assert.match(x, /rightToLeft="1"/); assert.match(x, /state="frozen"/); assert.match(x, /<autoFilter ref="A4:N6"\/>/);
  assert.ok(x.indexOf('HK-NEW') < x.indexOf('HK-OLD'));
});

test('dates are real Excel dates in Riyadh time and the phone keeps its zero', async () => {
  const x = await sheet([order({ measureDate: '2026-12-25T16:30' })]);
  assert.match(x, /<c r="B5" s="\d+"><v>46378<\/v>/); // 22 Dec 2026: 22:30 UTC is already the next day in Riyadh
  assert.match(x, /<c r="K5" s="\d+"><v>46381\.6875<\/v>/);
  assert.match(x, /<c r="E5"[^>]*><is><t[^>]*>0500000000</);
});

test('a project lists everything that was asked for; no prices or totals are worked out', async () => {
  const x = await sheet([order({ designs: [{ type: 'kitchen', style: 'modern' }, { type: 'tv', tvstyle: 'walnut' }] })]);
  assert.match(x, /مطبخ \+ وحدة تلفزيون/); assert.doesNotMatch(x, /<f>|السعر|الإجمالي/);
});

test('text from customers can neither break the file nor run as a formula', async () => {
  const x = await sheet([order({ name: '=HYPERLINK("http://x")', notes: '<b>&"\u0007</b>' })]);
  assert.match(x, /t="inlineStr"><is><t xml:space="preserve">=HYPERLINK\(&quot;/); assert.match(x, /&lt;b&gt;&amp;&quot;&lt;\/b&gt;/);
});

test('an empty list still gives a valid sheet', async () => { assert.match(await sheet([]), /<autoFilter ref="A4:N4"\/>/); });
