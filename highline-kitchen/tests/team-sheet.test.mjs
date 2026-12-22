// The company system's Excel files, what the sheet accepts when typing or pasting, and the demo company.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workbook, readTable, parseCsv, colName } from '../public/js/team/xlsx.js';
import { parseValue } from '../public/js/team/grid.js';
import { createDemo } from '../public/js/team/demo.js';
import { finance, today } from '../public/js/team/calc.js';
import { STAGES, PRODUCTS } from '../public/js/team/model.js';

test('Excel: a workbook comes back with the same names, amounts, dates and percentages', async () => {
  const cols = [{ label: 'العميل' }, { label: 'المبلغ', type: 'money', total: true }, { label: 'التاريخ', type: 'date' }, { label: 'الإنجاز', type: 'pct' }, { label: 'الجوال' }];
  const rows = [['أم "ريم" & <أبناؤها>', 20400.5, '2026-02-28', 45, '0506573897'], ['شركة الأفق', -120, '2024-02-29', 100, '0500000001'], ['', '', '', '', '']];
  const file = await workbook([{ name: 'العملاء/2026', title: 'تقرير', note: 'ملاحظة', cols, rows }, { name: 'العملاء/2026', cols, rows: [] }]);
  const back = await readTable(file), h = back.findIndex((r) => r[0] === 'العميل');
  assert.equal(h, 2);
  assert.deepEqual(back[h + 1], ['أم "ريم" & <أبناؤها>', 20400.5, '2026-02-28', 0.45, '0506573897']);
  assert.deepEqual(back[h + 2], ['شركة الأفق', -120, '2024-02-29', 1, '0500000001']);
  assert.equal(back.at(-1)[1], 20280.5); // the total under the column
  const mixed = await readTable(await workbook([{ name: "قسم 'أ'", title: 't', cols: [{ label: 'أ' }, { label: 'ب', type: 'money' }], rows: [['نسبة', { v: 40, type: 'pct' }]] }])); assert.deepEqual(mixed.at(-1), ['نسبة', 0.4]);
});
test('Excel: text that starts like a formula stays text', async () => {
  const back = await readTable(await workbook([{ name: 'x', cols: [{ label: 'a' }], rows: [['=1+1'], ['+966500000001'], ['@cmd']] }]));
  assert.deepEqual(back.slice(1).map((r) => r[0]), ['=1+1', '+966500000001', '@cmd']);
});
test('CSV: commas, semicolons, tabs, quotes, Arabic from old Windows files', async () => {
  assert.deepEqual(parseCsv('\ufeffname;city\r\n"أبو ""فهد""; الأول";جدة\r\n'), [['name', 'city'], ['أبو "فهد"; الأول', 'جدة']]);
  assert.deepEqual(parseCsv('a\tb\n1\t"x\ny"'), [['a', 'b'], ['1', 'x\ny']]);
  const old = Uint8Array.from([0xCC, 0xCF, 0xC9, 0x2C, 0x31]); // «جدة,1» in windows-1256
  assert.deepEqual(await readTable(new Blob([old])), [['جدة', '1']]);
  await assert.rejects(readTable(Object.assign(new Blob([Uint8Array.from([0xD0, 0xCF, 0x11, 0xE0])]), { name: 'old.xls' })), /old_xls/);
});
test('column letters', () => assert.deepEqual([0, 25, 26, 51, 701, 702].map(colName), ['A', 'Z', 'AA', 'AZ', 'ZZ', 'AAA']));

test('sheet: reads what people really type', () => {
  const money = { type: 'money' }, date = { type: 'date' }, stage = { type: 'select', opts: () => STAGES }, many = { type: 'multi', opts: () => PRODUCTS };
  assert.equal(parseValue(money, '12,500.50 ر.س'), 12500.5); assert.equal(parseValue(money, '١٢٥٠٠'), 12500); assert.equal(parseValue(money, 'غداً'), undefined); assert.equal(parseValue(money, ''), ''); assert.equal(parseValue(money, '-1,250'), -1250); assert.equal(parseValue(money, '(300)'), -300); assert.equal(parseValue(money, '\u200e-358.23'), -358.23); assert.equal(parseValue(money, '٢٬٥٠٠٫٥ ر.س'), 2500.5); assert.equal(parseValue(money, 'SAR 7 800'), 7800);
  assert.equal(parseValue(date, '5/3/2027'), '2027-03-05'); assert.equal(parseValue(date, '2027-3-5'), '2027-03-05'); assert.equal(parseValue(date, '٥/٣/٢٠٢٧'), '2027-03-05'); assert.equal(parseValue(date, '31/2/2027'), undefined);
  const [id, s] = Object.entries(STAGES)[3]; assert.equal(parseValue(stage, s.ar), id); assert.equal(parseValue(stage, id), id); assert.equal(parseValue(stage, 'كلام'), undefined);
  const [a, b] = Object.entries(PRODUCTS); assert.deepEqual(parseValue(many, `${a[1].ar || a[1]}، ${b[1].ar || b[1]}`), [a[0], b[0]]); assert.equal(parseValue(many, `${a[1].ar || a[1]}، شيء`), undefined); assert.deepEqual(parseValue(many, ''), []);
});

test('demo company: the books balance and nothing happened in the future', async () => {
  const demo = createDemo(), s = await demo.state(), now = new Date().toISOString();
  assert.ok(s.projects.length > 100);
  for (const p of s.projects) {
    if (p.contractNo) { assert.ok(p.value > 0, p.no); const plan = p.plan.reduce((x, i) => x + i.amount, 0); assert.ok(Math.abs(plan - p.value) < 0.02, `${p.no}: ${plan} / ${p.value}`); }
    const f = finance(p); if (f) assert.ok(f.paid <= p.value + 0.01, p.no);
    for (const r of p.receipts) assert.ok(r.at <= today(), `${p.no} ${r.at}`);
    for (const h of p.hist || []) assert.ok(String(h.at) <= now, `${p.no} ${h.at}`);
  }
  const numbers = s.projects.map((p) => p.no); assert.equal(new Set(numbers).size, numbers.length);
});
test('demo company: each role sees only its part, and changes never leave the browser copy', async () => {
  const demo = createDemo();
  demo.as('d-ins1'); const ins = await demo.state(); assert.ok(ins.projects.length && ins.projects.every((p) => !('value' in p) || p.value == null)); assert.equal(ins.expenses.length, 0);
  demo.as('d-sale1'); const sale = await demo.state(); assert.ok(sale.projects.every((p) => !p.owner || p.owner === 'd-sale1'));
  await assert.rejects(demo.op({ op: 'settings.save', settings: {} }), (e) => e.code === 'forbidden');
  demo.as('d-owner'); await demo.op({ op: 'project.add', patch: { name: 'اختبار' } }); assert.equal((await demo.state()).projects.length, 1 + (await createDemo().state()).projects.length);
});
