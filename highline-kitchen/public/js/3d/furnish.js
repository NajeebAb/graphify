// Furniture and decor for a lived-in home: sofa and armchairs, coffee and side tables, a dining set, rugs, curtains,
// framed art, lit ceiling panels, an entrance console and a dressing table.
// Every piece is built at the origin facing -z (toward the back wall) and placed with { x, z, rotY }.
import * as THREE from '/vendor/three.module.min.js';
import { box, rbox, mesh, planeGeo, cylGeo, torGeo, circleGeo, RUG_Y } from './kit.js';
import { model } from './models.js';
import { turned, book } from './decor.js';
import { H } from './builders.js';

const place = (parent, g, { x = 0, z = 0, rotY = 0, y = 0 } = {}) => { g.position.set(x, y, z); g.rotation.y = rotY; parent.add(g); return g; };

// ---------------- soft shapes ----------------
const shapes = new Map(), once = (k, f) => { if (!shapes.has(k)) shapes.set(k, f()); return shapes.get(k); };
/** Normals averaged wherever corners meet, so a closed shape shows no seams. */
function smoothNormals(g) {
  g.computeVertexNormals(); const p = g.attributes.position, n = g.attributes.normal, sum = new Map(), key = (i) => `${Math.round(p.getX(i) * 1e4)},${Math.round(p.getY(i) * 1e4)},${Math.round(p.getZ(i) * 1e4)}`;
  for (let i = 0; i < p.count; i++) { const k = key(i), s = sum.get(k) || sum.set(k, [0, 0, 0]).get(k); s[0] += n.getX(i); s[1] += n.getY(i); s[2] += n.getZ(i); }
  for (let i = 0; i < p.count; i++) { const [x, y, z] = sum.get(key(i)), l = Math.hypot(x, y, z) || 1; n.setXYZ(i, x / l, y / l, z / l); }
  return g;
}
/** A stuffed cushion: round all over, fullest in the middle; pinch > 0 draws its corners in like a scatter pillow. d is its thickness. */
const cushionGeo = (w, h, d, { e = 5, pinch = 0, n = 12 } = {}) => once(`c${[w, h, d, e, pinch]}`, () => {
  const g = new THREE.BoxGeometry(2, 2, 2, n, n, Math.max(4, n >> 1)), p = g.attributes.position, S = (t) => Math.sin(t * Math.PI / 2);
  for (let i = 0; i < p.count; i++) {
    let x = S(p.getX(i)), y = S(p.getY(i)), z = S(p.getZ(i)); const k = (Math.abs(x) ** e + Math.abs(y) ** e + Math.abs(z) ** e) ** (1 / e); x /= k; y /= k; z /= k;
    const edge = Math.max(Math.abs(x), Math.abs(y)), corner = Math.abs(x * y), thin = pinch ? 1 - pinch * (0.55 * edge ** 3 + 0.45 * corner ** 2) : 1 - 0.12 * edge ** 4, pull = pinch ? 1 - 0.07 * (1 - corner) * edge ** 2 : 1;
    p.setXYZ(i, x * pull * w / 2 * (1 + 0.012 * Math.sin(y * 7 + w * 9)), y * pull * h / 2, z * thin * d / 2);
  }
  g.type = 'BufferGeometry'; return smoothNormals(g); // no longer a box
});
const cushion = (g, w, h, d, m, x, y, z, rot, o) => mesh(g, cushionGeo(w, h, d, o), m, x, y, z, { rot });

