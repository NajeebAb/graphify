// The apartment model: shell (walls with windows and doors, floors, ceilings with downlights, a model base) plus each
// room's own furniture from the single-room builders. World coordinates as in homeplan.js.
// Outer walls come twice: full height and a low stub. Seen from outside (the doll's-house view) a wall facing the
// camera shows only its stub, so every room stays in view; walking inside, every wall is full height.
import * as THREE from '/vendor/three.module.min.js';
import { box, rbox, mesh, planeGeo, circleGeo, torGeo, cylGeo } from './kit.js';
import { buildRun, H } from './builders.js';
import { buildWardrobeRun, buildWardrobeIsland, buildWardrobeCentre, buildMirror } from './wardrobe.js';
import { buildTvRun } from './tvunit.js';
import { pendant, linearPendant, floorPlant, smallPlant } from './decor.js';
import { sofa, armchair, coffeeTables, sideTableLamp, diningSet, rug, curtains, artwork, ceilingPanel, entranceConsole, vanity } from './furnish.js';
import { furnishGrand, grandLight } from './villa.js';
import { HOME } from './homeplan.js';

const SKY = [1.98, 2.16, 2.42], SUN = [-0.42, 0.5, 0.8].map((v) => v / Math.hypot(0.42, 0.5, 0.8));
const STUB = 0.22; // cut-away wall height
const SKIRT = 0.08;

/** Pieces of a wall along its axis, around its openings: [{ a0, a1, y0, y1 }]. top: the wall's height. */
export function wallPieces(wall, top = HOME.CEIL) {
  const out = [];
  let a = wall.from;
  for (const o of wall.openings) {
    if (o.y0 >= top) continue; // a window above a stub does not cut it
    if (o.from > a) out.push({ a0: a, a1: o.from, y0: 0, y1: top });
    if (o.y0 > 0) out.push({ a0: o.from, a1: o.to, y0: 0, y1: Math.min(o.y0, top) });
    if (o.y1 < top) out.push({ a0: o.from, a1: o.to, y0: o.y1, y1: top });
    a = o.to;
  }
  if (a < wall.to) out.push({ a0: a, a1: wall.to, y0: 0, y1: top });
  return out;
}

/** Clip pieces to [lo, hi] along the axis. */
const clip = (pieces, lo, hi) => pieces.map((p) => ({ ...p, a0: Math.max(p.a0, lo), a1: Math.min(p.a1, hi) })).filter((p) => p.a1 - p.a0 > 1e-4);

