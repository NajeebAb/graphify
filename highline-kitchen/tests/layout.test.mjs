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
  assert.ok(near(sumW(l.runs[1].units), 2.2, 0.002));
});

test('wardrobe sizes are clamped', () => {
  assert.equal(clampW(9999, 'ww'), 520); assert.equal(clampW('x', 'wd'), 280);
});
