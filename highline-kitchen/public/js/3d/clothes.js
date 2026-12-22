// Clothes for the wardrobes: hanging garments with folds and sleeves, and shoes. A few shapes, reused in many colours.
import * as THREE from '/vendor/three.module.min.js';

const made = new Map(), once = (k, f) => { if (!made.has(k)) made.set(k, f()); return made.get(k); };
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** A closed skin over rings of points: ring(v) → [[x, y, z]…], from v = 0 to 1. */
function skin(tubes, inward = false) {
  const pos = [], idx = [];
  for (const { n, m, at } of tubes) { const o = pos.length / 3; for (let j = 0; j <= m; j++) for (let i = 0; i < n; i++) pos.push(...at((i / n) * Math.PI * 2, j / m)); for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const a = o + j * n + i, b = o + j * n + ((i + 1) % n), c = a + n, d = b + n; if (inward) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

/** A garment on its hanger, seen from the side of the rail: 1 unit long (scaled to length), 0.42 m across the shoulders (z), a few cm thick (x). */
export const garmentGeo = (kind, long) => once(`g${kind}${long}`, () => {
  const ph = kind * 1.7, folds = 3 + (kind % 3), flare = long ? 0.045 : 0.012, sleeve = kind % 5 !== 4, L = long ? 1.2 : 0.72; // L: real length in metres the shape is drawn for
  const half = (v) => { const y = v * L; return 0.028 + 0.176 * smooth(-0.02, 0.085, y) + flare * v; }, thick = (v) => 0.007 + 0.015 * smooth(0, 0.16, v) + 0.006 * v;
  const wave = (z, v) => (0.0035 + 0.0125 * v) * Math.sin(z * folds * 15 + ph + v * 1.3) + 0.004 * Math.sin(z * 9 - v * 5 + ph * 2);
  const body = { n: 34, m: 12, at: (a, v) => { const c = Math.cos(a), s = Math.sin(a), z = half(v) * Math.sign(c) * Math.pow(Math.abs(c), 0.8); return [thick(v) * s + wave(z, v) * smooth(0.02, 0.3, v), -v - 0.02 * Math.cos(z * 11 + ph) * v * v, z]; } };
  const arm = (side) => ({ n: 10, m: 8, at: (a, v) => { const len = 0.56 / L, z0 = 0.186 + 0.016 * Math.sin(v * 2.4), w = 0.036 - 0.01 * v; return [0.013 * (0.4 + 0.6 * smooth(0, 0.2, v)) * Math.sin(a) + 0.017 * smooth(0.05, 0.35, v) + 0.004 * Math.sin(v * 13 + ph + side), -0.055 / L - v * len, side * (z0 + w * Math.cos(a))]; } });
  return skin(sleeve ? [body, arm(1), arm(-1)] : [body], true);
});

// shoes: slices from heel (t = 0, back) to toe (t = 1, front +z); kind 0 trainer, 1 loafer, 2 ankle boot
const LEN = 0.268, width = (t) => 0.028 + 0.017 * smooth(0, 0.16, t) - 0.006 * smooth(0.2, 0.45, t) * (1 - smooth(0.45, 0.7, t)) - 0.03 * smooth(0.82, 1, t) ** 2, bend = (t) => 0.008 * smooth(0.45, 1, t);
const top = [(t) => 0.092 - 0.03 * smooth(0.36, 0.72, t) - 0.026 * smooth(0.78, 1, t), (t) => 0.072 - 0.024 * smooth(0.3, 0.6, t) - 0.022 * smooth(0.72, 1, t), (t) => 0.15 - 0.082 * smooth(0.34, 0.62, t) - 0.03 * smooth(0.76, 1, t)];
export const shoeGeo = (kind) => once('s' + kind, () => skin([{ n: 20, m: 16, at: (a, v) => {
  const t = Math.min(0.995, Math.max(0.005, v)), end = Math.min(1, Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(v * 2 - 1), 14)))), h = top[kind](t) * (0.3 + 0.7 * end), w = width(t) * (0.35 + 0.65 * end), s = Math.sin(a), c = Math.cos(a), y0 = 0.018;
  return [bend(t) + w * Math.sign(c) * Math.pow(Math.abs(c), 0.8) * (s > 0 ? 1 - 0.32 * s * smooth(0.03, 0.09, h) : 1), y0 + (s > 0 ? (h - y0) * Math.pow(s, 0.75) : 0), (v - 0.5) * LEN];
} }]));
export const soleGeo = (kind) => once('o' + kind, () => skin([{ n: 20, m: 16, at: (a, v) => {
  const end = Math.min(1, Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(v * 2 - 1), 14)))), w = (width(Math.min(0.995, Math.max(0.005, v))) + 0.003) * (0.35 + 0.65 * end), s = Math.sin(a), c = Math.cos(a), hi = kind === 0 ? 0.026 : 0.02;
  return [bend(v) + w * Math.sign(c) * Math.pow(Math.abs(c), 0.6), hi * (0.5 + 0.5 * Math.sign(s) * Math.pow(Math.abs(s), 0.5)), (v - 0.5) * (LEN + 0.006)];
} }]));
