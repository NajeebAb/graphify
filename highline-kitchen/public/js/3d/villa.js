// The "grand" plan: a room of its own, copied from a kitchen HighLine built (photos projects/kitchen-6 to 8, video kitchen-marble).
// Tall units on the left wall, hood in the middle of the back wall between timber wall units and a lit shelf on grooved boards,
// sink under the window on the right wall, and an island that steps down into a dining table. Every part takes the design's own colours.
// World: back wall z = 0, left wall x = 0, right wall x = W; the camera stands inside the room.
import * as THREE from '/vendor/three.module.min.js';
import { box, rbox, mesh, cylGeo, sphGeo, torGeo, planeGeo, circleGeo, rng } from './kit.js';
import { front, worktop, faucet, sinkBasin, DEPTH, WALL_DEPTH, FRONT_T } from './builders.js';
import { turned, smallPlant } from './decor.js';

const C = 3, Z = 7.2; // as in grandPlan
const TOP = 0.91, T = 0.04, BASE = TOP - T, PL = 0.1, UP0 = 1.45, SPLIT = 2.42, SHELF = 1.44, OUT = DEPTH + 0.025;
const NOSHADE = { shadow: false };

/** What the light calculation has to know about this room. */
export function grandLight({ W, Z, win, open }) {
  const sky = [1.98, 2.16, 2.42], pane = [1.5, 1.66, 1.84];
  return { lo: [0, 0, 0], hi: [W, C, Z], eye: [W / 2, 1.42, 3.7], sun: null,
    windows: [...open.map(([a, b]) => ({ p: [a, 0.06, Z + 0.03], u: [b - a, 0, 0], v: [0, 2.44, 0], n: [0, 0, -1], c: sky })), { p: [W + 0.06, win.y0, win.z1], u: [0, 0, win.z0 - win.z1], v: [0, win.y1 - win.y0, 0], n: [-1, 0, 0], c: pane }] };
}

const V = (x, y, z) => new THREE.Vector3(x, y, z), Y = V(0, 1, 0);
/** A straight round bar from a to b, r0 thick at a and r1 at b. */
function rod(g, m, a, b, r0, r1 = r0, seg = 10) {
  const A = V(...a), B = V(...b), d = B.clone().sub(A), o = mesh(g, cylGeo(r1, r0, d.length(), seg), m); o.position.copy(A).lerp(B, 0.5); o.quaternion.setFromUnitVectors(Y, d.normalize()); return o;
}
const tube = (g, m, pts, r, n = 20, seg = 8) => mesh(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => V(...p))), n, r, seg, false), m);

// ---------- the room ----------
/** Floor, ceiling and walls, with the two tall windows behind the camera. */
function walls(P, plan) {
  const g = new THREE.Group(), { W, win, open } = plan, flat = (w, h, m, x, y, z, rot) => mesh(g, planeGeo(w, h), m, x, y, z, { rot });
  flat(W, Z, P.floorMat(W), W / 2, 0, Z / 2, [-Math.PI / 2, 0, 0]); flat(W, Z, P.ceiling, W / 2, C, Z / 2, [Math.PI / 2, 0, 0]);
  flat(W, C, P.wall, W / 2, C / 2, 0); flat(Z, C, P.wall, 0, C / 2, Z / 2, [0, Math.PI / 2, 0]);
  // right wall, with its window
  const side = (z0, z1, y0, y1) => flat(z1 - z0, y1 - y0, P.wall, W, (y0 + y1) / 2, (z0 + z1) / 2, [0, -Math.PI / 2, 0]), { z0, z1, y0, y1 } = win;
  side(0, z0, 0, C); side(z1, Z, 0, C); side(z0, z1, 0, y0); side(z0, z1, y1, C);
  // behind the camera: two tall windows
  const back = (x0, x1, a, b) => flat(x1 - x0, b - a, P.wall, (x0 + x1) / 2, (a + b) / 2, Z, [0, Math.PI, 0]), edges = [0, ...open.flat(), W];
  for (let i = 0; i < edges.length; i += 2) back(edges[i], edges[i + 1], 0, C);
  for (const [a, b] of open) { back(a, b, 0, 0.06); back(a, b, 2.5, C); for (const x of [a + 0.02, (a + b) / 2, b - 0.02]) box(g, 0.04, 2.44, 0.05, P.frame, x, 1.28, Z + 0.1); for (const y of [0.08, 2.48]) box(g, b - a, 0.04, 0.05, P.frame, (a + b) / 2, y, Z + 0.1); mesh(g, planeGeo(b - a + 1.2, 3.4), P.sky, (a + b) / 2, 1.3, Z + 0.5, { rot: [0, Math.PI, 0] }); }
  box(g, W, 0.08, 0.012, P.skirting, W / 2, 0.04, Z - 0.006, NOSHADE); box(g, 0.012, 0.08, Z - plan.B, P.skirting, 0.006, 0.04, (Z + plan.B) / 2, NOSHADE); box(g, 0.012, 0.08, Z - plan.B, P.skirting, W - 0.006, 0.04, (Z + plan.B) / 2, NOSHADE);
  return g;
}
/** What is fixed to the walls and the ceiling: the window over the sink, the grooved boards, the black line and the downlights. up: the group for what hangs on the ceiling. */
function fittings(P, plan, g, up = g) {
  const { W, win, mid, col } = plan, { z0, z1, y0, y1 } = win, zc = (z0 + z1) / 2, L = z1 - z0, hc = (y0 + y1) / 2;
  for (const [y, s] of [[y0, -1], [y1, 1]]) box(g, 0.16, 0.012, L, P.counterMat(1, 1), W + 0.08, y + s * 0.006, zc);
  for (const [z, s] of [[z0, -1], [z1, 1]]) box(g, 0.16, y1 - y0, 0.012, P.counterMat(1, 1), W + 0.08, hc, z + s * 0.006);
  const fx = W + 0.05, f = 0.05; // black sliding window: outer frame, two sashes, frosted panes
  for (const y of [y0 + f / 2, y1 - f / 2]) rbox(g, 0.07, f, L, P.frame, fx, y, zc, {}, 0.004);
  for (const z of [z0 + f / 2, z1 - f / 2]) rbox(g, 0.07, y1 - y0, f, P.frame, fx, hc, z, {}, 0.004);
  for (const [a, b, x] of [[z0 + f, zc + 0.03, fx + 0.012], [zc - 0.03, z1 - f, fx - 0.012]]) {
    for (const y of [y0 + f + 0.02, y1 - f - 0.02]) rbox(g, 0.026, 0.04, b - a, P.frame, x, y, (a + b) / 2, {}, 0.003);
    for (const z of [a + 0.024, b - 0.024]) rbox(g, 0.026, y1 - y0 - 2 * f, 0.048, P.frame, x, hc, z, {}, 0.003);
  }
  mesh(g, planeGeo(L - 0.06, y1 - y0 - 0.06), P.frost, W + 0.068, hc, zc, { shadow: false, rot: [0, -Math.PI / 2, 0] });
  // grooved boards above the shelf, round the corner and over the window
  const px = mid + col / 2 + 0.008, t = 0.014;
  box(g, W - px, C - SHELF, t, P.panel, (px + W) / 2, (C + SHELF) / 2, t / 2);
  const strip = (a, b, lo, hi) => box(g, t, hi - lo, b - a, P.panel, W - t / 2, (lo + hi) / 2, (a + b) / 2), end = Math.min(Z - 0.7, plan.B + 0.02);
  strip(t, z0 - 0.02, SHELF, C); strip(z0 - 0.02, z1 + 0.02, y1 + 0.02, C); strip(z1 + 0.02, end, SHELF, C);
  // ceiling: a black line running round, and downlights in pairs
  const inX = 0.92, inZ = 0.95; box(up, W - 2 * inX, 0.01, 0.024, P.track, W / 2, C - 0.004, inZ, NOSHADE); box(up, 0.024, 0.01, Z - inZ - 1.2, P.track, W - inX, C - 0.004, (Z + inZ - 1.2) / 2 - 0.012, NOSHADE);
  for (const x of [0.86, W - 0.52]) for (const z of [1.5, 3.3, 5.2]) for (const d of [-0.055, 0.055]) {
    mesh(up, circleGeo(0.032, 20), P.spotCool, x, C - 0.003, z + d, { shadow: false, receive: false, rot: [Math.PI / 2, 0, 0] });
    mesh(up, torGeo(0.039, 0.005, 6, 28), P.track, x, C - 0.003, z + d, { shadow: false, rot: [Math.PI / 2, 0, 0] });
  }
  return g;
}

