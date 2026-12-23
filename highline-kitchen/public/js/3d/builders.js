// Cabinet runs, worktops, appliances and hoods. Built in run-local space:
// x along the run (0..L), cabinet back at z=0 (wall), fronts facing +z.
import * as THREE from '/vendor/three.module.min.js';
import { boxGeo, box, rbox, mesh, cylGeo, sphGeo, torGeo, planeGeo, circleGeo } from './kit.js';
import { shelfDecor, counterDecor, stool } from './decor.js';

export const H = { plinth: 0.1, base: 0.87, wallBottom: 1.45, wallTop: 2.35, ceil: 2.75, sill: 1.1, winTop: 2.2 };
export const DEPTH = 0.58, WALL_DEPTH = 0.36, FRONT_T = 0.019, GAP = 0.0012;
export const sumW = (m) => m.reduce((a, [, w]) => a + w, 0);
const topT = (P) => (P.st.crown ? 0.04 : 0.03);

// ---------- fronts & handles ----------
// kind 'none': a plain panel; 'pull': a door that opens outward or tips, with its handle lying along the top like a drawer's
export function handle(g, P, kind, fw, fh, cx, cy, zf) {
  if (kind === 'none') return;
  const hs = P.st.handle, z = zf + FRONT_T, top = kind.startsWith('wall'), lying = kind === 'drawer' || kind === 'pull';
  const side = kind.endsWith('L') ? 1 : -1; // hinge side opposite to handle
  if (hs === 'flat') { // square black bar on two feet
    const len = 0.16, t = 0.0105, off = 0.03, hx = lying ? cx : cx + side * (fw / 2 - 0.042), hy = lying ? cy + fh / 2 - 0.05 : top ? cy - fh / 2 + len / 2 + 0.06 : kind.startsWith('tall') ? cy - fh * 0.06 : cy + fh / 2 - len / 2 - 0.05;
    rbox(g, lying ? len : t, lying ? t : len, t, P.handle, hx, hy, z + off - t / 2, {}, 0.0015);
    for (const s of [-1, 1]) rbox(g, t, t, off - t, P.handle, hx + (lying ? s * (len / 2 - t / 2) : 0), hy + (lying ? 0 : s * (len / 2 - t / 2)), z + (off - t) / 2, {}, 0.001);
  } else if (hs === 'bar') {
    const horiz = lying;
    const len = horiz ? Math.min(0.36, fw * 0.6) : Math.min(kind.startsWith('tall') ? 0.5 : 0.22, fh * 0.45);
    const hx = horiz ? cx : cx + side * (fw / 2 - 0.04);
    const hy = horiz ? cy + fh / 2 - 0.045 : top ? cy - fh / 2 + len / 2 + 0.04 : kind.startsWith('tall') ? cy : cy + fh / 2 - len / 2 - 0.05;
    const bar = mesh(g, cylGeo(0.006, 0.006, len, 12), P.handle, hx, hy, z + 0.03, { shadow: false, rot: horiz ? [0, 0, Math.PI / 2] : [0, 0, 0] });
    bar.castShadow = true;
    for (const s of [-1, 1]) mesh(g, cylGeo(0.004, 0.004, 0.03, 8), P.handle, hx + (horiz ? s * (len / 2 - 0.02) : 0), hy + (horiz ? 0 : s * (len / 2 - 0.02)), z + 0.015, { shadow: false, rot: [Math.PI / 2, 0, 0] });
  } else if (hs === 'knob') {
    const kx = lying ? cx : cx + side * (fw / 2 - 0.05);
    const ky = kind === 'drawer' ? cy : kind === 'pull' ? cy + fh / 2 - 0.06 : top ? cy - fh / 2 + 0.07 : cy + fh / 2 - 0.08;
    mesh(g, sphGeo(0.015, 16, 12), P.handle, kx, ky, z + 0.025, { shadow: false });
    mesh(g, cylGeo(0.006, 0.009, 0.02, 10), P.handle, kx, ky, z + 0.01, { shadow: false, rot: [Math.PI / 2, 0, 0] });
  } else if (hs === 'edge') {
    const ey = top ? cy - fh / 2 + 0.006 : cy + fh / 2 - 0.006;
    box(g, fw - 0.002, 0.012, 0.014, P.accent, cx, ey, z + 0.004, { shadow: false });
  } else { // handleless: J-groove shadow line
    box(g, fw, 0.014, 0.006, P.shadow, cx, top ? cy - fh / 2 + 0.007 : cy + fh / 2 - 0.007, z - 0.002, { shadow: false });
  }
}

