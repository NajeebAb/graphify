// Light transport for a room, in plain typed arrays (no Three.js), so it runs in a worker and in Node tests.
// It answers one question for a few hundred thousand small patches: how much light lands here, straight from the lamps
// and windows and after bouncing off everything else? Two results are kept apart because light simply adds up:
//   N: daylight (sky through the windows + the sun's bounce)   L: lamps (LED strips, downlights, pendants)
// so day, evening and every step between are a weighted sum, with no second calculation.
//
// scene = {
//   box: Float32Array(6 per box: min xyz, max xyz), boxChart: Int32Array(6 per box: chart behind -x +x -y +y -z +z, or -1),
//   tri: Float32Array(9 per triangle), triSample: Int32Array(3 per triangle), triAlbedo: Float32Array(3 per triangle),
//   chart: Float32Array(8 per chart: base, tw, th, u0, v0, du, dv, axis), chartAlbedo: Float32Array(3 per chart),
//   sample: Float32Array(6 per patch: position, normal), phase: Uint8Array(1 per patch: 0-15 inside its 4×4 tile, 255 = lone vertex),
//   lights: { rects: [{ p, u, v, n, c }], lines: [{ a, b, c }], points: [{ p, r, c, dir?, cos? }], sun: { dir, c } | null },
// }
const EPS = 0.0015, STACK = 64;