// ---------- cabinets ----------
/** One base unit: plinth, body, dark reveal, and its fronts. rows: heights from the bottom as shares, each [share, kind, …kinds side by side]. */
function unit(g, P, x, w, rows, { y0 = PL, y1 = BASE, d = DEPTH, body = P.carcass, face = P.front, plinth = P.plinth, low = 0 } = {}) {
  if (plinth) box(g, w, PL, d - 0.05, plinth, x + w / 2, PL / 2, (d - 0.05) / 2);
  box(g, w, y1 - y0 - low, d - 0.004, body, x + w / 2, (y0 + y1 - low) / 2, (d - 0.004) / 2); box(g, w - 0.002, y1 - y0 - 0.002, 0.004, P.gap, x + w / 2, (y0 + y1) / 2, d - 0.002);
  let y = y0; for (const [share, ...kinds] of rows) { const h = (y1 - y0) * share, fw = w / kinds.length; kinds.forEach((k, i) => { if (k) front(g, P, fw, h, x + fw * (i + 0.5), y + h / 2, d, k, face); }); y += h; }
}
/** Double socket: two black squares. */
function socket(g, P, x, y, z, n = 2) { for (let i = 0; i < n; i++) { const X = x + (i - (n - 1) / 2) * 0.088; rbox(g, 0.082, 0.082, 0.009, P.socket, X, y, z + 0.0045, NOSHADE, 0.003); box(g, 0.036, 0.004, 0.002, P.gap, X, y, z + 0.0095, NOSHADE); } }

/** Built-in oven, w wide: steel band with knobs, dark glass, steel handle and foot. */
function bigOven(g, P, cx, y0, w, h, zf, knobs = 2) {
  const band = h * 0.17, foot = 0.045, z = zf + FRONT_T / 2;
  rbox(g, w - 0.008, h, FRONT_T - 0.004, P.gap, cx, y0 + h / 2, zf + FRONT_T / 2 - 0.002, {}, 0.002); rbox(g, w - 0.008, band, FRONT_T, P.brushed, cx, y0 + h - band / 2, z, {}, 0.003); rbox(g, w - 0.008, foot, FRONT_T, P.brushed, cx, y0 + foot / 2, z, {}, 0.003);
  const gh = h - band - foot - 0.008; rbox(g, w - 0.012, gh, FRONT_T + 0.004, P.blackGlass, cx, y0 + foot + 0.004 + gh / 2, z + 0.002, {}, 0.003); box(g, w - 0.2, gh - 0.15, 0.001, P.ovenIn, cx, y0 + foot + gh / 2 - 0.02, zf + FRONT_T + 0.0046, NOSHADE); box(g, w - 0.24, 0.004, 0.001, P.brushed, cx, y0 + foot + gh * 0.42, zf + FRONT_T + 0.0054, NOSHADE);
  const hy = y0 + h - band - 0.05, hz = zf + FRONT_T + 0.045; mesh(g, cylGeo(0.009, 0.009, w - 0.12, 14), P.brushed, cx, hy, hz, { rot: [0, 0, Math.PI / 2] }); for (const s of [-1, 1]) rbox(g, 0.018, 0.018, 0.045, P.brushed, cx + s * (w / 2 - 0.1), hy, hz - 0.022, {}, 0.003);
  const ky = y0 + h - band / 2, n = knobs; for (let i = 0; i < n; i++) { const x = cx + (n === 2 ? (i ? 1 : -1) * w * 0.33 : (i - (n - 1) / 2) * 0.13); mesh(g, cylGeo(0.017, 0.02, 0.026, 24), P.chrome, x, ky, zf + FRONT_T + 0.013, { rot: [Math.PI / 2, 0, 0] }); }
  if (n === 2) { rbox(g, 0.13, band * 0.62, 0.003, P.blackGlass, cx, ky, zf + FRONT_T + 0.0015, NOSHADE, 0.001); box(g, 0.04, 0.014, 0.001, P.redDigits, cx, ky, zf + FRONT_T + 0.0035, NOSHADE); }
}
/** Five-burner gas hob: steel tray, brass-black burners, cast-iron grates in three pieces. */
function gasHob(g, P, cx, y, zc) {
  rbox(g, 0.86, 0.008, 0.5, P.brushed, cx, y + 0.004, zc, NOSHADE, 0.004); const top = y + 0.008;
  const burner = (x, z, r) => { mesh(g, cylGeo(r * 1.2, r * 1.32, 0.008, 28), P.brushed, x, top + 0.004, z, NOSHADE); mesh(g, cylGeo(r * 0.94, r, 0.01, 28), P.chrome, x, top + 0.013, z, NOSHADE); mesh(g, cylGeo(r * 0.82, r * 0.86, 0.008, 28), P.iron, x, top + 0.021, z); };
  burner(cx, zc - 0.03, 0.062); for (const sx of [-1, 1]) { burner(cx + sx * 0.29, zc - 0.13, 0.044); burner(cx + sx * 0.29, zc + 0.1, 0.036); }
  const b = 0.0095, gy = top + 0.041, bar = (x, z, w, d) => rbox(g, w, b, d, P.iron, x, gy, z, {}, 0.0024);
  for (const [k, w] of [[-1, 0.26], [0, 0.27], [1, 0.26]]) { const x = cx + k * 0.283, z = zc - 0.018, d = 0.42; // a frame on six feet, with fingers reaching towards the flames
    for (const s of [-1, 1]) { bar(x + s * (w / 2 - b / 2), z, b, d); bar(x, z + s * (d / 2 - b / 2), w, b); for (const q of [-1, 0, 1]) box(g, b, 0.034, b, P.iron, x + s * (w / 2 - b / 2), top + 0.017, z + q * (d / 2 - b / 2)); }
    if (k) bar(x, z, w, b);
    for (const zz of k ? [zc - 0.13, zc + 0.1] : [zc - 0.03]) { const r = k ? 0.07 : 0.1; for (const s of [-1, 1]) { bar(x + s * (w / 2 - (w / 2 - 0.028) / 2), zz, w / 2 - 0.028, b); const len = k ? r - 0.03 : d / 2 - 0.045; bar(x, zz + s * (0.03 + len / 2), b, len); rbox(g, b, 0.012, 0.03, P.iron, x, gy + 0.008, zz + s * 0.045, {}, 0.002); } } }
  for (let i = 0; i < 5; i++) { const x = cx + (i - 2) * 0.062; mesh(g, cylGeo(0.017, 0.019, 0.02, 20), P.iron, x, top + 0.01, zc + 0.216); box(g, 0.003, 0.002, 0.014, P.chrome, x, top + 0.021, zc + 0.212, NOSHADE); }
}

