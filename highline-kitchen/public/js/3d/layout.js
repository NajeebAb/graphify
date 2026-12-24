// Kitchen plan: which cabinet modules go on which wall, sized to the customer's wall lengths.
// Pure data (no Three.js) so it can be unit-tested in Node.
// World: back wall along x (z = 0), left wall along z (x = 0); 1 unit = 1 m.

export const sumW = (m) => m.reduce((a, [, w]) => a + w, 0);

/** Wall-length limits in cm, and defaults that reproduce the original showroom plans. */
export const SIZE = {
  wa: { min: 240, max: 540, def: 410, defStraight: 500 }, // main wall (window + sink)
  wb: { min: 190, max: 480, def: 310 },                   // side wall (L / U / island)
};
/** The big plan (kitchen on three walls, island and table) needs a big room. */
export const GRAND = { wa: { min: 440, max: 540, def: 530 }, wb: { min: 340, max: 480, def: 430 } };
export const sizeLimits = (k, layout) => (layout === 'grand' ? GRAND : SIZE)[k];
export const clampSize = (v, k, layout) => {
  const s = sizeLimits(k, layout), n = Math.round(Number(v));
  if (!Number.isFinite(n) || n <= 0) return k === 'wa' && layout === 'straight' ? s.defStraight : s.def;
  return Math.min(s.max, Math.max(s.min, n));
};

const FLEX = new Set(['drawers', 'dish', 'base']);
const MIN_W = 0.3, MAX_W = 1.0, ADD_W = 0.6;

/**
 * Fit a module list to a target run length (m): drop optional modules (in `dropOrder`) while too long,
 * add 'base'/'drawers' units while 0.6 m or more is left, then spread the remainder over the flexible units.
 */
export function fitRun(modules, target, dropOrder = []) {
  let mods = modules.map(([t, w]) => [t, w]);
  for (const t of dropOrder) {
    if (sumW(mods) <= target + 1e-6) break;
    const i = mods.findIndex(([ty]) => ty === t);
    if (i >= 0 && mods.length > 1) mods.splice(i, 1);
  }
  let add = 0;
  while (target - sumW(mods) >= ADD_W - 1e-6) mods.splice(mods.length - 1, 0, [add++ % 2 ? 'drawers' : 'base', ADD_W]);
  const flex = mods.filter(([t]) => FLEX.has(t));
  if (flex.length) {
    const rem = target - sumW(mods), each = rem / flex.length;
    for (const m of flex) m[1] = Math.min(MAX_W, Math.max(MIN_W, +(m[1] + each).toFixed(3)));
  }
  return mods;
}

const BACK = [['corner', 0.6], ['drawers', 0.6], ['sink', 0.9], ['dish', 0.6], ['hob', 0.8], ['base', 0.6]];
const BACK_STRAIGHT = [['tall-fridge', 0.7], ['tall-oven', 0.6], ['drawers', 0.6], ['sink', 0.9], ['dish', 0.6], ['hob', 0.8], ['base', 0.6]];
const LEFT = [['tall-fridge', 0.7], ['tall-oven', 0.6], ['drawers', 0.6], ['base', 0.6]];
const ISLAND = [['drawers', 0.6], ['base', 0.6], ['base', 0.6], ['drawers', 0.6]];
const PEN = [['base', 0.6], ['drawers', 0.6], ['base', 0.6], ['base', 0.6]];

/** Centre x of the sink in a run that starts at x0. */
const sinkCentre = (mods, x0 = 0) => { let x = x0; for (const [t, w] of mods) { if (t === 'sink') return x + w / 2; x += w; } return x0 + 1.65; };

