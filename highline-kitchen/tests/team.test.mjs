import { test } from 'node:test';
import assert from 'node:assert/strict';
import { finance, makePlan, commission, quoteTotals, words, report, today, addDays, reached, progress } from '../public/js/team/calc.js';
import { DEFAULT_SETTINGS, ROLES, STEPS } from '../public/js/team/model.js';
import { applyOp, snapshot, memoryDb, syncOrders, phone, OpError } from '../public/js/team/core.js';
import { createTeamHandler, env } from '../netlify/lib/team.mjs';

const D = today(), U = (id, role, o = {}) => ({ id, role, name: id, username: id, active: true, sv: 1, pct: 0, target: 0, pass: 'SECRETHASH', ...o });
const people = { boss: U('boss', 'owner'), mgr: U('mgr', 'manager'), ali: U('ali', 'sales', { pct: 3 }), sara: U('sara', 'sales', { pct: 2 }), acc: U('acc', 'accountant'), des: U('des', 'designer'), ins: U('ins', 'installer') };
const fresh = (set) => memoryDb({ user: people, ...(set ? { sys: { settings: { ...DEFAULT_SETTINGS, ...set } } } : {}) });
const as = (db, who) => (op, o = {}) => applyOp(db, people[who], { op, ...o }, env);
const code = (c) => (e) => e instanceof OpError && e.code === c;
const quote = { lines: [{ d: 'مطبخ خشب', unit: 'lm', qty: 6.5, price: 1800 }, { d: 'رخام', unit: 'lm', qty: 6.5, price: 650 }], disc: 5, discPct: true };
async function signed(db, seller = 'ali', extra = {}) {
  const p = await as(db, seller)('project.add', { patch: { name: 'عميل اختبار', phone: '0501234567' } });
  const q = (await as(db, seller)('quote.save', { id: p.id, quote: { ...quote, ...extra } })).quotes[0];
  await as(db, seller)('quote.status', { id: p.id, quote: q.id, status: 'sent' });
  return as(db, seller)('contract.sign', { id: p.id, quote: q.id });
}

test('quotation: discount before VAT, totals to the halala', () => {
  const t = quoteTotals({ ...quote, vat: 15 });
  assert.deepEqual(t, { sub: 15925, disc: 796.25, net: 15128.75, vat: 2269.31, total: 17398.06 });
  assert.equal(quoteTotals({ lines: [{ qty: 1, price: 100 }], disc: 500 }).net, 0, 'a discount never goes below zero');
});

test('instalments always add up to the contract, and receipts settle the oldest first', () => {
  for (const v of [33333.33, 100, 0.03, 987654.32]) assert.equal(+makePlan(v, DEFAULT_SETTINGS.plan, D).reduce((a, i) => a + i.amount, 0).toFixed(2), v);
  const p = { stage: 'contract', value: 1000, vat: 0, plan: [{ id: 'a', amount: 500, due: '2026-01-01' }, { id: 'b', amount: 400, due: '2026-02-01' }, { id: 'c', amount: 100, due: '2026-12-01' }], receipts: [{ amount: 600, at: '2026-01-05' }, { amount: 999, at: '2026-01-06', void: { why: 'x' } }] };
  const f = finance(p, '2026-03-03');
  assert.equal(f.paid, 600, 'a voided receipt counts for nothing'); assert.deepEqual(f.plan.map((i) => i.status), ['paid', 'late', 'due']);
  assert.equal(f.late, 300); assert.equal(f.lateDays, 30); assert.equal(f.nextDue, '2026-12-01'); assert.equal(f.paidPct, 60);
});

test('commission follows cash or contract as configured, net of VAT, at the rate of the signing day', () => {
  const p = { stage: 'contract', value: 11500, vat: 15, commPct: 3, receipts: [{ amount: 5750, at: D }] };
  assert.equal(commission(p, 'collected'), 150); assert.equal(commission(p, 'contract'), 300);
  assert.equal(commission({ ...p, stage: 'quoted' }), 0);
});

test('amounts in Arabic words', () => {
  assert.equal(words(1), 'ريال سعودي واحد فقط لا غير'); assert.equal(words(2000), 'ألفا ريال سعودي فقط لا غير');
  assert.equal(words(45750.5), 'خمسة وأربعون ألفاً وسبعمائة وخمسون ريالاً سعودياً وخمسون هللة فقط لا غير');
  assert.equal(words(300000), 'ثلاثمائة ألف ريال سعودي فقط لا غير'); assert.equal(words(0), 'صفر ريال سعودي فقط لا غير');
});