/** Bounding-volume tree over axis-aligned boxes and triangles; closest-hit and any-hit rays. */
export function createTracer(box, tri) {
  const nb = box.length / 6, nt = tri.length / 9, n = nb + nt;
  const lo = new Float32Array(n * 3), hi = new Float32Array(n * 3), ce = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) for (let a = 0; a < 3; a++) {
    if (i < nb) { lo[i * 3 + a] = box[i * 6 + a]; hi[i * 3 + a] = box[i * 6 + 3 + a]; }
    else { const t = (i - nb) * 9 + a, x = tri[t], y = tri[t + 3], z = tri[t + 6]; lo[i * 3 + a] = Math.min(x, y, z); hi[i * 3 + a] = Math.max(x, y, z); }
    ce[i * 3 + a] = (lo[i * 3 + a] + hi[i * 3 + a]) / 2;
  }
  const ids = new Int32Array(n).map((_, i) => i), nodes = new Float32Array(Math.max(1, 2 * n) * 6), link = new Int32Array(Math.max(1, 2 * n) * 2); // link: [left child | first prim, prim count (0 = inner)]
  let used = 1;
  const BINS = 12, bl = new Float32Array(BINS * 3), bh = new Float32Array(BINS * 3), bc = new Int32Array(BINS), ra = new Float32Array(BINS);
  const area = (a, b, c) => a * b + b * c + c * a;
  const work = [[0, 0, n]];
  while (work.length) {
    const [node, s, e] = work.pop(), o = node * 6;
    let c0 = [1e9, 1e9, 1e9], c1 = [-1e9, -1e9, -1e9]; nodes.fill(1e9, o, o + 3); nodes.fill(-1e9, o + 3, o + 6);
    for (let i = s; i < e; i++) { const k = ids[i] * 3; for (let a = 0; a < 3; a++) { if (lo[k + a] < nodes[o + a]) nodes[o + a] = lo[k + a]; if (hi[k + a] > nodes[o + 3 + a]) nodes[o + 3 + a] = hi[k + a]; if (ce[k + a] < c0[a]) c0[a] = ce[k + a]; if (ce[k + a] > c1[a]) c1[a] = ce[k + a]; } }
    link[node * 2] = s; link[node * 2 + 1] = e - s;
    if (e - s <= 2) continue;
    let best = area(nodes[o + 3] - nodes[o], nodes[o + 4] - nodes[o + 1], nodes[o + 5] - nodes[o + 2]) * (e - s), axis = -1, cut = 0;
    for (let a = 0; a < 3; a++) {
      const w = c1[a] - c0[a]; if (w < 1e-6) continue; const k = BINS / w * 0.9999;
      bl.fill(1e9); bh.fill(-1e9); bc.fill(0);
      for (let i = s; i < e; i++) { const p = ids[i] * 3, b = ((ce[p + a] - c0[a]) * k) | 0; bc[b]++; for (let q = 0; q < 3; q++) { if (lo[p + q] < bl[b * 3 + q]) bl[b * 3 + q] = lo[p + q]; if (hi[p + q] > bh[b * 3 + q]) bh[b * 3 + q] = hi[p + q]; } }
      let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9, m = 0;
      const grow = (b) => { x0 = Math.min(x0, bl[b * 3]); y0 = Math.min(y0, bl[b * 3 + 1]); z0 = Math.min(z0, bl[b * 3 + 2]); x1 = Math.max(x1, bh[b * 3]); y1 = Math.max(y1, bh[b * 3 + 1]); z1 = Math.max(z1, bh[b * 3 + 2]); m += bc[b]; return m ? area(x1 - x0, y1 - y0, z1 - z0) * m : 0; };
      for (let b = BINS - 1; b > 0; b--) ra[b] = grow(b);
      x0 = y0 = z0 = 1e9; x1 = y1 = z1 = -1e9; m = 0;
      for (let b = 0; b < BINS - 1; b++) { const c = grow(b) + ra[b + 1]; if (m && m < e - s && c < best) { best = c; axis = a; cut = c0[a] + (b + 1) / k; } }
    }
    let mid;
    if (axis < 0) { if (e - s <= 6) continue; axis = 0; for (let a = 1; a < 3; a++) if (c1[a] - c0[a] > c1[axis] - c0[axis]) axis = a; mid = (s + e) >> 1; ids.subarray(s, e).sort((p, q) => ce[p * 3 + axis] - ce[q * 3 + axis]); }
    else { mid = s; for (let i = s; i < e; i++) if (ce[ids[i] * 3 + axis] < cut) { const t = ids[i]; ids[i] = ids[mid]; ids[mid++] = t; } if (mid === s || mid === e) { mid = (s + e) >> 1; ids.subarray(s, e).sort((p, q) => ce[p * 3 + axis] - ce[q * 3 + axis]); } }
    const l = used; used += 2; link[node * 2] = l; link[node * 2 + 1] = 0; work.push([l, s, mid], [l + 1, mid, e]);
  }
  const stack = new Int32Array(STACK), hit = { t: 0, prim: -1, face: 0, u: 0, v: 0 };
  /** Nearest thing along the ray within `far`; any = true stops at the first thing found. Returns true on a hit (details in `hit`). */
  function ray(ox, oy, oz, dx, dy, dz, far, any) {
    const ix = 1 / (Math.abs(dx) < 1e-9 ? 1e-9 : dx), iy = 1 / (Math.abs(dy) < 1e-9 ? 1e-9 : dy), iz = 1 / (Math.abs(dz) < 1e-9 ? 1e-9 : dz);
    let top = 0, best = far, found = -1, node = 0;
    if (!n) return false;
    for (;;) {
      const cnt = link[node * 2 + 1];
      if (cnt) {
        const s = link[node * 2];
        for (let k = s; k < s + cnt; k++) {
          const p = ids[k];
          if (p < nb) {
            const q = p * 6; let a = (box[q] - ox) * ix, b = (box[q + 3] - ox) * ix, f = 0; if (a > b) { const t = a; a = b; b = t; f = 1; }
            let c = (box[q + 1] - oy) * iy, d = (box[q + 4] - oy) * iy, g = 2; if (c > d) { const t = c; c = d; d = t; g = 3; }
            if (c > a) { a = c; f = g; } if (d < b) b = d;
            c = (box[q + 2] - oz) * iz; d = (box[q + 5] - oz) * iz; g = 4; if (c > d) { const t = c; c = d; d = t; g = 5; }
            if (c > a) { a = c; f = g; } if (d < b) b = d;
            if (b < a || b < 0) continue; if (a < 0) a = 0; // starting inside counts as blocked at once
            if (a < best) { best = a; found = p; hit.face = f; if (any) return true; }
          } else {
            const q = (p - nb) * 9, ax = tri[q], ay = tri[q + 1], az = tri[q + 2], e1x = tri[q + 3] - ax, e1y = tri[q + 4] - ay, e1z = tri[q + 5] - az, e2x = tri[q + 6] - ax, e2y = tri[q + 7] - ay, e2z = tri[q + 8] - az;
            const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x, det = e1x * px + e1y * py + e1z * pz; if (det > -1e-12 && det < 1e-12) continue;
            const inv = 1 / det, tx = ox - ax, ty = oy - ay, tz = oz - az, u = (tx * px + ty * py + tz * pz) * inv; if (u < 0 || u > 1) continue;
            const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x, v = (dx * qx + dy * qy + dz * qz) * inv; if (v < 0 || u + v > 1) continue;
            const t = (e2x * qx + e2y * qy + e2z * qz) * inv; if (t > 1e-5 && t < best) { best = t; found = p; hit.u = u; hit.v = v; if (any) return true; }
          }
        }
        if (!top) break; node = stack[--top]; continue;
      }
      // inner node: visit the nearer child first
      const l = link[node * 2], o = l * 6;
      let a = (nodes[o] - ox) * ix, b = (nodes[o + 3] - ox) * ix, t0 = a < b ? a : b, t1 = a < b ? b : a;
      a = (nodes[o + 1] - oy) * iy; b = (nodes[o + 4] - oy) * iy; if (a > b) { const t = a; a = b; b = t; } if (a > t0) t0 = a; if (b < t1) t1 = b;
      a = (nodes[o + 2] - oz) * iz; b = (nodes[o + 5] - oz) * iz; if (a > b) { const t = a; a = b; b = t; } if (a > t0) t0 = a; if (b < t1) t1 = b;
      const hl = t1 >= t0 && t1 >= 0 && t0 < best;
      a = (nodes[o + 6] - ox) * ix; b = (nodes[o + 9] - ox) * ix; let r0 = a < b ? a : b, r1 = a < b ? b : a;
      a = (nodes[o + 7] - oy) * iy; b = (nodes[o + 10] - oy) * iy; if (a > b) { const t = a; a = b; b = t; } if (a > r0) r0 = a; if (b < r1) r1 = b;
      a = (nodes[o + 8] - oz) * iz; b = (nodes[o + 11] - oz) * iz; if (a > b) { const t = a; a = b; b = t; } if (a > r0) r0 = a; if (b < r1) r1 = b;
      const hr = r1 >= r0 && r1 >= 0 && r0 < best;
      if (hl && hr) { if (t0 <= r0) { stack[top++] = l + 1; node = l; } else { stack[top++] = l; node = l + 1; } }
      else if (hl) node = l; else if (hr) node = l + 1;
      else { if (!top) break; node = stack[--top]; }
    }
    if (found < 0) return false;
    hit.t = best; hit.prim = found; return true;
  }
  return { ray, hit, boxes: nb, prims: n };
}

