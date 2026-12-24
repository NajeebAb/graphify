import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import './web-imports.mjs';
import { createTracer, layout, shares, createShare } from '../public/js/3d/lightcore.js';
import { looksFor, albedo } from '../public/js/3d/looks.js';
import * as D from '../public/js/designs.js';
const { createPalette } = await import('../public/js/3d/palette.js');
const { gather } = await import('../public/js/3d/gather.js');
const { loadModels } = await import('../public/js/3d/models.js');
const { assemble, modelsFor } = await import('../public/js/kitchen3d.js');
const { homePlan, homeDesigns } = await import('../public/js/3d/homeplan.js');
const { buildApartment } = await import('../public/js/3d/apartment.js');

const keys = Object.keys, cross = (...lists) => lists.reduce((a, l) => a.flatMap((x) => l.map((y) => [...x, y])), [[]]);
const KITCHENS = cross(keys(D.STYLES), keys(D.LAYOUTS)).map(([style, lay]) => ({ type: 'kitchen', style, layout: lay }));
const WARDROBES = cross(keys(D.WFRONTS), keys(D.WLAYOUTS), ['yes', 'no'], ['gold', 'black']).map(([wfront, wlayout, island, wframe]) => ({ type: 'wardrobe', wfront, wlayout, island, wframe, ww: 420 }));
const TVS = cross(keys(D.TVSTYLES), keys(D.DISPLAYS), keys(D.NICHES)).map(([tvstyle, display, niche]) => ({ type: 'tv', tvstyle, display, niche }));
const SIZES = [{ type: 'kitchen', layout: 'u', wa: 240, wb: 190 }, { type: 'kitchen', layout: 'island', wa: 540, wb: 480 }, { type: 'kitchen', style: 'neoclassic', layout: 'l', glass: 'full', wa: 540, wb: 480 }, { type: 'wardrobe', ww: 180, wd: 180 }, { type: 'wardrobe', wlayout: 'l', ww: 520, wd: 460, island: 'yes' }, { type: 'tv', tw: 240, display: 'both' }, { type: 'tv', tw: 520, display: 'both', niche: 'yes', tvsize: 85 }];
const ALL = [...KITCHENS, ...WARDROBES, ...TVS, ...SIZES].map((d) => D.resolveDesign(d));
await loadModels(['sofa', 'pachira', 'chair', 'table', 'fruit', 'stems', ...ALL.flatMap(modelsFor)]);
const collect = (d, cell = 0.12) => { const P = createPalette(d), { g, room } = assemble(d, P); return gather(g, (m) => P.looks[m.name], { cell, bounds: room.bounds, windows: room.windows, sun: room.sun }); };

test('light rays find the nearest box or triangle, and nothing where there is nothing', () => {
  const t = createTracer(new Float32Array([1, -1, -1, 2, 1, 1, 4, -1, -1, 5, 1, 1]), new Float32Array([-3, -1, -1, -3, 1, -1, -3, 0, 2]));
  assert.ok(t.ray(0, 0, 0, 1, 0, 0, 100, false)); assert.ok(Math.abs(t.hit.t - 1) < 1e-5, 'the near box, not the far one');
  assert.ok(t.ray(0, 0, 0, -1, 0, 0, 100, false)); assert.ok(Math.abs(t.hit.t - 3) < 1e-5, 'the triangle');
  assert.equal(t.ray(0, 0, 0, 0, 1, 0, 100, false), false); assert.equal(t.ray(0, 0, 0, 1, 0, 0, 0.5, true), false, 'too far away to count');
});

test('every design the studio offers can be built, and every part has a surface', () => {
  for (const d of ALL) {
    const name = JSON.stringify(D.slimDesign(d)); let G;
    assert.doesNotThrow(() => { G = collect(d); }, name);
    assert.ok(G.meshes.length > 8, name); assert.ok(G.counts.tris < 260000, `${name}: ${G.counts.tris} triangles`);
    for (const m of G.meshes) {
      const pos = m.geo.attributes.position, ix = m.geo.index; let hi = 0; for (let i = 0; i < ix.count; i++) hi = Math.max(hi, ix.getX(i));
      assert.ok(hi < pos.count, name + ': a corner that does not exist'); for (const k of ['position', 'normal', 'uv']) assert.ok(m.geo.attributes[k].array.every(Number.isFinite), `${name}: ${k}`);
      for (let i = 0; i < m.lone.length; i += 2) assert.ok(m.lone[i] < pos.count);
    }
    assert.ok(G.probe.every((x) => x >= 0 && x < G.counts.probes) && G.probe.length === G.spots, name + ': light spots');
  }
});

test('every colour, stone, floor and wall has its picture on the site', () => {
  const has = (n) => existsSync(new URL(`../public/img/tex/${n}.webp`, import.meta.url)), missing = new Set();
  const list = [...ALL, ...keys(D.CABINETS).map((cabinet) => D.resolveDesign({ cabinet })), ...keys(D.COUNTERS).map((counter) => D.resolveDesign({ counter })), ...keys(D.FLOORS).map((floor) => D.resolveDesign({ floor })), ...keys(D.WALLS).map((wall) => D.resolveDesign({ wall }))];
  for (const d of list) for (const [name, l] of Object.entries(looksFor(d))) { for (const t of [l.t, l.h]) if (t && !has(t)) missing.add(t); if (l.t || l.c) assert.ok(albedo(l).every((x) => x > 0 && x < 0.9), name); }
  assert.deepEqual([...missing], []);
});