/** Bead round a door panel, w × h: from the frame's edge a small step, then a slope down to the panel (z = 0). */
const BEAD = [[0, 0.0084], [0, 0.0056], [0.0035, 0.005], [0.0085, 0.0026], [0.0115, 0]], beads = new Map();
function mouldingGeo(w, h) {
  const key = w.toFixed(4) + '|' + h.toFixed(4); if (beads.has(key)) return beads.get(key);
  const pos = [], nor = [], idx = [], ring = ([d, z]) => [[-w / 2 + d, -h / 2 + d, z], [w / 2 - d, -h / 2 + d, z], [w / 2 - d, h / 2 - d, z], [-w / 2 + d, h / 2 - d, z]], IN = [[0, 1], [-1, 0], [0, -1], [1, 0]];
  for (let s = 0; s + 1 < BEAD.length; s++) {
    const a = ring(BEAD[s]), b = ring(BEAD[s + 1]), run = BEAD[s + 1][0] - BEAD[s][0], drop = BEAD[s][1] - BEAD[s + 1][1], len = Math.hypot(run, drop);
    for (let k = 0; k < 4; k++) { const n = pos.length / 3, j = (k + 1) % 4; pos.push(...a[k], ...a[j], ...b[j], ...b[k]); for (let q = 0; q < 4; q++) nor.push(IN[k][0] * drop / len, IN[k][1] * drop / len, run / len); idx.push(n, n + 1, n + 2, n, n + 2, n + 3); }
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); geo.setIndex(idx); beads.set(key, geo); return geo;
}

export function front(g, P, w, h, cx, cy, zf, kind = 'doorR', m = P.front) {
  const fw = w - GAP * 2, fh = h - GAP * 2;
  if (P.st.door === 'shaker' && fh > 0.1) {
    const rail = Math.min(0.07, fw * 0.16, fh * 0.22);
    rbox(g, fw, fh, FRONT_T * 0.55, m, cx, cy, zf + FRONT_T * 0.28, {}, 0.002);
    const zr = zf + FRONT_T * 0.6;
    rbox(g, fw, rail, FRONT_T * 0.8, m, cx, cy + fh / 2 - rail / 2, zr, {}, 0.005);
    rbox(g, fw, rail, FRONT_T * 0.8, m, cx, cy - fh / 2 + rail / 2, zr, {}, 0.005);
    rbox(g, rail, fh - rail * 2, FRONT_T * 0.8, m, cx - fw / 2 + rail / 2, cy, zr, {}, 0.005);
    rbox(g, rail, fh - rail * 2, FRONT_T * 0.8, m, cx + fw / 2 - rail / 2, cy, zr, {}, 0.005);
    mesh(g, mouldingGeo(fw - rail * 2, fh - rail * 2), m, cx, cy, zf + FRONT_T * 0.555); // the shaped bead between frame and panel
  } else {
    rbox(g, fw, fh, FRONT_T, m, cx, cy, zf + FRONT_T / 2, {}, 0.0028);
  }
  handle(g, P, kind, fw, fh, cx, cy, zf);
}
/** Cabinet body from y0 to y1, with the dark behind the door gaps on its face. */
export function body(g, P, w, y0, y1, cx, d, m = P.carcass) {
  box(g, w, y1 - y0, d - 0.004, m, cx, (y0 + y1) / 2, (d - 0.004) / 2); box(g, w - 0.003, y1 - y0 - 0.003, 0.003, P.gap, cx, (y0 + y1) / 2, d - 0.002, { shadow: false });
}
function doors(g, P, w, h, cx, cy, zf, prefix = 'door', m = P.front) {
  if (w >= 0.75) { front(g, P, w / 2, h, cx - w / 4, cy, zf, prefix + 'R', m); front(g, P, w / 2, h, cx + w / 4, cy, zf, prefix + 'L', m); }
  else front(g, P, w, h, cx, cy, zf, prefix + 'R', m);
}