test('phones in any spelling become one form', () => {
  for (const v of ['0501234567', '+966 50 123 4567', '966501234567', '00966501234567', '٠٥٠١٢٣٤٥٦٧', '501234567']) assert.equal(phone(v), '966501234567');
  assert.throws(() => phone('12345'), code('bad_phone')); assert.equal(phone(''), '');
});

test('from lead to handover: quotation, contract, receipts, workshop, delivery', async () => {
  const db = fresh({ vatOn: true, company: { ...DEFAULT_SETTINGS.company, vatNo: '300000000000003' } });
  let p = await signed(db); const id = p.id;
  assert.equal(p.stage, 'contract'); assert.equal(p.value, 17398.06); assert.equal(p.vat, 15); assert.equal(p.commPct, 3); assert.match(p.contractNo, /^C-\d{4}-0001$/); assert.equal(p.quotes[0].status, 'accepted');
  assert.equal(p.promiseAt, addDays(D, 45));
  await assert.rejects(as(db, 'ali')('quote.save', { id, quote: { ...quote, id: p.quotes[0].id } }), code('locked'), 'a signed quotation is frozen');
  await assert.rejects(as(db, 'ali')('receipt.add', { id, amount: 1, method: 'cash' }), code('forbidden'), 'sales never books cash');
  await assert.rejects(as(db, 'acc')('receipt.add', { id, amount: 20000, method: 'cash' }), code('over_paid'));
  p = await as(db, 'acc')('receipt.add', { id, amount: '٨٬٦٩٩٫٠٣', method: 'transfer', ref: 'TR1' });
  assert.equal(p.receipts[0].amount, 8699.03); assert.match(p.receipts[0].no, /^R-\d{4}-0001$/);
  p = await as(db, 'acc')('receipt.void', { id, receipt: p.receipts[0].id, why: 'مبلغ خاطئ' }); assert.equal(finance(p).paid, 0); assert.equal(p.receipts.length, 1, 'still on record');
  await assert.rejects(as(db, 'acc')('plan.save', { id, plan: [{ label: 'x', amount: 5, due: D }] }), code('plan_total'));
  p = await as(db, 'boss')('contract.amend', { id, diff: 601.94, why: 'إضافة وحدة علوية' }); assert.equal(p.value, 18000); assert.equal(+p.plan.reduce((a, i) => a + i.amount, 0).toFixed(2), 18000);
  p = await as(db, 'boss')('contract.amend', { id, diff: -3000, why: 'إلغاء جزء' }); assert.equal(+p.plan.reduce((a, i) => a + i.amount, 0).toFixed(2), 15000);
  await as(db, 'boss')('project.set', { id, patch: { installer: 'ins' } });
  p = await as(db, 'ins')('step.set', { id, step: 'materials', on: true }); assert.equal(p.stage, 'production'); assert.equal(p.value, undefined);
  for (const s of STEPS) p = await as(db, 'ins')('step.set', { id, step: s.id, on: true });
  assert.equal(p.stage, 'delivered'); assert.equal(p.deliveredAt, D); assert.equal(progress(p), 100);
});

test('stages cannot be faked', async () => {
  const db = fresh(), p = await as(db, 'ali')('project.add', { patch: { name: 'محمد' } });
  await assert.rejects(as(db, 'ali')('project.set', { id: p.id, patch: { stage: 'contract' } }), code('needs_contract'));
  await assert.rejects(as(db, 'ali')('project.set', { id: p.id, patch: { stage: 'lost' } }), code('needs_reason'));
  const x = await as(db, 'ali')('project.set', { id: p.id, patch: { stage: 'lost', lostWhy: 'price' } }); assert.equal(x.stage, 'lost'); assert.ok(reached(x, 'new') && !reached(x, 'contract'));
  await assert.rejects(as(db, 'ali')('project.set', { id: p.id, patch: { value: 99 } }), code('bad_field'), 'the contract value only comes from a signed quotation');
  await as(db, 'boss')('project.set', { id: p.id, patch: { designer: 'des' } });
  await assert.rejects(as(db, 'des')('project.set', { id: p.id, patch: { stage: 'quoted' } }), code('forbidden'));
});

