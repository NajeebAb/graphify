// Turns a built scene (many small meshes) into what the real renderer needs: a ray scene for the light calculation and
// a few large meshes to draw, one per surface. Boxes get a grid of light patches per face and softly rounded edges;
// everything curved is lit at its corners.
import * as THREE from '/vendor/three.module.min.js';
import { albedo } from './looks.js';
import { layout, createTracer } from './lightcore.js';

const U = [2, 0, 0], V = [1, 2, 1], v = new THREE.Vector3(), nm = new THREE.Matrix3();
const hash = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };

/** Which world axis each local axis follows, if the object stands square to the room; otherwise null. */
function square(m) {
  const e = m.elements; for (let c = 0; c < 3; c++) { let n = 0; for (let r = 0; r < 3; r++) if (Math.abs(e[c * 4 + r]) > 1e-4) n++; if (n !== 1) return null; } return true;
}

/**
 * root: the built scene. lookOf(material) → look. Options: cell (patch size, m), bounds ([min, max] of the room, faces outside are dropped),
 * windows (extra daylight openings), sun, tagOf(mesh) → string (kept apart, so a wall can be hidden), dropOf(mesh) → [delay 0-1, height] for the assembly.
 */
export function gather(root, lookOf, { cell = 0.035, bounds = null, windows = [], sun = null, tagOf = () => '', dropOf = null } = {}) {
  root.updateMatrixWorld(true);
  const boxes = [], free = [], glass = [], glow = [], lines = [], points = [];
  const add = (o) => {
    const look = lookOf(o.material); if (!look || look.skip) return;
    const g = o.geometry, tag = tagOf(o), drop = dropOf ? dropOf(o) : null, item = { look, geo: g, m: o.matrixWorld, tag, drop };
    if (!g.boundingBox) g.computeBoundingBox();
    const bb = g.boundingBox.clone().applyMatrix4(o.matrixWorld), a = bb.min.toArray(), b = bb.max.toArray(), size = b.map((x, i) => x - a[i]);
    if (look.sky || look.flat) { glow.push(item); return; }
    if (look.glass || look.sheer) { glass.push(item); return; }
    if (look.em) {
      glow.push(item); if (!look.em.w) return;
      const long = size.indexOf(Math.max(...size)), mid = a.map((x, i) => (x + b[i]) / 2), rest = Math.max(...size.filter((_, i) => i !== long)), rgb = look.em.c.map((x) => x * look.em.w);
      if (g.type === 'CircleGeometry') { const n = v.set(0, 0, 1).transformDirection(o.matrixWorld).toArray(); points.push({ p: mid.map((x, i) => x + n[i] * 0.012), r: 0.03, c: rgb, dir: n, cos: [0.95, 0.77], day: look.em.day }); }
      else if (size[long] > 4 * rest) { const p = mid.slice(), q = mid.slice(); p[long] = a[long]; q[long] = b[long]; lines.push({ a: p, b: q, c: rgb, day: look.em.day }); }
      else points.push({ p: mid, r: Math.min(...size) / 2.2, c: rgb, day: look.em.day });
      return;
    }
    const flat = g.type === 'PlaneGeometry', r = g.userData.r || 0;
    if ((flat || g.type === 'BoxGeometry') && square(o.matrixWorld)) {
      let faces = 63, back = false;
      if (flat) { v.set(0, 0, 1).transformDirection(o.matrixWorld); const n = v.toArray(), ax = n.findIndex((x) => Math.abs(x) > 0.5); faces = 1 << (ax * 2 + (n[ax] > 0 ? 1 : 0)); if (o.material.side === THREE.DoubleSide || look.both) faces |= 1 << (ax * 2 + (n[ax] > 0 ? 0 : 1)); }
      else if (o.material.side === THREE.BackSide) back = true;
      if (back) { for (let f = 0; f < 6; f++) { if (f === 3) continue; const ax = f >> 1, p = a.slice(), q = b.slice(); if (f & 1) p[ax] = q[ax]; else q[ax] = p[ax]; boxes.push({ ...item, a: p, b: q, faces: 1 << (f ^ 1), flat: true, r: 0 }); } } // an open basin: its walls, seen from inside
      else boxes.push({ ...item, a, b, faces, flat, r });
    } else free.push(item);
  };
  root.traverseVisible((o) => { if (o.isMesh) add(o); });

  // pieces of one material that lie flush against each other (a worktop around a sink, a stone front under its top) are one piece: no groove where they meet
  const kin = new Map(); boxes.forEach((b) => { if (!b.flat) (kin.get(b.look) || kin.set(b.look, []).get(b.look)).push(b); });
  for (const list of kin.values()) for (const b of list) for (const c of list) {
    if (b === c || b.tag !== c.tag) continue;
    for (let h = 0; h < 6; h++) {
      const a = h >> 1, u = U[a], w = V[a], face = h & 1 ? b.b[a] : b.a[a], other = h & 1 ? c.a[a] : c.b[a]; if (Math.abs(face - other) > 0.0012) continue;
      if (Math.min(b.b[u], c.b[u]) - Math.max(b.a[u], c.a[u]) < 0.008 || Math.min(b.b[w], c.b[w]) - Math.max(b.a[w], c.a[w]) < 0.008) continue;
      if ([u, w].some((k) => Math.abs(b.a[k] - c.a[k]) < 0.0006 || Math.abs(b.b[k] - c.b[k]) < 0.0006)) b.joined = (b.joined || 0) | (1 << h);
    }
  }

  // ---- ray scene ----
  const nb = boxes.length, box = new Float32Array(nb * 6), faces = new Uint8Array(nb), cells = new Float32Array(nb), boxAlbedo = new Float32Array(nb * 3);
  boxes.forEach((b, i) => { box.set(b.a, i * 6); box.set(b.b, i * 6 + 3); faces[i] = b.faces; const big = Math.max(...b.b.map((x, k) => x - b.a[k])); cells[i] = b.look.cell || (big > 2.4 ? cell * 1.25 : cell); boxAlbedo.set(albedo(b.look), i * 3); });
  let nv = 0, nt = 0; for (const f of free) { nv += f.geo.attributes.position.count; nt += (f.geo.index ? f.geo.index.count : f.geo.attributes.position.count) / 3; }
  const vert = new Float32Array(nv * 6), tri = new Float32Array(nt * 9), triSample = new Int32Array(nt * 3), triAlbedo = new Float32Array(nt * 3); let vo = 0, to = 0;
  for (const f of free) {
    const p = f.geo.attributes.position, n = f.geo.attributes.normal, ix = f.geo.index, c = ix ? ix.count : p.count, al = albedo(f.look), pull = new Float32Array(p.count * 4); f.v0 = vo; nm.getNormalMatrix(f.m); const flip = f.m.determinant() < 0;
    f.pos = new Float32Array(p.count * 3); f.nor = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(f.m).toArray(f.pos, i * 3); v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize().toArray(f.nor, i * 3); }
    for (let k = 0; k < c; k += 3) {
      const t = [0, 1, 2].map((q) => (ix ? ix.getX(k + q) : k + q)); if (flip) t.reverse();
      for (let a = 0; a < 3; a++) { const m = (f.pos[t[0] * 3 + a] + f.pos[t[1] * 3 + a] + f.pos[t[2] * 3 + a]) / 3; for (const q of t) pull[q * 4 + a] += m; }
      t.forEach((q, j) => { pull[q * 4 + 3]++; tri.set(f.pos.subarray(q * 3, q * 3 + 3), to * 9 + j * 3); triSample[to * 3 + j] = vo + q; }); triAlbedo.set(al, to * 3); to++;
    }
    for (let i = 0; i < p.count; i++) for (let a = 0; a < 3; a++) { const w = pull[i * 4 + 3] || 1, x = f.pos[i * 3 + a]; vert[(vo + i) * 6 + a] = x + (pull[i * 4 + a] / w - x) * 0.14 + f.nor[i * 3 + a] * 0.001; vert[(vo + i) * 6 + 3 + a] = f.nor[i * 3 + a]; } // measured a little inside its faces, clear of what the part stands on
    vo += p.count;
  }
  // light is measured once per small lump of surface facing one way (about half a patch across), then evened out over the corners
  const rep = new Int32Array(nv), lumps = new Map(), few = []; let nr = 0; const g = 1 / (cell * 0.55), q1 = (n) => Math.round(n * 1.6 + 2);
  for (let i = 0; i < nv; i++) { const o = i * 6, k = (((Math.floor(vert[o] * g) + 200) * 2048 + Math.floor(vert[o + 1] * g) + 20) * 2048 + Math.floor(vert[o + 2] * g) + 200) * 125 + q1(vert[o + 3]) * 25 + q1(vert[o + 4]) * 5 + q1(vert[o + 5]); let s = lumps.get(k); if (s === undefined) { lumps.set(k, (s = nr++)); few.push(i); } rep[i] = s; }
  const probes = new Float32Array(nr * 6); few.forEach((i, s) => probes.set(vert.subarray(i * 6, i * 6 + 6), s * 6)); const triProbe = triSample.map((i) => rep[i]);
  const sc = layout({ box, faces, cell: cells, boxAlbedo, vert: probes, tri, triSample: triProbe, triAlbedo, bounds, lights: { rects: windows, lines, points, sun } });

  // corners that share a place and a direction are one for the light, however the picture is cut
  const spot = new Int32Array(nv), seenAt = new Map(), probe = []; let ns = 0;
  const q3 = (n) => Math.min(7, Math.max(0, Math.round(n * 3.5 + 3.5)));
  for (let i = 0; i < nv; i++) { const o = i * 6, k = (((Math.round(vert[o] * 1000) + 2000) * 8192 + Math.round(vert[o + 1] * 1000) + 100) * 32768 + Math.round(vert[o + 2] * 1000) + 2000) * 512 + q3(vert[o + 3]) * 64 + q3(vert[o + 4]) * 8 + q3(vert[o + 5]); let s = seenAt.get(k); if (s === undefined) { seenAt.set(k, (s = ns++)); probe.push(rep[i]); } spot[i] = s; }
  const web = Int32Array.from(triSample, (i) => spot[i]);

  // ---- meshes to draw ----
  const groups = new Map(), W = sc.atlas[0], Ht = sc.atlas[1];
  const group = (look, tag) => { let m = groups.get(tag); if (!m) groups.set(tag, (m = new Map())); let g = m.get(look); if (!g) m.set(look, (g = { look, tag, pos: [], nor: [], uv: [], lm: [], fx: [], idx: [], n: 0, lone: [] })); return g; };
  const NO = [-1, 0], solid = createTracer(box, new Float32Array(0)), o3 = [0, 0, 0], d3 = [0, 0, 0];
  /** Is this face of a box free just beside its edge (halfway along), or pressed against something? */
  const open = (b, f, h, e) => { const a = f >> 1, c = h >> 1, t = 3 - a - c; o3[a] = (f & 1 ? b.b[a] : b.a[a]) + (f & 1 ? 0.0012 : -0.0012); o3[c] = h & 1 ? b.b[c] - e - 0.003 : b.a[c] + e + 0.003; o3[t] = (b.a[t] + b.b[t]) / 2; d3.fill(0); d3[a] = f & 1 ? 1 : -1; return !solid.ray(...o3, ...d3, 1e-4, true); };
  boxes.forEach((b, i) => {
    const l = b.look, g = group(l, b.tag), size = b.b.map((x, k) => x - b.a[k]), min = Math.min(...size), d = b.drop || NO;
    const jx = l.j ? hash(b.a[0], b.a[1], b.a[2]) : 0, jy = l.j ? hash(b.b[2], b.b[0], b.b[1]) : 0, [su, sv] = l.s || [1, 1], long = size.indexOf(Math.max(...size));
    const shut = b.r > 0.0075 ? [0, 1, 2, 3, 4, 5].map((f) => ![0, 1, 2, 3, 4, 5].some((h) => h >> 1 !== f >> 1 && open(b, f, h, 0.01))) : null, chartOf = (f) => (shut?.[f] ? -1 : sc.boxChart[i * 6 + f]), put = (p, n, f, by = f) => { // by: the face whose light it takes
      let c = chartOf(by), fa = by; if (c < 0) { let best = -9; for (let q = 0; q < 6; q++) if (chartOf(q) >= 0) { const s = n[q >> 1] * (q & 1 ? 1 : -1) + (q >> 1 === by >> 1 ? -1 : 0); if (s > best) { best = s; c = chartOf(q); fa = q; } } }
      const a = fa >> 1, q = c * 8, ax = f >> 1; g.pos.push(p[0], p[1], p[2]); g.nor.push(n[0], n[1], n[2]);
      if (l.fit) g.uv.push((p[U[ax]] - b.a[U[ax]]) / size[U[ax]], ax === 1 ? 1 - (p[V[ax]] - b.a[V[ax]]) / size[V[ax]] : (p[V[ax]] - b.a[V[ax]]) / size[V[ax]]);
      else { let u = p[U[ax]], w = p[V[ax]]; if (l.run && long !== V[ax] && long === U[ax]) { const t = u; u = w; w = t; } g.uv.push(u / su + jx, (ax === 1 ? -w : w) / sv + jy); }
      g.lm.push((sc.rect[c * 2] + Math.min(sc.chart[q + 1], Math.max(0, (p[U[a]] - sc.chart[q + 3]) / sc.chart[q + 5]))) / W, (sc.rect[c * 2 + 1] + Math.min(sc.chart[q + 2], Math.max(0, (p[V[a]] - sc.chart[q + 4]) / sc.chart[q + 6]))) / Ht);
      g.fx.push(d[0], d[1]); return g.n++;
    };
    let any = false; for (let f = 0; f < 6; f++) if (chartOf(f) >= 0) any = true; if (!any) return;
    const quad = (A, B, C, D) => g.idx.push(A, B, C, A, C, D), axis = (f) => { const n = [0, 0, 0]; n[f >> 1] = f & 1 ? 1 : -1; return n; };
    if (b.flat) {
      for (let f = 0; f < 6; f++) { if (!(b.faces & (1 << f)) || chartOf(f) < 0) continue; const a = f >> 1, u = U[a], w = V[a], n = axis(f), P = (x, y) => { const p = b.a.slice(); p[u] = x ? b.b[u] : b.a[u]; p[w] = y ? b.b[w] : b.a[w]; return put(p, n, f); }, q = [P(0, 0), P(1, 0), P(1, 1), P(0, 1)]; if ((f & 1) === (a === 2 ? 1 : 0)) quad(...q); else quad(q[3], q[2], q[1], q[0]); }
      return;
    }
    if (b.r > 0.0075) { // a soft, clearly rounded shape keeps its own form
      const p = b.geo.attributes.position, n = b.geo.attributes.normal, ix = b.geo.index, map = new Map(); nm.getNormalMatrix(b.m);
      for (let k = 0, c = ix ? ix.count : p.count; k < c; k++) { const q = ix ? ix.getX(k) : k; v.fromBufferAttribute(p, q).applyMatrix4(b.m); const P = v.toArray(); v.fromBufferAttribute(n, q).applyMatrix3(nm).normalize(); const N = v.toArray(), ab = N.map(Math.abs), a = ab.indexOf(Math.max(...ab)), f = a * 2 + (N[a] > 0 ? 1 : 0), key = P.map((x) => Math.round(x * 5e3)).join() + '|' + N.map((x) => Math.round(x * 20)).join(); let id = map.get(key); if (id === undefined) map.set(key, (id = put(P, N, f))); g.idx.push(id); }
      return;
    }
    // a box with a fine rounded edge: six faces pulled in, joined by strips whose shading turns the corner
    const e = l.bev === 0 ? 0 : Math.min(Math.max(b.r * 0.5, l.bev ?? 0.0008), min * 0.3), id = new Map(), at = (f, s, by = f) => { // corner s (0/1 per axis) as it lies on face f, lit like face `by`
      const k = by * 64 + f * 8 + s[0] + s[1] * 2 + s[2] * 4; let v0 = id.get(k); if (v0 === undefined) id.set(k, (v0 = put(s.map((q, a) => { const i = a === f >> 1 || (b.joined >> (a * 2 + q)) & 1 ? 0 : e; return q ? b.b[a] - i : b.a[a] + i; }), axis(f), f, by))); return v0;
    };
    const seen = [0, 1, 2, 3, 4, 5].map((f) => chartOf(f) >= 0), tri3 = (A, B, C, n) => { const p = g.pos, [ax, ay, az] = [p[A * 3], p[A * 3 + 1], p[A * 3 + 2]], q = [p[B * 3] - ax, p[B * 3 + 1] - ay, p[B * 3 + 2] - az], r = [p[C * 3] - ax, p[C * 3 + 1] - ay, p[C * 3 + 2] - az]; const s = (q[1] * r[2] - q[2] * r[1]) * n[0] + (q[2] * r[0] - q[0] * r[2]) * n[1] + (q[0] * r[1] - q[1] * r[0]) * n[2]; if (s >= 0) g.idx.push(A, B, C); else g.idx.push(A, C, B); };
    for (let f = 0; f < 6; f++) if (seen[f]) { const a = f >> 1, u = U[a], w = V[a], n = axis(f), P = (x, y) => { const s = [0, 0, 0]; s[a] = f & 1; s[u] = x; s[w] = y; return at(f, s); }; const q = [P(0, 0), P(1, 0), P(1, 1), P(0, 1)]; tri3(q[0], q[1], q[2], n); tri3(q[0], q[2], q[3], n); }
    if (!e) return;
    for (let f = 0; f < 6; f++) for (let h = (f | 1) + 1; h < 6; h++) { if (!seen[f] && !seen[h]) continue; const a = f >> 1, c = h >> 1, t = 3 - a - c, n = [0, 0, 0]; n[a] = f & 1 ? 1 : -1; n[c] = h & 1 ? 1 : -1; const S = (x) => { const s = [0, 0, 0]; s[a] = f & 1; s[c] = h & 1; s[t] = x; return s; }, free = [seen[f] && open(b, f, h, e), seen[h] && open(b, h, f, e)], by = free[0] ? f : free[1] ? h : -1; if (by < 0) continue; const A = at(f, S(0), by), B = at(f, S(1), by), C = at(h, S(1), by), D = at(h, S(0), by); tri3(A, B, C, n); tri3(A, C, D, n); }
    for (let x = 0; x < 2; x++) for (let y = 0; y < 2; y++) for (let z = 0; z < 2; z++) { const s = [x, y, z], by = seen[x] ? x : seen[2 + y] ? 2 + y : seen[4 + z] ? 4 + z : -1; if (by >= 0) tri3(at(x, s, by), at(2 + y, s, by), at(4 + z, s, by), [x * 2 - 1, y * 2 - 1, z * 2 - 1]); }
  });
  for (const f of free) {
    const l = f.look, g = group(l, f.tag), P = f.pos, N = f.nor, uv = f.geo.attributes.uv, ix = f.geo.index, n = P.length / 3, d = f.drop || NO, jx = l.j ? hash(P[0], P[1], P[2]) : 0, [su, sv] = l.s || [1, 1], o = g.n, flip = f.m.determinant() < 0;
    for (let i = 0; i < n; i++) {
      const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], ax = Math.abs(N[i * 3]), ay = Math.abs(N[i * 3 + 1]), az = Math.abs(N[i * 3 + 2]); g.pos.push(x, y, z); g.nor.push(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]);
      if (!l.s && uv) g.uv.push(uv.getX(i), uv.getY(i)); else if (ay > ax && ay > az) g.uv.push(x / su + jx, -z / sv); else if (ax > az) g.uv.push(z / su + jx, y / sv); else g.uv.push(x / su + jx, y / sv);
      g.lm.push(-1, 0); g.fx.push(d[0], d[1]); g.lone.push(g.n, f.v0 + i); g.n++;
    }
    for (let k = 0, c = ix ? ix.count : n; k < c; k += 3) { const t = [0, 1, 2].map((q) => o + (ix ? ix.getX(k + q) : k + q)); if (flip) t.reverse(); g.idx.push(...t); }
  }
  const meshes = [];
  for (const m of groups.values()) for (const g of m.values()) {
    if (!g.idx.length) continue;
    const G = new THREE.BufferGeometry(), A = (name, arr, n) => G.setAttribute(name, new THREE.BufferAttribute(new Float32Array(arr), n));
    A('position', g.pos, 3); A('normal', g.nor, 3); A('uv', g.uv, 2); A('aLm', g.lm, 2); if (dropOf) A('aFx', g.fx, 2); G.setIndex(g.n > 65535 ? new THREE.BufferAttribute(new Uint32Array(g.idx), 1) : new THREE.BufferAttribute(new Uint16Array(g.idx), 1));
    for (const k of ['aN', 'aL']) { const a = new THREE.BufferAttribute(new Float32Array(g.n * 3), 3); a.setUsage(THREE.DynamicDrawUsage); G.setAttribute(k, a); }
    meshes.push({ look: g.look, tag: g.tag, geo: G, lone: new Int32Array(g.lone) });
  }
  // lamps and panes stay simple: merged per look, drawn without baked light
  const merge = (items) => { const by = new Map(); for (const it of items) { const k = it.tag, m = by.get(k) || by.set(k, new Map()).get(k); (m.get(it.look) || m.set(it.look, []).get(it.look)).push(it); }
    const out = []; for (const [tag, m] of by) for (const [look, list] of m) {
      const pos = [], nor = [], uv = [], fx = [], idx = []; let n = 0;
      for (const it of list) { const p = it.geo.attributes.position, q = it.geo.attributes.normal, t = it.geo.attributes.uv, ix = it.geo.index, d = it.drop || NO; nm.getNormalMatrix(it.m); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(it.m); pos.push(v.x, v.y, v.z); v.fromBufferAttribute(q, i).applyMatrix3(nm).normalize(); nor.push(v.x, v.y, v.z); uv.push(t ? t.getX(i) : 0, t ? t.getY(i) : 0); fx.push(d[0], d[1]); } for (let k = 0, c = ix ? ix.count : p.count; k < c; k++) idx.push(n + (ix ? ix.getX(k) : k)); n += p.count; }
      const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); G.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); G.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); if (dropOf) G.setAttribute('aFx', new THREE.Float32BufferAttribute(fx, 2)); G.setIndex(idx); out.push({ look, tag, geo: G });
    } return out; };
  return { sc, meshes, glass: merge(glass), glow: merge(glow), spot, spots: ns, web, probe: Int32Array.from(probe), counts: { boxes: nb, tris: nt, verts: nv, probes: nr, patches: sc.texels } };
}