/** A hanging cloth: gathered at the top, folds opening and drifting a little on the way down. */
const drapeGeo = (w, h, folds, amp, seed) => once(`d${[w, h, folds, amp, seed]}`, () => {
  const nx = Math.round(folds * 12), g = new THREE.PlaneGeometry(1, 1, nx, 10), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) + 0.5, t = 0.5 - p.getY(i), a = (u + 0.035 * Math.sin(u * 5.1 + seed) + 0.012 * Math.sin(u * 13 + seed * 2)) * folds * Math.PI * 2 + 0.5 * t * Math.sin(u * 6 + seed), k = amp * (0.62 + 0.38 * t) * (0.8 + 0.2 * Math.sin(u * 17 + seed));
    p.setXYZ(i, (u - 0.5) * w * (0.96 + 0.05 * t) - Math.sin(a * 2) * k * 0.28, (0.5 - t) * h, Math.sin(a) * k);
  }
  g.computeVertexNormals(); g.type = 'BufferGeometry'; return g; // no longer a flat sheet: lit and drawn fold by fold
});

/** Tall vase with leafy branches. */
function bouquet(g, P, M, x, y, z, { s = 1, dark = true, turn = 0 } = {}) {
  const v = mesh(g, turned('vase-tall', [[0, 0], [0.045, 0], [0.056, 0.01], [0.074, 0.075], [0.062, 0.165], [0.036, 0.225], [0.034, 0.25], [0.04, 0.268], [0.035, 0.269], [0.029, 0.25], [0.031, 0.225]], 56), dark ? M.ceramicDark : M.ceramic, x, y, z); v.scale.setScalar(s);
  model(g, 'stems', { 't-stems': P.mat('t-stems') }, { x, y: y + 0.155 * s, z, rotY: turn, scale: s });
}
const stack = (g, P, M, x, y, z, list) => list.reduce((yy, [w, h, d, m, turn]) => { book(g, P, M.books[m], w, h, d, x, yy, z, turn); return yy + h; }, y);
function candle(g, M, x, y, z, h = 0.22) {
  mesh(g, turned('stick', [[0, 0], [0.042, 0], [0.043, 0.004], [0.036, 0.009], [0.009, 0.018], [0.0075, 0.05], [0.011, 0.075], [0.02, 0.084], [0.02, 0.1], [0, 0.1]], 40, 3), M.brass, x, y, z);
  mesh(g, cylGeo(0.0105, 0.0112, h, 20), M.paper, x, y + 0.1 + h / 2, z); mesh(g, cylGeo(0.0011, 0.0011, 0.012, 6), M.black, x, y + 0.106 + h, z);
}
/** A round top with a softly eased edge. */
const disc = (g, r, t, m, x, y, z) => mesh(g, turned(`disc${r}|${t}`, [[0, 0], [r - 0.012, 0], [r - 0.003, t * 0.2], [r, t * 0.5], [r - 0.002, t * 0.82], [r - 0.008, t], [0, t]], 80, 0), m, x, y, z);

// ---------------- seating ----------------
/** Three-seat sofa with loose cushions and scatter pillows. */
export function sofa(parent, P, { x, z, len = 2.3, rotY = 0, d = 0.98 } = {}) {
  const M = P.fm, g = new THREE.Group(), k = len / 2.6;
  if (!model(g, 'sofa', { fabric: M.sofa, leg: M.black, pillow0: M.pillows[0], pillow1: M.pillows[1], pillow2: M.pillows[2], pillow3: M.pillows[3] }, { scale: [k, Math.min(1, 0.5 + k * 0.5), d / 1.02] })) { // simple stand-in, only if the model could not be loaded
    rbox(g, len, 0.24, d, M.sofa, 0, 0.23, 0, {}, 0.06); for (const s of [-1, 1]) rbox(g, 0.22, 0.42, d, M.sofa, s * (len / 2 - 0.11), 0.33, 0, {}, 0.09);
    rbox(g, len - 0.04, 0.5, 0.22, M.sofa, 0, 0.5, d / 2 - 0.11, {}, 0.08); for (const s of [-1, 1]) cushion(g, (len - 0.5) / 2, d - 0.3, 0.17, M.sofa, s * (len - 0.5) / 4, 0.42, -0.08, [Math.PI / 2, 0, 0]);
  }
  return place(parent, g, { x, z, rotY });
}

