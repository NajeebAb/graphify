// Walking around the apartment: an occupancy grid of the floor (walls + furniture), A* through doors,
// line-of-sight smoothing, and sliding collision for keyboard walking. Pure data (no Three.js).
// Coordinates are floor (x, z) in metres.

/** An empty grid covering [x0, x1] × [z0, z1]. */
export function makeGrid({ x0, z0, x1, z1, cell = 0.1 }) {
  const nx = Math.ceil((x1 - x0) / cell), nz = Math.ceil((z1 - z0) / cell);
  return { x0, z0, cell, nx, nz, blocked: new Uint8Array(nx * nz) };
}
const idx = (g, i, j) => j * g.nx + i;
const inGrid = (g, i, j) => i >= 0 && j >= 0 && i < g.nx && j < g.nz;
export const cellOf = (g, x, z) => [Math.floor((x - g.x0) / g.cell), Math.floor((z - g.z0) / g.cell)];
export const centreOf = (g, i, j) => [g.x0 + (i + 0.5) * g.cell, g.z0 + (j + 0.5) * g.cell];
const freeCell = (g, i, j) => inGrid(g, i, j) && !g.blocked[idx(g, i, j)];

/** Mark every cell the rectangle touches. */
export function blockRect(g, ax, az, bx, bz) {
  const [i0, j0] = cellOf(g, Math.min(ax, bx), Math.min(az, bz)), [i1, j1] = cellOf(g, Math.max(ax, bx) - 1e-9, Math.max(az, bz) - 1e-9);
  for (let j = Math.max(0, j0); j <= Math.min(g.nz - 1, j1); j++) for (let i = Math.max(0, i0); i <= Math.min(g.nx - 1, i1); i++) g.blocked[idx(g, i, j)] = 1;
}

/** A copy where every cell whose centre is within r of a blocked cell is blocked too (room for the body). */
export function inflate(g, r) {
  const out = { ...g, blocked: new Uint8Array(g.blocked) }, k = Math.ceil(r / g.cell), offs = [];
  for (let dj = -k; dj <= k; dj++) for (let di = -k; di <= k; di++) {
    // distance from a cell centre to the nearest point of the neighbouring cell
    const dx = Math.max(0, Math.abs(di) - 0.5) * g.cell, dz = Math.max(0, Math.abs(dj) - 0.5) * g.cell;
    if ((di || dj) && Math.hypot(dx, dz) < r - 1e-9) offs.push([di, dj]);
  }
  for (let j = 0; j < g.nz; j++) for (let i = 0; i < g.nx; i++) {
    if (!g.blocked[idx(g, i, j)]) continue;
    for (const [di, dj] of offs) if (inGrid(g, i + di, j + dj)) out.blocked[idx(g, i + di, j + dj)] = 1;
  }
  return out;
}

export const isFree = (g, x, z) => freeCell(g, ...cellOf(g, x, z));

/** The free point nearest to (x, z), searching up to maxR metres; null when there is none. */
export function nearestFree(g, x, z, maxR = 2) {
  if (isFree(g, x, z)) return [x, z];
  const [ci, cj] = cellOf(g, x, z), k = Math.ceil(maxR / g.cell);
  let best = null, bd = Infinity;
  for (let r = 1; r <= k; r++) {
    for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) {
      if (Math.max(Math.abs(i - ci), Math.abs(j - cj)) !== r || !freeCell(g, i, j)) continue;
      const [px, pz] = centreOf(g, i, j), d = Math.hypot(px - x, pz - z);
      if (d < bd) { bd = d; best = [px, pz]; }
    }
    if (best && bd <= r * g.cell) break; // nothing in a later ring can be closer
  }
  return best && bd <= maxR ? best : null;
}

/** True when the straight segment a → b crosses only free cells. */
export function lineFree(g, a, b) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(L / (g.cell * 0.4)));
  for (let s = 0; s <= n; s++) if (!isFree(g, a[0] + ((b[0] - a[0]) * s) / n, a[1] + ((b[1] - a[1]) * s) / n)) return false;
  return true;
}

/** Shortest walk from → to (8-way A*, no corner cutting), smoothed to straight legs. Blocked ends snap to the nearest free spot. */
export function findPath(g, from, to) {
  const s = nearestFree(g, ...from, 1), t = nearestFree(g, ...to, 2);
  if (!s || !t) return null;
  if (lineFree(g, s, t)) return [s, t];
  const [si, sj] = cellOf(g, ...s), [ti, tj] = cellOf(g, ...t), N = g.nx * g.nz;
  const gs = new Float32Array(N).fill(Infinity), came = new Int32Array(N).fill(-1), closed = new Uint8Array(N);
  const h = (i, j) => { const dx = Math.abs(i - ti), dz = Math.abs(j - tj); return Math.max(dx, dz) + (Math.SQRT2 - 1) * Math.min(dx, dz); };
  const heap = []; // binary heap of [f, cell]
  const push = (f, c) => { heap.push([f, c]); let k = heap.length - 1; while (k > 0) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let k = 0; for (;;) { const l = 2 * k + 1, r = l + 1; let m = k; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m; } } return top; };
  const start = idx(g, si, sj), goal = idx(g, ti, tj);
  gs[start] = 0; push(h(si, sj), start);
  while (heap.length) {
    const [, c] = pop();
    if (closed[c]) continue;
    if (c === goal) break;
    closed[c] = 1;
    const ci = c % g.nx, cj = (c - ci) / g.nx;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue;
      const ni = ci + di, nj = cj + dj;
      if (!freeCell(g, ni, nj) || (di && dj && (!freeCell(g, ci + di, cj) || !freeCell(g, ci, cj + dj)))) continue;
      const n = idx(g, ni, nj), ng = gs[c] + (di && dj ? Math.SQRT2 : 1);
      if (ng < gs[n]) { gs[n] = ng; came[n] = c; push(ng + h(ni, nj), n); }
    }
  }
  if (came[goal] < 0) return null;
  const cells = [];
  for (let c = goal; c !== start; c = came[c]) cells.push(c);
  const pts = [s, ...cells.reverse().slice(0, -1).map((c) => centreOf(g, c % g.nx, Math.floor(c / g.nx))), t];
  // keep only the corners: from each point, jump to the farthest point still in plain sight
  const out = [pts[0]];
  for (let i = 0; i < pts.length - 1;) {
    let j = pts.length - 1;
    while (j > i + 1 && !lineFree(g, pts[i], pts[j])) j--;
    out.push(pts[j]); i = j;
  }
  return out;
}

/** Keyboard walking: move by delta, or slide along whatever is in the way. */
export function moveWithCollision(g, [x, z], [dx, dz]) {
  if (isFree(g, x + dx, z + dz)) return [x + dx, z + dz];
  if (dx && isFree(g, x + dx, z)) return [x + dx, z];
  if (dz && isFree(g, x, z + dz)) return [x, z + dz];
  return [x, z];
}