// ---------- appliances ----------
export function faucet(g, P, x, y, z) {
  const mat = P.st.handleColor === '#d4af37' || P.st.handleColor === '#c9a55c' ? P.accent : P.st.finish === 'matte' || P.st.finish === 'wood' ? P.darkSteel : P.chrome;
  mesh(g, cylGeo(0.026, 0.03, 0.05, 20), mat, x, y + 0.025, z);
  const curve = new THREE.CatmullRomCurve3([[0, 0.04, 0], [0, 0.3, 0], [0, 0.39, 0.06], [0, 0.36, 0.17], [0, 0.29, 0.2]].map((p) => new THREE.Vector3(...p)));
  const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 40, 0.012, 12, false), mat);
  tube.position.set(x, y, z); tube.castShadow = true; g.add(tube);
  mesh(g, cylGeo(0.006, 0.006, 0.09, 8), mat, x + 0.045, y + 0.08, z, { rot: [0, 0, -0.9] });
}
export function sinkBasin(g, P, cx, ctTop, zc, w = 0.52, d = 0.4, depth = 0.2) {
  mesh(g, boxGeo(w, depth, d), P.basin, cx, ctTop - depth / 2, zc, { shadow: false });
  mesh(g, circleGeo(0.03, 20), P.darkSteel, cx, ctTop - depth + 0.002, zc, { rot: [-Math.PI / 2, 0, 0], shadow: false });
}
function hob(g, P, cx, ctTop, zc) {
  rbox(g, 0.62, 0.006, 0.52, P.blackGlass, cx, ctTop + 0.003, zc, { shadow: false }, 0.003);
  for (const [dx, dz, r] of [[-0.15, -0.11, 0.1], [0.15, -0.11, 0.08], [-0.15, 0.12, 0.08], [0.15, 0.12, 0.1]])
    mesh(g, torGeo(r, 0.0025, 6, 48), P.darkSteel, cx + dx, ctTop + 0.0065, zc + dz, { rot: [-Math.PI / 2, 0, 0], shadow: false });
  box(g, 0.22, 0.001, 0.03, P.darkSteel, cx, ctTop + 0.0065, zc + 0.23, { shadow: false });
}
function oven(g, P, w, y0, h, cx, zf) {
  rbox(g, w - 0.02, h, FRONT_T, P.blackGlass, cx, y0 + h / 2, zf + FRONT_T / 2, {}, 0.004);
  box(g, w - 0.05, 0.04, 0.003, P.brushed, cx, y0 + h - 0.03, zf + FRONT_T + 0.001, { shadow: false });
  box(g, 0.08, 0.016, 0.002, P.display, cx, y0 + h - 0.03, zf + FRONT_T + 0.003, { shadow: false });
  mesh(g, cylGeo(0.008, 0.008, w - 0.14, 12), P.brushed, cx, y0 + h - 0.085, zf + FRONT_T + 0.03, { rot: [0, 0, Math.PI / 2] });
}

// ---------- worktop with optional cut-outs ----------
export function worktop(g, P, x0, x1, z0, z1, y, t, cuts = []) {
  const len = x1 - x0, dep = z1 - z0;
  const piece = (a, b, c, d) => {
    if (b - a < 0.005 || d - c < 0.005) return;
    const m = P.counterMat(b - a, d - c);
    m.map.offset.set((a - x0) / 1.6, (c - z0) / 0.8);
    rbox(g, b - a, t, d - c, m, (a + b) / 2, y - t / 2, (c + d) / 2, {}, 0.007); // ~2 px edge: a stable highlight, no shimmering dashes
  };
  let cursor = x0;
  for (const c of cuts.sort((p, q) => p.x0 - q.x0)) {
    piece(cursor, c.x0, z0, z1); piece(c.x0, c.x1, z0, c.z0); piece(c.x0, c.x1, c.z1, z1); cursor = c.x1;
  }
  piece(cursor, x1, z0, z1);
  return { len, dep };
}

// ---------- hoods ----------
function hood(g, P, type, cx, w) {
  const yb = H.wallBottom + 0.1;
  if (type === 'chimney') {
    rbox(g, w - 0.04, 0.07, 0.5, P.brushed, cx, yb, 0.25, {}, 0.01);
    box(g, w - 0.1, 0.004, 0.44, P.darkSteel, cx, yb - 0.037, 0.25, { shadow: false });
    rbox(g, 0.3, H.wallTop - yb - 0.035, 0.26, P.brushed, cx, (H.wallTop + yb + 0.035) / 2, 0.13, {}, 0.004);
  } else if (type === 'canopy') {
    const hb = yb - 0.03;
    rbox(g, w - 0.02, 0.14, 0.52, P.front, cx, hb, 0.26, {}, 0.006);
    box(g, w + 0.02, 0.03, 0.54, P.front, cx, hb + 0.085, 0.27); // crown band
    const ht = H.wallTop - (hb + 0.1);
    // 4-sided cylinder rotated 45deg = square frustum; scale the holder (after rotation) to a rectangle
    const frustum = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.5, ht, 4, 1), P.front);
    frustum.rotation.y = Math.PI / 4; frustum.castShadow = true; frustum.receiveShadow = true;
    const holder = new THREE.Group(); holder.add(frustum);
    holder.scale.set((w - 0.08) / (0.5 * Math.SQRT2), 1, 0.46 / (0.5 * Math.SQRT2));
    holder.position.set(cx, hb + 0.1 + ht / 2, 0.23); g.add(holder);
    box(g, w - 0.1, 0.004, 0.42, P.darkSteel, cx, hb - 0.072, 0.26, { shadow: false });
  }
}

