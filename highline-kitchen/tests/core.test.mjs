import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizePhone, validateOrder, makeOrderId, STATUSES, applyUpdate } from '../netlify/lib/orders-core.mjs';
import { signToken, verifyToken, checkPassword } from '../netlify/lib/auth.mjs';

test('normalizePhone accepts Saudi formats', () => {
  for (const p of ['0551234567', '551234567', '+966551234567', '00966551234567', '966551234567', '055 123 4567', '055-123-4567'])
    assert.equal(normalizePhone(p), '966551234567', p);
});
test('normalizePhone converts Arabic-Indic digits', () => {
  assert.equal(normalizePhone('٠٥٥١٢٣٤٥٦٧'), '966551234567');
  assert.equal(normalizePhone('۰۵۵۱۲۳۴۵۶۷'), '966551234567');
});
test('normalizePhone rejects junk', () => {
  for (const p of ['', '123', '0451234567', 'abc', null, undefined, '05512345678'])
    assert.equal(normalizePhone(p), null, String(p));
});

const good = { name: 'محمد أحمد', phone: '0551234567', city: 'الرياض', district: 'النرجس', area: '12', contactTime: 'مساءً',
  notes: 'ابغى رخام أبيض', design: { style: 'modern', layout: 'l', cabinet: 'white', counter: 'calacatta' } };

test('validateOrder accepts a good order and normalizes', () => {
  const r = validateOrder(good);
  assert.equal(r.ok, true);
  assert.equal(r.order.phone, '966551234567');
  assert.equal(r.order.area, 12);
  assert.equal(r.order.design.layout, 'l');
});
test('validateOrder keeps floor and wall choices', () => {
  const r = validateOrder({ ...good, design: { ...good.design, floor: 'herringbone', wall: 'warm-white' } });
  assert.equal(r.order.design.floor, 'herringbone');
  assert.equal(r.order.design.wall, 'warm-white');
  assert.equal(validateOrder({ ...good, design: { floor: 'Bad Floor!' } }).order.design.floor, '');
});
test('validateOrder keeps the glass wall-unit choice', () => {
  assert.equal(validateOrder({ ...good, design: { ...good.design, glass: 'accent' } }).order.design.glass, 'accent');
  assert.equal(validateOrder({ ...good, design: { glass: '<b>' } }).order.design.glass, '');
});
test('validateOrder keeps wall lengths in range', () => {
  const d = validateOrder({ ...good, design: { ...good.design, wa: 365, wb: '280' } }).order.design;
  assert.equal(d.wa, 365); assert.equal(d.wb, 280);
  assert.equal(validateOrder({ ...good, design: { wa: 9000, wb: 'x' } }).order.design.wa, 0);
});
test('validateOrder keeps wardrobe designs', () => {
  const d = validateOrder({ ...good, design: { type: 'wardrobe', wstyle: 'glass', wlayout: 'l', wfront: 'glass', wframe: 'gold', island: 'yes', ww: 360, wd: 280 } }).order.design;
  assert.equal(d.type, 'wardrobe'); assert.equal(d.wfront, 'glass'); assert.equal(d.ww, 360);
  assert.equal(validateOrder({ ...good, design: { type: 'spaceship' } }).order.design.type, 'kitchen');
});
test('validateOrder keeps TV unit designs', () => {
  const d = validateOrder({ ...good, design: { type: 'tv', style: 'minimal', tvstyle: 'walnut', tvwall: 'stone', display: 'right', niche: 'yes', tvsize: '75', tw: 420 } }).order.design;
  assert.equal(d.type, 'tv'); assert.equal(d.tvstyle, 'walnut'); assert.equal(d.tvwall, 'stone'); assert.equal(d.display, 'right');
  assert.equal(d.niche, 'yes'); assert.equal(d.tvsize, '75'); assert.equal(d.tw, 420);
  assert.equal(validateOrder({ ...good, design: { type: 'tv', tw: 99999, tvsize: '<b>' } }).order.design.tw, 0);
  assert.equal(validateOrder({ ...good, design: { type: 'tv', tvsize: '<b>' } }).order.design.tvsize, '');
});
test('validateOrder keeps a project of up to three designs, one per type', () => {
  const designs = [{ type: 'kitchen', style: 'modern', layout: 'l', cabinet: 'al-white' }, { type: 'wardrobe', wstyle: 'glass', ww: 360 }, { type: 'tv', tvstyle: 'walnut', tw: 420 }];
  const o = validateOrder({ ...good, design: designs[0], designs }).order;
  assert.equal(o.designs.length, 3);
  assert.deepEqual(o.designs.map((d) => d.type), ['kitchen', 'wardrobe', 'tv']);
  assert.equal(o.designs[2].tw, 420); assert.equal(o.designs[0].cabinet, 'al-white');
  // duplicates, extras and junk are dropped
  const messy = validateOrder({ ...good, designs: [...designs, { type: 'tv', tw: 300 }, 'x', null, { type: 'kitchen' }] }).order;
  assert.deepEqual(messy.designs.map((d) => d.type), ['kitchen', 'wardrobe', 'tv']);
  assert.equal(validateOrder({ ...good, designs: 'nope' }).order.designs, undefined);
  assert.equal(validateOrder({ ...good, designs: [designs[0]] }).order.designs, undefined); // one design: a normal order
});
test('validateOrder requires name, phone, city', () => {
  const r = validateOrder({});
  assert.equal(r.ok, false);
  assert.ok(r.errors.includes('name') && r.errors.includes('phone') && r.errors.includes('city'));
});
test('validateOrder rejects bad area and long notes', () => {
  assert.equal(validateOrder({ ...good, area: '9999' }).ok, false);
  assert.equal(validateOrder({ ...good, notes: 'x'.repeat(1001) }).ok, false);
});
test('validateOrder drops oversized or non-image snapshot but keeps order', () => {
  const big = 'data:image/jpeg;base64,' + 'A'.repeat(600_000);
  let r = validateOrder({ ...good, snapshot: big });
  assert.equal(r.ok, true); assert.equal(r.order.snapshot, '');
  r = validateOrder({ ...good, snapshot: 'javascript:alert(1)' });
  assert.equal(r.ok, true); assert.equal(r.order.snapshot, '');
  r = validateOrder({ ...good, snapshot: 'data:image/jpeg;base64,/9j/AAA=' });
  assert.equal(r.order.snapshot, 'data:image/jpeg;base64,/9j/AAA=');
});
test('validateOrder ignores unknown design values and honeypot', () => {
  const r = validateOrder({ ...good, design: { style: '<script>', layout: 'zzz' } });
  assert.equal(r.ok, true);
  assert.equal(r.order.design.style, '');
  assert.equal(validateOrder({ ...good, design: { style: 'villa', layout: 'grand' } }).order.design.layout, 'grand');
  assert.equal(validateOrder({ ...good, website: 'spam' }).ok, false);
});