/** Lounge armchair: oak frame, bouclé seat and back. */
export function armchair(parent, P, { x, z, rotY = 0 } = {}) {
  const M = P.fm, g = new THREE.Group();
  for (const s of [-1, 1]) {
    const f = mesh(g, cylGeo(0.02, 0.014, 0.58, 16), M.oak, s * 0.345, 0.285, -0.3); f.rotation.x = 0.09; const b = mesh(g, cylGeo(0.021, 0.014, 0.62, 16), M.oak, s * 0.345, 0.3, 0.29); b.rotation.x = -0.14;
    rbox(g, 0.062, 0.026, 0.72, M.oak, s * 0.345, 0.585, 0, {}, 0.011); rbox(g, 0.026, 0.05, 0.6, M.oak, s * 0.335, 0.29, 0, {}, 0.01);
  }
  rbox(g, 0.66, 0.05, 0.03, M.oak, 0, 0.29, -0.28, {}, 0.01); rbox(g, 0.66, 0.05, 0.03, M.oak, 0, 0.29, 0.28, {}, 0.01);
  cushion(g, 0.62, 0.66, 0.17, M.boucle, 0, 0.385, -0.02, [Math.PI / 2, 0, 0]);
  cushion(g, 0.62, 0.54, 0.17, M.boucle, 0, 0.68, 0.27, [-0.24, 0, 0]);
  cushion(g, 0.42, 0.42, 0.16, M.pillows[3], 0.05, 0.62, 0.115, [-0.33, 0.16, 0.06], { pinch: 0.75, e: 7 });
  return place(parent, g, { x, z, rotY });
}

// ---------------- tables ----------------
/** Two nesting round tables: marble on a black pedestal, walnut on a brass ring; books and a vase on top. */
export function coffeeTables(parent, P, { x, z, rotY = 0 } = {}) {
  const M = P.fm, g = new THREE.Group();
  disc(g, 0.48, 0.03, M.marble, 0, 0.37, 0);
  mesh(g, turned('pedestal', [[0, 0], [0.235, 0], [0.24, 0.006], [0.232, 0.016], [0.15, 0.05], [0.118, 0.13], [0.115, 0.25], [0.142, 0.34], [0.2, 0.37], [0, 0.37]], 64, 4), M.black, 0, 0, 0);
  disc(g, 0.32, 0.026, M.walnut, 0.62, 0.3, 0.22);
  mesh(g, torGeo(0.27, 0.008, 12, 64), M.brass, 0.62, 0.009, 0.22, { rot: [Math.PI / 2, 0, 0] });
  for (const a of [0.3, 2.4, 4.5]) mesh(g, cylGeo(0.008, 0.008, 0.292, 14), M.brass, 0.62 + Math.cos(a) * 0.27, 0.155, 0.22 + Math.sin(a) * 0.27);
  stack(g, P, M, -0.14, 0.4, 0.1, [[0.25, 0.034, 0.18, 0, 0.1], [0.23, 0.028, 0.17, 3, -0.12], [0.2, 0.024, 0.15, 1, 0.2]]);
  bouquet(g, P, M, 0.17, 0.4, -0.13, { s: 0.85, turn: 1.3 });
  mesh(g, turned('tray', [[0, 0], [0.13, 0], [0.138, 0.004], [0.142, 0.018], [0.139, 0.0185], [0.134, 0.007], [0, 0.005]], 64, 0), M.brass, 0.62, 0.326, 0.22); // tray with a jar candle and a cup
  mesh(g, turned('votive', [[0, 0], [0.036, 0], [0.039, 0.004], [0.039, 0.078], [0.036, 0.079], [0.0355, 0.062], [0, 0.061]], 40, 0), M.ceramic, 0.585, 0.332, 0.205);
  mesh(g, turned('cup', [[0, 0], [0.022, 0], [0.03, 0.012], [0.037, 0.045], [0.036, 0.055], [0.033, 0.046], [0.026, 0.014], [0, 0.01]], 40), M.ceramicDark, 0.68, 0.331, 0.255);
  return place(parent, g, { x, z, rotY });
}