function backRun(P, { W, mid, col }) {
  const g = new THREE.Group(), hobW = 0.9, x0 = 0.6, xh = mid - hobW / 2, wl = xh - x0, wd = Math.min(0.78, wl * 0.45), M = P.counterMat(1, 1), cl = mid - col / 2, cr = mid + col / 2;
  const three = [[0.36, 'drawer'], [0.32, 'drawer'], [0.32, 'drawer']];
  box(g, x0, BASE, DEPTH - 0.02, P.carcass, x0 / 2, BASE / 2, (DEPTH - 0.02) / 2);
  unit(g, P, x0, wl - wd, wl - wd > 0.62 ? [[1, 'doorL', 'doorR']] : [[1, 'doorR']]); unit(g, P, xh - wd, wd, three);
  unit(g, P, xh, hobW, [[0.17, 'none']], { low: 0.05 }); bigOven(g, P, mid, PL + (BASE - PL) * 0.17 + 0.002, hobW, (BASE - PL) * 0.83 - 0.006, DEPTH);
  const xr = mid + hobW / 2, wr = W - 0.6 - xr, w1 = wr * 0.4; unit(g, P, xr, w1, [[1, 'pull']]); unit(g, P, xr + w1, wr - w1, wr - w1 > 0.62 ? [[1, 'doorL', 'doorR']] : [[1, 'doorL']]); box(g, 0.6, BASE, DEPTH - 0.02, P.carcass, W - 0.3, BASE / 2, (DEPTH - 0.02) / 2);
  worktop(g, P, 0, W, 0, OUT, TOP, T, []); gasHob(g, P, mid, TOP, 0.32);
  rod(g, P.track, [mid + 0.62, TOP + 0.045, 0.3], [mid + 1.0, TOP + 0.045, 0.3], 0.006); for (const x of [mid + 0.63, mid + 0.99]) box(g, 0.011, 0.045, 0.011, P.track, x, TOP + 0.022, 0.3); // the low black rail beside the hob
  // stone: splashback along the whole wall, and a column up to the ceiling behind the hood, edged in black
  box(g, cl, UP0 - TOP, 0.013, M, cl / 2, (UP0 + TOP) / 2, 0.0065, NOSHADE); box(g, W - cr, SHELF - TOP, 0.013, M, (W + cr) / 2, (SHELF + TOP) / 2, 0.0065, NOSHADE); box(g, col, C - TOP, 0.016, M, mid, (C + TOP) / 2, 0.008, NOSHADE);
  for (const x of [cr + 0.004]) box(g, 0.008, C - SHELF + 0.04, 0.02, P.track, x, (C + SHELF - 0.04) / 2, 0.01, NOSHADE);
  // hood: steel chimney on a wide black visor
  const yb = 1.62; rbox(g, 0.3, C - yb - 0.02, 0.27, P.brushed, mid, (C + yb) / 2 - 0.004, 0.135 + 0.016, {}, 0.003); rbox(g, 0.94, 0.055, 0.5, P.visor, mid, yb, 0.266, {}, 0.004); box(g, 0.86, 0.004, 0.42, P.darkSteel, mid, yb - 0.029, 0.26, NOSHADE);
  box(g, 0.76, 0.004, 0.022, P.hoodSpot, mid, yb - 0.0315, 0.13, { shadow: false, receive: false }); // a blue strip washing down the stone box(g, 0.016, 0.004, 0.001, P.display, mid, yb + 0.004, 0.5165, NOSHADE);
  // timber wall units, two tiers up to the ceiling
  const n = Math.max(2, Math.round((cl - 0.1) / 0.44)), w = cl / n, hi = C - 0.012, D = WALL_DEPTH; box(g, cl, hi - UP0, D - 0.004, P.upper, cl / 2, (UP0 + hi) / 2, (D - 0.004) / 2); box(g, cl - 0.004, hi - UP0 - 0.004, 0.004, P.gap, cl / 2, (UP0 + hi) / 2, D - 0.002);
  for (let i = 0; i < n; i++) { const x = cl - w * (i + 0.5), k = n - i === 1 && n % 2 ? 'none' : i % 2 ? 'wallL' : 'wallR'; front(g, P, w, SPLIT - UP0, x, (SPLIT + UP0) / 2, D, 'none', P.upper); front(g, P, w, hi - SPLIT, x, (hi + SPLIT) / 2, D, k === 'none' ? k : k === 'wallL' ? 'wallR' : 'wallL', P.upper); }
  box(g, cl - 0.02, 0.008, 0.014, P.ledSoft, cl / 2, UP0 - 0.005, 0.05, NOSHADE);
  // the lit shelf
  const s0 = cr + 0.012, t = 0.042, sd = 0.2; rbox(g, W - s0, t, sd, P.upper, (W + s0) / 2, SHELF + t / 2, sd / 2 + 0.014, {}, 0.003); box(g, W - s0 - 0.03, 0.008, 0.012, P.ledSoft, (W + s0) / 2, SHELF - 0.004, 0.034, NOSHADE);
  socket(g, P, cl * 0.72, 1.17, 0.013); socket(g, P, cr + (W - cr) * 0.42, 1.17, 0.013);
  // on the shelf: white flowers, a wavy mirror, a trailing plant; two lamps on the boards
  const sy = SHELF + t, z = 0.12, at = (f) => s0 + (W - s0) * f; flowers(g, P, at(0.2), sy, z); trailing(g, P, at(0.075), sy, z, 5, 0.42); wavyMirror(g, P, at(0.55), sy, 0.1);
  for (const f of [0.46, 0.66]) sconce(g, P, at(f), 1.98, 0.014);
  return g;
}