const G1 = 0.7548776662466927, G2 = 0.5698402909980532; // the R2 sequence: even coverage from any starting point
const frac = (x) => x - Math.floor(x);

/** One room's calculation. step(from, to) adds one more pass for a range of patches; B holds what each patch sends back out. */
export function createBake(scene) {
  const { box, boxChart, tri, triSample, triAlbedo, chart, chartAlbedo, sample, phase, tile, lights } = scene, S = sample.length / 6;
  const tr = createTracer(box, tri), { ray, hit } = tr, nb = tr.boxes;
  const direct = new Float32Array(S * 6), sun = new Float32Array(S * 3), gather = new Float32Array(S * 6), passes = new Uint16Array(S), rays = new Uint16Array(S), got = new Float32Array(S), near = new Float32Array(S);
  let light = new Float32Array(S * 6); // N rgb (with the sun), L rgb: the latest estimate of what lands on every patch
  // c: colour × strength, kept as strength w and colour u
  const split = (c) => { const w = Math.max(c[0], c[1], c[2]) || 1e-9; return { w, u: c.map((x) => x / w) }; };
  const lines = lights.lines.map(({ a, b, c }) => { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], len = Math.hypot(...d) || 1e-6; return { a, len, d: d.map((x) => x / len), ...split(c) }; });
  lights.points = lights.points.map((q) => ({ ...q, ...split(q.c) }));
  const cand = new Int32Array(lines.length + lights.points.length), candE = new Float32Array(cand.length);
  const rects = lights.rects.map((r) => { const cr = [r.u[1] * r.v[2] - r.u[2] * r.v[1], r.u[2] * r.v[0] - r.u[0] * r.v[2], r.u[0] * r.v[1] - r.u[1] * r.v[0]]; return { ...r, area: Math.hypot(...cr) }; });

  /** Patches buried in or covered by other parts: they are never seen, and must not darken their neighbours. */
  const buried = (i) => { const o = i * 6, nx = sample[o + 3], ny = sample[o + 4], nz = sample[o + 5]; return ray(sample[o] + nx * EPS, sample[o + 1] + ny * EPS, sample[o + 2] + nz * EPS, nx, ny, nz, 1e-4, true); };

  function step(from, to, bounce = 4) {
    for (let i = from; i < to; i++) {
      if (phase[i] === 254) continue; // buried
      const o = i * 6, nx = sample[o + 3], ny = sample[o + 4], nz = sample[o + 5], px = sample[o] + nx * EPS, py = sample[o + 1] + ny * EPS, pz = sample[o + 2] + nz * EPS;
      const p = passes[i]++, lone = phase[i] === 255, seed = lone ? frac(i * 0.61803398875) * 997 : 0, k = lone ? p : p * 16 + phase[i], turns = 1;
      let r1 = frac(0.5 + (k + seed) * G1), r2 = frac(0.5 + (k + seed) * G2);
      for (let w = 0; w < turns; w++) {
        const s = 1 / turns;
        for (const q of rects) { // windows: one point on each, a different one every pass
          const lx = q.p[0] + q.u[0] * r1 + q.v[0] * r2 - px, ly = q.p[1] + q.u[1] * r1 + q.v[1] * r2 - py, lz = q.p[2] + q.u[2] * r1 + q.v[2] * r2 - pz;
          const cs = lx * nx + ly * ny + lz * nz, cl = -(lx * q.n[0] + ly * q.n[1] + lz * q.n[2]); if (cs <= 0 || cl <= 0) continue;
          const d2 = lx * lx + ly * ly + lz * lz, d = Math.sqrt(d2), f = Math.min(6, (cs * cl * q.area) / (d2 * d2)) * s; if (f < 1e-5) continue;
          if (!ray(px, py, pz, lx / d, ly / d, lz / d, d - 0.004, true)) { direct[o] += q.c[0] * f; direct[o + 1] += q.c[1] * f; direct[o + 2] += q.c[2] * f; }
        }
        // lamps: what each would give if nothing were in the way, then a few shadow rays spent in proportion to that
        let n = 0, sum = 0;
        for (let j = 0; j < lines.length; j++) { // LED strips: the exact sum along the strip
          const l = lines[j], vx = l.a[0] - px, vy = l.a[1] - py, vz = l.a[2] - pz, b = vx * l.d[0] + vy * l.d[1] + vz * l.d[2], D = Math.max(1e-5, vx * vx + vy * vy + vz * vz - b * b);
          const A = nx * vx + ny * vy + nz * vz, Bn = nx * l.d[0] + ny * l.d[1] + nz * l.d[2]; if (A <= 0 && A + Bn * l.len <= 0) continue;
          const s1 = b + l.len, h0 = Math.sqrt(b * b + D), h1 = Math.sqrt(s1 * s1 + D), E = Math.min(60, (A - Bn * b) * (s1 / (D * h1) - b / (D * h0)) - Bn * (1 / h1 - 1 / h0)) * l.w;
          if (E > 2e-3) { cand[n] = j; candE[n++] = E; sum += E; }
        }
        for (let j = 0; j < lights.points.length; j++) { // bulbs, globes and downlights
          const q = lights.points[j], lx = q.p[0] - px, ly = q.p[1] - py, lz = q.p[2] - pz, cs = lx * nx + ly * ny + lz * nz + q.r * 0.5; if (cs <= 0) continue;
          const d2 = Math.max(4e-3, lx * lx + ly * ly + lz * lz), d = Math.sqrt(d2); let E = (cs / (d2 * d)) * q.w;
          if (q.dir) { const cd = -(lx * q.dir[0] + ly * q.dir[1] + lz * q.dir[2]) / d, e = Math.min(1, Math.max(0, (cd - q.cos[1]) / (q.cos[0] - q.cos[1]))); E *= e * e * (3 - 2 * e); }
          if (E > 1.5e-3) { cand[n] = -1 - j; candE[n++] = E; sum += E; }
        }
        const shots = Math.min(n, 4); let run = 0, at = -1;
        for (let h = 0; h < shots; h++) {
          const goal = ((h + frac(r1 * 7.13 + r2 * 3.7)) / shots) * sum; while (run < goal && at < n - 1) run += candE[++at];
          const j = cand[at], g = (sum / shots) * s; let lx, ly, lz, skip, c;
          if (j >= 0) {
            const l = lines[j], vx = l.a[0] - px, vy = l.a[1] - py, vz = l.a[2] - pz, b = vx * l.d[0] + vy * l.d[1] + vz * l.d[2], e = Math.sqrt(Math.max(1e-5, vx * vx + vy * vy + vz * vz - b * b));
            const a0 = Math.atan(b / e), a1 = Math.atan((b + l.len) / e), t = Math.min(l.len, Math.max(0, e * Math.tan(a0 + (a1 - a0) * r1) - b)); lx = vx + l.d[0] * t; ly = vy + l.d[1] * t; lz = vz + l.d[2] * t; skip = 0.008; c = l.u;
          } else { const q = lights.points[-1 - j], z = r1 * 2 - 1, a = r2 * 6.2831853, m = Math.sqrt(1 - z * z) * q.r; lx = q.p[0] - px + m * Math.cos(a); ly = q.p[1] - py + z * q.r; lz = q.p[2] - pz + m * Math.sin(a); skip = q.skip || 0.02; c = q.u; }
          const d = Math.sqrt(lx * lx + ly * ly + lz * lz);
          if (d < skip + 0.004 || !ray(px, py, pz, lx / d, ly / d, lz / d, d - skip, true)) { direct[o + 3] += c[0] * g; direct[o + 4] += c[1] * g; direct[o + 5] += c[2] * g; }
        }
        if (turns > 1) { r1 = frac(r1 + G1 * 0.5); r2 = frac(r2 + G2 * 0.5); }
      }
      if (lights.sun && p < 2) { // only its bounce is kept here: the sun's own bright patch is drawn sharp, by a shadow map
        const d = lights.sun.dir, c = d[0] * nx + d[1] * ny + d[2] * nz, e = (r1 - 0.5) * 0.03, g = (r2 - 0.5) * 0.03;
        const u = c > 0 && !ray(px, py, pz, d[0] + e, d[1] + g, d[2] - e, 60, true) ? c : 0;
        for (let a = 0; a < 3; a++) sun[i * 3 + a] = p ? (sun[i * 3 + a] + lights.sun.c[a] * u) / 2 : lights.sun.c[a] * u;
      }
      // bounced light: look around, and see what the things in view send this way
      const sg = nz >= 0 ? 1 : -1, qa = -1 / (sg + nz), qb = nx * ny * qa, tx = 1 + sg * nx * nx * qa, ty = sg * qb, tz = -sg * nx, bx = qb, by = sg + ny * ny * qa, bz = -ny;
      const nr = bounce, keep = p < 5 ? 0.35 : 1; if (keep < 1 && p) { for (let m = 0; m < 6; m++) gather[o + m] *= keep; } got[i] = got[i] * (p ? keep : 1) + nr;
      for (let w = 0; w < nr; w++) {
        const kk = lone ? rays[i] : (rays[i] * 9 + tile[i]) * 16 + phase[i]; rays[i]++; // neighbouring 4×4 tiles look in different directions: the wide smoothing below puts them together
        const a = frac(0.5 + (kk + seed) * G1) * 6.2831853, r = frac(0.5 + (kk + seed) * G2), sr = Math.sqrt(r), cx = Math.cos(a) * sr, cy = Math.sin(a) * sr, cz = Math.sqrt(1 - r);
        const dx = tx * cx + bx * cy + nx * cz, dy = ty * cx + by * cy + ny * cz, dz = tz * cx + bz * cy + nz * cz;
        if (!ray(px, py, pz, dx, dy, dz, 40, false)) continue;
        near[i] += 1 / Math.max(0.03, hit.t); let j = -1, al, ao; const h = hit.prim;
        if (h < nb) {
          const c = boxChart[h * 6 + hit.face]; if (c < 0) continue;
          const q = c * 8, ax = hit.face >> 1, hx = px + dx * hit.t, hy = py + dy * hit.t, hz = pz + dz * hit.t, hu = ax === 0 ? hz : hx, hv = ax === 1 ? hz : hy;
          const iu = Math.min(chart[q + 1] - 1, Math.max(0, ((hu - chart[q + 3]) / chart[q + 5]) | 0)), iv = Math.min(chart[q + 2] - 1, Math.max(0, ((hv - chart[q + 4]) / chart[q + 6]) | 0));
          j = chart[q] + iv * chart[q + 1] + iu; al = chartAlbedo; ao = c * 3;
          const J = j * 6; for (let m = 0; m < 6; m++) gather[o + m] += light[J + m] * al[ao + (m % 3)];
        } else {
          const t = (h - nb) * 3, u = hit.u, v = hit.v, a0 = triSample[t] * 6, a1 = triSample[t + 1] * 6, a2 = triSample[t + 2] * 6, q = 1 - u - v;
          for (let m = 0; m < 6; m++) gather[o + m] += (light[a0 + m] * q + light[a1 + m] * u + light[a2 + m] * v) * triAlbedo[t + (m % 3)];
        }
      }
    }
  }
  /** What patches from..to have collected so far, as [N rgb, L rgb]: E straight from windows and lamps, G bounced (with how close other surfaces are, 1/m, as a 7th value), and the sun. */
  function collect(from, to) {
    const E = new Float32Array((to - from) * 6), G = new Float32Array((to - from) * 7), U = sun.slice(from * 3, to * 3);
    for (let i = from; i < to; i++) { const a = 1 / Math.max(1, passes[i]), b = 1 / Math.max(1, got[i]), e = (i - from) * 6, g = (i - from) * 7; for (let m = 0; m < 6; m++) { E[e + m] = direct[i * 6 + m] * a; G[g + m] = gather[i * 6 + m] * b; } G[g + 6] = near[i] / Math.max(1, rays[i]); }
    return { E, G, U };
  }
  return {
    S, step, collect, buried, tracer: tr,
    /** The room's latest light (all patches), so the next pass can bounce it once more. */
    setLight(x) { light = x; },
    /** Surfaces changed colour: the lamps' direct light still holds, the bounce starts again (from the light it had). */
    recolour(ca, ta) { chartAlbedo.set(ca); triAlbedo.set(ta); gather.fill(0); got.fill(0); },
  };
}