/** Side table with a ceramic lamp under a linen shade. */
export function sideTableLamp(parent, P, { x, z, rotY = 0 } = {}) {
  const M = P.fm, g = new THREE.Group();
  disc(g, 0.23, 0.024, M.marble, 0, 0.53, 0);
  mesh(g, cylGeo(0.014, 0.014, 0.52, 24), M.brass, 0, 0.272, 0); disc(g, 0.15, 0.014, M.brass, 0, 0, 0);
  mesh(g, turned('lamp-base', [[0, 0], [0.066, 0], [0.076, 0.012], [0.106, 0.09], [0.088, 0.185], [0.034, 0.245], [0.014, 0.262], [0.012, 0.32], [0, 0.32]], 56), M.ceramic, 0.02, 0.554, 0.02);
  mesh(g, cylGeo(0.135, 0.175, 0.21, 56, true), M.shade, 0.02, 0.985, 0.02, { shadow: false });
  return place(parent, g, { x, z, rotY });
}

// ---------------- dining ----------------
/** Dining table for six in front of the kitchen: oak top on black sled legs, padded chairs, runner and centrepiece, a linear pendant. */
export function diningSet(parent, P, { x, z, len = 2.0, d = 0.95, rotY = 0, pendantY = H.ceil } = {}) {
  const M = P.fm, g = new THREE.Group();
  rbox(g, len, 0.038, d, M.table, 0, 0.741, 0, {}, 0.007); rbox(g, len - 0.24, 0.05, 0.022, M.table, 0, 0.697, -d / 2 + 0.12, {}, 0.003); rbox(g, len - 0.24, 0.05, 0.022, M.table, 0, 0.697, d / 2 - 0.12, {}, 0.003);
  for (const s of [-1, 1]) { // sled legs
    const lx = s * (len / 2 - 0.22);
    for (const e of [-1, 1]) box(g, 0.055, 0.7, 0.055, M.black, lx, 0.372, e * (d / 2 - 0.12)); box(g, 0.055, 0.022, d - 0.185, M.black, lx, 0.711, 0); box(g, 0.055, 0.022, d - 0.185, M.black, lx, 0.011, 0);
  }
  const per = 3, step = (len - 0.36) / per;
  for (let i = 0; i < per; i++) for (const s of [-1, 1]) {
    const cx = -len / 2 + 0.18 + step * (i + 0.5), turn = 0.07 * Math.sin(i * 5.1 + s * 2), c = { x: cx, z: s * (d / 2 + 0.17 + 0.03 * Math.sin(i * 3 + s)), rotY: (s < 0 ? Math.PI : 0) + turn };
    if (!model(g, 'chair', { fabric: M.linen, leg: M.black }, c)) { const q = new THREE.Group(); rbox(q, 0.47, 0.08, 0.46, M.linen, 0, 0.45, 0, {}, 0.03); rbox(q, 0.45, 0.4, 0.06, M.linen, 0, 0.74, 0.21, {}, 0.028); for (const a of [-1, 1]) for (const b of [-1, 1]) mesh(q, cylGeo(0.012, 0.012, 0.42, 10), M.black, a * 0.19, 0.21, b * 0.18); place(g, q, c); }
  }
  const top = 0.76;
  for (let i = 0; i < per; i++) for (const s of [-1, 1]) { // places laid: plate, bowl and glass
    const cx = -len / 2 + 0.18 + step * (i + 0.5), pz = s * (d / 2 - 0.2);
    mesh(g, turned('dplate', [[0, 0], [0.085, 0], [0.092, 0.004], [0.136, 0.014], [0.137, 0.0165], [0.09, 0.0085], [0, 0.007]], 40, 0), M.ceramic, cx, top, pz);
    mesh(g, turned('dbowl', [[0, 0], [0.035, 0], [0.04, 0.005], [0.07, 0.026], [0.08, 0.05], [0.0775, 0.051], [0.066, 0.029], [0.034, 0.009], [0, 0.008]], 36, 2), i === 1 ? M.ceramicDark : M.ceramic, cx, top + 0.0075, pz);
    mesh(g, turned('tumbler', [[0, 0.002], [0.028, 0.002], [0.031, 0.006], [0.036, 0.095], [0.0345, 0.095], [0.029, 0.011], [0, 0.011]], 28, 0), M.glass, cx + s * -0.15, top, pz - s * 0.13);
  }
  rbox(g, len * 0.86, 0.0022, 0.3, M.runner, 0, top + 0.0011, 0, {}, 0.001);
  model(g, 'fruit', { bowl: M.ceramicDark, 't-apple': P.mat('t-apple'), 't-lemon': P.mat('t-lemon') }, { x: -0.38, y: top + 0.0022, z: 0, rotY: 1.1, scale: 0.92 });
  bouquet(g, P, M, 0.08, top + 0.0022, 0, { s: 1, dark: false, turn: 2.2 });
  candle(g, M, 0.42, top + 0.0022, 0.035, 0.24); candle(g, M, 0.53, top + 0.0022, -0.03, 0.17);
  // linear pendant: a slim black bar with a warm light line underneath
  const py = pendantY - 1.02;
  rbox(g, 1.36, 0.032, 0.045, M.black, 0, py, 0, {}, 0.004); box(g, 1.3, 0.004, 0.028, M.led, 0, py - 0.0175, 0, { shadow: false });
  for (const s of [-1, 1]) { mesh(g, cylGeo(0.0018, 0.0018, pendantY - py, 8), M.black, s * 0.58, (pendantY + py) / 2, 0, { shadow: false }); mesh(g, cylGeo(0.035, 0.035, 0.018, 32), M.black, s * 0.58, pendantY - 0.009, 0, { shadow: false }); }
  return place(parent, g, { x, z, rotY });
}