/** The grand plan: everything that depends on the customer's sizes. a, b: back wall and side walls in metres. Its room is built by villa.js. */
export function grandPlan(a, b) {
  const mid = a / 2, z0 = 1.7, block = 0.92, table = Math.min(2.4, Math.max(1.8, b * 0.55)), wide = Math.min(1.28, a - 3.3), end = z0 + block + table;
  return { grand: { W: a, B: b, C: 3, Z: 7.2, mid, col: 0.94, island: { x: mid + 0.04, z0, z1: z0 + block, end, wide }, win: { z0: 1.32, z1: Math.min(2.98, b - 0.3), y0: 1.14, y1: 2.06 }, open: [[0.55, a * 0.43], [a * 0.57, a - 0.55]] },
    runs: [], windowX: null, plant: null, inside: [a, 7.2, 3], // a closed room: the visitor stands and walks in it (width, depth, height)
    views: { overview: { t: [mid + 0.35, 1.02, 1.75], c: [mid - 1.5, 1.66, 6.5] }, narrow: { t: [mid + 0.1, 1.15, 1.6], c: [mid - 0.55, 1.62, 6.95] },
      close: { t: [mid + 0.1, 1.2, 0.3], c: [(0.64 + mid + 0.04 - wide / 2) / 2, 1.55, 2.7] }, top: { t: [mid + 0.15, 0.5, 2.3], c: [mid - 1.05, 2.72, 6.35] } } };
}

/** Runs, window, decor and camera for a design ({ layout, wa, wb } with sizes in cm). */
export function layoutSpec(design) {
  const layout = design.layout;
  const a = clampSize(design.wa, 'wa', layout) / 100, b = clampSize(design.wb, 'wb', layout) / 100;
  if (layout === 'grand') return grandPlan(a, b);
  if (layout === 'straight') {
    const mods = fitRun(BACK_STRAIGHT, Math.min(a, 5.2) - 0.4, ['base', 'dish', 'drawers']);
    const L = sumW(mods), shift = (L - 4.6) / 2;
    return { runs: [{ modules: mods, pos: [0.4, 0, 0], rotY: 0, wall: true, window: true, role: 'straight' }],
      windowX: sinkCentre(mods, 0.4), plant: [0.4, 1.35], artZ: 2.6,
      views: { overview: { t: [2.8 + shift, 1.15, 0.9], c: [4.9 + shift, 1.7, 4.4] } } };
  }
  const backMods = fitRun(BACK, a, ['base', 'dish', 'drawers']);
  const leftMods = fitRun(LEFT, b - 0.6, ['base', 'drawers']);
  const backLen = sumW(backMods), leftLen = sumW(leftMods);
  const back = { modules: backMods, pos: [0, 0, 0], rotY: 0, wall: true, window: true, role: 'back' };
  const left = { modules: leftMods, pos: [0, 0, 0.6 + leftLen], rotY: Math.PI / 2, wall: true, role: 'left' };
  const windowX = sinkCentre(backMods), shift = (backLen - 4.1) / 2;
  const plant = backLen + 0.8 < 5.6 ? [backLen + 0.65, 0.42] : null;
  const view = (t, c) => ({ overview: { t: [t[0] + shift, t[1], t[2]], c: [c[0] + shift, c[1], c[2]] } });
  switch (layout) {
    case 'u': {
      const pen = fitRun(PEN, Math.min(3, Math.max(1.5, b * 0.75)), ['base', 'drawers']), L = sumW(pen);
      return { runs: [back, left, { modules: pen, pos: [backLen, 0, 0.6], rotY: -Math.PI / 2, wall: false, peninsula: true, role: 'pen' }],
        windowX, plant: backLen + 1.0 < 5.6 ? [backLen + 0.95, 0.4] : null,
        pendants: { line: 'z', a: [backLen - 0.14, 0.6], len: L },
        views: view([2.1, 1.0, 1.55], [5.25, 1.9, 5.25]) };
    }
    case 'island': {
      const isl = fitRun(ISLAND, Math.min(3, Math.max(1.8, backLen * 0.58)), ['base', 'drawers']), L = sumW(isl);
      const x0 = Math.max(1.4, Math.min(1.6, backLen - L)), zc = 2.45;
      return { runs: [back, left, { modules: isl, pos: [x0 + L, 0, zc], rotY: Math.PI, wall: false, island: true, role: 'island' }],
        windowX, plant, pendants: { line: 'x', a: [x0, zc - 0.11], len: L },
        views: view([2.15, 1.0, 1.7], [5.2, 1.85, 5.35]) };
    }
    default:
      return { runs: [back, left], windowX, plant, views: view([1.75, 1.1, 1.3], [4.9, 1.75, 4.7]) };
  }
}