export function buildApartment(plan, pal) {
  const { W, D } = plan.size, C = HOME.CEIL, grand = plan.zones[0].spec.grand, ceilOf = Object.fromEntries(plan.zones.map((z) => [z.id, z.ceil]));
  const g = new THREE.Group();
  const M = (name) => pal.living.mat('sh.' + name), shell = { outside: M('outside'), cut: M('cut'), base: M('base'), trim: M('trim'), door: M('door'), ceiling: pal.living.ceiling };
  const dollHidden = [], outer = [], windows = [];
  const P = { kitchen: pal.kitchen, living: pal.living, closet: pal.closet };

  // ---- model base and a soft contact shadow under it ----
  const pad = 0.45;
  box(g, W + 2 * (HOME.WALL + pad), 0.3, D + 2 * (HOME.WALL + pad), shell.base, W / 2, -0.154, D / 2, { shadow: false });

  // ---- floors: one per room ----
  for (const z of plan.zones) {
    const x1 = grand && z.id === 'kitchen' ? plan.zones[1].x0 : z.x1, w = x1 - z.x0; // through the opening in its wall
    mesh(g, planeGeo(w, D), P[z.id].floorMat(w), (z.x0 + x1) / 2, 0, D / 2, { rot: [-Math.PI / 2, 0, 0] });
  }

  // ---- walls ----
  // which room's paint a stretch of wall gets: x-walls split at room borders, the left wall is the kitchen's, the right the closet's
  const paintRanges = (wall) => {
    if (wall.axis === 'z') return [[wall.from, wall.to, wall.id === 'left' ? 'kitchen' : 'closet']];
    const zs = plan.zones, cuts = [[wall.from, zs[1].x0, 'kitchen'], [zs[1].x0, zs[2].x0, 'living'], [zs[2].x0, wall.to, 'closet']];
    return cuts.filter(([a, b]) => b > a);
  };
  const placeBox = (parent, wall, p, t, centre, mat, opts) => (wall.axis === 'x'
    ? box(parent, p.a1 - p.a0, p.y1 - p.y0, t, mat, (p.a0 + p.a1) / 2, (p.y0 + p.y1) / 2, centre, opts)
    : box(parent, t, p.y1 - p.y0, p.a1 - p.a0, mat, centre, (p.y0 + p.y1) / 2, (p.a0 + p.a1) / 2, opts));
  const placePlane = (parent, wall, p, at, facing, mat) => { // facing: +1 / -1 along the wall's normal axis
    const rotY = wall.axis === 'x' ? (facing > 0 ? 0 : Math.PI) : (facing > 0 ? Math.PI / 2 : -Math.PI / 2);
    const [x, z] = wall.axis === 'x' ? [(p.a0 + p.a1) / 2, at] : [at, (p.a0 + p.a1) / 2];
    return mesh(parent, planeGeo(p.a1 - p.a0, p.y1 - p.y0), mat, x, (p.y0 + p.y1) / 2, z, { shadow: false, rot: [0, rotY, 0] });
  };

  /** One wall, full height (up to each room's own ceiling) or as a low stub. */
  function buildWall(wall, stub, parent) {
    const high = (zid) => (stub ? STUB : ceilOf[zid]), cap = (ps, top) => { for (const p of ps.filter((q) => q.y1 === top)) placeBox(parent, wall, { ...p, y0: top, y1: top + 0.02 }, wall.t - 0.004, wall.at, shell.cut, { shadow: false }); }; // dark caps on the cut wall tops
    if (wall.normal) {
      const [nx, nz] = wall.normal, n = wall.axis === 'x' ? nz : nx, bands = []; // n: outward sign along the normal axis; bands: stretches of one height
      for (const [lo, hi, zid] of paintRanges(wall)) {
        const top = high(zid), last = bands[bands.length - 1]; if (last?.top === top) last.hi = hi; else bands.push({ lo, hi, top });
        for (const p of clip(wallPieces(wall, top), lo, hi)) {
          placeBox(parent, wall, p, wall.t, wall.at, P[zid].wall); if (!stub && p.y0 === 0) placeBox(parent, wall, { ...p, y1: SKIRT }, 0.012, wall.at - n * (wall.t / 2 + 0.006), P[zid].skirting, { shadow: false });
        }
      }
      // outside skin, each piece a little larger than its part of the wall: it also closes the hairline joints between the parts
      const o = 0.004; for (const { lo, hi, top } of bands) { const ps = clip(wallPieces(wall, top), lo, hi); for (const p of ps) placePlane(parent, wall, { a0: p.a0 - o, a1: p.a1 + o, y0: Math.max(0, p.y0 - o), y1: p.y1 === top ? top : p.y1 + o }, wall.at + n * (wall.t / 2 + 0.001), n, shell.outside); cap(ps, top); }
    } else { // between two rooms: two halves, each in its room's paint and with the openings of its side
      const half = wall.t / 2, top = Math.max(...wall.sides.map(high));
      wall.sides.forEach((zid, i) => {
        const s = i ? 1 : -1, ps = wallPieces({ ...wall, openings: wall.openings.filter((o) => !o.side || o.side === zid) }, top);
        for (const p of ps) { placeBox(parent, wall, p, half, wall.at + s * half / 2, P[zid].wall); if (p.y0 === 0) placeBox(parent, wall, { ...p, y1: SKIRT }, 0.012, wall.at + s * (half + 0.006), P[zid].skirting, { shadow: false }); }
        if (i) cap(ps, top);
      });
    }
  }

  const wallGroup = {};
  for (const wall of plan.walls) {
    const full = new THREE.Group(); full.name = 'wall-' + wall.id; wallGroup[wall.id] = full;
    buildWall(wall, false, full);
    g.add(full);
    if (wall.normal) {
      const stub = new THREE.Group(); stub.name = 'stub-' + wall.id; stub.visible = false;
      buildWall(wall, true, stub);
      g.add(stub);
      outer.push({ id: wall.id, axis: wall.axis, at: wall.at, normal: wall.normal, full, stub });
    }
    for (const o of wall.openings) {
      if (o.kind === 'window') buildWindow(wall, o, full);
      else if (o.kind === 'door') buildDoor(wall, o, full, true);
      else if (o.kind === 'entrance') buildDoor(wall, o, full, false);
      else if (o.kind === 'opening') buildDoor(wall, o, full, null);
    }
  }

  function buildWindow(wall, o, parent) {
    const n = wall.axis === 'x' ? wall.normal[1] : wall.normal[0], c = (o.from + o.to) / 2, w = o.to - o.from;
    const fz = wall.at + n * 0.02, y0 = o.y0, y1 = o.y1, ym = (y0 + y1) / 2, ft = 0.045, zone = plan.zones.find((z) => c >= z.x0 && c <= z.x1) || plan.zones[0];
    const B = (bw, bh, bd, x, y, mat = P[zone.id].frame) => (wall.axis === 'x' ? box(parent, bw, bh, bd, mat, x, y, fz) : box(parent, bd, bh, bw, mat, fz, y, x));
    B(w, ft, 0.06, c, y0 + ft / 2); B(w, ft, 0.06, c, y1 - ft / 2); B(ft, y1 - y0, 0.06, o.from + ft / 2, ym); B(ft, y1 - y0, 0.06, o.to - ft / 2, ym);
    const mullions = [c];
    for (const mx of mullions) B(ft * 0.7, y1 - y0, 0.05, mx, ym);
    const glass = mesh(parent, planeGeo(w, y1 - y0), P[zone.id].clearGlass, wall.axis === 'x' ? c : fz, ym, wall.axis === 'x' ? fz : c, { shadow: false, receive: false, rot: [0, n > 0 ? Math.PI : 0, 0] });
    glass.castShadow = false;
    // window board inside
    const inner = wall.at - n * (wall.t / 2 + 0.03);
    if (wall.axis === 'x' && y0 > 0.5) box(parent, w + 0.1, 0.025, 0.08, shell.trim, c, y0 - 0.012, inner, { shadow: false });
    const garden = new THREE.Group(); garden.name = 'garden'; g.add(garden); dollHidden.push(garden); // outside, seen only from inside
    mesh(garden, planeGeo(w + 1.6, y1 - y0 + 1.2), P[zone.id].sky, c, ym + 0.1, wall.at + n * 0.7, { shadow: false, rot: [0, n > 0 ? Math.PI : 0, 0] });
    windows.push({ p: [o.from, y0, wall.at + n * 0.03], u: [w, 0, 0], v: [0, y1 - y0, 0], n: [0, 0, -n], c: SKY });
    if (zone.id === 'kitchen' && wall.id === 'back') for (const dx of [-0.25, 0, 0.25]) smallPlant(parent, P.kitchen, c + dx, y0 + 0.025, 0.03, 11 + dx * 10);
  }

  /** open: true = its leaf stands open, false = the closed entrance, null = a cased opening without a door. */
  function buildDoor(wall, o, parent, open) {
    const w = o.to - o.from, h = o.y1, c = (o.from + o.to) / 2, at = wall.at, t = wall.t, aw = 0.07, ad = 0.018;
    // architraves on both faces
    for (const s of [-1, 1]) {
      const fc = at + s * (t / 2 + ad / 2);
      const A = (bw, bh, x, y) => (wall.axis === 'x' ? box(parent, bw, bh, ad, shell.trim, x, y, fc) : box(parent, ad, bh, bw, shell.trim, fc, y, x));
      A(aw, h + aw, o.from - aw / 2, (h + aw) / 2); A(aw, h + aw, o.to + aw / 2, (h + aw) / 2); A(w + 2 * aw, aw, c, h + aw / 2);
    }
    // jambs lining the opening
    const J = (bw, bh, bd, x, y) => (wall.axis === 'x' ? box(parent, bw, bh, bd, shell.trim, x, y, at) : box(parent, bd, bh, bw, shell.trim, at, y, x));
    J(0.02, h, t, o.from + 0.01, h / 2); J(0.02, h, t, o.to - 0.01, h / 2); J(w, 0.02, t, c, h - 0.01);
    if (open === null) return rbox(parent, 0.02, 0.008, w, P.living.brushed, at + t / 2 - 0.01, 0, c, {}, 0.002); // the kitchen's floor runs through; a thin strip where the next one begins
    if (wall.axis === 'x') rbox(parent, w, 0.012, t + 0.01, P.living.brushed, c, 0, at, {}, 0.002); else rbox(parent, t + 0.01, 0.012, w, P.living.brushed, at, 0, c, {}, 0.002); // threshold between the two floors
    const lw = w - 0.03, lh = h - 0.02, lt = 0.042;
    if (open) { // swung 90° into the closet, against the front wall side
      const leaf = new THREE.Group();
      rbox(leaf, lw, lh, lt, shell.door, lw / 2, lh / 2, -lt / 2, {}, 0.003);
      mesh(leaf, cylGeo(0.009, 0.009, 0.13, 12), P.closet.chrome, lw - 0.07, 1.02, -lt - 0.03, { rot: [0, 0, Math.PI / 2] });
      leaf.position.set(at + t / 2, 0.005, o.to - 0.01); // hinge at the front jamb
      parent.add(leaf);
    } else { // the entrance stays closed: a walnut door with a long pull
      box(parent, lw, lh, lt, P.living.darkWood, c, lh / 2 + 0.01, at - t / 2 + lt / 2 + 0.02);
      box(parent, w + 0.02, h + 0.02, 0.02, shell.outside, c, h / 2, at + t / 2 - 0.011); box(parent, w + 0.02, h + 0.02, 0.02, P.living.darkWood, c, h / 2, at + t / 2 - 0.04); // closed behind the leaf: no daylight through the gaps
      box(parent, 0.025, 0.6, 0.03, P.living.chrome, o.to - 0.14, 1.05, at - t / 2 + 0.005);
    }
  }

  // ---- ceilings with downlights (seen only from inside) ----
  const over = new THREE.Group(); over.name = 'ceilings'; g.add(over); dollHidden.push(over);
  for (const z of plan.zones) {
    const w = z.x1 - z.x0, Pz = P[z.id];
    mesh(over, planeGeo(w, D), shell.ceiling, (z.x0 + z.x1) / 2, z.ceil, D / 2, { rot: [Math.PI / 2, 0, 0] });
    if (z.spec.grand) continue; // it has its own lights
    for (const fx of [0.2, 0.5, 0.8]) for (const lz of [1.5, 3.2, 4.9]) {
      const x = z.x0 + w * fx, F = -0.001;
      mesh(over, circleGeo(0.045, 24), Pz.spot, x, C + F, lz, { shadow: false, rot: [Math.PI / 2, 0, 0] }); mesh(over, torGeo(0.05, 0.005, 5, 24), Pz.spotRing, x, C - 0.002, lz, { shadow: false, rot: [Math.PI / 2, 0, 0] });
    }
  }

  const runGroups = new Map();
  /** The dropped front over tall and wall units is open behind: closed from above, so the model reads cleanly without its ceiling. */
  function capSoffit(run) {
    run.updateMatrixWorld(true); const inv = run.matrixWorld.clone().invert(), all = new THREE.Box3().makeEmpty(), b = new THREE.Box3();
    run.traverse((o) => { if (!o.isMesh) return; o.geometry.computeBoundingBox(); b.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld).applyMatrix4(inv); if (b.max.y > C - 0.03 && b.max.y - b.min.y > 0.05 && b.max.y - b.min.y < 1.2) all.union(b); });
    if (!all.isEmpty()) mesh(run, planeGeo(all.max.x - all.min.x, all.max.z), shell.outside, (all.min.x + all.max.x) / 2, C + 0.003, all.max.z / 2, { shadow: false, rot: [-Math.PI / 2, 0, 0] });
  }

  // ---- each room's furniture, in its own designer's coordinates ----
  for (const z of plan.zones) {
    const Pz = P[z.id], spec = z.spec, zg = new THREE.Group(); zg.position.x = z.ox; zg.name = 'room-' + z.id;
    g.add(zg); zg.updateMatrixWorld(true);
    for (const run of spec.runs) {
      const res = z.id === 'closet' ? buildWardrobeRun(run, Pz, z.design) : z.id === 'living' ? buildTvRun(run, Pz, z.design, spec.tv) : buildRun(run, Pz);
      res.group.position.set(...run.pos); res.group.rotation.y = run.rotY || 0;
      zg.add(res.group); runGroups.set(run, res.group); capSoffit(res.group);
    }
    if (z.id === 'closet') {
      if (spec.island) zg.add(buildWardrobeIsland(Pz, spec.island)); else if (spec.centre) zg.add(buildWardrobeCentre(Pz, spec.centre, H.ceil - 0.17)); // under the lit ceiling panel
      if (spec.mirror) zg.add(buildMirror(Pz, spec.mirror.z));
    }
    if (spec.pendants) {
      const { line, a, len } = spec.pendants, type = Pz.st.pendant;
      const at = (f) => (line === 'x' ? [a[0] + len * f, a[1]] : [a[0], a[1] + len * f]);
      if (type === 'linear') { const [px, pz] = at(0.5); linearPendant(zg, Pz, px, pz, len * 0.7, H.ceil, line === 'x' ? 0 : Math.PI / 2); }
      else for (let i = 0; i < 3; i++) { const [px, pz] = at((i + 0.5) / 3); pendant(zg, Pz, type, px, pz, H.ceil); }
    }
    if (spec.plant) floorPlant(zg, Pz, spec.plant[0], spec.plant[1]);
    if (spec.grand) furnishGrand(Pz, spec.grand, zg, over);
  }
  // ---- furnishing: the living room, a dining table in front of the kitchen, the closet's dressing corner ----
  const [kz, lz, cz] = plan.zones, zg = (id) => g.getObjectByName('room-' + id);
  { // living room around the sofa (zone coordinates)
    const s = lz.spec.sofa, L = zg('living'), Pl = P.living, wIn = lz.x1 - lz.ox;
    rug(L, Pl, { x: s.x, z: s.z - 1.05, w: 3.8, d: 3.0, kind: 'living' });
    sofa(L, Pl, { x: s.x, z: s.z, len: Math.min(2.5, s.len + 0.1) });
    coffeeTables(L, Pl, { x: s.x - 0.25, z: s.z - 1.4 });
    armchair(L, Pl, { x: Math.max(0.55, s.x - 1.85), z: s.z - 1.45, rotY: -Math.PI / 2 + 0.38 });
    armchair(L, Pl, { x: Math.min(wIn - 0.55, s.x + 1.85), z: s.z - 1.45, rotY: Math.PI / 2 - 0.38 });
    sideTableLamp(L, Pl, { x: s.x - s.len / 2 - 0.42, z: s.z + 0.1 });
    sideTableLamp(L, Pl, { x: s.x + s.len / 2 + 0.42, z: s.z + 0.1 });
    artwork(L, Pl, { x: wIn - 0.002, y: 1.62, z: s.z - 1.4, w: 1.5, h: 1.05, rotY: -Math.PI / 2, pic: 0, frame: 'oak' });
    ceilingPanel(over, Pl, { x: lz.ox + s.x, z: s.z - 1.35, w: 3.3, d: 2.4 });
  }
  { // dining for six in front of the kitchen, on its own rug, with art beside it (the grand kitchen has its own table)
    const K = zg('kitchen'), Pk = P.kitchen, dz = D - 1.75;
    if (!grand) { rug(K, Pk, { x: 2.75, z: dz, w: 3.1, d: 2.4, kind: 'dining' }); diningSet(K, Pk, { x: 2.75, z: dz }); }
    artwork(wallGroup.left, Pk, { x: 0.002, y: 1.62, z: Math.max(5.2, D - 1.75), w: 1.0, h: 1.0, rotY: Math.PI / 2, pic: 1, frame: 'black' });
  }
  { // closet: a dressing table with a lit mirror, art, a lit panel over the island
    const Cg = zg('closet'), Pc = P.closet, wIn = cz.x1 - cz.ox, isl = cz.spec.island, mid = cz.spec.centre;
    vanity(Cg, wallGroup.right, Pc, { x: wIn - 0.25, z: Math.min(D - 2.4, 4.6), wallAt: W });
    artwork(wallGroup.right, Pc, { x: W - 0.002, y: 1.62, z: 2.3, w: 0.8, h: 0.8, rotY: -Math.PI / 2, pic: 2, frame: 'brass' });
    ceilingPanel(over, Pc, isl ? { x: cz.ox + isl.x, z: isl.z, w: Math.max(2.2, isl.len + 1.0), d: 1.8 } : { x: cz.ox + mid.x, z: mid.z, w: Math.max(2.2, mid.len + 1.0), d: 1.8 });
  }
  { // entrance: console with a round mirror (where the living room has no window of its own) and a runner
    const ent = plan.walls.find((w) => w.id === 'front').openings.find((o) => o.kind === 'entrance');
    if (!grand) entranceConsole(g, wallGroup.front, P.living, { x: ent.from - 0.95, z: D - 0.2, wallAt: D, facing: -1 });
    rug(g, P.living, { x: (ent.from + ent.to) / 2, z: D - 0.95, w: 1.0, d: 1.5, kind: 'runner' });
  }
  // curtains on every window but the kitchen sink window
  for (const wall of plan.walls) for (const o of wall.openings) {
    if (o.kind !== 'window' || wall.axis !== 'x') continue;
    const zone = plan.zones.find((q) => (o.from + o.to) / 2 >= q.x0 && (o.from + o.to) / 2 <= q.x1);
    if (wall.id === 'back' && zone.id === 'kitchen') continue;
    // a drape gets the free wall beside the window, up to half a metre: fitted units on the back wall may leave less
    let lo = zone.x0, hi = zone.x1; if (wall.id === 'back') for (const run of zone.spec.runs) { const b = new THREE.Box3().setFromObject(runGroups.get(run)); if (b.min.z > 0.3) continue; if (b.max.x < (o.from + o.to) / 2) lo = Math.max(lo, b.max.x); else if (b.min.x > (o.from + o.to) / 2) hi = Math.min(hi, b.min.x); }
    for (const q of wall.openings) if (q !== o && q.kind === 'window') { if (q.from >= o.to) hi = Math.min(hi, (o.to + q.from) / 2); else lo = Math.max(lo, (q.to + o.from) / 2); } // two windows share the wall between them
    curtains(wallGroup[wall.id], P[zone.id], { from: o.from, to: o.to, at: wall.id === 'back' ? 0 : D, facing: wall.id === 'back' ? 1 : -1, lo: lo + 0.02, hi: hi - 0.02 });
  }

  // plants in the free front corners (kept away from doors and walkways: a pot by the closet door would block it)
  floorPlant(g, P.kitchen, 0.45, D - 0.45, 7);
  floorPlant(g, P.closet, plan.zones[2].x1 - 0.45, D - 0.45, 9);

  // ---- what the renderer has to know: which parts can be hidden, the closed rooms, the daylight ----
  g.updateMatrixWorld(true);
  const wallTag = (o) => { for (let p = o; p && p !== g; p = p.parent) { if (/^(wall|stub)-/.test(p.name)) return p.name; if (p.name === 'garden' || p.name === 'ceilings') return 'inside'; } return ''; };
  const mid = new THREE.Vector3(), spaceOf = (o) => { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); return plan.spaceAt(o.geometry.boundingBox.getCenter(mid).applyMatrix4(o.matrixWorld).x); };
  // the closed rooms: whatever lies between two inner walls
  const inner = plan.walls.filter((w) => !w.normal).sort((a, b) => a.at - b.at), eyes = grand ? [[grand.W / 2, 1.42, 3.7], [plan.zones[1].x0 + 2.6, 1.5, 3.9]] : [[5.7, 1.5, 3.9]]; eyes.push([(inner[inner.length - 1].at + W) / 2 + 0.2, 1.6, 4.1]);
  const spaces = eyes.map((eye, i) => { const a = inner[i - 1], b = inner[i], x0 = a ? a.at + a.t / 2 : 0, x1 = b ? b.at - b.t / 2 : W; return { lo: [x0, 0, 0], hi: [x1, grand && !i ? grand.C : C, D], eye, tone: grand && !i ? 0.8 : 1 }; }); // white cabinets and white stone: the eye closes a little, as in the designer
  if (grand) windows.push(grandLight(grand).windows.at(-1)); // the frosted window over its sink
  // (with a white marble table and a pale sofa in front of the windows the sheers have to hold back more of the sun)
  const room = { lo: [0, 0, 0], hi: [W, Math.max(...plan.zones.map((z) => z.ceil)), D], windows, sun: { dir: SUN, c: [5.6, 5.4, 4.9].map((v) => v * (grand ? 0.35 : 1)) }, spaces };
  return { group: g, outer, dollHidden, room, tagOf: wallTag, spaceOf };
}