// ---------------- textiles ----------------
const RUGS = { living: 0, dining: 1, runner: 2 };
/** An area rug with a 1 cm pile. */
export function rug(parent, P, { x, z, w, d, rotY = 0, kind = 'living' } = {}) {
  const r = rbox(parent, w, 0.01, d, P.fm.rugs[RUGS[kind]], x, RUG_Y + 0.005, z, { shadow: false }, 0.004);
  r.rotation.y = rotY; return r;
}
/**
 * Curtains for a window in a wall along x: a ceiling track, a sheer across the glass and two linen drapes at the sides.
 * at: the wall's inside face (z); facing: +1 when the room is toward +z.
 */
export function curtains(parent, P, { from, to, at, facing = 1, ceil = H.ceil, lo = from - 0.45, hi = to + 0.45 } = {}) {
  const M = P.fm, g = new THREE.Group(), z = at + facing * 0.115, h = ceil - 0.075, turn = facing > 0 ? 0 : Math.PI, a = Math.max(lo, from - 0.45), b = Math.min(hi, to + 0.45), y = h / 2 + 0.008;
  rbox(g, b - a, 0.022, 0.05, M.black, (a + b) / 2, ceil - 0.05, z, { shadow: false }, 0.003);
  const sa = Math.max(a, from - 0.15), sb = Math.min(b, to + 0.15), sw = +(sb - sa - 0.04).toFixed(2);
  mesh(g, drapeGeo(sw, h - 0.012, Math.round(sw * 7), 0.017, 2), M.sheer, (sa + sb) / 2, y, z - facing * 0.045, { shadow: false, receive: false }).rotation.y = turn;
  for (const [e, s] of [[a, 1], [b, -1]]) { const w = Math.min(0.5, 0.05 + Math.abs(e - (s > 0 ? from : to)) + 0.06); if (w > 0.16) mesh(g, drapeGeo(+w.toFixed(2), h - 0.012, Math.max(2, Math.round(w * 10)), 0.042, 3 - s), M.drape, e + s * w / 2, y, z + facing * 0.02).rotation.y = turn; }
  parent.add(g); return g;
}