// ---------------- laying the patches out ----------------
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const TILES = [0, 5, 7, 3, 8, 1, 6, 2, 4];
const U = [2, 0, 0], V = [1, 2, 1]; // the two directions along a face whose normal is x, y or z

/**
 * room = { box: Float32Array(6/box), faces: Uint8Array(bit per face that may be seen), cell: Float32Array(patch size per box), boxAlbedo: Float32Array(3/box),
 *          vert: Float32Array(6/vertex: position, normal), tri, triSample, triAlbedo, bounds: [min xyz, max xyz] | null, lights }
 * Every face that can be seen gets a grid of patches (a chart) and a place in one picture (the atlas). Faces fully covered by a
 * neighbour, or lying on the outside of the room, get none. The same input always gives the same layout, in every worker.
 */
export function layout(room) {
  const { box, faces, cell, boxAlbedo, vert, tri, bounds } = room, nb = box.length / 6, nv = vert.length / 6;
  const tr = createTracer(box, new Float32Array(0)), boxChart = new Int32Array(nb * 6).fill(-1), charts = [], albedo = [];
  let base = 0;
  for (let b = 0; b < nb; b++) for (let f = 0; f < 6; f++) {
    if (!(faces[b] & (1 << f))) continue;
    const a = f >> 1, s = f & 1 ? 1 : -1, u = U[a], v = V[a], q = b * 6, at = box[q + a + (s > 0 ? 3 : 0)], u0 = box[q + u], v0 = box[q + v], w = box[q + 3 + u] - u0, h = box[q + 3 + v] - v0;
    if (w < 1e-4 || h < 1e-4) continue;
    if (bounds && (s > 0 ? at > bounds[3 + a] - 0.002 : at < bounds[a] + 0.002)) continue;
    const o = [0, 0, 0], d = [0, 0, 0]; o[a] = at + s * EPS; o[u] = u0 + w / 2; o[v] = v0 + h / 2; d[a] = s;
    if (tr.ray(...o, ...d, 1e-4, true) && tr.ray(...o, ...d, 1e-4, false)) { const c = tr.hit.prim * 6; if (box[c + u] <= u0 + 1e-3 && box[c + v] <= v0 + 1e-3 && box[c + 3 + u] >= u0 + w - 1e-3 && box[c + 3 + v] >= v0 + h - 1e-3) continue; }
    const tw = Math.max(1, Math.min(500, Math.ceil(w / cell[b] - 0.2))), th = Math.max(1, Math.min(500, Math.ceil(h / cell[b] - 0.2)));
    boxChart[q + f] = charts.length / 8; charts.push(base, tw, th, u0, v0, w / tw, h / th, f); albedo.push(boxAlbedo[b * 3], boxAlbedo[b * 3 + 1], boxAlbedo[b * 3 + 2]); base += tw * th;
  }
  const chart = new Float64Array(charts), nc = charts.length / 8, S = base + nv, sample = new Float32Array(S * 6), phase = new Uint8Array(S).fill(255), tile = new Uint8Array(S);
  const faceAt = new Float32Array(nc); for (let b = 0; b < nb; b++) for (let f = 0; f < 6; f++) { const c = boxChart[b * 6 + f]; if (c >= 0) faceAt[c] = box[b * 6 + (f >> 1) + (f & 1 ? 3 : 0)]; }
  for (let c = 0; c < nc; c++) {
    const q = c * 8, f = chart[q + 7], a = f >> 1, s = f & 1 ? 1 : -1, u = U[a], v = V[a], tw = chart[q + 1], th = chart[q + 2];
    for (let y = 0; y < th; y++) for (let x = 0; x < tw; x++) { const i = chart[q] + y * tw + x, o = i * 6; sample[o + a] = faceAt[c]; sample[o + u] = chart[q + 3] + (x + 0.5) * chart[q + 5]; sample[o + v] = chart[q + 4] + (y + 0.5) * chart[q + 6]; sample[o + 3 + a] = s; phase[i] = BAYER[(y & 3) * 4 + (x & 3)]; tile[i] = TILES[((y >> 2) % 3) * 3 + ((x >> 2) % 3)]; }
  }
  sample.set(vert, base * 6);
  const triSample = Int32Array.from(room.triSample, (i) => i + base);
  // atlas: tallest first onto shelves, one patch of margin all round
  const order = Array.from({ length: nc }, (_, i) => i).sort((p, q) => chart[q * 8 + 2] - chart[p * 8 + 2] || p - q), rect = new Int32Array(nc * 2);
  const need = order.reduce((n, c) => n + (chart[c * 8 + 1] + 2) * (chart[c * 8 + 2] + 2), 0), W = need > 1.6e6 ? 2048 : need > 2e5 ? 1024 : 512; let x = 0, y = 0, row = 0;
  for (const c of order) { const w = chart[c * 8 + 1] + 2, h = chart[c * 8 + 2] + 2; if (x + w > W) { x = 0; y += row; row = 0; } rect[c * 2] = x + 1; rect[c * 2 + 1] = y + 1; x += w; row = Math.max(row, h); }
  return { box, boxChart, tri, triSample, triAlbedo: room.triAlbedo, chart, chartAlbedo: new Float32Array(albedo), sample, phase, tile, lights: room.lights, texels: base, atlas: [W, Math.max(4, (y + row + 3) & ~3)], rect };
}

