import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { clickKind, createAds } from '../public/js/ads.js';
import { campaign, check, toCsv } from '../scripts/google-ads.mjs';

const WA = '966506573897';
const fakePage = () => {
  const scripts = [];
  const win = { location: { hostname: 'highline-kitchen.com' } };
  const doc = { createElement: () => ({}), head: { append: (s) => scripts.push(s) } };
  return { win, doc, scripts };
};
const cfg = { id: 'AW-123', order: 'ooo', whatsapp: 'www', call: 'ccc' };
const sent = (win) => (win.dataLayer || []).map((a) => [...a]);

test('only contact with the company counts: our WhatsApp and calls, not sharing a design with family', () => {
  assert.equal(clickKind(`https://wa.me/${WA}?text=x`, WA), 'whatsapp');
  assert.equal(clickKind(`tel:+${WA}`, WA), 'call');
  assert.equal(clickKind('https://wa.me/?text=design', WA), '');
  assert.equal(clickKind('/design', WA), '');
  assert.equal(clickKind('', WA), '');
});

test('without an account id nothing is loaded and nothing is sent', () => {
  const { win, doc, scripts } = fakePage();
  const ads = createAds({ id: '', order: 'x' }, win, doc);
  ads.track('order', { id: 'HK-1' });
  assert.equal(scripts.length, 0); assert.equal(win.dataLayer, undefined);
});

test('with an id the Google tag loads once and an order is reported with its number only', () => {
  const { win, doc, scripts } = fakePage();
  const ads = createAds(cfg, win, doc);
  assert.equal(scripts.length, 1);
  assert.equal(scripts[0].src, 'https://www.googletagmanager.com/gtag/js?id=AW-123'); assert.equal(scripts[0].async, true);
  ads.track('order', { id: 'HK-1', name: 'سارة', phone: '0500000000' });
  const ev = sent(win).at(-1);
  assert.deepEqual(ev, ['event', 'conversion', { send_to: 'AW-123/ooo', transaction_id: 'HK-1' }]);
  assert.ok(!JSON.stringify(sent(win)).includes('0500000000'), 'no customer data leaves the site');
});

test('a contact without a label is skipped, and WhatsApp and call count once per visit', () => {
  const { win, doc } = fakePage();
  const ads = createAds({ ...cfg, call: '' }, win, doc);
  const before = sent(win).length;
  ads.track('call'); ads.track('whatsapp'); ads.track('whatsapp');
  assert.deepEqual(sent(win).slice(before), [['event', 'conversion', { send_to: 'AW-123/www' }]]);
});

test('local and preview copies never report', () => {
  for (const hostname of ['localhost', '127.0.0.1']) {
    const p = fakePage(); p.win.location.hostname = hostname;
    createAds(cfg, p.win, p.doc).track('order', { id: 'HK-1' });
    assert.equal(p.scripts.length, 0);
  }
});

test('the campaign keeps to Google limits, starts paused, and says only confirmed things', () => {
  assert.deepEqual(check(campaign), []);
  assert.equal(campaign.status, 'Paused');
  const all = JSON.stringify(campaign);
  assert.ok(!/مدى الحياة|30 سنة|30 عام|0597789253|597789253/.test(all), 'no claim or number the owner rejected');
  assert.match(all, /506573897/);
  for (const g of campaign.groups) assert.ok(g.url.startsWith('https://highline-kitchen.com/'), g.url);
});

test('a broken campaign is caught', () => {
  const bad = structuredClone(campaign);
  bad.groups[0].headlines[0] = 'ا'.repeat(31); bad.groups[1].descriptions[0] = 'ا'.repeat(91); bad.groups[2].keywords.push(bad.groups[2].keywords[0]);
  assert.equal(check(bad).length, 3);
});

test('the file for Google Ads has one budget row, every keyword twice (phrase, exact) and every ad', () => {
  const csv = toCsv(campaign), rows = csv.trim().split('\n');
  const width = rows[0].split('\t').length;
  for (const r of rows) assert.equal(r.split('\t').length, width);
  const kw = campaign.groups.reduce((n, g) => n + g.keywords.length, 0);
  assert.equal(rows.filter((r) => /\t(Phrase|Exact)(\t|$)/.test(r)).length, kw * 2);
  assert.equal(rows.filter((r) => r.includes('Responsive search ad')).length, campaign.groups.length);
});

test('orders and contact clicks are wired on the pages', () => {
  assert.match(readFileSync(new URL('../public/js/common.js', import.meta.url), 'utf8'), /createAds\(CONFIG\.googleAds/);
  assert.match(readFileSync(new URL('../public/js/design.js', import.meta.url), 'utf8'), /ads\.track\('order', \{ id: out\.id \}\)/);
});