// ---------------- walls and ceilings ----------------
/** Framed print: frame, white mat and the picture. rotY 0 faces +z. pic: 0 landscape, 1 rings, 2 blocks. */
export function artwork(parent, P, { x, y = 1.6, z, w = 0.9, h = 1.2, rotY = 0, pic = 0, frame = 'black' } = {}) {
  const M = P.fm, g = new THREE.Group(), fm = frame === 'brass' ? M.brass : frame === 'oak' ? M.oak : M.black, t = 0.018, mat = 0.075;
  box(g, w, h, 0.012, M.paper, 0, 0, 0.012); for (const s of [-1, 1]) { rbox(g, t, h + t * 2, 0.034, fm, s * (w + t) / 2, 0, 0.017, {}, 0.002); rbox(g, w, t, 0.034, fm, 0, s * (h + t) / 2, 0.017, {}, 0.002); }
  mesh(g, planeGeo(w - mat * 2, h - mat * 2), M.arts[pic], 0, 0, 0.0186, { shadow: false });
  return place(parent, g, { x, z, rotY, y });
}

/** A dropped gypsum panel under the ceiling with a hidden LED line around it (washes the ceiling in the evening). */
export function ceilingPanel(parent, P, { x, z, w, d, ceil = H.ceil } = {}) {
  const M = P.fm, g = new THREE.Group(), t = 0.07, y = ceil - 0.1;
  box(g, w, t, d, M.gypsum, x, y - t / 2, z);
  for (const [bw, bd, bx, bz] of [[w - 0.2, 0.012, x, z - d / 2 + 0.09], [w - 0.2, 0.012, x, z + d / 2 - 0.09], [0.012, d - 0.2, x - w / 2 + 0.09, z], [0.012, d - 0.2, x + w / 2 - 0.09, z]]) box(g, bw, 0.008, bd, M.cove, bx, y + 0.006, bz, { shadow: false });
  box(g, w - 0.5, 0.099, d - 0.5, M.gypsum, x, y + 0.0505, z, { shadow: false });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { mesh(g, circleGeo(0.04, 24), P.spot, x + sx * w * 0.32, y - t - 0.001, z + sz * d * 0.32, { shadow: false, rot: [Math.PI / 2, 0, 0] }); mesh(g, torGeo(0.045, 0.004, 5, 24), P.spotRing, x + sx * w * 0.32, y - t - 0.001, z + sz * d * 0.32, { shadow: false, rot: [Math.PI / 2, 0, 0] }); }
  parent.add(g); return g;
}

// ---------------- entrance and dressing ----------------
/** Console table with decor; its round mirror goes on the wall (wallParent), so it hides with a cut-away wall. */
export function entranceConsole(parent, wallParent, P, { x, z, wallAt, facing = -1 } = {}) {
  const M = P.fm, g = new THREE.Group();
  rbox(g, 1.15, 0.032, 0.36, M.walnut, 0, 0.8, 0, {}, 0.004);
  for (const s of [-1, 1]) { for (const e of [-1, 1]) box(g, 0.022, 0.784, 0.022, M.black, s * 0.54, 0.392, e * 0.15); box(g, 0.022, 0.022, 0.278, M.black, s * 0.54, 0.011, 0); box(g, 0.022, 0.022, 0.278, M.black, s * 0.54, 0.773, 0); }
  rbox(g, 1.056, 0.02, 0.3, M.walnut, 0, 0.2, 0, {}, 0.003);
  bouquet(g, P, M, -0.33, 0.816, 0, { s: 1, dark: false, turn: 0.4 });
  stack(g, P, M, 0.27, 0.816, 0, [[0.26, 0.036, 0.2, 2, 0.06], [0.24, 0.03, 0.18, 0, -0.05]]);
  mesh(g, turned('dish', [[0, 0], [0.04, 0], [0.05, 0.006], [0.092, 0.03], [0.09, 0.032], [0.045, 0.012], [0, 0.009]], 56), M.brass, 0.27, 0.882, 0);
  mesh(g, turned('basketlow', [[0, 0], [0.13, 0], [0.15, 0.02], [0.17, 0.12], [0.16, 0.2], [0.153, 0.2], [0.16, 0.12], [0.14, 0.02], [0, 0.012]], 56), M.oak, -0.25, 0.21, 0);
  place(parent, g, { x, z, rotY: facing > 0 ? Math.PI : 0 }); // its front faces the room
  const mz = wallAt + facing * 0.02, turn = facing > 0 ? 0 : Math.PI;
  mesh(wallParent, torGeo(0.42, 0.012, 16, 96), M.brass, x, 1.62, mz, { rot: [0, turn, 0] });
  mesh(wallParent, circleGeo(0.415, 96), M.mirror, x, 1.62, mz + facing * 0.004, { shadow: false, rot: [0, turn, 0] });
}

