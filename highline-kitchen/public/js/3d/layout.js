// Kitchen plan: which cabinet modules go on which wall, sized to the customer's wall lengths.
// Pure data (no Three.js) so it can be unit-tested in Node.
// World: back wall along x (z = 0), left wall along z (x = 0); 1 unit = 1 m.

export const sumW = (m) => m.reduce((a, [, w]) => a + w, 0);

/** Wall-length limits in cm, and defaults that reproduce the original showroom plans. */
export const SIZE = {
  wa: { min: 240, max: 540, def: 410, defStraight: 500 }, // main wall (window + sink)
  wb: { min: 190, max: 480, def: 310 },                   // side wall (L / U / island)
};
export const clampSize = (v, k, layout) => {
  const s = SIZE[k], n = Math.round(Number(v));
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

/** Runs, window, decor and camera for a design ({ layout, wa, wb } with sizes in cm). */
export function layoutSpec(design) {
  const layout = design.layout;
  const a = clampSize(design.wa, 'wa', layout) / 100, b = clampSize(design.wb, 'wb', layout) / 100;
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