function rightRun(P, { W, B, win }) { // local x runs along the wall (world z), local z towards the room
  const g = new THREE.Group(); g.position.set(W, 0, 0); g.rotation.y = -Math.PI / 2; const M = P.counterMat(1, 1), x0 = 0.6, L = B - x0, sink = 0.92, xs = Math.max(x0 + 0.5, (win.z0 + win.z1) / 2 - sink / 2 + 0.1); 
  const F = (x, w, rows) => unit(g, P, x, w, rows); F(x0, xs - x0, xs - x0 > 0.62 ? [[1, 'pull']] : [[1, 'pull']]); unit(g, P, xs, sink, [[1, 'doorR', 'doorL']], { low: 0.22 });
  const rest = B - xs - sink, n = Math.max(1, Math.round(rest / 0.52)); for (let i = 0; i < n; i++) F(xs + sink + (rest / n) * i, rest / n, i === n - 1 ? [[0.36, 'drawer'], [0.32, 'drawer'], [0.32, 'drawer']] : [[1, i % 2 ? 'doorL' : 'pull']]);
  box(g, 0.02, BASE, DEPTH + FRONT_T, P.front, B + 0.01, BASE / 2, (DEPTH + FRONT_T) / 2);
  const c = xs + sink / 2; worktop(g, P, OUT, B + 0.02, 0, OUT, TOP, T, [{ x0: c - 0.33, x1: c + 0.33, z0: 0.12, z1: 0.52 }]); sinkBasin(g, P, c, TOP - T, 0.32, 0.66, 0.4, 0.18); for (const [x, z, w, d] of [[c, 0.115, 0.67, 0.01], [c, 0.525, 0.67, 0.01], [c - 0.335, 0.32, 0.01, 0.42], [c + 0.335, 0.32, 0.01, 0.42]]) box(g, w, 0.05, d, P.darkSteel, x, TOP - 0.03, z, NOSHADE);
  faucet(g, P, c, TOP, 0.07);
  const slab = (a, b, lo, hi) => box(g, b - a, hi - lo, 0.013, M, (a + b) / 2, (lo + hi) / 2, 0.0065, NOSHADE); slab(0.013, win.z0, TOP, SHELF); slab(win.z0, win.z1, TOP, win.y0); slab(win.z1, B, TOP, SHELF);
  const s = win.z0 - 0.05, t = 0.042, sd = 0.2; rbox(g, s - sd - 0.014, t, sd, P.upper, (s + sd + 0.014) / 2, SHELF + t / 2, sd / 2 + 0.014, {}, 0.003); box(g, s - 0.06, 0.008, 0.012, P.ledSoft, (s + 0.06) / 2, SHELF - 0.004, 0.034, NOSHADE); // the shelf goes on to the window
  trailing(g, P, 0.34, SHELF + t, 0.1, 9, 0.3); roundMirror(g, P, 0.78, SHELF + t, 0.1); socket(g, P, 0.95, 1.17, 0.013, 1);
  return g;
}

