// Wardrobes and walk-in closets: full-height runs with hanging, shelves, drawers and shoes,
// glass / open / door / sliding fronts, interior LED, and an optional display island.
// Run-local coordinates: x along the run (0..L), z from the wall (0) to the front (WD).
import * as THREE from '/vendor/three.module.min.js';
import { box, rbox, mesh, planeGeo, cylGeo, sphGeo, torGeo, RUG_Y } from './kit.js';
import { turned } from './decor.js';
import { garmentGeo, shoeGeo, soleGeo } from './clothes.js';
import { front, H, FRONT_T, GAP } from './builders.js';
import { sumW } from './layout.js';

export const WD = 0.6, TOP = 2.4;
const T = 0.018, BASE = 0.08;

// deterministic pseudo-random so a design always looks the same
const rnd = (seed) => { let s = Math.floor(seed * 9973) % 2147483647 || 7; return () => ((s = (s * 16807) % 2147483647) / 2147483647); };

function rail(g, P, x0, x1, y) {
  mesh(g, cylGeo(0.011, 0.011, x1 - x0, 20), P.chrome, (x0 + x1) / 2, y, WD * 0.5, { rot: [0, 0, Math.PI / 2] });
}
function garments(g, P, x0, x1, y, len, seed) {
  rail(g, P, x0 + 0.01, x1 - 0.01, y);
  const r = rnd(seed), n = Math.max(1, Math.floor((x1 - x0 - 0.06) / 0.058));
  for (let k = 0; k < n; k++) {
    const h = len * (0.8 + r() * 0.2), x = x0 + 0.045 + k * ((x1 - x0 - 0.09) / Math.max(1, n - 1)), kind = Math.floor(r() * 5), long = len > 1;
    const m = mesh(g, garmentGeo(kind, long), P.cloth[Math.floor(r() * P.cloth.length)], x, y - 0.045, WD * 0.5); m.scale.set(1, h, 0.94 + r() * 0.1); m.rotation.y = (r() - 0.5) * 0.22;
    mesh(g, torGeo(0.016, 0.0016, 6, 16, Math.PI * 1.3), P.chrome, x, y - 0.002, WD * 0.5, { rot: [0, Math.PI / 2, 0] }); mesh(g, cylGeo(0.0016, 0.0016, 0.04, 6), P.chrome, x, y - 0.036, WD * 0.5);
  }
}
function stacks(g, P, cx, w, y, seed) {
  const r = rnd(seed), sw = Math.min(0.3, w / 2 - 0.06);
  for (const sx of [-1, 1]) for (let j = 0, n = 2 + Math.floor(r() * 3), yy = y + 0.001; j < n; j++) {
    const t = 0.03 + r() * 0.008, a = sw - r() * 0.018, b = 0.27 - r() * 0.02, x = cx + sx * (w / 4) + (r() - 0.5) * 0.008, z = 0.31 + (r() - 0.5) * 0.01, m = P.cloth[Math.floor(r() * P.cloth.length)];
    rbox(g, a, t, b, m, x, yy + t / 2, z, {}, t * 0.46); yy += t * 0.985; // folded knitwear: soft, round-edged
  }
}
function shoes(g, P, cx, w, y, seed) {
  const r = rnd(seed), n = Math.max(1, Math.floor((w - 0.06) / 0.2));
  for (let k = 0; k < n; k++) {
    const x = n > 1 ? cx - (w - 0.06) / 2 + 0.1 + k * ((w - 0.06 - 0.2) / (n - 1)) : cx, kind = Math.floor(r() * 3), m = r() < 0.45 ? P.leather : P.cloth[Math.floor(r() * P.cloth.length)];
    for (const s of [-1, 1]) { const o = mesh(g, shoeGeo(kind), kind === 0 ? m : P.leather === m ? m : P.cloth[3], x + s * 0.048, y, 0.33); o.scale.x = s; const sole = mesh(g, soleGeo(kind), kind === 0 ? P.ceramic : P.plinth, x + s * 0.048, y, 0.33); sole.scale.x = s; }
  }
}
function shelf(g, P, cx, w, y) { box(g, w - T, 0.018, WD - 0.04, P.carcass, cx, y, (WD - 0.04) / 2 + 0.01); }