test('a closed white room with one lamp: light is even, never negative, and doubles with the lamp', () => {
  const wall = (a, b, face) => ({ a, b, face }), S = [wall([0, 0, 0], [0, 3, 3], 1), wall([3, 0, 0], [3, 3, 3], 0), wall([0, 0, 0], [3, 0, 3], 3), wall([0, 3, 0], [3, 3, 3], 2), wall([0, 0, 0], [3, 3, 0], 5), wall([0, 0, 3], [3, 3, 3], 4)];
  const run = (power) => {
    const sc = layout({ box: Float32Array.from(S.flatMap((s) => [...s.a, ...s.b])), faces: Uint8Array.from(S, (s) => 1 << s.face), cell: new Float32Array(6).fill(0.3), boxAlbedo: new Float32Array(18).fill(0.5), vert: new Float32Array(0), tri: new Float32Array(0), triSample: new Int32Array(0), triAlbedo: new Float32Array(0), bounds: null,
      lights: { rects: [], lines: [], points: [{ p: [1.5, 1.5, 1.5], r: 0.05, c: [power, power, power] }], sun: null } });
    const s = createShare(sc, shares(sc, 1)[0]); let r; for (let i = 0; i < 4; i++) r = s.pass(true); const out = []; for (let i = 0; i < r.light.length; i++) out.push(r.light[i]); return out;
  };
  const one = run(1), two = run(2), sum = (a) => a.reduce((x, y) => x + y, 0);
  assert.ok(one.every((x) => Number.isFinite(x) && x >= 0)); assert.ok(sum(one) > 0); assert.ok(Math.abs(sum(two) / sum(one) - 2) < 0.1);
});

test('a panel on a wall leaves no ghost of itself on the bare wall beside it', () => {
  const wall = (a, b, face) => ({ a, b, face }), S = [wall([3, 0, 0], [3, 3, 3], 0), wall([2.98, 0, 0], [3, 3, 1.5], 0), wall([0, 0, 0], [0, 3, 3], 1), wall([0, 0, 0], [3, 0, 3], 3), wall([0, 3, 0], [3, 3, 3], 2), wall([0, 0, 0], [3, 3, 0], 5), wall([0, 0, 3], [3, 3, 3], 4)];
  const sc = layout({ box: Float32Array.from(S.flatMap((s) => [...s.a, ...s.b])), faces: Uint8Array.from(S, (s) => 1 << s.face), cell: new Float32Array(7).fill(0.1), boxAlbedo: new Float32Array(21).fill(0.8), vert: new Float32Array(0), tri: new Float32Array(0), triSample: new Int32Array(0), triAlbedo: new Float32Array(0), bounds: null,
    lights: { rects: [], lines: [], points: [{ p: [1.5, 1.5, 1.5], r: 0.05, c: [1, 1, 1] }], sun: null } });
  const s = createShare(sc, shares(sc, 1)[0]); let r; for (let i = 0; i < 6; i++) { r = s.pass(4); s.setLight(r.light); }
  const [base, w] = sc.chart, at = []; for (let x = 15; x < 27; x++) { let v = 0; for (let y = 12; y < 18; y++) v += r.light[(base + y * w + x) * 6 + 3] / 6; at.push(v); } // the bare half of the first wall, lamp light at mid height
  for (let i = 1; i < at.length; i++) assert.ok(at[i] / at[i - 1] < 1.04, `${at.map((v) => v.toFixed(3))}`); // it only falls away from the lamp
});

test('the whole home builds with the showroom designs and with the largest and smallest rooms a customer can pick', () => {
  for (const list of [null, [{ type: 'kitchen', layout: 'u', style: 'luxury', wa: 540, wb: 480 }, { type: 'wardrobe', wlayout: 'l', ww: 520, wd: 460, island: 'yes' }, { type: 'tv', tw: 520, display: 'both' }], [{ type: 'kitchen', layout: 'straight', style: 'wood', wa: 240 }, { type: 'wardrobe', wlayout: 'wall', ww: 180, wfront: 'sliding' }, { type: 'tv', tw: 240, tvstyle: 'slats' }]]) {
    const ds = homeDesigns(list && list.map((d) => D.resolveDesign(d))), P = { kitchen: createPalette(ds.kitchen), living: createPalette(ds.tv), closet: createPalette(ds.wardrobe) }, looks = new Map();
    const a = buildApartment(homePlan(ds), P); a.group.traverse((o) => { if (o.isMesh) for (const p of Object.values(P)) if (p.mat(o.material.name) === o.material) looks.set(o.material, p.looks[o.material.name]); });
    a.group.traverse((o) => { if (o.isMesh) assert.ok(looks.has(o.material), o.material.name); });
    a.group.traverse((o) => { // a sheet or box that has been bent must say so, or it is drawn flat (curtains, cushions)
      if (!o.isMesh || o.geometry.userData.r) return; const p = o.geometry.attributes.position, n = o.material.name;
      if (o.geometry.type === 'PlaneGeometry') for (let i = 0; i < p.count; i++) assert.ok(Math.abs(p.getZ(i)) < 1e-6, n + ': a bent sheet');
      if (o.geometry.type === 'BoxGeometry') assert.equal(p.count, 24, n + ': a shaped box');
    });
    const G = gather(a.group, (m) => looks.get(m), { cell: 0.2, tagOf: a.tagOf }); assert.ok(G.counts.tris > 1e5 && G.counts.tris < 6e5); assert.ok(G.meshes.every((m) => m.geo.attributes.position.array.every(Number.isFinite)));
  }
});
