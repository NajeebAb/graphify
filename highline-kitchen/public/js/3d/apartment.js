// The apartment model: shell (walls with windows and doors, floors, ceilings with downlights, a model base) plus each
// room's own furniture from the single-room builders. World coordinates as in homeplan.js.
// Outer walls come twice: full height and a low stub. Seen from outside (the doll's-house view) a wall facing the
// camera shows only its stub, so every room stays in view; walking inside, every wall is full height.
import * as THREE from '/vendor/three.module.min.js';
import { box, mesh, planeGeo, circleGeo, torGeo, cylGeo } from './kit.js';
import { buildRun, H } from './builders.js';
import { buildWardrobeRun, buildWardrobeIsland, buildMirror } from './wardrobe.js';
import { buildTvRun } from './tvunit.js';
import { pendant, linearPendant, floorPlant, smallPlant } from './decor.js';
import { furnishMats, sofa, armchair, coffeeTables, sideTableLamp, diningSet, rug, curtains, artwork, ceilingPanel, entranceConsole, vanity } from './furnish.js';
import { HOME } from './homeplan.js';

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
  const { W, D } = plan.size, C = HOME.CEIL;
  const g = new THREE.Group();
  const own = [], S = (o) => { const m = new THREE.MeshStandardMaterial(o); own.push(m); return m; };
  const shell = {
    plaster: S({ color: '#efebe4', roughness: 0.95 }), // outside faces
    cap: S({ color: '#34302c', roughness: 0.8 }), // cut wall tops
    base: S({ color: '#d8d1c6', roughness: 0.92 }),
    trim: S({ color: '#f4f2ee', roughness: 0.55 }),
    door: S({ color: '#efece6', roughness: 0.5 }),
    // ceilings get no direct light (the key comes from above): a little glow stands in for the light bounced off the floor
    ceiling: S({ color: '#f6f4ef', roughness: 0.95, emissive: '#f4f0e9', emissiveIntensity: 0.45 }),
  };
  const dollHidden = [], outer = [];
  const P = { kitchen: pal.kitchen, living: pal.living, closet: pal.closet };

  // ---- model base and a soft contact shadow under it ----
  const pad = 0.45;
  box(g, W + 2 * (HOME.WALL + pad), 0.3, D + 2 * (HOME.WALL + pad), shell.base, W / 2, -0.154, D / 2, { shadow: false });
  const blob = mesh(g, planeGeo(W + 9, D + 7), pal.kitchen.aoBlob, W / 2, -0.31, D / 2 + 0.4, { shadow: false, receive: false, rot: [-Math.PI / 2, 0, 0] });
  blob.renderOrder = -1;

  // ---- floors: one per room, texture at true size (UVs in metres / S, square repeat) ----
  for (const z of plan.zones) {
    const w = z.x1 - z.x0, Sz = Math.max(w, D), geo = new THREE.PlaneGeometry(w, D), uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (w / Sz), uv.getY(i) * (D / Sz));
    own.push(geo);
    const fl = mesh(g, geo, P[z.id].floorMat(Sz), (z.x0 + z.x1) / 2, 0, D / 2, { shadow: false, rot: [-Math.PI / 2, 0, 0] });
    fl.receiveShadow = true;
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

  function buildWall(wall, top, parent, { caps = true, skirting = true } = {}) {
    const pieces = wallPieces(wall, top);
    if (wall.normal) {
      const [nx, nz] = wall.normal, n = wall.axis === 'x' ? nz : nx; // outward sign along the normal axis
      for (const [lo, hi, zid] of paintRanges(wall)) for (const p of clip(pieces, lo, hi)) placeBox(parent, wall, p, wall.t, wall.at, P[zid].wall);
      // outside skin in plaster (the back wall is never seen from outside)
      if (wall.id !== 'back') for (const p of pieces) placePlane(parent, wall, p, wall.at + n * (wall.t / 2 + 0.001), n, shell.plaster);
      if (skirting) for (const [lo, hi, zid] of paintRanges(wall)) for (const p of clip(pieces.filter((q) => q.y0 === 0), lo, hi)) {
        const inner = wall.at - n * (wall.t / 2 + 0.006);
        placeBox(parent, wall, { ...p, y1: SKIRT }, 0.012, inner, P[zid].skirting, { shadow: false });
      }
    } else { // partition: a living-room half and a closet half, each in its room's paint
      const half = wall.t / 2;
      for (const [s, zid] of [[-1, 'living'], [1, 'closet']]) {
        for (const p of pieces) placeBox(parent, wall, p, half, wall.at + s * half / 2, P[zid].wall);
        if (skirting) for (const p of pieces.filter((q) => q.y0 === 0)) placeBox(parent, wall, { ...p, y1: SKIRT }, 0.012, wall.at + s * (half + 0.006), P[zid].skirting, { shadow: false });
      }
    }
    // dark caps on the cut wall tops, wherever the wall reaches its full height
    if (caps) for (const p of pieces.filter((q) => q.y1 === top)) placeBox(parent, wall, { ...p, y0: top, y1: top + 0.025 }, wall.t + 0.004, wall.at, shell.cap, { shadow: false });
  }

  const wallGroup = {};
  for (const wall of plan.walls) {
    const full = new THREE.Group(); full.name = 'wall-' + wall.id; wallGroup[wall.id] = full;
    buildWall(wall, C, full);
    g.add(full);
    if (wall.normal) {
      const stub = new THREE.Group(); stub.name = 'stub-' + wall.id; stub.visible = false;
      buildWall(wall, STUB, stub);
      g.add(stub);
      // the outer skins of the left, right and front walls would shade the rooms from the key light
      if (wall.id !== 'back') full.traverse((o) => { if (o.isMesh) o.castShadow = false; });
      outer.push({ id: wall.id, axis: wall.axis, at: wall.at, normal: wall.normal, full, stub });
    }
    for (const o of wall.openings) {
      if (o.kind === 'window') buildWindow(wall, o, full);
      else if (o.kind === 'door') buildDoor(wall, o, full, true);
      else if (o.kind === 'entrance') buildDoor(wall, o, full, false);
    }
  }

  function buildWindow(wall, o, parent) {
    const n = wall.axis === 'x' ? wall.normal[1] : wall.normal[0], c = (o.from + o.to) / 2, w = o.to - o.from;
    const fz = wall.at + n * 0.02, y0 = o.y0, y1 = o.y1, ym = (y0 + y1) / 2, ft = 0.045, zone = plan.zones.find((z) => c >= z.x0 && c <= z.x1) || plan.zones[0];
    const B = (bw, bh, bd, x, y, mat = P[zone.id].frame) => (wall.axis === 'x' ? box(parent, bw, bh, bd, mat, x, y, fz) : box(parent, bd, bh, bw, mat, fz, y, x));
    B(w, ft, 0.06, c, y0 + ft / 2); B(w, ft, 0.06, c, y1 - ft / 2); B(ft, y1 - y0, 0.06, o.from + ft / 2, ym); B(ft, y1 - y0, 0.06, o.to - ft / 2, ym);
    const mullions = w > 1.2 ? [c - w / 6, c + w / 6] : [c];
    for (const mx of mullions) B(ft * 0.7, y1 - y0, 0.05, mx, ym);
    const glass = mesh(parent, planeGeo(w, y1 - y0), P[zone.id].clearGlass, wall.axis === 'x' ? c : fz, ym, wall.axis === 'x' ? fz : c, { shadow: false, receive: false, rot: [0, n > 0 ? Math.PI : 0, 0] });
    glass.castShadow = false;
    // window board inside
    const inner = wall.at - n * (wall.t / 2 + 0.03);
    if (wall.axis === 'x') box(parent, w + 0.1, 0.025, 0.08, shell.trim, c, y0 - 0.012, inner, { shadow: false });
    // sky behind the glass, only when walking (from above it would float outside the model)
    const sky = mesh(g, planeGeo(w + 1.6, y1 - y0 + 1.2), P[zone.id].sky, wall.axis === 'x' ? c : wall.at + n * 0.9, ym + 0.1, wall.axis === 'x' ? wall.at + n * 0.9 : c, { shadow: false, receive: false, rot: [0, n > 0 ? Math.PI : 0, 0] });
    sky.castShadow = false; dollHidden.push(sky);
    if (zone.id === 'kitchen' && wall.id === 'back') for (const dx of [-0.25, 0, 0.25]) smallPlant(parent, P.kitchen, c + dx, y0 + 0.025, 0.03, 11 + dx * 10);
  }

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
    const lw = w - 0.03, lh = h - 0.02, lt = 0.042;
    if (open) { // swung 90° into the closet, against the front wall side
      const leaf = new THREE.Group();
      box(leaf, lw, lh, lt, shell.door, lw / 2, lh / 2, -lt / 2);
      mesh(leaf, cylGeo(0.009, 0.009, 0.13, 12), P.closet.chrome, lw - 0.07, 1.02, -lt - 0.03, { rot: [0, 0, Math.PI / 2] });
      leaf.position.set(at + t / 2, 0.005, o.to - 0.01); // hinge at the front jamb
      parent.add(leaf);
    } else { // the entrance stays closed: a walnut door with a long pull
      box(parent, lw, lh, lt, P.living.darkWood, c, lh / 2 + 0.01, at - t / 2 + lt / 2 + 0.02);
      box(parent, 0.025, 0.6, 0.03, P.living.chrome, o.to - 0.14, 1.05, at - t / 2 + 0.005);
    }
  }

  // ---- ceilings with downlights (seen only from inside: a ceiling faces down, so from above it is not drawn) ----
  for (const z of plan.zones) {
    const w = z.x1 - z.x0, Pz = P[z.id];
    mesh(g, planeGeo(w, D), shell.ceiling, (z.x0 + z.x1) / 2, C, D / 2, { shadow: false, rot: [Math.PI / 2, 0, 0] }).castShadow = false;
    for (const fx of [0.2, 0.5, 0.8]) for (const lz of [1.5, 3.2, 4.9]) {
      const x = z.x0 + w * fx;
      mesh(g, circleGeo(0.045, 20), Pz.spot, x, C - 0.001, lz, { shadow: false, receive: false, rot: [Math.PI / 2, 0, 0] });
      dollHidden.push(mesh(g, torGeo(0.05, 0.005, 6, 24), Pz.spotRing, x, C - 0.002, lz, { shadow: false, rot: [Math.PI / 2, 0, 0] }));
      mesh(g, planeGeo(1.4, 1.4), Pz.pool, x, 0.004, lz, { shadow: false, receive: false, rot: [-Math.PI / 2, 0, 0] });
    }
  }

  // ---- each room's furniture, in its own designer's coordinates ----
  const strips = [], lamps = [];
  for (const z of plan.zones) {
    const Pz = P[z.id], spec = z.spec, zg = new THREE.Group(); zg.position.x = z.ox; zg.name = 'room-' + z.id;
    g.add(zg); zg.updateMatrixWorld(true);
    for (const run of spec.runs) {
      const res = z.id === 'closet' ? buildWardrobeRun(run, Pz, z.design) : z.id === 'living' ? buildTvRun(run, Pz, z.design, spec.tv) : buildRun(run, Pz);
      res.group.position.set(...run.pos); res.group.rotation.y = run.rotY || 0;
      zg.add(res.group); res.group.updateMatrixWorld(true);
      const sy = res.stripY ?? H.wallBottom - 0.014, sz = res.stripZ ?? 0.3;
      for (const [a, b] of res.strips) strips.push({ len: b - a, zone: z.id, pos: res.group.localToWorld(new THREE.Vector3((a + b) / 2, sy, sz)) });
    }
    if (z.id === 'closet') {
      if (spec.island) zg.add(buildWardrobeIsland(Pz, spec.island));
      if (spec.mirror) zg.add(buildMirror(Pz, spec.mirror.z));
    }
    if (spec.pendants) {
      const { line, a, len } = spec.pendants, type = Pz.st.pendant;
      const at = (f) => (line === 'x' ? [a[0] + len * f, a[1]] : [a[0], a[1] + len * f]);
      if (type === 'linear') { const [px, pz] = at(0.5); linearPendant(zg, Pz, px, pz, len * 0.7, H.ceil, line === 'x' ? 0 : Math.PI / 2); }
      else for (let i = 0; i < 3; i++) { const [px, pz] = at((i + 0.5) / 3); pendant(zg, Pz, type, px, pz, H.ceil); }
      for (let i = 0; i < 3; i++) {
        const f = type === 'linear' ? 0.5 + (i - 1) * 0.27 : (i + 0.5) / 3, [px, pz] = at(f);
        lamps.push({ zone: z.id, pos: [z.ox + px, H.ceil - (type === 'linear' ? 0.84 : 0.87), pz] });
      }
    }
    if (spec.plant) floorPlant(zg, Pz, spec.plant[0], spec.plant[1]);
  }
  // ---- furnishing: the living room, a dining table in front of the kitchen, the closet's dressing corner ----
  const [kz, lz, cz] = plan.zones, zg = (id) => g.getObjectByName('room-' + id), glow = [];
  for (const P_ of Object.values(P)) { const fm = furnishMats(P_); glow.push(fm); }
  { // living room around the sofa (zone coordinates)
    const s = lz.spec.sofa, L = zg('living'), Pl = P.living, wIn = lz.x1 - lz.ox;
    rug(L, Pl, { x: s.x, z: s.z - 1.05, w: 3.8, d: 3.0, kind: 'living', seed: 5 });
    sofa(L, Pl, { x: s.x, z: s.z, len: Math.min(2.5, s.len + 0.1) });
    coffeeTables(L, Pl, { x: s.x - 0.25, z: s.z - 1.4 });
    armchair(L, Pl, { x: Math.max(0.55, s.x - 1.85), z: s.z - 1.45, rotY: -Math.PI / 2 + 0.38 });
    armchair(L, Pl, { x: Math.min(wIn - 0.55, s.x + 1.85), z: s.z - 1.45, rotY: Math.PI / 2 - 0.38 });
    sideTableLamp(L, Pl, { x: s.x - s.len / 2 - 0.42, z: s.z + 0.1 });
    sideTableLamp(L, Pl, { x: s.x + s.len / 2 + 0.42, z: s.z + 0.1 });
    artwork(L, Pl, { x: wIn - 0.002, y: 1.62, z: s.z - 1.4, w: 1.5, h: 1.05, rotY: -Math.PI / 2, seed: 6, palette: ['#c48a5c', '#e7d9c4', '#7c8a74', '#3a3a38'], frame: 'oak', style: 'horizon' });
    dollHidden.push(ceilingPanel(L, Pl, { x: s.x, z: s.z - 1.35, w: 3.3, d: 2.4 }));
  }
  { // dining for six in front of the kitchen, on its own rug, with art beside it
    const K = zg('kitchen'), Pk = P.kitchen, dz = D - 1.75;
    rug(K, Pk, { x: 2.75, z: dz, w: 3.1, d: 2.4, kind: 'dining', seed: 7 });
    diningSet(K, Pk, { x: 2.75, z: dz });
    artwork(wallGroup.left, Pk, { x: 0.002, y: 1.62, z: Math.max(5.2, D - 1.75), w: 0.85, h: 1.15, rotY: Math.PI / 2, seed: 4, palette: ['#b5653f', '#d9c3a5', '#5d6b5c', '#c79a6a'], frame: 'black', style: 'arches' });
  }
  { // closet: a dressing table with a lit mirror, art, a lit panel over the island
    const Cg = zg('closet'), Pc = P.closet, wIn = cz.x1 - cz.ox, isl = cz.spec.island;
    vanity(Cg, wallGroup.right, Pc, { x: wIn - 0.25, z: Math.min(D - 2.4, 4.6), wallAt: W });
    artwork(wallGroup.right, Pc, { x: W - 0.002, y: 1.62, z: 2.3, w: 0.9, h: 1.2, rotY: -Math.PI / 2, seed: 9, palette: ['#c9a27a', '#e9dccb', '#8e8d8a', '#2f2f2f'], frame: 'brass', style: 'line' });
    dollHidden.push(ceilingPanel(Cg, Pc, isl ? { x: isl.x, z: isl.z, w: Math.max(2.2, isl.len + 1.0), d: 1.8 } : { x: wIn / 2, z: D / 2, w: 2.6, d: 2.0 }));
  }
  { // entrance: console with a round mirror and a runner
    const ent = plan.walls.find((w) => w.id === 'front').openings.find((o) => o.kind === 'entrance');
    entranceConsole(g, wallGroup.front, P.living, { x: ent.from - 0.95, z: D - 0.2, wallAt: D, facing: -1 });
    rug(g, P.living, { x: (ent.from + ent.to) / 2, z: D - 0.95, w: 1.0, d: 1.5, kind: 'runner', seed: 3 });
  }
  // curtains on every window but the kitchen sink window
  for (const wall of plan.walls) for (const o of wall.openings) {
    if (o.kind !== 'window' || wall.axis !== 'x') continue;
    const zone = plan.zones.find((q) => (o.from + o.to) / 2 >= q.x0 && (o.from + o.to) / 2 <= q.x1);
    if (wall.id === 'back' && zone.id === 'kitchen') continue;
    curtains(wallGroup[wall.id], P[zone.id], wall.id === 'back' ? { from: o.from, to: o.to, at: 0, facing: 1 } : { from: o.from, to: o.to, at: D, facing: -1 });
  }

  // ---- soft contact shadows: where walls meet floor and ceiling, and under the furniture (drawn, not computed: free on any device) ----
  const inRoom = (axis, at, lo, hi, side, zid, parent) => { // side: +1 when the room lies toward the positive axis
    const len = hi - lo, mid = (lo + hi) / 2, fw = 0.55, fh = 0.5, m = P[zid].aoFade, o = { shadow: false, receive: false };
    const spin = axis === 'x' ? (side > 0 ? 0 : Math.PI) : (side > 0 ? Math.PI / 2 : -Math.PI / 2), off = at + side * fw / 2;
    mesh(g, planeGeo(len, fw), m, axis === 'x' ? mid : off, 0.0025, axis === 'x' ? off : mid, { ...o, rot: [-Math.PI / 2, 0, spin] });
    mesh(parent, planeGeo(len, fh), m, axis === 'x' ? mid : at + side * 0.004, C - fh / 2, axis === 'x' ? at + side * 0.004 : mid, { ...o, rot: [0, axis === 'x' ? (side > 0 ? 0 : Math.PI) : side * Math.PI / 2, 0] });
  };
  for (const wall of plan.walls) for (const p of wallPieces(wall).filter((q) => q.y0 === 0 && q.y1 === C)) {
    const parent = wallGroup[wall.id];
    if (wall.normal) {
      const side = -(wall.axis === 'x' ? wall.normal[1] : wall.normal[0]);
      for (const [lo, hi, zid] of paintRanges(wall)) for (const q of clip([p], Math.max(0, lo), Math.min(wall.axis === 'x' ? W : D, hi))) inRoom(wall.axis, wall.at + side * wall.t / 2, q.a0, q.a1, side, zid, parent);
    } else { inRoom('z', wall.at - wall.t / 2, p.a0, p.a1, -1, 'living', parent); inRoom('z', wall.at + wall.t / 2, p.a0, p.a1, 1, 'closet', parent); }
  }
  const contact = (parent, Pz, x, z, w, d, y = 0.0135) => mesh(parent, planeGeo(w, d), Pz.aoBlob, x, y, z, { shadow: false, receive: false, rot: [-Math.PI / 2, 0, 0] });
  { const s = lz.spec.sofa, L = zg('living'), Pl = P.living, wIn = lz.x1 - lz.ox;
    contact(L, Pl, s.x, s.z, s.len + 0.9, 1.7); contact(L, Pl, s.x - 0.25, s.z - 1.4, 0.95, 0.95);
    for (const cx of [Math.max(0.55, s.x - 1.85), Math.min(wIn - 0.55, s.x + 1.85)]) contact(L, Pl, cx, s.z - 1.45, 1.15, 1.15);
    contact(zg('kitchen'), P.kitchen, 2.75, D - 1.75, 2.9, 2.2);
  }

  // plants in the free front corners (kept away from doors and walkways: a pot by the closet door would block it)
  floorPlant(g, P.kitchen, 0.45, D - 0.45, 7);
  floorPlant(g, P.closet, plan.zones[2].x1 - 0.45, D - 0.45, 9);

  return {
    group: g, outer, dollHidden, strips, lamps, ceiling: shell.ceiling, glow,
    dispose: () => own.forEach((m) => m.dispose()),
  };
}