test('two people editing at once: different cells both land, the same cell warns', async () => {
  const db = fresh(), p = await as(db, 'boss')('project.add', { patch: { name: 'نورة', city: 'جدة' } });
  await Promise.all([as(db, 'boss')('project.set', { id: p.id, patch: { city: 'مكة' } }), as(db, 'mgr')('project.set', { id: p.id, patch: { district: 'الشوقية' } }), as(db, 'mgr')('comment.add', { id: p.id, text: 'اتصل بعد العصر' })]);
  const now = (await db.get('project', p.id)).v; assert.equal(now.city, 'مكة'); assert.equal(now.district, 'الشوقية'); assert.equal(now.hist.filter((h) => h.t === 'note').length, 1);
  await assert.rejects(as(db, 'mgr')('project.set', { id: p.id, patch: { city: 'الطائف' }, was: { city: 'جدة' } }), (e) => e.code === 'changed' && e.info.now === 'مكة' && e.info.by === 'boss');
});

test('twenty receipts at the same moment: every number is unique and the contract is never overpaid', async () => {
  const db = fresh(), p = await signed(db), all = await Promise.allSettled(Array.from({ length: 20 }, () => as(db, 'acc')('receipt.add', { id: p.id, amount: 1000, method: 'cash' })));
  const v = (await db.get('project', p.id)).v, ok = all.filter((r) => r.status === 'fulfilled').length;
  assert.equal(new Set(v.receipts.map((r) => r.no)).size, v.receipts.length); assert.equal(v.receipts.length, ok); assert.ok(finance(v).paid <= v.value, `${finance(v).paid} of ${v.value}`);
});

test('nobody receives what their role may not see', async () => {
  const db = fresh(), p = await signed(db, 'ali'), id = p.id;
  await as(db, 'boss')('cost.add', { id, cat: 'material', amount: 7777.77, desc: 'COSTSECRET' }); await as(db, 'acc')('receipt.add', { id, amount: 5555.55, method: 'cash' });
  await as(db, 'boss')('expense.save', { expense: { cat: 'rent', amount: 4444.44 } }); await as(db, 'boss')('payout.add', { userId: 'sara', amount: 3333.33 });
  await as(db, 'boss')('project.set', { id, patch: { designer: 'des', installer: 'ins' } }); await as(db, 'sara')('project.add', { patch: { name: 'عميلة سارة' } });
  const see = async (w) => JSON.stringify(await snapshot(db, people[w])), has = (s, ...n) => n.map((x) => s.includes(x));
  for (const w of Object.keys(people)) { const s = await see(w); assert.ok(!/SECRETHASH|"sv"|"pass"/.test(s), w + ': no credentials'); }
  assert.deepEqual(has(await see('boss'), '7777.77', '5555.55', '4444.44', 'عميلة سارة'), [true, true, true, true]);
  assert.deepEqual(has(await see('ali'), '5555.55', '7777.77', 'COSTSECRET', '4444.44', '3333.33', 'عميلة سارة'), [true, false, false, false, false, false]);
  for (const w of ['des', 'ins']) { const s = await see(w); assert.deepEqual(has(s, 'عميل اختبار', '7777.77', '5555.55', '15128.75', '4444.44', 'commPct', 'عميلة سارة'), [true, false, false, false, false, false, false], w); }
  assert.ok(!JSON.stringify((await snapshot(db, people.sara)).projects).includes('عميل اختبار'));
  // answers to actions are filtered the same way as reads, one by one and in bulk
  const one = await as(db, 'ins')('project.set', { id, patch: { notes: 'تم' } }), many = await as(db, 'ins')('project.bulk', { items: [{ id, patch: { notes: 'تم 2' } }] });
  for (const r of [one, many]) assert.ok(!/7777|5555|15128|receipts|quotes/.test(JSON.stringify(r)), 'no money in the reply');
  await assert.rejects(as(db, 'sara')('project.set', { id, patch: { notes: 'x' } }), code('not_found'), 'someone else\'s client does not even exist for her');
});