// ---------------- wardrobes / walk-in closets ----------------
export const WSIZE = { ww: { min: 180, max: 520, def: 360 }, wd: { min: 180, max: 460, def: 280 } };
export const clampW = (v, k) => { const s = WSIZE[k], n = Math.round(Number(v)); return !Number.isFinite(n) || n <= 0 ? s.def : Math.min(s.max, Math.max(s.min, n)); };
const W_DEPTH = 0.6;
const W_PATTERN = ['long', 'shelves', 'hang', 'drawers', 'hang', 'shoes', 'shelves', 'hang'];

/** Split a wardrobe run into sections of about 0.8 m, following a pattern that mixes hanging, shelves, drawers and shoes. */
export function wardrobeUnits(L, offset = 0) {
  const n = Math.max(2, Math.round(L / 0.8)), w = +(L / n).toFixed(4);
  return Array.from({ length: n }, (_, i) => [W_PATTERN[(i + offset) % W_PATTERN.length], w]);
}

/** Runs, island, window, decor and camera for a wardrobe design ({ wlayout, island, ww, wd } with sizes in cm). */
export function wardrobeSpec(design) {
  const a = clampW(design.ww, 'ww') / 100, b = clampW(design.wd, 'wd') / 100;
  const withIsland = design.island !== 'no';
  if (design.wlayout === 'wall') {
    const x0 = 0.3, end = x0 + a, free = 5.6 - end;
    const windowX = free >= 1.3 ? Math.min(5.0, end + free / 2) : null;
    const cx = x0 + a / 2, len = Math.min(1.8, Math.max(1.0, a * 0.42));
    return {
      runs: [{ units: wardrobeUnits(a), pos: [x0, 0, 0], rotY: 0, role: 'back' }],
      island: withIsland ? { x: cx, z: 2.45, len } : null,
      pendants: withIsland ? { line: 'x', a: [cx - len / 2, 2.45], len } : null, centre: withIsland ? null : { x: cx, z: 2.45, len },
      windowX, mirror: { z: 2.4 }, artZ: null,
      plant: windowX === null && end + 0.7 < 5.6 ? [end + 0.45, 0.45] : null,
      views: { overview: { t: [cx - 0.2, 1.2, 0.9], c: [cx + 1.7, 2.05 + Math.max(0, a - 3.6) * 0.15, 5.3 + Math.max(0, a - 3.6) * 0.9] } }, // step back for long walls
    };
  }
  // L: back wall + left wall, the left run starts after the corner
  const back = wardrobeUnits(a), left = wardrobeUnits(b - W_DEPTH, 3), leftLen = sumW(left);
  const free = 5.6 - a, windowX = free >= 1.3 ? Math.min(5.0, a + free / 2) : null;
  const ix = Math.min(Math.max(1.9, a / 2 + 0.45), 3.6), len = Math.min(1.8, Math.max(1.0, a * 0.38)), iz = Math.min(2.45, W_DEPTH + leftLen / 2 + 0.6);
  const shift = (a - 3.6) / 2;
  return {
    runs: [{ units: back, pos: [0, 0, 0], rotY: 0, role: 'back' }, { units: left, pos: [0, 0, W_DEPTH + leftLen], rotY: Math.PI / 2, role: 'left' }],
    island: withIsland ? { x: ix, z: iz, len } : null,
    pendants: withIsland ? { line: 'x', a: [ix - len / 2, iz], len } : null, centre: withIsland ? null : { x: ix, z: iz + 0.2, len }, // without an island: a rug and a ceiling lamp
    windowX, mirror: null, artZ: null,
    plant: windowX === null && a + 0.8 < 5.6 ? [a + 0.5, 0.45] : null,
    views: { overview: { t: [1.9 + shift, 1.2, 1.5], c: [5.0 + shift, 1.75 + Math.max(0, b - 2.8) * 0.15, 5.1 + Math.max(0, b - 2.8) * 0.8] } },
  };
}