function leftRun(P, { B }) { // local x runs from the front end back to the corner, so world z = B − x
  const g = new THREE.Group(); g.position.set(0, 0, B); g.rotation.y = Math.PI / 2; const M = P.counterMat(1, 1), hi = C - 0.012, D = DEPTH, z = (v) => B - v; // z(world) → local x
  const corner = 0.32, col = 0.62, niche = 0.36, fridge = 0.92, zc = 0.6 + corner, zo = zc + col, zn = zo + niche, zf = zn + fridge, rest = B - zf, TALL = 2.36;
  const tall = (a, b, rows, o) => { const w = b - a, x = z(b); box(g, w, PL, D - 0.05, P.plinth, x + w / 2, PL / 2, (D - 0.05) / 2); if (o !== 'open') box(g, w, hi - PL, D - 0.004, P.carcass, x + w / 2, (hi + PL) / 2, (D - 0.004) / 2); if (o !== 'open') box(g, w - 0.002, hi - PL - 0.002, 0.004, P.gap, x + w / 2, (hi + PL) / 2, D - 0.002); for (const [y0, y1, ...kinds] of rows) { const fw = w / kinds.length; kinds.forEach((k, i) => { if (k) front(g, P, fw, y1 - y0, x + fw * (i + 0.5), (y0 + y1) / 2, D, k); }); } return x + w / 2; };
  // the short worktop between the tall wall and the corner
  unit(g, P, z(zc), corner, [[1, 'none']]); worktop(g, P, z(zc), z(OUT), 0, OUT, TOP, T, []); box(g, zc, UP0 - TOP, 0.013, M, z(zc / 2), (UP0 + TOP) / 2, 0.0065, NOSHADE); box(g, 0.02, hi - TOP, D + FRONT_T, P.front, z(zc) - 0.01 + 0.004, (hi + TOP) / 2, (D + FRONT_T) / 2);
  // oven and microwave
  const cx = tall(zc, zo, [[PL, 0.86, 'doorTall'], [1.92, TALL, 'none'], [TALL, hi, 'wallR']]); bigOven(g, P, cx, 0.864, col, 0.6, D, 3);
  rbox(g, col - 0.008, 0.42, FRONT_T, P.brushed, cx, 1.468 + 0.21 + 0.008, D + FRONT_T / 2, {}, 0.003); rbox(g, col - 0.07, 0.3, 0.004, P.blackGlass, cx, 1.468 + 0.225, D + FRONT_T + 0.002, NOSHADE, 0.002); box(g, 0.05, 0.012, 0.001, P.display, cx + 0.2, 1.8, D + FRONT_T + 0.0046, NOSHADE); box(g, col - 0.008, 0.032, 0.006, P.gap, cx, 1.905, D + 0.003, NOSHADE);
  // open timber shelves
  const nx = z(zn), nw = niche, top = TALL - 0.06; tall(zo, zn, [[TALL, hi, 'wallR']], 'open'); box(g, nw, hi - TALL, D - 0.004, P.carcass, nx + nw / 2, (hi + TALL) / 2, (D - 0.004) / 2); box(g, nw, TALL - top, D + FRONT_T, P.front, nx + nw / 2, (TALL + top) / 2, (D + FRONT_T) / 2);
  box(g, nw, top - PL, 0.02, P.upper, nx + nw / 2, (top + PL) / 2, 0.12); for (const s of [0, 1]) { box(g, 0.02, top - PL, D - 0.13, P.upper, nx + 0.028 + s * (nw - 0.056), (top + PL) / 2, 0.13 + (D - 0.13) / 2); box(g, 0.018, top - PL, D + FRONT_T, P.front, nx + 0.009 + s * (nw - 0.018), (top + PL) / 2, (D + FRONT_T) / 2); }
  const sh = 6; for (let i = 0; i <= sh; i++) { const y = PL + 0.012 + ((top - PL - 0.024) / sh) * i; box(g, nw - 0.076, 0.022, D - 0.15, P.upper, nx + nw / 2, y, 0.13 + (D - 0.15) / 2); if (i && i < sh) nicheThing(g, P, nx + nw / 2, y + 0.011, 0.4, i, (top - PL) / sh - 0.05); }
  // free-standing steel fridge in its bay, a cupboard above it
  const fx = z(zf) + fridge / 2, fw = 0.82, fh = 1.83, fd = 0.68; tall(zn, zf, [[TALL - 0.36, hi, 'wallR', 'wallL']], 'open'); box(g, fridge, hi - TALL + 0.36, D - 0.004, P.carcass, fx, (hi + TALL - 0.36) / 2, (D - 0.004) / 2); box(g, fridge - 0.002, hi - TALL + 0.35, 0.004, P.gap, fx, (hi + TALL - 0.36) / 2, D - 0.002);
  box(g, 0.012, TALL - 0.36, D, P.front, z(zf) + 0.006, (TALL - 0.36) / 2, D / 2); rbox(g, fw, fh - 0.03, fd - 0.075, P.fridgeSide, fx, 0.03 + (fh - 0.03) / 2, 0.03 + (fd - 0.075) / 2, {}, 0.004); for (const [a, b] of [[0.05, 0.66], [0.672, fh]]) rbox(g, fw, b - a, 0.062, P.brushed, fx, (a + b) / 2, fd - 0.012, {}, 0.0074); rbox(g, 0.055, 0.17, 0.003, P.blackGlass, fx + 0.12, 1.2, fd + 0.0205, NOSHADE, 0.001);
  // more tall cupboards, up to the end of the wall
  const n = Math.max(1, Math.round(rest / 0.5)); if (rest > 0.25) for (let i = 0; i < n; i++) { const a = zf + (rest / n) * i, k = i % 2 ? 'L' : 'R'; tall(a, a + rest / n, [[PL, TALL, 'tall' + k], [TALL, hi, 'wall' + k]]); }
  box(g, 0.02, hi, D + FRONT_T, P.front, -0.01, hi / 2, (D + FRONT_T) / 2);
  return g;
}
/** Small things on the open shelves. */
function nicheThing(g, P, x, y, z, i, h) {
  if (i === 1) { for (const [k, m] of [[0, P.ceramic], [1, P.ceramicDark], [2, P.ceramic]]) mesh(g, turned('nbowl', [[0, 0], [0.04, 0], [0.042, 0.005], [0.075, 0.03], [0.088, 0.058], [0.0855, 0.059], [0.07, 0.032], [0.034, 0.01], [0, 0.009]], 36, 2), m, x, y + k * 0.022, z); }
  else if (i === 2) { for (const [dx, r, q] of [[-0.05, 0.042, 0.17], [0.055, 0.037, 0.12]]) { mesh(g, turned('njar' + q, [[0, 0], [r - 0.004, 0], [r, 0.008], [r, q - 0.01], [r - 0.004, q], [0, q]], 32, 0), P.ceramic, x + dx, y, z); mesh(g, turned('nlid' + q, [[0, 0], [r - 0.002, 0], [r - 0.002, 0.016], [0, 0.018]], 32, 0), P.oak, x + dx, y + q, z); } }
  else if (i === 3) smallPlant(g, P, x, y, z, 2.2);
  else if (i === 4) { let yy = y; for (const [w, t, d, m] of [[0.19, 0.032, 0.25, P.book2], [0.18, 0.026, 0.23, P.book1], [0.16, 0.022, 0.21, P.book3]]) { box(g, w, t, d, m, x, yy + t / 2, z); yy += t + 0.0005; } }
  else mesh(g, turned('nvase', [[0, 0], [0.04, 0], [0.058, 0.012], [0.072, 0.075], [0.05, 0.15], [0.026, 0.19], [0.03, 0.212], [0.026, 0.213], [0.021, 0.19]], 40, 3), P.ceramicDark, x, y, z, { });
}