/** Splits the work into `n` even shares that never cut a chart in two: [[firstChart, endChart, firstVertex, endVertex]…]. */
export function shares(sc, n) {
  const nc = sc.chart.length / 8, nv = sc.phase.length - sc.texels, out = []; let c = 0;
  for (let k = 0; k < n; k++) { const goal = (sc.texels * (k + 1)) / n, c0 = c; if (k === n - 1) c = nc; else while (c < nc && sc.chart[c * 8] < goal) c++; out.push([c0, c, Math.floor((nv * k) / n), Math.floor((nv * (k + 1)) / n)]); }
  return out;
}

const f32 = new Float32Array(1), u32 = new Uint32Array(f32.buffer);
const half = (v) => { f32[0] = v < 65000 ? v : 65000; const x = u32[0], e = (x >>> 23) & 255; return e < 103 ? 0 : e < 113 ? ((x & 0x7fffff) | 0x800000) >> (126 - e) : ((e - 112) << 10) | ((x >>> 13) & 1023); };
const KERNEL = [0.125, 0.25, 0.25, 0.25, 0.125]; // weighs every place in the 4×4 pattern equally, so the pattern vanishes

/** One share of a room's calculation: marks its buried patches once, then each pass() refines and returns smoothed light. */
export function createShare(sc, [c0, c1, v0, v1]) {
  const bake = createBake(sc), { chart, phase } = sc, t0 = c0 < c1 ? chart[c0 * 8] : 0, t1 = c0 < c1 ? chart[(c1 - 1) * 8] + chart[(c1 - 1) * 8 + 1] * chart[(c1 - 1) * 8 + 2] : 0, vb = sc.texels;
  // a patch whose middle is covered is measured at whatever part of it shows; only when nothing shows does it count as buried
  const S = sc.sample, TRY = [[0.46, 0], [-0.46, 0], [0, 0.46], [0, -0.46], [0.46, 0.46], [-0.46, 0.46], [0.46, -0.46], [-0.46, -0.46]];
  for (let c = c0; c < c1; c++) {
    const q = c * 8, a = chart[q + 7] >> 1, u = U[a], v = V[a], n = chart[q + 1] * chart[q + 2];
    for (let i = chart[q]; i < chart[q] + n; i++) {
      if (!bake.buried(i)) continue; const o = i * 6, x = S[o + u], y = S[o + v], was = phase[i]; phase[i] = 254;
      for (const [p, r] of TRY) { S[o + u] = x + p * chart[q + 5]; S[o + v] = y + r * chart[q + 6]; if (!bake.buried(i)) { phase[i] = was; break; } }
      if (phase[i] === 254) { S[o + u] = x; S[o + v] = y; }
    }
  }
  /** Smooths each chart over its valid patches and fills the buried ones from their neighbours. */
  function smooth(E, k) {
    const out = new Float32Array(E.length), tmp = new Float32Array(250000 * (k + 1));
    for (let c = c0; c < c1; c++) {
      const q = c * 8, b = chart[q] - t0, w = chart[q + 1], h = chart[q + 2];
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { // along rows
        let n = 0; const o = (y * w + x) * (k + 1); for (let m = 0; m <= k; m++) tmp[o + m] = 0;
        for (let d = -2; d <= 2; d++) { const X = x + d; if (X < 0 || X >= w) continue; const i = b + y * w + X; if (phase[t0 + i] === 254) continue; n += KERNEL[d + 2]; for (let m = 0; m < k; m++) tmp[o + m] += E[i * k + m] * KERNEL[d + 2]; }
        tmp[o + k] = n;
      }
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { // then along columns
        let n = 0; const i = (b + y * w + x) * k;
        for (let d = -2; d <= 2; d++) { const Y = y + d; if (Y < 0 || Y >= h) continue; const o = (Y * w + x) * (k + 1), g = KERNEL[d + 2]; n += tmp[o + k] * g; for (let m = 0; m < k; m++) out[i + m] += tmp[o + m] * g; }
        if (n > 0) for (let m = 0; m < k; m++) out[i + m] /= n;
      }
    }
    return out;
  }
  /**
   * Bounced light changes slowly where nothing is close by: there it is averaged with patches `step` further along, up to 0.35 of the
   * distance to the things around. G holds 7 values a patch, the last being that nearness (1/m).
   */
  function widen(G, step) {
    const tmp = new Float32Array(G.length), out = new Float32Array(G.length);
    for (let c = c0; c < c1; c++) {
      const q = c * 8, b = chart[q] - t0, w = chart[q + 1], h = chart[q + 2];
      for (const [src, dst, cell, dx, dy] of [[G, tmp, chart[q + 5], step, 0], [tmp, out, chart[q + 6], 0, step]]) {
        const far = 0.35 / (step * cell); // nearness beyond which this step would blur something
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
          const i = (b + y * w + x) * 7; let n = 2; for (let m = 0; m < 6; m++) dst[i + m] = src[i + m] * 2; dst[i + 6] = src[i + 6];
          if (src[i + 6] < far) for (let s = -1; s <= 1; s += 2) { const X = x + s * dx, Y = y + s * dy; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const at = b + Y * w + X, j = at * 7; if (src[j + 6] >= far || phase[t0 + at] === 254) continue; // (a patch behind something has no light of its own to share)
            n++; for (let m = 0; m < 6; m++) dst[i + m] += src[j + m]; }
          for (let m = 0; m < 6; m++) dst[i + m] /= n;
        }
      }
    }
    return out;
  }
  const pack = (E, at) => { const n = E.length / 6, H = new Uint16Array(n * 4); for (let i = 0; i < n; i++) { H[i * 4] = half(E[i * 6 + at]); H[i * 4 + 1] = half(E[i * 6 + at + 1]); H[i * 4 + 2] = half(E[i * 6 + at + 2]); H[i * 4 + 3] = 15360; } return H; };
  return {
    range: [t0, t1, vb + v0, vb + v1], setLight: bake.setLight, recolour: bake.recolour,
    pass(bounce) {
      bake.step(t0, t1, bounce); bake.step(vb + v0, vb + v1, bounce);
      const A = bake.collect(t0, t1), B = bake.collect(vb + v0, vb + v1), E = smooth(A.E, 6), G = widen(widen(smooth(A.G, 7), 4), 8), out = new Float32Array(E.length + B.E.length);
      for (let i = 0, n = E.length / 6; i < n; i++) for (let m = 0; m < 6; m++) E[i * 6 + m] += G[i * 7 + m];
      for (let i = 0, n = B.E.length / 6; i < n; i++) for (let m = 0; m < 6; m++) B.E[i * 6 + m] += B.G[i * 7 + m];
      const N = pack(E, 0), L = pack(E, 3);
      out.set(E); out.set(B.E, E.length); const lone = B.E.slice();
      for (let i = 0; i < A.U.length / 3; i++) for (let m = 0; m < 3; m++) out[i * 6 + m] += A.U[i * 3 + m];
      for (let i = 0; i < B.U.length / 3; i++) for (let m = 0; m < 3; m++) out[E.length + i * 6 + m] += B.U[i * 3 + m];
      return { light: out, N, L, lone };
    },
  };
}