/** Inside of one section; drawers sit 4.5 cm back so glass doors can close over them. */
function section(g, P, kind, cx, w, seed) {
  const x0 = cx - w / 2 + T / 2, x1 = cx + w / 2 - T / 2;
  if (kind === 'long') garments(g, P, x0, x1, 1.98, 1.25, seed);
  else if (kind === 'hang') { garments(g, P, x0, x1, 1.98, 0.78, seed); shelf(g, P, cx, w, 1.08); garments(g, P, x0, x1, 1.02, 0.72, seed + 1); }
  else if (kind === 'shelves') for (const [i, y] of [0.42, 0.78, 1.14, 1.5, 1.86].entries()) { shelf(g, P, cx, w, y); stacks(g, P, cx, w, y + 0.009, seed + i); }
  else if (kind === 'drawers') {
    const hs = [0.2, 0.2, 0.24];
    let y = BASE + T + 0.01;
    for (const h of hs) { front(g, P, w - 0.03, h, cx, y + h / 2, WD - 0.045, 'drawer'); y += h; }
    for (const [i, sy] of [1.05, 1.45, 1.85].entries()) { shelf(g, P, cx, w, sy); stacks(g, P, cx, w, sy + 0.009, seed + 3 + i); }
  } else if (kind === 'shoes') {
    for (const [i, y] of [0.28, 0.52, 0.76, 1.0, 1.24].entries()) { shelf(g, P, cx, w, y); shoes(g, P, cx, w, y + 0.009, seed + i); }
    shelf(g, P, cx, w, 1.62); stacks(g, P, cx, w, 1.629, seed + 9);
  }
  // top shelf with lidded boxes
  const r = rnd(seed + 5);
  for (const sx of [-1, 1]) if (r() < 0.8) {
    const bw = Math.min(0.3, w / 2 - 0.05), h = 0.13 + r() * 0.05, m = r() < 0.5 ? P.leather : P.cloth[Math.floor(r() * P.cloth.length)], x = cx + sx * (w / 4), y = 2.1245;
    rbox(g, bw - 0.008, h, 0.29, m, x, y + h / 2, 0.32, {}, 0.004); rbox(g, bw, 0.034, 0.298, m, x, y + h, 0.32, {}, 0.005); box(g, 0.07, 0.016, 0.002, P.wframe, x, y + h * 0.5, 0.466);
  }
}

function glassDoors(g, P, cx, w, h, y) {
  const leaves = w >= 0.75 ? [[cx - w / 4, w / 2, 1], [cx + w / 4, w / 2, -1]] : [[cx, w, 1]];
  for (const [lx, lw, side] of leaves) {
    const fw = lw - GAP * 2, fh = h - GAP * 2, f = 0.022, z = WD + FRONT_T / 2;
    rbox(g, fw, f, FRONT_T, P.wframe, lx, y + fh / 2 - f / 2, z, {}, 0.004); rbox(g, fw, f, FRONT_T, P.wframe, lx, y - fh / 2 + f / 2, z, {}, 0.004);
    rbox(g, f, fh - 2 * f, FRONT_T, P.wframe, lx - fw / 2 + f / 2, y, z, {}, 0.004); rbox(g, f, fh - 2 * f, FRONT_T, P.wframe, lx + fw / 2 - f / 2, y, z, {}, 0.004);
    mesh(g, planeGeo(fw - 2 * f, fh - 2 * f), P.clearGlass, lx, y, z, { shadow: false, receive: false });
    rbox(g, 0.014, 0.55, 0.022, P.wframe, lx + side * (fw / 2 - 0.05), y, WD + FRONT_T + 0.012, {}, 0.005); // long pull
  }
}

