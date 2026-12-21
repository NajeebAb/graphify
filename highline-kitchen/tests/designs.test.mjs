import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveDesign, describeDesign, TVSTYLES, TVWALLS, DISPLAYS, NICHES, TVSIZES } from '../public/js/designs.js';

test('TV design: defaults come from the preset, unknown values fall back', () => {
  const d = resolveDesign({ type: 'tv' });
  assert.equal(d.type, 'tv'); assert.equal(d.tvstyle, 'walnut');
  assert.equal(d.tvwall, 'stone'); assert.equal(d.display, 'right'); assert.equal(d.niche, 'yes'); assert.equal(d.cabinet, 'cb-h13398');
  assert.equal(d.tw, 420); assert.equal(d.tvsize, '75');
  assert.ok(d.style, 'has a finish style for the palette');
  const x = resolveDesign({ type: 'tv', tvstyle: 'nope', tvwall: 'nope', display: 'up', niche: 'maybe', tvsize: '999', tw: 99999, cabinet: '??' });
  assert.equal(x.tvstyle, 'walnut'); assert.equal(x.tvwall, 'stone'); assert.equal(x.display, 'right'); assert.equal(x.niche, 'yes');
  assert.equal(x.tvsize, '75'); assert.equal(x.tw, 520); assert.equal(x.cabinet, 'cb-h13398');
});

test('TV presets give each style its own look, and every id is a server-safe slug', () => {
  for (const [id, s] of Object.entries(TVSTYLES)) {
    const d = resolveDesign({ type: 'tv', tvstyle: id });
    for (const k of ['tvwall', 'display', 'niche', 'cabinet', 'floor', 'wall', 'tvsize']) assert.equal(d[k], s.defaults[k], `${id}.${k}`);
  }
  for (const group of [TVSTYLES, TVWALLS, DISPLAYS, NICHES, TVSIZES]) for (const id of Object.keys(group)) assert.match(id, /^[a-z0-9-]{1,30}$/);
  assert.equal(new Set(Object.values(TVSTYLES).map((s) => s.defaults.tvwall)).size, 4);
});

test('TV description names every choice and the wall length', () => {
  const t = describeDesign({ type: 'tv', tvstyle: 'walnut', tw: 450, tvsize: '85', display: 'both', niche: 'no' });
  for (const part of [TVSTYLES.walnut.nameAr, TVWALLS.stone.nameAr, DISPLAYS.both.nameAr, NICHES.no.nameAr, '85', '4.5م']) assert.ok(t.includes(part), `${part} in: ${t}`);
});

test('kitchen and wardrobe designs are unchanged', () => {
  assert.equal(resolveDesign({}).type, 'kitchen');
  assert.equal(resolveDesign({ type: 'wardrobe' }).type, 'wardrobe');
  assert.equal(resolveDesign({ type: 'spaceship' }).type, 'kitchen');
});

// ---------------- HighLine's own materials ----------------
import { existsSync } from 'node:fs';
import { MATS, CABINETS, STYLES, WSTYLES, matOf, lum } from '../public/js/designs.js';

