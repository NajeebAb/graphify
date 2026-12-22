// Maths for the photo tour: 360° photos (equirectangular, image centre looking at the back wall, -z) plus a small
// distance map per photo, which says how far the room is in every direction. No Three.js, so it is unit-tested in Node.
// World: the apartment plan's metres (x right along the back wall, y up, z toward the front windows). yaw 0 looks at -z, positive turns left.

const TAU = Math.PI * 2;
export const dirOf = (yaw, pitch) => { const c = Math.cos(pitch); return [-Math.sin(yaw) * c, Math.sin(pitch), -Math.cos(yaw) * c]; };
export const anglesOf = ([x, y, z]) => ({ yaw: Math.atan2(-x, -z), pitch: Math.atan2(y, Math.hypot(x, z)) });
/** Direction -> image position, u from the left edge and v from the top, both 0..1. */
export const uvOf = ([x, y, z]) => { const l = Math.hypot(x, y, z) || 1; return [0.5 + Math.atan2(x, -z) / TAU, 0.5 - Math.asin(Math.max(-1, Math.min(1, y / l))) / Math.PI]; };
export const dirAt = (u, v) => { const lon = (u - 0.5) * TAU, lat = (0.5 - v) * Math.PI, c = Math.cos(lat); return [Math.sin(lon) * c, Math.sin(lat), -Math.cos(lon) * c]; };
export const turn = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

/** Distance map: `data` holds millimetres, row by row from the top, twice as wide as high. */
export function depthMap(data) {
  const h = Math.round(Math.sqrt(data.length / 2)), w = h * 2;
  if (w * h !== data.length) throw new Error('distance map: unexpected size');
  const px = (i, j) => data[Math.max(0, Math.min(h - 1, j)) * w + ((i % w) + w) % w] / 1000;
  const at = (dir) => { const [u, v] = uvOf(dir); return px(Math.floor(u * w), Math.floor(v * h)); };
  return {
    w, h, px, at,
    /** Can a world point be seen from this photo's position? `slack` forgives the map's coarse edges. */
    sees(eye, p, slack = 0.18) {
      const d = [p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]], dist = Math.hypot(...d);
      const [u, v] = uvOf(d), i = Math.floor(u * w), j = Math.floor(v * h);
      let far = 0; for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) far = Math.max(far, px(i + a, j + b));
      return far >= dist - slack;
    },
    /** World point of the surface in a direction. */
    hit(eye, dir) { const l = Math.hypot(...dir) || 1, t = at(dir); return [eye[0] + (dir[0] / l) * t, eye[1] + (dir[1] / l) * t, eye[2] + (dir[2] / l) * t]; },
  };
}

/**
 * The room around a photo as a mesh: one vertex per grid direction pushed out to the measured distance.
 * `weight` drops to near zero where the surface tears (a table edge against the wall behind it), so that while moving
 * between two photos the other one can fill what this one never saw.
 */
export function roomMesh(depth, eye, cols = 256, rows = 128) {
  const n = (cols + 1) * (rows + 1), position = new Float32Array(n * 3), weight = new Float32Array(n), dist = new Float32Array(n);
  for (let j = 0, k = 0; j <= rows; j++) for (let i = 0; i <= cols; i++, k++) {
    const dir = dirAt(i / cols, j / rows), t = depth.at(j === 0 || j === rows ? dir : dirAt(((i + 1e-4) % cols) / cols, j / rows));
    dist[k] = t; position[k * 3] = eye[0] + dir[0] * t; position[k * 3 + 1] = eye[1] + dir[1] * t; position[k * 3 + 2] = eye[2] + dir[2] * t;
  }
  const id = (i, j) => Math.max(0, Math.min(rows, j)) * (cols + 1) + ((i % cols) + cols) % cols;
  for (let j = 0, k = 0; j <= rows; j++) for (let i = 0; i <= cols; i++, k++) {
    let tear = 0; for (const m of [id(i + 1, j), id(i - 1, j), id(i, j + 1), id(i, j - 1)]) tear = Math.max(tear, Math.abs(dist[k] - dist[m]) / Math.min(dist[k], dist[m]));
    weight[k] = tear > 0.22 ? 0.02 : tear > 0.08 ? 1 - ((tear - 0.08) / 0.14) * 0.98 : 1;
  }
  const index = new Uint32Array(cols * rows * 6);
  for (let j = 0, k = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const a = j * (cols + 1) + i, b = a + cols + 1; index.set([a, b, a + 1, a + 1, b, b + 1], k); k += 6; }
  return { position, weight, index };
}

/** How far the view reaches before something blocks it, in metres: the middle one of five level looks across 50 degrees. */
export function openness(map, eye, yaw) {
  const d = [-0.44, -0.22, 0, 0.22, 0.44].map((a) => { const p = map.hit(eye, dirOf(yaw + a, 0)); return Math.hypot(p[0] - eye[0], p[2] - eye[2]); });
  return d.sort((x, y) => x - y)[2];
}
/** The best next photo for a click: near the clicked floor spot, and roughly in the direction looked at. */
export function bestLink(points, from, links, target) {
  const a = points[from], want = Math.atan2(target[0] - a.x, target[1] - a.z), reach = Math.hypot(target[0] - a.x, target[1] - a.z);
  let best = null, score = Infinity;
  for (const id of links) {
    const p = points[id], off = Math.abs(turn(want, Math.atan2(p.x - a.x, p.z - a.z)));
    if (off > 1.15) continue;
    const s = Math.hypot(p.x - target[0], p.z - target[1]) + off * 1.4;
    if (s < score) { score = s; best = id; }
  }
  return best && (reach > 0.7 || score < 0.7) ? best : null;
}

/** Fewest-steps route between two photos (shorter walks win ties). */
export function route(points, links, from, to) {
  const cost = { [from]: 0 }, prev = {}, open = new Set([from]);
  while (open.size) {
    let cur = null; for (const id of open) if (cur === null || cost[id] < cost[cur]) cur = id;
    if (cur === to) { const out = [to]; while (out[0] !== from) out.unshift(prev[out[0]]); return out; }
    open.delete(cur);
    for (const id of links[cur]) { const c = cost[cur] + 1 + Math.hypot(points[id].x - points[cur].x, points[id].z - points[cur].z) * 0.2; if (!(id in cost) || c < cost[id] - 1e-9) { cost[id] = c; prev[id] = cur; open.add(id); } }
  }
  return null;
}