/** One wardrobe run. Returns the group, its length and the strip used for the interior area light. */
export function buildWardrobeRun(run, P, design) {
  const g = new THREE.Group(), units = run.units, L = sumW(units), fronts = design.wfront;
  const inside = fronts === 'glass' || fronts === 'open';
  box(g, L, BASE, WD - 0.05, P.plinth, L / 2, BASE / 2, (WD - 0.05) / 2);
  box(g, L, T, WD, P.carcass, L / 2, BASE + T / 2, WD / 2);
  box(g, L, T, WD, P.carcass, L / 2, TOP - T / 2, WD / 2);
  box(g, L, TOP - BASE, 0.012, P.carcass, L / 2, (TOP + BASE) / 2, 0.006);
  box(g, L, H.ceil - TOP, WD + 0.02, P.bulkhead, L / 2, (H.ceil + TOP) / 2, (WD + 0.02) / 2, { shadow: false });
  const fh = TOP - BASE - 0.02, fy = BASE + 0.01 + fh / 2;
  let x = 0;
  units.forEach(([kind, w], i) => {
    const cx = x + w / 2;
    box(g, T, TOP - BASE, WD, P.carcass, i ? x : T / 2, (TOP + BASE) / 2, WD / 2);
    if (inside) {
      section(g, P, kind, cx, w, i * 1.7 + (run.role === 'left' ? 31 : 0));
      shelf(g, P, cx, w, 2.115);
    }
    if (fronts === 'glass') glassDoors(g, P, cx, w, fh, fy);
    else if (fronts === 'slab') {
      // tall doors: long pulls at the meeting edges ('tallL' = pull on the right edge)
      if (w >= 0.75) { front(g, P, w / 2, fh, cx - w / 4, fy, WD, 'tallL'); front(g, P, w / 2, fh, cx + w / 4, fy, WD, 'tallR'); }
      else front(g, P, w, fh, cx, fy, WD, i % 2 ? 'tallR' : 'tallL');
    }
    x += w;
  });
  box(g, T, TOP - BASE, WD, P.carcass, L - T / 2, (TOP + BASE) / 2, WD / 2);
  if (fronts === 'sliding') { // big panels in two tracks, one per pair of sections
    let px = 0, k = 0;
    while (px < L - 0.01) {
      const pw = Math.min(L - px, units[k] ? units[k][1] + (units[k + 1] ? units[k + 1][1] : 0) : L - px);
      const lane = (k / 2) % 2, z = lane ? WD + 0.045 : WD + 0.016; // alternate front / back track
      rbox(g, pw + 0.02, fh, 0.022, P.front, px + pw / 2, fy, z, {}, 0.004);
      box(g, 0.012, 1.3, 0.008, P.wframe, px + (lane ? 0.05 : pw - 0.05), fy, z + 0.014, { shadow: false });
      px += pw; k += 2;
    }
  }
  if (inside) box(g, L - 0.06, 0.008, 0.012, P.led, L / 2, TOP - T - 0.006, WD - 0.06, { shadow: false });
  return { group: g, L, strips: inside ? [[0.04, L - 0.04]] : [], stripY: TOP - T - 0.014, stripZ: WD - 0.1 };
}