test('catalogue: three lines with 18 / 14 / 9 real colours, each with its code and sample photo', () => {
  assert.deepEqual(Object.keys(MATS), ['chipboard', 'alu', 'foam']);
  const count = (m) => Object.values(CABINETS).filter((c) => c.mat === m).length;
  assert.deepEqual([count('chipboard'), count('alu'), count('foam')], [18, 14, 9]);
  for (const [id, c] of Object.entries(CABINETS)) {
    if (!c.mat) continue;
    assert.match(id, /^(cb|al|fb)-[a-z0-9-]{1,26}$/, id);
    assert.ok(c.nameAr && c.code, id);
    assert.match(c.color, /^#[0-9a-f]{6}$/, id);
    assert.ok(existsSync(new URL(`../public${c.img}`, import.meta.url)), c.img);
    assert.equal(matOf(id), c.mat);
  }
  for (const m of Object.values(MATS)) assert.ok(CABINETS[m.def]?.mat, m.def);
});

test('every preset uses a real catalogue colour', () => {
  for (const [name, group] of [['kitchen', STYLES], ['wardrobe', WSTYLES], ['tv', TVSTYLES]])
    for (const [id, s] of Object.entries(group)) assert.ok(CABINETS[s.defaults.cabinet]?.mat, `${name}/${id}: ${s.defaults.cabinet}`);
});

test('old shared links with the previous generic colours still open', () => {
  const d = resolveDesign({ style: 'modern', cabinet: 'navy' });
  assert.equal(d.cabinet, 'navy'); assert.equal(matOf('navy'), null);
  assert.ok(describeDesign(d).includes('كحلي'));
});

test('description names the material line and the sample code', () => {
  const t = describeDesign({ style: 'minimal', cabinet: 'al-coral-green' });
  assert.ok(t.includes(MATS.alu.nameAr) && t.includes('CORAL GREEN'), t);
  const w = describeDesign({ type: 'wardrobe', cabinet: 'cb-h309' });
  assert.ok(w.includes(MATS.chipboard.nameAr) && w.includes('H309'), w);
});

test('brightness helper replaces checks on colour names', () => {
  assert.ok(lum('black') < 0.02 && lum('cb-u999') < 0.02);
  assert.ok(lum('white') > 0.6 && lum('al-white') > 0.6);
  assert.ok(lum('walnut') < 0.12 && lum('cb-h309') < 0.12);
  assert.ok(lum('nope') > 0.2); // unknown ids read as mid-tone
});

// ---------------- project summary (several designs in one order) ----------------
import { summaryLines, projectTitle, describeOrderDesigns, TYPE_ORDER } from '../public/js/designs.js';
const plain = (s) => s.replace(/[\u2066-\u2069]/g, ''); // strip bidi isolates used for numbers

test('summary lines: a title and two short lines per design, sizes isolated for right-to-left text', () => {
  const k = summaryLines({ style: 'minimal', layout: 'l', wa: 410, wb: 310 });
  assert.equal(k.title, 'المطبخ'); assert.equal(k.lines.length, 2);
  assert.ok(plain(k.lines[1]).includes('CORAL GREEN') && plain(k.lines[1]).includes('4.1 × 3.1 م'), k.lines[1]);
  assert.ok(k.lines[1].includes('\u2066'), 'numbers wrapped in a left-to-right isolate');
  const w = summaryLines({ type: 'wardrobe', wlayout: 'wall', ww: 300 });
  assert.equal(w.title, 'الدولاب'); assert.ok(plain(w.lines[1]).includes('3.0 م'));
  const t = summaryLines({ type: 'tv', tvsize: '85', tw: 450 });
  assert.equal(t.title, 'وحدة التلفزيون'); assert.ok(t.lines[0].includes('85') && plain(t.lines[1]).includes('4.5 م'));
});

test('project title and description list every design in a fixed order', () => {
  assert.deepEqual(TYPE_ORDER, ['kitchen', 'wardrobe', 'tv']);
  const ds = [{ type: 'tv' }, { style: 'modern' }, { type: 'wardrobe' }];
  assert.equal(projectTitle(ds), 'مشروع: مطبخ + دولاب + وحدة تلفزيون');
  assert.equal(projectTitle([{ style: 'modern' }]), '');
  const text = describeOrderDesigns({ design: { style: 'modern' }, designs: ds });
  assert.ok(text.startsWith('1) ') && text.includes('2) ') && text.includes('3) '), text);
  assert.ok(text.indexOf('مودرن') < text.indexOf('دولاب') && text.indexOf('دولاب') < text.indexOf('وحدة تلفزيون'));
  assert.equal(describeOrderDesigns({ design: { style: 'modern' } }), describeDesign({ style: 'modern' })); // old single-design orders
  assert.equal(describeOrderDesigns({}), '—');
});
