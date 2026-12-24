import { test } from 'node:test';
import assert from 'node:assert/strict';
import './web-imports.mjs';
import { resolveDesign } from '../public/js/designs.js';
import { layoutSpec } from '../public/js/3d/layout.js';
import { homePlan, homeDesigns, HOME } from '../public/js/3d/homeplan.js';
import { isFree, findPath, nearestFree } from '../public/js/3d/nav.js';
import { createWalker } from '../public/js/3d/walker.js';
const { floorGrid } = await import('../public/js/3d/hand.js');
const { createPalette } = await import('../public/js/3d/palette.js');
const { loadModels } = await import('../public/js/3d/models.js');
const { assemble, modelsFor } = await import('../public/js/kitchen3d.js');
const { buildApartment } = await import('../public/js/3d/apartment.js');

const SIZES = [[530, 430], [440, 340], [440, 480], [540, 340], [540, 480]];
const real = (wa = 530, wb = 430) => resolveDesign({ type: 'kitchen', style: 'villa', layout: 'grand', wa, wb });
await loadModels([...['wardrobe', 'tv'].flatMap((type) => modelsFor(resolveDesign({ type }))), ...modelsFor(real()), 'chair', 'stems', 'fruit']);
const rooms = new Map(), roomOf = (wa, wb) => { const k = wa + 'x' + wb; if (!rooms.has(k)) { const d = real(wa, wb), { g, plan } = assemble(d, createPalette(d)); g.updateMatrixWorld(true); rooms.set(k, { plan, ...floorGrid(g, { W: plan.inside[0], D: plan.inside[1] }) }); } return rooms.get(k); };
const run = (w, s = 3, now = 0) => { for (let t = 0; t < s; t += 1 / 60) w.step(1 / 60, now + t * 1000); return w; };
const enter = () => { const { plan, grid } = roomOf(530, 430), w = createWalker(), [x, y, z] = plan.views.narrow.c; w.grid = grid; w.place({ x, y, z, yaw: 0, pitch: -0.05 }); return { w, plan, grid }; };

test('inside the real kitchen the finger turns the view all the way round, with no end stop', () => {
  const { w } = enter(), [x, z] = [w.x, w.z];
  for (let i = 0; i < 12; i++) { w.look(0.7, 0); run(w, 0.5); } run(w);
  assert.ok(w.yaw > 8.2, `turned ${w.yaw.toFixed(2)} rad`); assert.deepEqual([w.x, w.z], [x, z], 'turning does not move the visitor');
  w.look(0, 9); run(w); assert.ok(w.pitch < 1.2, 'never upside down');
});

test('two fingers walk forward up to the furniture and back again, and never through it', () => {
  const { w, plan, grid } = enter(), far = w.z; for (let i = 0; i < 8; i++) { w.push(2); run(w, 1); assert.ok(isFree(grid, w.x, w.z)); }
  const { x, end, wide } = plan.grand.island; assert.ok(w.z < far - 0.8, 'moved forward'); assert.ok(!(Math.abs(w.x - x) < wide / 2 && w.z < end), 'not into the table');
  for (let i = 0; i < 8; i++) { w.push(-2); run(w, 1); } assert.ok(Math.abs(w.z - far) < 0.35, 'and back to the start: ' + w.z);
});

test('one can walk to the hob, the sink and both sides of the table, at every size of the room', () => {
  for (const [wa, wb] of SIZES) {
    const { plan, grid } = roomOf(wa, wb), G = plan.grand, from = plan.views.narrow.c, at = `${wa}x${wb}`;
    for (const [name, x, z] of [['hob', G.mid, 1.1], ['sink', G.W - 1.0, 2.1], ['left of the table', 1.05, G.island.z1 + 0.5], ['right of the table', G.W - 1.05, G.island.z1 + 0.5]]) {
      const goal = nearestFree(grid, x, z, 0.5); assert.ok(goal, `${name} has a place to stand (${at})`); assert.ok(findPath(grid, [from[0], from[2]], goal), `a way to the ${name} (${at})`);
    }
  }
});

