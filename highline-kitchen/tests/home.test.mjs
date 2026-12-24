import { test } from 'node:test';
import assert from 'node:assert/strict';
import { homePlan, HOME, PHOTO_HOME, homeDesigns } from '../public/js/3d/homeplan.js';
import { resolveDesign, encodeProject, decodeProject, projectQuery, excludedIn } from '../public/js/designs.js';
import { sumW } from '../public/js/3d/layout.js';
import { makeGrid, blockRect, inflate, isFree, nearestFree, findPath, lineFree, moveWithCollision } from '../public/js/3d/nav.js';

const K = (o = {}) => resolveDesign({ type: 'kitchen', ...o });
const W = (o = {}) => resolveDesign({ type: 'wardrobe', ...o });
const T = (o = {}) => resolveDesign({ type: 'tv', ...o });
const runLen = (r) => (r.modules ? sumW(r.modules) : r.units ? sumW(r.units) : sumW(r.parts));

// every combination the designer allows at its extremes
const KITCHENS = ['straight', 'l', 'u', 'island', 'grand'].flatMap((layout) => [K({ layout, wa: 240, wb: 190 }), K({ layout, wa: 540, wb: 480 })]);
const WARDROBES = ['wall', 'l'].flatMap((wlayout) => [W({ wlayout, ww: 180, wd: 180 }), W({ wlayout, ww: 520, wd: 460, island: 'yes' })]);
const TVS = [T({ tw: 240 }), T({ tw: 520, display: 'both', niche: 'yes' })];

test('the apartment puts kitchen, living room and closet side by side, in that order, without overlap', () => {
  const p = homePlan({ kitchen: K(), wardrobe: W(), tv: T() });
  assert.deepEqual(p.zones.map((z) => z.id), ['kitchen', 'living', 'closet']);
  for (let i = 1; i < p.zones.length; i++) assert.ok(p.zones[i].x0 >= p.zones[i - 1].x1 - 1e-9, 'zones in a row');
  assert.equal(p.zones[0].x0, 0);
  assert.ok(Math.abs(p.size.W - p.zones[2].x1) < 1e-9 && p.size.D === HOME.D);
  // kitchen and living share one open space; a partition with a door closes off the closet
  const part = p.walls.find((w) => w.id === 'partition');
  assert.ok(Math.abs(part.at - (p.zones[1].x1 + HOME.PART / 2)) < 1e-9 && Math.abs(p.zones[2].x0 - (part.at + HOME.PART / 2)) < 1e-9);
  assert.equal(part.openings.filter((o) => o.kind === 'door').length, 1);
  assert.equal(p.walls.filter((w) => w.id === 'partition').length, 1, 'no wall between kitchen and living room');
  for (const z of p.zones) assert.ok(z.nameAr && z.label.length === 3 && z.stand && z.design, z.id);
});

test('every unit of every design fits inside its own room, at every size the designer allows', () => {
  for (const kitchen of KITCHENS) for (const wardrobe of WARDROBES) for (const tv of TVS) {
    const p = homePlan({ kitchen, wardrobe, tv });
    for (const z of p.zones) {
      for (const r of z.spec.runs) {
        const [x, , zz] = r.pos, len = runLen(r), rot = r.rotY || 0;
        // runs along x (rotY 0 / π) or along z (±π/2); check both ends in world space
        const ends = Math.abs(Math.sin(rot)) > 0.5 ? [[x, zz], [x, zz - Math.sign(Math.sin(rot)) * len]] : [[x, zz], [x + Math.cos(rot) * len, zz]];
        for (const [ex, ez] of ends) {
          assert.ok(z.ox + ex >= z.x0 - 1e-6 && z.ox + ex <= z.x1 + 1e-6, `${z.id} ${r.role} x ${(z.ox + ex).toFixed(2)} in [${z.x0}, ${z.x1}] (${kitchen.layout}/${wardrobe.wlayout})`);
          assert.ok(ez >= -1e-6 && ez <= HOME.D - 1.0, `${z.id} ${r.role} z ${ez.toFixed(2)} leaves a walkway at the front`);
        }
      }
      if (z.spec.sofa) assert.ok(z.spec.sofa.z + 0.5 < HOME.D - 0.8, 'room to walk behind the sofa');
    }
    // the closet door never opens onto a wardrobe run on the partition wall
    const door = p.walls.find((w) => w.id === 'partition').openings.find((o) => o.kind === 'door');
    const closet = p.zones[2], leftRun = closet.spec.runs.find((r) => r.role === 'left');
    if (leftRun) assert.ok(door.from >= leftRun.pos[2] + 0.15, `door ${door.from} clear of the wardrobe run ending at ${leftRun.pos[2]}`);
    assert.ok(door.to <= HOME.D - 0.2 && door.to - door.from >= 0.9);
  }
});