// ---------- the run ----------
/**
 * run: { modules:[[type,w]], wall:boolean, island?, peninsula?, window?:boolean, role }
 * Returns a THREE.Group in run-local space.
 */
/** Join touching [a,b] spans (under-cabinet LED pieces) into continuous strips. */
function mergeSpans(spans) {
  const out = [];
  for (const [a, b] of spans) { const last = out[out.length - 1]; if (last && a - last[1] < 0.06) last[1] = b; else out.push([a, b]); }
  return out;
}

/** Wall unit with glass doors: open carcass, lit back, shelves with dishes, thin metal frames. */
function glassUnit(g, P, w, wh, cx, wy, seed) {
  const t = 0.018, D = WALL_DEPTH, yb = wy - wh / 2, yt = wy + wh / 2;
  box(g, w, wh, 0.012, P.carcass, cx, wy, 0.006);                                   // back
  for (const sx of [-1, 1]) box(g, t, wh, D, P.carcass, cx + sx * (w / 2 - t / 2), wy, D / 2);
  box(g, w, t, D, P.carcass, cx, yb + t / 2, D / 2); box(g, w, t, D, P.carcass, cx, yt - t / 2, D / 2);
  box(g, w - 0.06, 0.008, 0.012, P.led, cx, yt - t - 0.005, D - 0.05, { shadow: false });
  const shelfYs = [yb + t, yb + wh * 0.36, yb + wh * 0.68];
  shelfYs.forEach((sy, i) => {
    if (i) box(g, w - 2 * t, 0.014, D - 0.04, P.carcass, cx, sy, (D - 0.04) / 2 + 0.012);
    shelfDecor(g, P, cx, sy + (i ? 0.007 : 0), D * 0.5, w - 0.08, seed + i * 0.37);
  });
  const frame = P.st.handleColor === '#d4af37' || P.st.handleColor === '#c9a55c' || P.st.handleColor === '#b08d57' ? P.accent : P.frame;
  const leaves = w >= 0.75 ? [[cx - w / 4, w / 2, 'R'], [cx + w / 4, w / 2, 'L']] : [[cx, w, 'R']];
  for (const [lx, lw, side] of leaves) {
    const fw = lw - GAP * 2, fh = wh - GAP * 2, f = 0.022, z = D + FRONT_T / 2;
    rbox(g, fw, f, FRONT_T, frame, lx, wy + fh / 2 - f / 2, z, {}, 0.004); rbox(g, fw, f, FRONT_T, frame, lx, wy - fh / 2 + f / 2, z, {}, 0.004);
    rbox(g, f, fh - 2 * f, FRONT_T, frame, lx - fw / 2 + f / 2, wy, z, {}, 0.004); rbox(g, f, fh - 2 * f, FRONT_T, frame, lx + fw / 2 - f / 2, wy, z, {}, 0.004);
    mesh(g, planeGeo(fw - 2 * f, fh - 2 * f), P.clearGlass, lx, wy, z, { shadow: false, receive: false });
    if (P.st.handle !== 'none') handle(g, P, 'wall' + side, fw, fh, lx, wy, D);
  }
}