// ---------- the island that becomes a table ----------
function island(palette, { island: I }) {
  const P = Object.create(palette, { upper: { value: palette.islandOak } }); // the island is a more golden oak than the wall units
  const g = new THREE.Group(), { x, z0, z1, end, wide } = I, w = wide - 0.02, d = z1 - z0 - 0.03, zc = (z0 + z1) / 2, M = P.counterMat(1, 1), Th = 0.045, low = 0.78, B2 = TOP + 0.01;
  // raised block: drawers towards the tall wall, doors towards the sink, its top with two glass-covered basins
  const block = (rot, px, pz, len, rows, depth) => { const s = new THREE.Group(); s.position.set(px, 0, pz); s.rotation.y = rot; g.add(s); unit(s, P, 0, len, rows, { d: depth, y1: B2 - T, body: P.upper, face: P.upper, plinth: null }); return s; };
  box(g, w - 0.1, PL, d - 0.08, P.upper, x, PL / 2, zc); block(-Math.PI / 2, x, zc - d / 2, d, [[0.52, 'drawer'], [0.48, 'drawer']], w / 2 - FRONT_T); block(Math.PI / 2, x, zc + d / 2, d, [[1, 'doorL', 'doorR']], w / 2 - FRONT_T);
  for (const s of [-1, 1]) box(g, w - 0.002, B2 - T - PL, FRONT_T, P.upper, x, (B2 - T + PL) / 2, zc + s * (d / 2 + FRONT_T / 2 - 0.024));
  const bx = 0.4, bz = 0.42; worktop(g, P, x - wide / 2, x + wide / 2, z0, z1, B2, T, [-0.3, 0.32].map((k) => ({ x0: x + k * wide * 0.8 - bx / 2, x1: x + k * wide * 0.8 + bx / 2, z0: zc - bz / 2 - 0.03, z1: zc + bz / 2 - 0.03 })));
  for (const k of [-0.3, 0.32]) { const cx = x + k * wide * 0.8, cz = zc - 0.03; box(g, bx, 0.02, bz, P.lidGlass, cx, B2 - 0.012, cz, NOSHADE); box(g, bx + 0.002, 0.012, bz + 0.002, P.darkSteel, cx, B2 - 0.03, cz, NOSHADE); }
  mesh(g, cylGeo(0.02, 0.022, 0.012, 24), P.chrome, x, B2 + 0.006, zc - 0.03, NOSHADE); mesh(g, turned('drop', [[0, 0], [0.012, 0.004], [0.017, 0.016], [0.01, 0.03], [0.005, 0.036], [0.009, 0.044], [0.013, 0.056], [0.008, 0.07], [0, 0.074]], 20, 3), P.chrome, x, B2 + 0.012, zc - 0.03); mesh(g, cylGeo(0.05, 0.05, 0.005, 32), P.brushed, x + wide * 0.36, B2 + 0.0025, zc + 0.27, NOSHADE);
  rbox(g, wide, B2 - T - low, 0.02, M, x, (B2 - T + low) / 2, z1 - 0.01, {}, 0.002); // the step between the two heights
  // table: the same stone, falling to the floor at the far end
  rbox(g, wide, Th, end - z1, M, x, low - Th / 2, (z1 + end) / 2, {}, 0.003); mesh(g, planeGeo(wide - 0.006, low - 0.006), P.slabFront, x, low / 2, end + 0.0006, NOSHADE); rbox(g, wide, low - Th, Th, M, x, (low - Th) / 2, end - Th / 2, {}, 0.003);
  const n = end - z1 > 2.1 ? 3 : 2, from = z1 + 0.34, step = (end - 0.36 - from) / (n - 1); for (const s of [-1, 1]) for (let i = 0; i < n; i++) shellChair(g, P, x + s * (wide / 2 - 0.02), from + step * i, s > 0 ? -Math.PI / 2 : Math.PI / 2, i * 3 + s);
  return g;
}