test('windows sit inside their room, never overlap, and the front wall has the entrance door', () => {
  for (const kitchen of KITCHENS) for (const tv of TVS) {
    const p = homePlan({ kitchen, wardrobe: W(), tv });
    for (const wall of p.walls) {
      const os = [...wall.openings].sort((a, b) => a.from - b.from);
      for (let i = 1; i < os.length; i++) assert.ok(os[i].from >= os[i - 1].to + 0.1, `${wall.id} openings apart`);
      for (const o of os) assert.ok(o.from >= wall.from && o.to <= wall.to && o.y1 <= HOME.CEIL, `${wall.id} ${o.kind} inside the wall`);
    }
    const back = p.walls.find((w) => w.id === 'back');
    for (const o of back.openings) {
      const zone = p.zones.find((z) => o.from >= z.x0 - 1e-6 && o.to <= z.x1 + 1e-6);
      assert.ok(zone, `back window ${o.from.toFixed(2)}–${o.to.toFixed(2)} inside one room`);
    }
    const entrance = p.walls.find((w) => w.id === 'front').openings.find((o) => o.kind === 'entrance');
    assert.ok(entrance.from >= p.zones[1].x0 && entrance.to <= p.zones[1].x1, 'entrance in the living room');
  }
});

test('outer walls carry an outward normal (for the cut-away view); the partition has none', () => {
  const p = homePlan({ kitchen: K(), wardrobe: W(), tv: T() });
  const n = Object.fromEntries(p.walls.map((w) => [w.id, w.normal]));
  assert.deepEqual(n.back, [0, -1]); assert.deepEqual(n.front, [0, 1]); assert.deepEqual(n.left, [-1, 0]); assert.deepEqual(n.right, [1, 0]);
  assert.equal(n.partition, null);
});

test('the walk starts inside the living room, and every stand point is inside the apartment', () => {
  const p = homePlan({ kitchen: K(), wardrobe: W(), tv: T() });
  const inside = ([x, z]) => x > 0.3 && x < p.size.W - 0.3 && z > 0.3 && z < HOME.D - 0.3;
  assert.ok(inside(p.spawn.pos) && p.spawn.pos[0] >= p.zones[1].x0 && p.spawn.pos[0] <= p.zones[1].x1);
  for (const z of p.zones) assert.ok(inside(z.stand.pos) && z.stand.pos[0] > z.x0 && z.stand.pos[0] < z.x1, z.id);
  assert.ok(Number.isFinite(p.spawn.yaw));
});

test('homeDesigns fills the rooms the customer has not designed with the showroom designs', () => {
  const only = homeDesigns([K({ style: 'luxury' })]);
  assert.equal(only.kitchen.style, 'luxury');
  assert.equal(only.wardrobe.type, 'wardrobe'); assert.equal(only.tv.type, 'tv');
  const all = homeDesigns([T({ tvstyle: 'white' }), W({ wstyle: 'open' }), K({ layout: 'u' })]);
  assert.equal(all.tv.tvstyle, 'white'); assert.equal(all.wardrobe.wstyle, 'open'); assert.equal(all.kitchen.layout, 'u');
  const none = homeDesigns(null);
  assert.equal(none.kitchen.layout, 'grand', 'without a design of their own, visitors walk through the kitchen we really built');
  assert.equal(PHOTO_HOME.kitchen.layout, 'island', 'the photographed apartment keeps its own plan (for its map)');
});

