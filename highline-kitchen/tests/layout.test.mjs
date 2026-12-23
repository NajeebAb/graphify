import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fitRun, layoutSpec, sumW, clampSize } from '../public/js/3d/layout.js';

const types = (mods) => mods.map(([t]) => t);
const near = (a, b, eps = 0.011) => Math.abs(a - b) <= eps;

test('default sizes reproduce the original showroom plan', () => {
  const s = layoutSpec({ layout: 'l' });
  assert.equal(sumW(s.runs[0].modules).toFixed(2), '4.10');
  assert.deepEqual(types(s.runs[0].modules), ['corner', 'drawers', 'sink', 'dish', 'hob', 'base']);
  assert.ok(near(s.windowX, 1.65));
});

test('back run fills the wall length and keeps the essentials', () => {
  for (const wa of [240, 300, 360, 410, 470, 540]) {
    const run = layoutSpec({ layout: 'l', wa, wb: 310 }).runs[0].modules;
    assert.ok(near(sumW(run), wa / 100, 0.31), `length for ${wa}: ${sumW(run)}`);
    for (const t of ['corner', 'sink', 'hob']) assert.ok(types(run).includes(t), `${t} kept at ${wa}`);
    for (const [, w] of run) assert.ok(w >= 0.3 && w <= 1.0, `module width ${w} at ${wa}`);
  }
});

test('short walls drop optional units, long walls add them', () => {
  assert.ok(fitRun([['corner', 0.6], ['drawers', 0.6], ['sink', 0.9], ['dish', 0.6], ['hob', 0.8], ['base', 0.6]], 2.4, ['base', 'dish', 'drawers']).length < 6);
  assert.ok(layoutSpec({ layout: 'l', wa: 540, wb: 310 }).runs[0].modules.length > 6);
});

test('side wall keeps fridge and oven columns', () => {
  const left = layoutSpec({ layout: 'island', wa: 410, wb: 190 }).runs[1].modules;
  assert.ok(types(left).includes('tall-fridge') && types(left).includes('tall-oven'));
});

test('window follows the sink, plant is skipped when the wall is full', () => {
  const s = layoutSpec({ layout: 'l', wa: 540, wb: 310 });
  let x = 0; for (const [t, w] of s.runs[0].modules) { if (t === 'sink') { assert.ok(near(s.windowX, x + w / 2)); break; } x += w; }
  assert.equal(s.plant, null);
  assert.ok(layoutSpec({ layout: 'l', wa: 300 }).plant);
});

test('sizes are clamped to the room', () => {
  assert.equal(clampSize(9999, 'wa', 'l'), 540);
  assert.equal(clampSize(50, 'wb', 'l'), 190);
  assert.equal(clampSize('abc', 'wa', 'straight'), 500);
});

import { wardrobeSpec, wardrobeUnits, clampW } from '../public/js/3d/layout.js';

test('wardrobe sections fill the wall with sensible widths', () => {
  for (const L of [1.8, 2.4, 3.6, 5.2]) {
    const u = wardrobeUnits(L);
    assert.ok(near(sumW(u), L, 0.002), `length ${L}`);
    for (const [, w] of u) assert.ok(w >= 0.6 && w <= 1.0, `width ${w} for ${L}`);
  }
  assert.ok(wardrobeUnits(3.6).some(([k]) => k === 'hang') && wardrobeUnits(3.6).some(([k]) => k === 'shelves'));
});

test('wardrobe layouts: wall gets a window when there is room, L uses two walls', () => {
  const wall = wardrobeSpec({ wlayout: 'wall', island: 'yes', ww: 300 });
  assert.equal(wall.runs.length, 1); assert.ok(wall.windowX > 3.3); assert.ok(wall.island);
  assert.equal(wardrobeSpec({ wlayout: 'wall', ww: 520 }).windowX, null);
  const l = wardrobeSpec({ wlayout: 'l', island: 'no', ww: 360, wd: 280 });
  assert.equal(l.runs.length, 2); assert.equal(l.island, null); assert.equal(l.pendants, null);
  assert.ok(l.centre && !wall.centre, 'a closet without an island gets a ceiling lamp and a rug instead');
  assert.ok(near(sumW(l.runs[1].units), 2.2, 0.002));
});

test('wardrobe sizes are clamped', () => {
  assert.equal(clampW(9999, 'ww'), 520); assert.equal(clampW('x', 'wd'), 280);
});