/** Dressing table against a wall along z (facing -x), with a lit mirror on that wall and a bouclé stool. */
export function vanity(parent, wallParent, P, { x, z, wallAt } = {}) {
  const M = P.fm, g = new THREE.Group();
  rbox(g, 1.1, 0.024, 0.46, M.marble, 0, 0.768, 0, {}, 0.003); box(g, 1.08, 0.15, 0.43, M.lacquer, 0, 0.681, 0.005);
  for (const s of [-1, 1]) rbox(g, 0.535, 0.142, 0.018, M.lacquer, s * 0.27, 0.681, -0.219, {}, 0.002), rbox(g, 0.16, 0.012, 0.014, M.brass, s * 0.27, 0.69, -0.236, {}, 0.003);
  for (const s of [-1, 1]) for (const e of [-1, 1]) mesh(g, cylGeo(0.013, 0.009, 0.606, 20), M.brass, s * 0.51, 0.303, e * 0.185);
  // perfume, brushes and a jewellery box
  [[-0.42, 0.036, 0.075], [-0.33, 0.028, 0.1], [-0.25, 0.033, 0.06]].forEach(([px, w, h], i) => { rbox(g, w * 1.5, h, w, i === 1 ? M.ceramicDark : M.ceramic, px, 0.78 + h / 2, -0.02 + i * 0.03, {}, 0.004); mesh(g, cylGeo(0.009, 0.009, 0.024, 20), M.brass, px, 0.792 + h, -0.02 + i * 0.03); });
  rbox(g, 0.22, 0.075, 0.15, M.walnut, 0.34, 0.8175, 0.02, {}, 0.004); box(g, 0.221, 0.0015, 0.151, M.black, 0.34, 0.838, 0.02);
  bouquet(g, P, M, 0.13, 0.78, 0.07, { s: 0.7, dark: false, turn: 4 });
  const stool = new THREE.Group();
  mesh(stool, turned('vstool', [[0, 0.03], [0.185, 0.03], [0.202, 0.045], [0.212, 0.1], [0.214, 0.34], [0.206, 0.352], [0.216, 0.366], [0.215, 0.41], [0.195, 0.438], [0.13, 0.45], [0, 0.453]], 72, 3), M.boucle, 0, 0, 0); disc(stool, 0.17, 0.03, M.brass, 0, 0, 0);
  stool.position.set(0, 0, -0.56); g.add(stool);
  place(parent, g, { x, z, rotY: Math.PI / 2 }); // its front (-z) turned to face -x, into the room
  // mirror with a soft LED halo on the wall above
  const mx = wallAt - 0.03;
  for (const s of [-1, 1]) box(wallParent, 0.008, 1.0, 0.012, M.halo, mx + 0.012, 1.45, z + s * 0.36, { shadow: false }), box(wallParent, 0.008, 0.012, 0.7, M.halo, mx + 0.012, 1.45 + s * 0.48, z, { shadow: false });
  rbox(wallParent, 0.014, 1.04, 0.8, M.black, mx, 1.45, z, {}, 0.002);
  mesh(wallParent, planeGeo(0.784, 1.024), M.mirror, mx - 0.0076, 1.45, z, { shadow: false, rot: [0, -Math.PI / 2, 0] });
}
