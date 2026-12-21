// Camera motion that feels filmed, not driven: smooth keyframed tracks, softened walking paths, eased speed.
// Pure maths on [x, y, z] arrays (no Three.js) so it can be unit-tested in Node.

const lerp3 = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];

/**
 * A keyframed camera track: keys [{ t (s), p: [x,y,z] position, l: [x,y,z] look-at, f?: fov }].
 * Cubic Hermite segments with time-aware Catmull-Rom tangents, so speed changes smoothly through every key
 * (no stop-and-go at keys) and the move eases in at the first key and out at the last (zero speed there).
 * Returns t => { p, l, f }.
 */
export function track(keys) {
  const n = keys.length, T = keys.map((k) => k.t);
  const tangent = (get, i) => {
    if (i === 0 || i === n - 1) return get(keys[i]).map(() => 0);
    const a = get(keys[i - 1]), b = get(keys[i + 1]), dt = T[i + 1] - T[i - 1];
    return a.map((v, j) => (b[j] - v) / dt);
  };
  // keys that leave the field of view out take it from their neighbours, in proportion to time
  const known = keys.map((k, i) => [i, k.f]).filter(([, f]) => f != null), fov = keys.map((k, i) => {
    if (k.f != null) return k.f;
    if (!known.length) return 50;
    const before = [...known].reverse().find(([j]) => j < i), after = known.find(([j]) => j > i);
    if (!before) return after[1]; if (!after) return before[1];
    return before[1] + (after[1] - before[1]) * (T[i] - T[before[0]]) / (T[after[0]] - T[before[0]]);
  });
  const P = (k) => k.p, L = (k) => k.l, F = (k) => [fov[keys.indexOf(k)]];
  const mp = keys.map((_, i) => tangent(P, i)), ml = keys.map((_, i) => tangent(L, i)), mf = keys.map((_, i) => tangent(F, i));
  const herm = (a, b, ma, mb, h, u) => {
    const u2 = u * u, u3 = u2 * u, h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = -2 * u3 + 3 * u2, h11 = u3 - u2;
    return a.map((v, j) => h00 * v + h10 * h * ma[j] + h01 * b[j] + h11 * h * mb[j]);
  };
  const fn = (t) => {
    if (t <= T[0]) return { p: [...keys[0].p], l: [...keys[0].l], f: F(keys[0])[0] };
    if (t >= T[n - 1]) return { p: [...keys[n - 1].p], l: [...keys[n - 1].l], f: F(keys[n - 1])[0] };
    let i = 0; while (t > T[i + 1]) i++;
    const h = T[i + 1] - T[i], u = (t - T[i]) / h;
    return { p: herm(keys[i].p, keys[i + 1].p, mp[i], mp[i + 1], h, u), l: herm(keys[i].l, keys[i + 1].l, ml[i], ml[i + 1], h, u), f: herm(F(keys[i]), F(keys[i + 1]), mf[i], mf[i + 1], h, u)[0] };
  };
  fn.duration = T[n - 1] - T[0];
  return fn;
}

/** Chaikin corner cutting on a 2D polyline [[x, z], …]: rounds the turns of a walking path, keeping its ends. */
export function chaikin(pts, iterations = 2, cut = 0.25) {
  let p = pts.map((q) => [...q]);
  for (let it = 0; it < iterations && p.length > 2; it++) {
    const out = [p[0]];
    for (let i = 0; i < p.length - 1; i++) {
      const a = p[i], b = p[i + 1];
      const q = [a[0] + (b[0] - a[0]) * cut, a[1] + (b[1] - a[1]) * cut], r = [a[0] + (b[0] - a[0]) * (1 - cut), a[1] + (b[1] - a[1]) * (1 - cut)];
      if (i > 0) out.push(q);
      if (i < p.length - 2) out.push(r);
    }
    out.push(p[p.length - 1]); p = out;
  }
  return p;
}

/** Arc-length parametrisation of a 2D polyline: { length, at(s) -> [x, z], heading(s) -> yaw }. yaw 0 faces -z. */
export function polyPath(pts) {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const length = cum[cum.length - 1];
  const seg = (s) => { let i = 1; while (i < pts.length - 1 && cum[i] < s) i++; return i; };
  const at = (s) => {
    s = Math.max(0, Math.min(length, s));
    const i = seg(s), a = pts[i - 1], b = pts[i], k = (s - cum[i - 1]) / (cum[i] - cum[i - 1] || 1);
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  };
  const heading = (s) => { const a = at(Math.max(0, s - 0.05)), b = at(Math.min(length, s + 0.05)); return Math.atan2(-(b[0] - a[0]), -(b[1] - a[1])); };
  return { length, at, heading };
}

/** A walk along a path of length L at a calm pace: duration (s) and progress s(t) that starts and stops softly. */
export function glideProfile(L, vmax = 0.85) {
  const T = 1.4 + L / vmax;
  return { T, s: (t) => { const u = Math.max(0, Math.min(1, t / T)); return L * (0.5 - 0.5 * Math.cos(Math.PI * u)); } };
}

/** Frame-rate independent smoothing toward a target: lambda is how quickly (per second) the gap closes. */
export const damp = (cur, target, lambda, dt) => cur + (target - cur) * (1 - Math.exp(-lambda * dt));
/** The same for angles, the short way round. */
export const dampAngle = (cur, target, lambda, dt) => { const d = Math.atan2(Math.sin(target - cur), Math.cos(target - cur)); return cur + d * (1 - Math.exp(-lambda * dt)); };
export const smoothstep = (a, b, x) => { const k = Math.max(0, Math.min(1, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
export { lerp3 };