// ---------------- TV units ----------------
import { tvSpec, tvParts, clampT, tvWidth } from '../public/js/3d/layout.js';
const kinds = (p) => p.map(([k]) => k);

test('TV wall: default matches the showroom unit (TV, display tower, niche panel)', () => {
  const s = tvSpec({ display: 'right', niche: 'yes', tw: 420, tvsize: '75' });
  assert.deepEqual(kinds(s.runs[0].parts), ['tv', 'tower', 'niche']);
  assert.ok(near(sumW(s.runs[0].parts), 4.2, 0.002));
  assert.ok(near(s.tv.w, 75 * 0.0254 * 0.8716, 0.002));
  assert.ok(s.sofa && s.views.overview);
});

test('TV wall: parts always fill the wall and leave at least 1.6 m for the TV', () => {
  for (const display of ['right', 'left', 'both', 'none']) for (const niche of ['yes', 'no']) for (let tw = 240; tw <= 520; tw += 20) {
    const parts = tvParts(tw / 100, display, niche);
    assert.ok(near(sumW(parts), tw / 100, 0.002), `${display}/${niche}/${tw}: ${sumW(parts)}`);
    const tv = parts.find(([k]) => k === 'tv');
    assert.ok(tv && tv[1] >= 1.6 - 1e-9, `${display}/${niche}/${tw}: tv ${tv && tv[1]}`);
  }
});

test('TV wall: order follows the chosen side, extras give way on short walls', () => {
  assert.deepEqual(kinds(tvParts(4.2, 'left', 'yes')), ['niche', 'tower', 'tv']);
  assert.deepEqual(kinds(tvParts(4.2, 'both', 'yes')), ['tower', 'tv', 'tower', 'niche']);
  assert.deepEqual(kinds(tvParts(4.2, 'none', 'yes')), ['tv', 'niche']);
  assert.deepEqual(kinds(tvParts(4.2, 'none', 'no')), ['tv']);
  assert.deepEqual(kinds(tvParts(2.4, 'right', 'yes')), ['tv', 'tower']); // niche dropped first
  assert.equal(kinds(tvParts(2.4, 'both', 'no')).filter((k) => k === 'tower').length, 1); // then a tower
});

test('TV screen fits its wall, sizes are clamped', () => {
  assert.ok(tvSpec({ display: 'both', niche: 'no', tw: 240, tvsize: '85' }).tv.w <= 1.8 - 0.3 + 1e-9);
  assert.ok(near(tvWidth('65'), 65 * 0.0254 * 0.8716, 0.001));
  assert.ok(near(tvWidth('nope'), 75 * 0.0254 * 0.8716, 0.001));
  assert.equal(clampT(9999), 520); assert.equal(clampT('x'), 420); assert.equal(clampT(100), 240);
});

test('TV room: window only when the wall leaves space, camera steps back for long walls', () => {
  assert.ok(tvSpec({ tw: 240, display: 'none', niche: 'no' }).windowX > 3);
  assert.equal(tvSpec({ tw: 520, display: 'right', niche: 'yes' }).windowX, null);
  const near4 = tvSpec({ tw: 420 }).views.overview.c[2], far = tvSpec({ tw: 520 }).views.overview.c[2];
  assert.ok(far > near4);
});

test('the grand kitchen has its own size limits and always fits: corners, sink and hob in, table inside the room', () => {
  assert.equal(clampSize(300, 'wa', 'grand'), 440); assert.equal(clampSize(100, 'wb', 'grand'), 340);
  assert.equal(clampSize('abc', 'wa', 'grand'), 530); assert.equal(clampSize(999, 'wb', 'grand'), 480);
  for (const [wa, wb] of [[440, 340], [440, 480], [530, 430], [540, 340], [540, 480]]) {
    const s = layoutSpec({ layout: 'grand', wa, wb });
    assert.ok(s.grand, 'has a plan of its own');
    const { x, z0, z1, end, wide } = s.grand.island;
    assert.ok(end - z1 > 1.1, `table long enough at ${wa}x${wb}`); assert.ok(z0 > 0.6 + 0.8, `room to walk between the counter and the island at ${wa}x${wb}`);
    assert.ok(x - wide / 2 > 0.6 && x + wide / 2 < wa / 100 - 0.6, `room beside the island at ${wa}x${wb}`);
  }
});
