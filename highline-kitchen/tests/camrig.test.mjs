import { test } from 'node:test';
import assert from 'node:assert/strict';
import { track, chaikin, polyPath, glideProfile, damp, dampAngle } from '../public/js/3d/camrig.js';

const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;
const keys = [
  { t: 0, p: [0, 5, 10], l: [0, 0, 0], f: 38 },
  { t: 3, p: [4, 3, 8], l: [1, 0, 0] },
  { t: 5, p: [6, 1.6, 5], l: [2, 1, 0], f: 66 },
  { t: 9, p: [9, 1.6, 4], l: [3, 1, 0] },
];

test('a camera track passes through every key at its time', () => {
  const tr = track(keys);
  for (const k of keys) { const s = tr(k.t); s.p.forEach((v, j) => assert.ok(near(v, k.p[j]), `p at ${k.t}`)); s.l.forEach((v, j) => assert.ok(near(v, k.l[j]), `l at ${k.t}`)); }
  assert.equal(tr.duration, 9);
  assert.equal(tr(-1).p[0], 0); assert.equal(tr(99).p[0], 9);
});

test('speed is continuous through the keys (no stop-and-go) and zero at both ends', () => {
  const tr = track(keys), v = (t, h = 1e-4) => tr(t + h).p.map((x, j) => (x - tr(t - h).p[j]) / (2 * h));
  for (const t of [3, 5]) {
    const a = track(keys)(t - 1e-3), b = track(keys)(t + 1e-3);
    const va = v(t - 0.01), vb = v(t + 0.01);
    va.forEach((x, j) => assert.ok(Math.abs(x - vb[j]) < 0.15, `velocity jump at key ${t}: ${va} vs ${vb}`));
    assert.ok(a && b);
  }
  const v0 = v(1e-3), v1 = v(9 - 1e-3);
  assert.ok(Math.hypot(...v0) < 0.02 && Math.hypot(...v1) < 0.02, 'eases in and out');
  assert.ok(Math.hypot(...v(4)) > 0.5, 'moves in between');
});

test('field of view eases between the keys that set it', () => {
  const tr = track(keys);
  assert.ok(near(tr(0).f, 38) && near(tr(5).f, 66));
  const f = tr(2.5).f; assert.ok(f > 38 && f < 66);
});

test('chaikin rounds corners but keeps the ends, and stays near the original path', () => {
  const pts = [[0, 0], [4, 0], [4, 4]], c = chaikin(pts, 2);
  assert.deepEqual(c[0], [0, 0]); assert.deepEqual(c[c.length - 1], [4, 4]);
  assert.ok(c.length > pts.length);
  assert.ok(!c.some(([x, z]) => near(x, 4) && near(z, 0)), 'the sharp corner is cut');
  for (const [x, z] of c) assert.ok(Math.min(Math.abs(z), Math.abs(x - 4)) <= 1.0 + 1e-9, 'near the original legs');
  assert.deepEqual(chaikin([[0, 0], [1, 1]], 3), [[0, 0], [1, 1]]);
});

test('a path is walked by arc length with a heading', () => {
  const p = polyPath([[0, 0], [0, -3], [4, -3]]);
  assert.ok(near(p.length, 7));
  assert.deepEqual(p.at(1.5).map((v) => +v.toFixed(6)), [0, -1.5]);
  assert.deepEqual(p.at(5).map((v) => +v.toFixed(6)), [2, -3]);
  assert.ok(near(p.heading(1), 0, 1e-6), 'walking toward -z is yaw 0');
  assert.ok(near(p.heading(5), -Math.PI / 2, 1e-6), 'walking toward +x is yaw -π/2');
});

test('a glide starts and stops softly at a calm pace', () => {
  const g = glideProfile(6, 0.85);
  assert.ok(g.T > 6 / 0.85);
  assert.equal(g.s(0), 0); assert.ok(near(g.s(g.T), 6));
  const peak = Math.max(...Array.from({ length: 100 }, (_, i) => (g.s((i + 1) * g.T / 100) - g.s(i * g.T / 100)) / (g.T / 100)));
  assert.ok(peak < 1.4, 'never rushes: ' + peak.toFixed(2));
  assert.ok(g.s(0.1) < 0.02, 'starts gently');
});

test('damping is frame-rate independent and takes the short way round for angles', () => {
  const one = damp(0, 1, 5, 0.1), two = damp(damp(0, 1, 5, 0.05), 1, 5, 0.05);
  assert.ok(near(one, two, 1e-9));
  const a = dampAngle(3.1, -3.1, 10, 0.05);
  assert.ok(a > 3.1, 'crosses ±π instead of spinning back');
});