test('a project link round-trips every design and drops junk', () => {
  const ds = [K({ layout: 'u', wa: 450 }), W({ wlayout: 'wall', ww: 400 }), T({ tvstyle: 'marble', tw: 480 })];
  const back = decodeProject(encodeProject(ds));
  assert.deepEqual(back.map((d) => d.type), ['kitchen', 'wardrobe', 'tv']);
  assert.equal(back[0].wa, 450); assert.equal(back[1].ww, 400); assert.equal(back[2].tw, 480); assert.equal(back[2].tvstyle, 'marble');
  assert.match(encodeProject(ds), /^[A-Za-z0-9_-]+$/, 'URL safe');
  assert.equal(decodeProject('%%%'), null); assert.equal(decodeProject(''), null);
  assert.equal(decodeProject(encodeProject([K(), K({ style: 'luxury' })])).length, 1, 'one design per type');
});

// ---------------- walking ----------------
const room = () => { const g = makeGrid({ x0: 0, z0: 0, x1: 10, z1: 6, cell: 0.1 }); return g; };

test('an open room walks in a straight line', () => {
  const g = room();
  const path = findPath(g, [1, 1], [8, 5]);
  assert.equal(path.length, 2);
  assert.deepEqual(path[path.length - 1].map((v) => +v.toFixed(2)), [8, 5]);
});

test('a wall with a door: the path goes through the door; without a door there is no path', () => {
  const g = room();
  blockRect(g, 4.9, 0, 5.1, 4.0); blockRect(g, 4.9, 5.0, 5.1, 6); // door 4.0–5.0
  const gi = inflate(g, 0.25);
  const path = findPath(gi, [2, 1], [8, 1]);
  assert.ok(path && path.length >= 3, 'turns at the door');
  assert.ok(path.some(([x, z]) => Math.abs(x - 5) < 0.6 && z > 4.0 && z < 5.0), 'passes the door');
  for (let i = 1; i < path.length; i++) assert.ok(lineFree(gi, path[i - 1], path[i]), 'every leg is clear');
  const closed = room(); blockRect(closed, 4.9, 0, 5.1, 6);
  assert.equal(findPath(inflate(closed, 0.25), [2, 1], [8, 1]), null);
});

test('inflate keeps the body away from walls; blocked targets snap to the nearest free spot', () => {
  const g = room(); blockRect(g, 3, 3, 4, 4);
  const gi = inflate(g, 0.3);
  assert.ok(!isFree(gi, 3.5, 3.5) && !isFree(gi, 2.85, 3.5) && isFree(gi, 2.5, 3.5));
  const p = nearestFree(gi, 3.5, 3.5);
  assert.ok(p && isFree(gi, ...p) && Math.hypot(p[0] - 3.5, p[1] - 3.5) < 1.0);
  const path = findPath(gi, [1, 1], [3.5, 3.5]);
  assert.ok(path && isFree(gi, ...path[path.length - 1]), 'walks to the free spot next to the obstacle');
  assert.ok(!isFree(gi, -1, 2) && !isFree(gi, 2, 99), 'outside the grid is never free');
});

test('moving into a wall slides along it instead of stopping dead', () => {
  const g = room(); blockRect(g, 0, 2.9, 10, 3.1);
  const gi = inflate(g, 0.25);
  const p = moveWithCollision(gi, [2, 2.4], [0.5, 0.5]);
  assert.ok(Math.abs(p[0] - 2.5) < 1e-9, 'kept the sideways part');
  assert.ok(p[1] <= 2.65 && isFree(gi, ...p), 'did not enter the wall');
  assert.deepEqual(moveWithCollision(gi, [2, 2], [0.2, 0]), [2.2, 2]);
});

test('designer to home and back: the same designs in the same order, and the ones left out of the order stay out', () => {
  const ds = [resolveDesign({ type: 'wardrobe', wstyle: 'dark', island: 'no', wall: 'charcoal' }), resolveDesign({ type: 'tv' })];
  const go = (left) => { const q = new URLSearchParams(projectQuery(ds, left)), list = decodeProject(q.get('p')); return [list, excludedIn(q, list)]; };
  assert.deepEqual(go([])[0], ds); assert.deepEqual(go([])[1], []);
  assert.deepEqual(go(['tv'])[1], ['tv']);
  assert.deepEqual(go(['kitchen'])[1], [], 'a room that is not in the project');
  assert.deepEqual(go(['tv', 'wardrobe'])[1], [], 'an order always has something in it');
});