/** Display island with a glass top over a velvet tray, a pouf and a rug. World coordinates. */
export function buildWardrobeIsland(P, { x, z, len }) {
  const g = new THREE.Group(), d = 0.62, h = 0.88;
  mesh(g, planeGeo(len + 1.4, 2.1), P.rug, x, RUG_Y, z + 0.25, { shadow: false, rot: [-Math.PI / 2, 0, 0] });
  box(g, len, 0.08, d - 0.06, P.plinth, x, 0.04, z);
  box(g, len, h - 0.1, d, P.carcass, x, (h + 0.08) / 2 - 0.01, z);
  const n = Math.max(2, Math.round(len / 0.6)), cw = len / n;
  for (let i = 0; i < n; i++) for (const [hh, yy] of [[0.24, 0.22], [0.24, 0.46], [0.22, 0.69]]) front(g, P, cw, hh, x - len / 2 + cw * (i + 0.5), yy, z + d / 2, 'drawer');
  box(g, len - 0.08, 0.012, d - 0.1, P.velvet, x, h - 0.03, z);
  const r = rnd(len * 7);
  for (let k = 0; k < 6; k++) mesh(g, cylGeo(0.022, 0.022, 0.012, 20), k % 2 ? P.wframe : P.chrome, x - len / 2 + 0.15 + r() * (len - 0.3), h - 0.018, z - 0.18 + r() * 0.36, { shadow: false });
  for (const dz of [-d / 2 + 0.01, d / 2 - 0.01]) box(g, len, 0.03, 0.02, P.wframe, x, h - 0.015, z + dz);
  for (const dx of [-len / 2 + 0.01, len / 2 - 0.01]) box(g, 0.02, 0.03, d, P.wframe, x + dx, h - 0.015, z);
  box(g, len - 0.02, 0.012, d - 0.02, P.clearGlass, x, h + 0.004, z, { shadow: false, receive: false });
  mesh(g, turned('pouf', [[0, 0.03], [0.205, 0.03], [0.226, 0.045], [0.232, 0.08], [0.231, 0.33], [0.226, 0.345], [0.233, 0.36], [0.231, 0.4], [0.214, 0.425], [0.15, 0.44], [0, 0.445]], 64, 3), P.fabric, x + len / 2 + 0.55, 0, z + 0.55);
  mesh(g, cylGeo(0.235, 0.235, 0.03, 32), P.wframe, x + len / 2 + 0.55, 0.015, z + 0.55);
  return g;
}

/** The middle of a closet without an island: a rug, and three globes close under the ceiling, high enough to walk below. World coordinates. */
export function buildWardrobeCentre(P, { x, z, len }, C = H.ceil) {
  const g = new THREE.Group();
  mesh(g, planeGeo(len + 1.0, 1.9), P.rug, x, RUG_Y, z, { shadow: false, rot: [-Math.PI / 2, 0, 0] });
  mesh(g, cylGeo(0.17, 0.17, 0.022, 56), P.wframe, x, C - 0.011, z, { shadow: false });
  for (const [a, hang, r] of [[0.5, 0.22, 0.11], [2.6, 0.32, 0.12], [4.7, 0.27, 0.1]]) {
    const px = x + Math.cos(a) * 0.2, pz = z + Math.sin(a) * 0.2, y = C - hang; // each globe hangs on a slim rod from an arm of the canopy
    const arm = cylGeo(0.005, 0.005, 0.2, 10); mesh(g, arm, P.wframe, x + Math.cos(a) * 0.1, C - 0.03, z + Math.sin(a) * 0.1, { shadow: false, rot: [Math.PI / 2, 0, a - Math.PI / 2] });
    mesh(g, cylGeo(0.005, 0.005, hang - r - 0.025, 10), P.wframe, px, C - 0.025 - (hang - r - 0.025) / 2, pz, { shadow: false });
    mesh(g, cylGeo(0.034, 0.04, 0.026, 28), P.wframe, px, y + r + 0.004, pz, { shadow: false });
    mesh(g, sphGeo(r, 40, 28), P.opal, px, y, pz, { shadow: false });
  }
  return g;
}

/** Full-length mirror on the left wall. */
export function buildMirror(P, z) {
  const g = new THREE.Group();
  rbox(g, 0.03, 1.86, 0.8, P.wframe, 0.016, 1.05, z, {}, 0.01);
  mesh(g, planeGeo(0.72, 1.78), P.mirror, 0.033, 1.05, z, { shadow: false, rot: [0, Math.PI / 2, 0] });
  return g;
}