// ---------- chairs, lamps and small things ----------
let shell = null;
/** Moulded shell: seat and back in one sheet, 7 mm thick, its edges curling towards the sitter. Sits facing +z. */
function shellGeo() {
  if (shell) return shell; const prof = new THREE.CatmullRomCurve3([[0, 0.425, 0.235], [0, 0.446, 0.2], [0, 0.444, 0.06], [0, 0.432, -0.09], [0, 0.455, -0.175], [0, 0.54, -0.222], [0, 0.67, -0.25], [0, 0.77, -0.272], [0, 0.832, -0.29]].map((p) => V(...p)));
  const NV = 30, NU = 18, pos = [], nor = [], idx = [], half = (v) => (v < 0.5 ? 0.226 + 0.016 * Math.sin(v * Math.PI * 2) : 0.226 - 0.03 * ((v - 0.5) / 0.5) ** 1.4);
  const at = (v0, s) => { const c = s * s, q = Math.abs(s) ** 3.4, v = 0.05 * q + (1 - 0.05 * q - 0.13 * q) * v0, p = prof.getPointAt(v), k = Math.min(1, Math.max(0, (v - 0.42) / 0.2)); return V(s * half(v), p.y + (1 - k) * c * 0.03 + k * c * 0.004, p.z + k * c * 0.052); }; // corners rounded, sides curling up
  const N = (v, s) => { const e = 0.004, a = at(Math.min(1, v + e), s).sub(at(Math.max(0, v - e), s)), b = at(v, Math.min(1, s + e)).sub(at(v, Math.max(-1, s - e))); return b.cross(a).normalize().negate(); };
  const up = N(0.3, 0).y > 0 ? 1 : -1, H = 0.0035, W1 = NU + 1, ring = []; for (let j = 0; j <= NU; j++) ring.push([0, j]); for (let i = 1; i <= NV; i++) ring.push([i, NU]); for (let j = NU - 1; j >= 0; j--) ring.push([NV, j]); for (let i = NV - 1; i >= 0; i--) ring.push([i, 0]);
  const add = (p, n) => { pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); return pos.length / 3 - 1; }, P0 = V(0, 0, 0), e1 = V(0, 0, 0), e2 = V(0, 0, 0), get = (a, i, v) => v.set(a[i * 3], a[i * 3 + 1], a[i * 3 + 2]);
  const tri = (a, b, c) => { e1.copy(get(pos, b, e1)).sub(get(pos, a, P0)); e2.copy(get(pos, c, e2)).sub(P0); e1.cross(e2); const n = get(nor, a, P0).x * e1.x + P0.y * e1.y + P0.z * e1.z; if (n >= 0) idx.push(a, b, c); else idx.push(a, c, b); }; // always facing the way it is shaded
  for (const side of [up, -up]) { const o = pos.length / 3; for (let i = 0; i <= NV; i++) for (let j = 0; j <= NU; j++) { const v = i / NV, s = (j / NU) * 2 - 1, n = N(v, s).multiplyScalar(side); add(at(v, s).addScaledVector(n, H), n); } for (let i = 0; i < NV; i++) for (let j = 0; j < NU; j++) { const a = o + i * W1 + j; tri(a, a + 1, a + W1); tri(a + 1, a + W1 + 1, a + W1); } }
  const mid = at(0.42, 0), rim = ring.map(([i, j]) => { const v = i / NV, s = (j / NU) * 2 - 1, n = N(v, s).multiplyScalar(up), p = at(v, s), q = at(Math.min(0.97, Math.max(0.03, v)), s * 0.96), out = p.clone().sub(q.lengthSq() ? q : mid).normalize(); return [1, 0.4, -0.4, -1].map((k) => { const d = n.clone().multiplyScalar(k).addScaledVector(out, Math.sqrt(1 - k * k)); return add(p.clone().addScaledVector(d, H), d.normalize()); }); }); // the rounded rim
  for (let k = 0; k + 1 < rim.length; k++) for (let m = 0; m < 3; m++) { tri(rim[k][m], rim[k][m + 1], rim[k + 1][m]); tri(rim[k + 1][m], rim[k][m + 1], rim[k + 1][m + 1]); }
  shell = new THREE.BufferGeometry(); shell.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); shell.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); shell.setIndex(idx); return shell;
}
export function shellChair(parent, P, x, z, rotY, seed = 0) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = rotY + 0.05 * Math.sin(seed * 2.7); parent.add(g); mesh(g, shellGeo(), P.shellBlack);
  for (const sx of [-1, 1]) { rod(g, P.shellBlack, [sx * 0.145, 0.437, 0.13], [sx * 0.2, 0, 0.215], 0.021, 0.0125, 12); rod(g, P.shellBlack, [sx * 0.13, 0.44, -0.12], [sx * 0.19, 0, -0.235], 0.021, 0.0125, 12); rod(g, P.shellBlack, [sx * 0.15, 0.425, 0.13], [sx * 0.135, 0.428, -0.12], 0.012, 0.012, 8); }
}
/** Black branch lamp: bent arms from one stem, each carrying a white globe in a black band. */
function chandelier(parent, P, x, z, drop, seed) {
  const g = new THREE.Group(), y = C - drop, r = rng(seed), n = 7; g.position.set(x, 0, z); parent.add(g);
  mesh(g, cylGeo(0.07, 0.07, 0.15, 32), P.track, 0, C - 0.075, 0, NOSHADE); rod(g, P.track, [0, y + 0.3, 0], [0, C - 0.14, 0], 0.0035, 0.0035, 8); mesh(g, cylGeo(0.017, 0.017, 0.32, 18), P.track, 0, y + 0.17, 0, NOSHADE);
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + 0.5 * r() + seed, R = 0.36 + 0.13 * r(), dy = (i % 2 ? 0.05 : -0.06) + 0.05 * r(), c = Math.cos(a), s = Math.sin(a), up = 0.06 + 0.12 * (i % 3) / 2;
    tube(g, P.track, [[c * 0.012, y + up + 0.06, s * 0.012], [c * 0.02, y + up - 0.02, s * 0.02], [c * 0.09, y + up - 0.075 + dy * 0.3, s * 0.09], [c * (R - 0.07), y + dy, s * (R - 0.07)]], 0.0052, 18, 8); mesh(g, cylGeo(0.012, 0.012, 0.035, 14), P.track, c * (R - 0.068), y + dy, s * (R - 0.068), { shadow: false, rot: [0, -a, Math.PI / 2] });
    mesh(g, sphGeo(0.062, 28, 20), P.globe, c * R, y + dy, s * R, NOSHADE); mesh(g, cylGeo(0.0632, 0.0632, 0.022, 32, true), P.track, c * R, y + dy, s * R, NOSHADE); }
}
/** Wall lamp: black arm, a bulb inside a tube of smoked glass. */
function sconce(g, P, x, y, z) {
  mesh(g, cylGeo(0.036, 0.036, 0.016, 28), P.track, x, y - 0.09, z + 0.008, { shadow: false, rot: [Math.PI / 2, 0, 0] }); rod(g, P.track, [x, y - 0.09, z + 0.01], [x, y - 0.09, z + 0.075], 0.007); mesh(g, cylGeo(0.02, 0.016, 0.05, 20), P.track, x, y - 0.075, z + 0.08);
  mesh(g, cylGeo(0.011, 0.011, 0.075, 14), P.bulbWarm, x, y - 0.008, z + 0.08, NOSHADE); mesh(g, cylGeo(0.036, 0.036, 0.17, 28, true), P.smokeGlass, x, y + 0.03, z + 0.08, { shadow: false, receive: false }); mesh(g, torGeo(0.036, 0.0016, 6, 32), P.chrome, x, y + 0.115, z + 0.08, { shadow: false, rot: [Math.PI / 2, 0, 0] });
}
/** An outline cut from mirror glass, on a thin back, leaning on the wall. */
function mirrorPlate(g, P, pts, x, y, z, lean = -0.14, turn = 0) {
  const s = new THREE.Shape(); s.setFromPoints(pts.map(([a, b]) => new THREE.Vector2(a, b))); const h = new THREE.Group(); h.position.set(x, y, z); h.rotation.set(lean, turn, 0); g.add(h);
  mesh(h, new THREE.ShapeGeometry(s, 24), P.mirror, 0, 0, 0.0062, NOSHADE); const e = new THREE.ExtrudeGeometry(s, { depth: 0.006, bevelEnabled: false, curveSegments: 24 }); mesh(h, e, P.ceramic);
}
const BLOB = new THREE.CatmullRomCurve3([[0.0, 0.0], [0.075, 0.018], [0.112, 0.075], [0.1, 0.13], [0.072, 0.172], [0.05, 0.215], [0.012, 0.262], [-0.05, 0.268], [-0.1, 0.222], [-0.118, 0.15], [-0.106, 0.07], [-0.064, 0.014]].map(([x, y]) => V(x, y, 0)), true);
const wavyMirror = (g, P, x, y, z) => mirrorPlate(g, P, BLOB.getPoints(64).slice(0, 64).map((p) => [p.x, p.y]), x, y, z);
function roundMirror(g, P, x, y, z) { const R = 0.095, h = new THREE.Group(); h.position.set(x, y + R + 0.012, z); h.rotation.x = -0.16; g.add(h); mesh(h, circleGeo(R - 0.006, 48), P.mirror, 0, 0, 0.007, NOSHADE); mesh(h, torGeo(R, 0.007, 10, 56), P.upper); mesh(h, cylGeo(R, R, 0.005, 48), P.ceramic, 0, 0, 0.002, { rot: [Math.PI / 2, 0, 0] }); }