test('every action is refused to roles without the right', async () => {
  const db = fresh(), p = await signed(db); await as(db, 'boss')('project.set', { id: p.id, patch: { designer: 'des', installer: 'ins' } });
  const no = { sales: ['cost.add', 'expense.save', 'payout.add', 'user.save', 'settings.save', 'plan.save', 'project.del', 'contract.amend', 'project.import'], designer: ['quote.save', 'receipt.add', 'cost.add', 'user.save', 'project.add', 'project.del'], installer: ['quote.save', 'receipt.add', 'contract.sign', 'settings.save', 'expense.save'], accountant: ['quote.save', 'contract.sign', 'user.save', 'settings.save', 'project.del', 'step.set', 'contract.amend'], manager: ['user.save', 'settings.save'] };
  for (const [role, ops] of Object.entries(no)) { const w = Object.values(people).find((u) => u.role === role).id; for (const op of ops) await assert.rejects(as(db, w)(op, { id: p.id, amount: 5, diff: 5, why: 'سبب', cat: 'other', method: 'cash', user: { name: 'xx', username: 'xxx', role: 'owner', password: 'long-enough-1' }, plan: [], quote, userId: 'ali', step: 'cutting', settings: {} }), code('forbidden'), `${role} ${op}`); }
  await assert.rejects(as(db, 'ali')('project.set', { id: p.id, patch: { owner: 'sara' } }), code('forbidden'));
  await assert.rejects(applyOp(db, people.boss, { op: 'constructor' }), code('bad_op'));
});

test('website orders become projects once, and follow the older board only while they are leads', async () => {
  const db = fresh(), o = { id: 'HK-261220-AB12', name: 'فهد', phone: '966500000001', city: 'جدة', status: 'new', createdAt: '2026-12-20T10:00:00.000Z', design: { type: 'kitchen', style: 'modern' }, designs: [{ type: 'kitchen' }, { type: 'tv' }], snapshot: 'x' };
  assert.equal(await syncOrders(db, [o]), 1); assert.equal(await syncOrders(db, [o]), 0);
  let p = (await db.all('project'))[0]; assert.deepEqual(p.products, ['kitchen', 'tv']); assert.equal(p.source, 'design3d'); assert.equal(p.snapshot, undefined);
  assert.equal((await snapshot(db, people.ali)).projects.length, 1, 'a new unassigned lead is offered to sales'); await as(db, 'ali')('project.claim', { id: p.id }); await assert.rejects(as(db, 'sara')('project.claim', { id: p.id }), code('taken'));
  await syncOrders(db, [{ ...o, status: 'scheduled' }]); assert.equal((await db.all('project'))[0].stage, 'visit');
  await as(db, 'ali')('quote.save', { id: p.id, quote }); p = (await db.all('project'))[0]; await as(db, 'ali')('contract.sign', { id: p.id, quote: p.quotes[0].id });
  await syncOrders(db, [{ ...o, status: 'cancelled' }]); assert.equal((await db.all('project'))[0].stage, 'contract', 'a signed contract is never undone from outside');
});

test('import from a sheet: good rows land, bad rows say why', async () => {
  const db = fresh(), r = await as(db, 'boss')('project.import', { rows: [{ name: 'قديم ١', phone: '0555555555', value: '45,000', paid: 20000, contractAt: '2026/03/01', stage: 'delivered', createdAt: '2026-02-01' }, { name: '', phone: '05' }, { name: 'قديم ٢', phone: '99' }, { name: 'قديم ٣' }] });
  assert.deepEqual(r.map((x) => x.error || 'ok'), ['ok', 'required', 'bad_phone', 'ok']); const p = (await db.all('project')).find((x) => x.name === 'قديم ١'), f = finance(p); assert.equal(f.left, 25000); assert.equal(p.createdAt.slice(0, 10), '2026-02-01'); assert.equal(commission(p), 0, 'history earns no new commission');
});

test('the period report agrees with itself', async () => {
  const db = fresh({ monthTarget: 20000 }), p = await signed(db); await as(db, 'acc')('receipt.add', { id: p.id, amount: 7000, method: 'cash' }); await as(db, 'boss')('cost.add', { id: p.id, cat: 'material', amount: 5000 }); await as(db, 'boss')('expense.save', { expense: { cat: 'rent', amount: 1000 } });
  const l = await as(db, 'sara')('project.add', { patch: { name: 'خسارة' } }); await as(db, 'sara')('project.set', { id: l.id, patch: { stage: 'lost', lostWhy: 'price' } });
  const s = await snapshot(db, people.boss), R = report(s, D.slice(0, 8) + '01', D);
  assert.equal(R.leads, 2); assert.equal(R.contracts, 1); assert.equal(R.conv, 50); assert.equal(R.winRate, 50); assert.equal(R.sales, 15128.75); assert.equal(R.collected, 7000); assert.equal(R.outstanding, 8128.75);
  assert.equal(R.net, 1000); assert.equal(+R.reach.toFixed(2), 75.64); assert.equal(R.people[0].id, 'ali'); assert.equal(R.people[0].earned, 210); assert.equal(R.aging.reduce((a, x) => a + x.v, 0), 8128.75); assert.equal(R.funnel[0].n, 2);
});