test('makeOrderId format', () => {
  const id = makeOrderId(new Date('2026-12-19T10:00:00Z'), () => 0);
  assert.equal(id, 'HK-261219-2222');
  assert.match(makeOrderId(new Date()), /^HK-\d{6}-[23456789A-HJ-NP-Z]{4}$/);
});

test('applyUpdate validates status, notes, date', () => {
  const o = { id: 'HK-1', status: 'new' };
  const u = applyUpdate(o, { status: 'scheduled', staffNotes: 'اتصلت', measureDate: '2026-12-22T16:00' });
  assert.equal(u.status, 'scheduled'); assert.equal(u.staffNotes, 'اتصلت'); assert.equal(u.measureDate, '2026-12-22T16:00');
  assert.ok(u.updatedAt);
  assert.deepEqual(u.history, [{ status: 'scheduled', at: u.updatedAt }]);
  assert.equal(applyUpdate(u, { status: 'scheduled', staffNotes: 'x' }).history.length, 1, 'saving again without a new state adds nothing');
  assert.equal(applyUpdate(u, { status: 'closed' }).history.length, 2);
  assert.throws(() => applyUpdate(o, { status: 'hacked' }));
  assert.throws(() => applyUpdate(o, { measureDate: 'tomorrow' }));
  assert.deepEqual(STATUSES, ['new', 'contacted', 'scheduled', 'measured', 'closed', 'cancelled']);
});

test('tokens: valid, expired, tampered, wrong secret', () => {
  const now = 1_800_000_000_000;
  const t = signToken('s3cret', now);
  assert.equal(verifyToken(t, 's3cret', now + 1000), true);
  assert.equal(verifyToken(t, 's3cret', now + 8 * 864e5), false);
  assert.equal(verifyToken(t + 'x', 's3cret', now), false);
  assert.equal(verifyToken(t, 'other', now), false);
  assert.equal(verifyToken('', 's3cret', now), false);
  assert.equal(verifyToken(null, 's3cret', now), false);
});
test('checkPassword', () => {
  assert.equal(checkPassword('abc', 'abc'), true);
  assert.equal(checkPassword('abd', 'abc'), false);
  assert.equal(checkPassword('', ''), false);
  assert.equal(checkPassword('abc', undefined), false);
});