let leafG = null;
function leaf() { // a small pointed leaf, folded along its middle and bent back at the tip
  if (leafG) return leafG; const side = [[0.3, 0.12], [0.48, 0.34], [0.42, 0.6], [0.22, 0.83]], p = [0, 0, 0, 0, 1, -0.1], n = [0, -0.1, 1, 0, 0.2, 1], ix = [], mid = [0.12, 0.34, 0.6, 0.83].map((y) => { p.push(0, y, -0.02 - 0.08 * y * y); n.push(0, 0.1, 1); return p.length / 3 - 1; });
  for (const s of [-1, 1]) { const out = side.map(([x, y]) => { p.push(s * x, y, 0.1 * x - 0.08 * y * y); n.push(-s * 0.28, 0.1, 0.95); return p.length / 3 - 1; }), t = (a, b, c) => (s > 0 ? ix.push(a, b, c) : ix.push(a, c, b)); t(0, out[0], mid[0]); for (let i = 0; i < 3; i++) { t(mid[i], out[i], out[i + 1]); t(mid[i], out[i + 1], mid[i + 1]); } t(mid[3], out[3], 1); }
  leafG = new THREE.BufferGeometry(); leafG.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); leafG.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); leafG.setIndex(ix); return leafG;
}
function leafAt(g, m, x, y, z, len, wide, rx, ry, rz) { const o = mesh(g, leaf(), m, x, y, z, { rot: [rx, ry, rz] }); o.scale.set(wide, len, len); }
let petalG = null;
function rose() { // three rings of cupped petals, one sheet
  if (petalG) return petalG; const pos = [], nor = [], idx = []; for (const [R, h, k, off, open] of [[0.3, 0.62, 4, 0, 0.1], [0.62, 0.6, 5, 0.5, 0.42], [1, 0.46, 6, 0.2, 0.86]]) for (let i = 0; i < k; i++) { const o = pos.length / 3, a0 = ((i + off) / k) * Math.PI * 2, wide = (Math.PI * 2) / k * 0.72; for (let v = 0; v <= 3; v++) for (let u = 0; u <= 4; u++) { const t = v / 3, s = (u / 4) * 2 - 1, a = a0 + s * wide * (0.45 + 0.55 * Math.sin(Math.min(1, t * 1.15) * Math.PI * 0.62)), r = R * (0.25 + 0.75 * t ** (1.3 - open)), y = h * (t - 0.18 * s * s * t); pos.push(Math.cos(a) * r, y, Math.sin(a) * r); const q = open * t; nor.push(-Math.cos(a) * (1 - q) * 0.7, 0.45 + q, -Math.sin(a) * (1 - q) * 0.7); } for (let v = 0; v < 3; v++) for (let u = 0; u < 4; u++) { const a = o + v * 5 + u; idx.push(a, a + 5, a + 1, a + 1, a + 5, a + 6); } }
  petalG = new THREE.BufferGeometry(); petalG.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); for (let i = 0; i < nor.length; i += 3) { const l = Math.hypot(nor[i], nor[i + 1], nor[i + 2]) || 1; nor[i] /= l; nor[i + 1] /= l; nor[i + 2] /= l; } petalG.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); petalG.setIndex(idx); return petalG;
}
function flowers(g, P, x, y, z) {
  mesh(g, turned('fpot', [[0, 0], [0.066, 0], [0.071, 0.005], [0.084, 0.118], [0.0875, 0.122], [0.0875, 0.138], [0.082, 0.139], [0.078, 0.12]], 48, 0), P.ceramic, x, y, z); mesh(g, circleGeo(0.079, 28), P.soil, x, y + 0.118, z, { rot: [-Math.PI / 2, 0, 0] }); const r = rng(7), top = y + 0.24;
  for (let i = 0; i < 210; i++) { const a = r() * 6.283, e = (r() - 0.32) * 2.1, R = 0.095 + 0.055 * r(), c = Math.cos(e); leafAt(g, r() > 0.45 ? P.leafDark : P.leaf, x + Math.cos(a) * c * R * 1.18, top + Math.sin(e) * R * 0.86, z + Math.sin(a) * c * R * 0.78, 0.03 + 0.02 * r(), 0.022 + 0.01 * r(), -0.9 + r() * 1.8, -a + 1.57 + r() - 0.5, r() * 1.4 - 0.7); }
  for (let i = 0; i < 24; i++) { const a = i * 2.4, e = 0.02 + 1.35 * ((i * 0.618) % 1), c = Math.cos(e), R = 0.142 + 0.02 * r(), m = mesh(g, rose(), P.petal, x + Math.cos(a) * c * R * 1.2, top + Math.sin(e) * R * 0.9, z + Math.sin(a) * c * R * 0.8); m.scale.setScalar(0.024 + 0.01 * r()); m.quaternion.setFromUnitVectors(Y, V(Math.cos(a) * c, Math.sin(e) + 0.15, Math.sin(a) * c + 0.2).normalize()); }
}
/** A plant in a small black pot, its stems hanging over the shelf's edge. */
function trailing(g, P, x, y, z, seed, down) {
  const r = rng(seed * 31); mesh(g, turned('tpot', [[0, 0], [0.036, 0], [0.046, 0.066], [0.043, 0.067], [0.04, 0.056]], 32, 0), P.pot, x, y, z);
  for (let i = 0; i < 95; i++) { const a = r() * 6.283, e = r() * 1.5, R = 0.05 + 0.032 * r(), c = Math.cos(e); leafAt(g, r() > 0.5 ? P.leafDark : P.leaf, x + Math.cos(a) * c * R * 1.1, y + 0.07 + Math.sin(e) * R * 0.75, z + Math.sin(a) * c * R * 0.75, 0.02 + 0.014 * r(), 0.016 + 0.006 * r(), -0.8 + r() * 1.7, -a + 1.57, r() * 1.4 - 0.7); }
  for (let k = 0; k < 6; k++) { const sx = x + (k - 2.5) * 0.017 + 0.01 * r(), L = down * (0.45 + 0.55 * r()), zo = 0.225 + 0.012 * r(), sway = 0.03 * (r() - 0.5), P3 = (t) => (t < 0.18 ? [sx, y + 0.075 + Math.sin(t / 0.18 * 1.57) * 0.012, z + (zo - z) * (t / 0.18)] : [sx + sway * Math.sin(t * 5), y + 0.087 - ((t - 0.18) / 0.82) ** 1.15 * (L + 0.087), zo + 0.008 * Math.sin(t * 9 + k)]);
    tube(g, P.leafDark, [0, 0.09, 0.18, 0.3, 0.5, 0.75, 1].map(P3), 0.0011, 14, 4); const n = Math.round(L / 0.016); for (let i = 0; i < n; i++) { const [X, Yy, Zz] = P3(0.12 + (0.88 * i) / n), s = i % 2 ? 1 : -1; leafAt(g, i % 3 ? P.leaf : P.leaf2, X, Yy, Zz, 0.021 + 0.008 * r(), 0.015 + 0.004 * r(), 0.4 + 0.5 * r(), s * 0.5, s * (1.9 + 0.5 * r())); } }
}

const lamps = (P, plan) => { const g = new THREE.Group(), { x, z1, end } = plan.island; chandelier(g, P, x + 0.02, z1 + 0.1, 0.82, 3); chandelier(g, P, x - 0.02, end - 0.62, 0.72, 8); return g; };
/** The whole kitchen as groups: the room first, then what stands in it. */
export function buildGrand(P, plan) {
  const shell = walls(P, plan); fittings(P, plan, shell); return { shell, parts: [...furniture(P, plan), lamps(P, plan)] };
}
const furniture = (P, plan) => [backRun(P, plan), leftRun(P, plan), rightRun(P, plan), island(P, plan)];
/** The same kitchen inside a house that has its own walls, floor and ceiling. up: where things on the ceiling go. */
export function furnishGrand(P, plan, room, up) { fittings(P, plan, room, up); room.add(...furniture(P, plan), lamps(P, plan)); }