export function buildRun(run, P) {
  const g = new THREE.Group();
  const L = sumW(run.modules), t = topT(P), ctTop = H.base + t, zf = DEPTH;
  const st = P.st;
  const wallUnits = run.wall;
  let x = 0;
  const cuts = [], strips = [];
  const wallIdx = !run.wall ? [] : run.modules.map(([ty], i) => [ty, i]).filter(([ty, i]) => !ty.startsWith('tall') && !(ty === 'hob' && st.hood !== 'integrated')
    && !(st.shelves && (ty === 'drawers' || ty === 'dish')) && !(ty === 'sink' && run.window)).map(([, i]) => i);
  const glassMode = P.design.glass || 'none';
  const glassAt = new Set(glassMode === 'full' ? wallIdx : glassMode === 'accent' && wallIdx.length >= 2 ? [wallIdx[0], wallIdx[wallIdx.length - 1]] : glassMode === 'accent' ? wallIdx : []);
  run.modules.forEach(([type, w], idx) => {
    const cx = x + w / 2, tall = type.startsWith('tall'), under = st.crown ? 0.058 : 0; // doors end below the cornice
    const topY = tall ? H.wallTop : type === 'sink' ? H.base - 0.2 : H.base;
    box(g, w, H.plinth, DEPTH - 0.06, P.plinth, cx, H.plinth / 2, (DEPTH - 0.06) / 2);
    body(g, P, w, H.plinth, topY, cx, DEPTH);
    const y0 = H.plinth, baseH = H.base - y0 - 0.004;

    if (type === 'drawers' || type === 'hob') {
      const hs = type === 'hob' ? [baseH / 2, baseH / 2] : [baseH * 0.48, baseH * 0.3, baseH * 0.22];
      let y = y0; for (const h of hs) { front(g, P, w, h, cx, y + h / 2, zf, 'drawer'); y += h; }
    } else if (type === 'tall-fridge') {
      const lh = 1.32, uh = topY - y0 - lh - under;
      front(g, P, w, lh, cx, y0 + lh / 2, zf, 'tallR'); front(g, P, w, uh, cx, y0 + lh + uh / 2, zf, 'doorR');
    } else if (type === 'tall-oven') {
      front(g, P, w, 0.3, cx, y0 + 0.15, zf, 'drawer');
      front(g, P, w, 0.3, cx, y0 + 0.45, zf, 'drawer');
      oven(g, P, w, y0 + 0.6, 0.6, cx, zf);
      rbox(g, w - 0.02, 0.38, FRONT_T, P.blackGlass, cx, y0 + 1.4, zf + FRONT_T / 2, {}, 0.004);
      box(g, 0.06, 0.012, 0.002, P.display, cx + w / 2 - 0.09, y0 + 1.53, zf + FRONT_T + 0.001, { shadow: false });
      const rest = topY - (y0 + 1.6) - under;
      front(g, P, w, rest, cx, y0 + 1.6 + rest / 2, zf, 'doorR');
    } else if (type === 'dish') {
      front(g, P, w, baseH, cx, y0 + baseH / 2, zf, 'drawer');
    } else {
      doors(g, P, w, baseH, cx, y0 + baseH / 2, zf);
    }

    if (type === 'sink') {
      cuts.push({ x0: cx - 0.27, x1: cx + 0.27, z0: 0.1, z1: 0.5 });
      sinkBasin(g, P, cx, ctTop, 0.3, 0.54, 0.4);
      faucet(g, P, cx, ctTop, 0.055);
    }
    if (type === 'hob') hob(g, P, cx, ctTop, 0.3);

    // above the worktop
    if (wallUnits && !tall) {
      const wh = H.wallTop - H.wallBottom, wy = (H.wallTop + H.wallBottom) / 2;
      const shelves = st.shelves && (type === 'drawers' || type === 'dish');
      const hoodHere = type === 'hob' && st.hood !== 'integrated';
      const windowHere = type === 'sink' && run.window;
      if (hoodHere) hood(g, P, st.hood, cx, w);
      else if (shelves) {
        for (const sy of [1.62, 2.02]) {
          rbox(g, w - 0.04, 0.04, 0.26, P.oak, cx, sy, 0.13, {}, 0.004);
          shelfDecor(g, P, cx, sy + 0.02, 0.13, w - 0.06, idx + sy);
        }
      } else if (!windowHere) {
        const glass = glassAt.has(idx);
        if (glass) glassUnit(g, P, w, wh, cx, wy, idx + x);
        else { body(g, P, w, H.wallBottom, H.wallTop, cx, WALL_DEPTH, P.upper); doors(g, P, w, wh - under, cx, wy - under / 2, WALL_DEPTH, 'wall', P.upper); }
        if (type === 'hob') box(g, w - 0.02, 0.012, 0.3, P.brushed, cx, H.wallBottom - 0.007, 0.2, { shadow: false }); // slim hood visor
        // under-cabinet LED strip
        box(g, w - 0.04, 0.01, 0.015, P.led, cx, H.wallBottom - 0.006, WALL_DEPTH - 0.04, { shadow: false });
        strips.push([x + 0.02, x + w - 0.02]);
      }
      // backsplash slab (full height behind hood/shelves, below the window otherwise)
      const bTop = windowHere ? H.sill : hoodHere || shelves ? H.wallTop : H.wallBottom;
      const bh = bTop - ctTop;
      const m = P.counterMat(w, bh); m.map.offset.set(x / 1.6, 0);
      box(g, w, bh, 0.012, m, cx, ctTop + bh / 2, 0.006, { shadow: false });
      if (type === 'corner' && !idx) box(g, 0.012, bh, DEPTH, P.counterMat(DEPTH, bh), 0.006, ctTop + bh / 2, DEPTH / 2, { shadow: false }); // round the corner, to where the side run's slab begins
      if (windowHere) { const sm = P.counterMat(w * 0.95, 0.12); rbox(g, 0.9, 0.025, 0.16, sm, cx, H.sill + 0.012, 0.03, {}, 0.004); }
    }
    if (st.crown && (tall || (wallUnits && type !== 'sink' && !(st.shelves && (type === 'drawers' || type === 'dish')) && !(type === 'hob' && st.hood !== 'integrated'))))
      box(g, w, 0.06, (tall ? DEPTH : WALL_DEPTH) + 0.025, P.front, cx, H.wallTop - 0.03, ((tall ? DEPTH : WALL_DEPTH) + 0.025) / 2);
    x += w;
  });

  // worktop over the non-tall span
  let s = 0, e = L;
  for (const [t2, w2] of run.modules) { if (!t2.startsWith('tall')) break; s += w2; }
  for (let i = run.modules.length - 1; i >= 0 && run.modules[i][0].startsWith('tall'); i--) e -= run.modules[i][1];
  const seating = run.island || run.peninsula;
  const z0 = seating ? -(run.island ? 0.38 : 0.32) : 0, z1 = DEPTH + 0.025;
  const ex0 = run.island ? s - 0.03 : s, ex1 = seating ? e + 0.03 : e;
  worktop(g, P, ex0, ex1, z0, z1, ctTop, t, cuts);

  const waterfall = seating && (st.finish === 'gloss' || st.finish === 'matte');
  if (seating) {
    box(g, L, H.base - H.plinth, 0.02, P.front, L / 2, (H.base + H.plinth) / 2, -0.01); // finished back
    if (waterfall) {
      const wh = H.base;
      for (const xe of run.island ? [ex0 + t / 2, ex1 - t / 2] : [ex1 - t / 2]) {
        const m = P.counterMat(z1 - z0, wh);
        rbox(g, t, wh, z1 - z0, m, xe, wh / 2, (z0 + z1) / 2, {}, 0.003);
      }
    } else box(g, 0.02, H.base - H.plinth, z1 - z0, P.front, ex1 - 0.01, (H.base + H.plinth) / 2 - 0.002, (z0 + z1) / 2);
    const n = L > 2.2 ? 3 : 2;
    for (let i = 0; i < n; i++) stool(g, P, L * (i + 0.5) / n, z0 - 0.1, 0);
    counterDecor(g, P, run.role, L, ctTop, run);
  } else {
    // finished end panel at the open end
    box(g, 0.02, H.base - H.plinth + t, DEPTH + 0.02, P.front, L + 0.01, (H.base + H.plinth + t) / 2, DEPTH / 2);
    counterDecor(g, P, run.role, L, ctTop, run);
  }

  // toe-kick LED strip
  box(g, L - 0.04, 0.007, 0.012, P.toe, L / 2, H.plinth - 0.005, DEPTH - 0.035, { shadow: false, receive: false }); // under the cabinets' front edge, washing the floor
  if (seating) {
    box(g, L - 0.04, 0.007, 0.012, P.toe, L / 2, H.plinth - 0.005, -0.01, { shadow: false, receive: false });
  }

  // bulkhead (gypsum soffit) with downlights above wall runs
  if (run.wall) {
    box(g, L, H.ceil - H.wallTop, 0.62, P.bulkhead, L / 2, (H.ceil + H.wallTop) / 2, 0.31, { shadow: false });
    for (let sx = 0.45; sx < L - 0.2; sx += 0.9) {
      mesh(g, circleGeo(0.035, 20), P.spot, sx, H.wallTop - 0.001, 0.5, { rot: [Math.PI / 2, 0, 0], shadow: false, receive: false });
      mesh(g, torGeo(0.038, 0.004, 6, 24), P.spotRing, sx, H.wallTop - 0.002, 0.5, { rot: [Math.PI / 2, 0, 0], shadow: false });
    }
  }
  return { group: g, L, ctTop, strips: mergeSpans(strips) };
}