// ---------------- TV units ----------------
export const TVSIZE = { tw: { min: 240, max: 520, def: 420 } };
export const clampT = (v) => { const s = TVSIZE.tw, n = Math.round(Number(v)); return !Number.isFinite(n) || n <= 0 ? s.def : Math.min(s.max, Math.max(s.min, n)); };
const TV_INCH = { 55: 55, 65: 65, 75: 75, 85: 85 };
/** Screen width in metres for a size id ('55' … '85'); 16:9 panels are 0.8716 × the diagonal. */
export const tvWidth = (size) => (TV_INCH[size] || 75) * 0.0254 * 0.8716;
const TOWER = 0.8, TOWER_MIN = 0.6, NICHE = 0.7, MIN_TV = 1.6;

/** Split a TV wall into parts left → right: 'tv' (console + screen), 'tower' (lit display shelves), 'niche' (panel with a lit niche). */
export function tvParts(L, display = 'right', niche = 'yes') {
  let towers = display === 'both' ? 2 : display === 'none' ? 0 : 1, tw = TOWER, withNiche = niche === 'yes';
  const tvLeft = () => L - towers * tw - (withNiche ? NICHE : 0);
  if (tvLeft() < MIN_TV) withNiche = false; // extras give way on short walls: niche first,
  if (tvLeft() < MIN_TV) tw = TOWER_MIN; // then slimmer towers,
  while (towers > 0 && tvLeft() < MIN_TV) towers--; // then fewer towers
  const tv = ['tv', +tvLeft().toFixed(4)], T = () => ['tower', tw], N = withNiche ? [['niche', NICHE]] : [];
  if (display === 'left') return [...N, ...(towers ? [T()] : []), tv];
  if (display === 'both' && towers === 2) return [T(), tv, T(), ...N];
  return [tv, ...(towers ? [T()] : []), ...N]; // right, none, or 'both' cut to one tower
}

/** Wall unit, screen, sofa, window and camera for a TV design ({ display, niche, tvsize, tw } with tw in cm). */
export function tvSpec(design) {
  const a = clampT(design.tw) / 100, parts = tvParts(a, design.display, design.niche), x0 = 0.3;
  let start = 0;
  for (const [k, w] of parts) { if (k === 'tv') break; start += w; }
  const zone = parts.find(([k]) => k === 'tv')[1], tx = start + zone / 2;
  const w = Math.min(tvWidth(design.tvsize), zone - 0.3), h = (w * 9) / 16;
  const end = x0 + a, free = 5.6 - end, windowX = free >= 1.3 ? Math.min(5.0, end + free / 2) : null;
  const cx = x0 + tx, mid = x0 + a / 2, back = Math.max(0, a - 4.2);
  return {
    runs: [{ parts, pos: [x0, 0, 0], rotY: 0, role: 'tv' }],
    tv: { x: tx, w, h, y: 0.86 + h / 2, zone: [start, start + zone] }, // run-local
    sofa: { x: cx, z: 4.6, len: Math.min(2.4, Math.max(1.8, zone)) },
    windowX, pendants: null, mirror: null,
    plant: windowX === null && end + 0.7 < 5.6 ? [end + 0.45, 0.45] : null,
    views: { overview: { t: [mid, 1.08, 0.5], c: [mid + 0.9, 1.95 + back * 0.1, 6.4 + back * 0.9] } }, // whole wall in frame, over the sofa
  };
}
