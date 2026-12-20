import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveDesign, describeDesign, TVSTYLES, TVWALLS, DISPLAYS, NICHES, TVSIZES } from '../public/js/designs.js';

test('TV design: defaults come from the preset, unknown values fall back', () => {
  const d = resolveDesign({ type: 'tv' });
  assert.equal(d.type, 'tv'); assert.equal(d.tvstyle, 'walnut');
  assert.equal(d.tvwall, 'stone'); assert.equal(d.display, 'right'); assert.equal(d.niche, 'yes'); assert.equal(d.cabinet, 'walnut');
  assert.equal(d.tw, 420); assert.equal(d.tvsize, '75');
  assert.ok(d.style, 'has a finish style for the palette');
  const x = resolveDesign({ type: 'tv', tvstyle: 'nope', tvwall: 'nope', display: 'up', niche: 'maybe', tvsize: '999', tw: 99999, cabinet: '??' });
  assert.equal(x.tvstyle, 'walnut'); assert.equal(x.tvwall, 'stone'); assert.equal(x.display, 'right'); assert.equal(x.niche, 'yes');
  assert.equal(x.tvsize, '75'); assert.equal(x.tw, 520); assert.equal(x.cabinet, 'walnut');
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