// ---------------- the server ----------------
function server() {
  const db = memoryDb(), log = [], src = { changed: async (seen) => ({ list: [], seen, moved: false }), setStatus: async (id, s) => void log.push([id, s]), image: async () => 'data:image/png;base64,AAAA' };
  const h = createTeamHandler(db, src, () => 'shared-admin-pw'); let jar = '';
  const call = async (method, path, body, o = {}) => { const r = await h(new Request('https://x.test/api/team/' + path, { method, headers: { ...(body ? { 'content-type': 'application/json', 'x-team': '1' } : {}), cookie: o.jar ?? jar, ...(o.headers || {}) }, body: body ? JSON.stringify(body) : undefined }), path.split('?')[0], o.ip || '1.1.1.1'); const c = r.headers.get('set-cookie'); if (c && !o.keep) jar = c.split(';')[0]; return { status: r.status, cookie: c, d: r.status === 204 ? null : await r.clone().json().catch(() => null) }; };
  return { db, call, log, get jar() { return jar; } };
}
test('server: first owner needs the site password, once; sessions are private cookies', async () => {
  const s = server(); let r = await s.call('GET', 'state'); assert.equal(r.status, 401); assert.equal(r.d.setup, true);
  r = await s.call('POST', 'setup', { admin: 'nope', name: 'نجيب', username: 'najeeb', password: 'a-long-pass-1' }); assert.equal(r.status, 401);
  r = await s.call('POST', 'setup', { admin: 'shared-admin-pw', name: 'نجيب', username: 'najeeb', password: '123' }); assert.equal(r.d.error, 'weak_password');
  r = await s.call('POST', 'setup', { admin: 'shared-admin-pw', name: 'نجيب', username: 'najeeb', password: 'a-long-pass-1' }); assert.equal(r.status, 200); assert.match(r.cookie, /HttpOnly; SameSite=Strict; Max-Age=\d+; Secure/);
  r = await s.call('GET', 'state'); assert.equal(r.status, 200); assert.equal(r.d.me.role, 'owner'); assert.equal((await s.call('GET', 'state?tag=' + r.d.tag)).status, 204);
  assert.equal((await s.call('POST', 'setup', { admin: 'shared-admin-pw', name: 'متسلل', username: 'evil', password: 'a-long-pass-1' }, { keep: 1 })).d.error, 'already_set');
});
test('server: forged, stale and revoked sessions are refused; other sites cannot post', async () => {
  const s = server(); await s.call('POST', 'setup', { admin: 'shared-admin-pw', name: 'نجيب', username: 'najeeb', password: 'a-long-pass-1' }); const boss = s.jar;
  const u = (await s.call('POST', 'op', { op: 'user.save', user: { name: 'علي', username: 'ali', role: 'sales', password: 'temp-pass-99' } })).d.res; assert.equal(u.pass, undefined);
  assert.equal((await s.call('GET', 'state', null, { jar: boss.replace(/.$/, (c) => (c === 'A' ? 'B' : 'A')), keep: 1 })).status, 401);
  assert.equal((await s.call('POST', 'op', { op: 'project.add', patch: { name: 'xx' } }, { headers: { 'x-team': '' }, keep: 1 })).status, 400);
  await s.call('POST', 'login', { username: 'ali', password: 'temp-pass-99' }); const ali = s.jar; assert.equal((await s.call('GET', 'state', null, { keep: 1 })).d.me.name, 'علي');
  await s.call('POST', 'op', { op: 'user.save', user: { ...u, active: false } }, { jar: boss, keep: 1 }); assert.equal((await s.call('GET', 'state', null, { jar: ali, keep: 1 })).status, 401, 'a stopped account is out at once');
  assert.equal((await s.call('POST', 'login', { username: 'ali', password: 'temp-pass-99' }, { keep: 1 })).status, 401);
});
test('server: guessing a password locks the name for a while', async () => {
  const s = server(); await s.call('POST', 'setup', { admin: 'shared-admin-pw', name: 'نجيب', username: 'najeeb', password: 'a-long-pass-1' });
  for (let i = 0; i < 6; i++) assert.equal((await s.call('POST', 'login', { username: 'najeeb', password: 'x' + i }, { keep: 1 })).status, 401);
  const r = await s.call('POST', 'login', { username: 'najeeb', password: 'a-long-pass-1' }, { keep: 1 }); assert.equal(r.status, 429); assert.ok(r.d.wait > 0);
});