test('there is nowhere to stand behind the walls, however close to them one taps', () => {
  for (const [wa, wb] of SIZES) { const { plan, grid } = roomOf(wa, wb), [W, D] = plan.inside;
    for (const [x, z] of [[1.2, 0.01], [0.01, 0.9], [W - 0.01, 2], [W / 2, D - 0.01], [0, 0], [W, D]]) { const p = nearestFree(grid, x, z, 1.6); assert.ok(p && p[0] > 0.2 && p[0] < W - 0.2 && p[1] > 0.2 && p[1] < D - 0.2, `${x}, ${z} -> ${p}`); }
  }
});

test('walking to a place ends there, looking at what was tapped, at eye height', () => {
  const { w } = enter(); w.place({ x: w.x, y: 2.6, z: w.z, yaw: 0, pitch: -0.5 }); // from the view from above
  assert.ok(w.glideTo(2.65, 1.15, { endYaw: 0, endPitch: -0.2, now: 0 })); run(w, 14);
  assert.ok(Math.hypot(w.x - 2.65, w.z - 1.15) < 0.3 && Math.abs(w.yaw) < 0.02 && Math.abs(w.pitch + 0.2) < 0.02, [w.x, w.z, w.yaw, w.pitch].join()); assert.ok(Math.abs(w.y - 1.62) < 0.01);
});

test('every view button of the real kitchen has a place to look from, inside the room and clear of the furniture', () => {
  for (const [wa, wb] of SIZES) {
    const { grid } = roomOf(wa, wb), { views, inside: [W, D, C] } = layoutSpec({ layout: 'grand', wa, wb });
    for (const name of ['overview', 'narrow', 'close', 'top']) {
      const v = views[name]; assert.ok(v, name + ' is a view of its own'); const [x, y, z] = v.c; assert.ok(x > 0.3 && x < W - 0.3 && z > 0.3 && z < D - 0.2 && y < C - 0.15, name + ' inside the room');
      if (name !== 'top') assert.ok(nearestFree(grid, x, z, 0.12), `${name} stands clear at ${wa}x${wb}`);
    }
  }
});

test('the whole home holds the very kitchen the customer designed, and one can walk from it to every room', () => {
  for (const [wa, wb] of SIZES) {
    const ds = homeDesigns([real(wa, wb)]), p = homePlan(ds), [kz, lz, cz] = p.zones, at = `${wa}x${wb}`;
    assert.ok(kz.spec.grand, 'not a smaller stand-in'); assert.equal(kz.spec.grand.W, wa / 100); assert.equal(kz.spec.grand.B, wb / 100); assert.ok(Math.abs(kz.x1 - kz.x0 - wa / 100) < 1e-9 && kz.spec.grand.Z === HOME.D);
    const a = buildApartment(p, { kitchen: createPalette(ds.kitchen), living: createPalette(ds.tv), closet: createPalette(ds.wardrobe) }); a.group.updateMatrixWorld(true);
    const { grid } = floorGrid(a.group, { W: p.size.W, D: p.size.D }, (o) => { for (let q = o; q; q = q.parent) if (q.name.startsWith('stub-')) return false; return true; });
    for (const z of [kz, lz, cz]) { const s = nearestFree(grid, ...z.stand.pos, 1); assert.ok(s && s[0] > z.x0 && s[0] < z.x1, z.id + ' stand ' + at); assert.ok(findPath(grid, kz.stand.pos, s), `a way from the kitchen to ${z.id} (${at})`); }
    assert.ok(p.spawn.pos[0] < kz.x1, 'the walk starts in the kitchen itself');
    assert.ok(findPath(grid, p.spawn.pos, [p.spawn.pos[0], 1.1]), 'and leads to its counters');
    // the rooms the light is worked out for: kitchen, living room, closet, each with its own ceiling
    assert.equal(a.room.spaces.length, 3); assert.ok(Math.abs(a.room.spaces[0].hi[0] - kz.x1) < 1e-9 && a.room.spaces[0].hi[1] === kz.spec.grand.C);
  }
});
