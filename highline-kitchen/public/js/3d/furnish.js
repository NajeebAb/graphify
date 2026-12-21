// Furniture and decor for a lived-in home: upholstered sofa and armchairs, coffee and side tables, a dining set,
// patterned rugs, curtains, framed art, lit ceiling panels, an entrance console and a dressing table.
// Every piece is built at the origin facing -z (toward the back wall) and placed with { x, z, rotY }.
import * as THREE from '/vendor/three.module.min.js';
import { box, rbox, mesh, planeGeo, cylGeo, sphGeo, torGeo, latheGeo, circleGeo, cachedTex, RUG_Y } from './kit.js';
import { marbleTexture, fineArtTexture, fabricTexture, rugTexture, woodTexture, radialTexture } from './textures.js';
import { H } from './builders.js';

/** Materials for the furniture of one palette, made once and disposed with the palette. */
export function furnishMats(P) {
  if (P._fm) return P._fm;
  const S = (o) => P.own(new THREE.MeshStandardMaterial(o)), Ph = (o) => P.own(new THREE.MeshPhysicalMaterial(o));
  const fab = (c, seed, rough = 0.95) => S({ map: cachedTex('fab-' + c, () => fabricTexture(c, seed)), roughness: rough });
  P._fm = {
    sofa: fab('#d6cfc3', 3), boucle: fab('#efe9df', 7), linen: fab('#e4dccf', 17), velvet: fab('#4a4f48', 23, 0.8),
    pillows: [fab('#b8693f', 9), fab('#ebe2d4', 11), fab('#566457', 13), fab('#cdb28a', 27)],
    marble: Ph({ map: cachedTex('fm-marble', () => marbleTexture('#f1eee8', '#a29684', 31)), roughness: 0.16, clearcoat: 0.6, clearcoatRoughness: 0.12 }),
    walnut: S({ map: cachedTex('fm-walnut', () => woodTexture('#6b4630', '#3a2416', 8)), roughness: 0.5 }),
    oak: S({ map: cachedTex('fm-oak', () => woodTexture('#c8a274', '#8d6844', 12)), roughness: 0.55 }),
    brass: S({ color: '#b89658', metalness: 1, roughness: 0.3 }),
    black: S({ color: '#1d1d1e', metalness: 0.55, roughness: 0.42 }),
    lacquer: Ph({ color: '#f1eee8', roughness: 0.35, clearcoat: 0.5, clearcoatRoughness: 0.2 }),
    sheer: S({ color: '#f7f4ef', roughness: 1, transparent: true, opacity: 0.62, side: THREE.DoubleSide, depthWrite: false }),
    drape: S({ map: cachedTex('fab-drape', () => fabricTexture('#cdbda6', 19)), roughness: 0.97, side: THREE.DoubleSide }),
    gypsum: S({ color: '#f6f4f0', roughness: 0.96, emissive: '#f4f0e9', emissiveIntensity: 0.4 }), // lit like the ceiling
    led: S({ color: '#fff4de', emissive: '#ffd9a2', emissiveIntensity: 0.6 }), // hidden LED lines (brighter in the evening)
    glow: new THREE.MeshBasicMaterial({ map: cachedTex('radial-warm', () => radialTexture('#ffcf92')), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.25, toneMapped: false }),
    mirror: S({ color: '#dfe6e8', metalness: 0.45, roughness: 0.1, emissive: '#aeb8bc', emissiveIntensity: 0.28 }), ceramic: P.ceramic, ceramicDark: P.ceramicDark, glass: P.clearGlass, opal: P.opal, leaf: P.leaf, leaf2: P.leaf2, terracotta: P.terracotta,
    books: [S({ color: '#2f3b3a', roughness: 0.8 }), S({ color: '#c9b79c', roughness: 0.8 }), S({ color: '#8a3d2b', roughness: 0.8 }), S({ color: '#e9e4da', roughness: 0.8 })],
    paper: S({ color: '#f4f0e8', roughness: 0.9 }),
  };
  P.own(P._fm.glow);
  return P._fm;
}

const place = (parent, g, { x = 0, z = 0, rotY = 0, y = 0 } = {}) => { g.position.set(x, y, z); g.rotation.y = rotY; parent.add(g); return g; };

// ---------------- seating ----------------
/** A deep three-seat sofa: floating plinth, loose seat and back cushions, scatter pillows. */
export function sofa(parent, P, { x, z, len = 2.3, rotY = 0, d = 0.98, pillows = true } = {}) {
  const M = furnishMats(P), g = new THREE.Group();
  rbox(g, len - 0.1, 0.1, d - 0.12, M.black, 0, 0.065, 0.02, {}, 0.02); // recessed plinth: the sofa seems to float
  rbox(g, len, 0.2, d, M.sofa, 0, 0.215, 0, {}, 0.06); // seat frame
  for (const s of [-1, 1]) rbox(g, 0.22, 0.42, d, M.sofa, s * (len / 2 - 0.11), 0.33, 0, {}, 0.09); // arms
  rbox(g, len - 0.04, 0.5, 0.22, M.sofa, 0, 0.42, d / 2 - 0.11, {}, 0.08); // back frame
  const inner = len - 0.44, n = inner > 2.0 ? 3 : 2, cw = inner / n;
  for (let i = 0; i < n; i++) {
    const cx = -inner / 2 + cw * (i + 0.5);
    rbox(g, cw - 0.014, 0.14, d - 0.27, M.sofa, cx, 0.385, -0.08, {}, 0.06); // seat cushion
    const back = rbox(g, cw - 0.024, 0.48, 0.19, M.sofa, cx, 0.66, d / 2 - 0.27, {}, 0.085); back.rotation.x = -0.17; // leaning back cushion
  }
  if (pillows) {
    const pl = [[-inner / 2 + 0.26, 0, -0.18], [-inner / 2 + 0.6, 2, 0.12], [inner / 2 - 0.27, 1, 0.2]];
    pl.forEach(([px, mi, yaw], i) => { const p = rbox(g, 0.46, 0.44, 0.13, M.pillows[mi], px, 0.64, d / 2 - 0.44 - i * 0.02, {}, 0.06); p.rotation.set(-0.26, yaw, (i % 2 ? -1 : 1) * 0.06); });
  }
  return place(parent, g, { x, z, rotY });
}

/** Lounge armchair: oak frame, bouclé seat and back. */
export function armchair(parent, P, { x, z, rotY = 0 } = {}) {
  const M = furnishMats(P), g = new THREE.Group();
  for (const [lx, lz] of [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]]) mesh(g, cylGeo(0.018, 0.013, 0.26, 10), M.oak, lx, 0.13, lz);
  rbox(g, 0.7, 0.06, 0.72, M.oak, 0, 0.27, 0, {}, 0.02);
  for (const s of [-1, 1]) rbox(g, 0.06, 0.26, 0.66, M.oak, s * 0.34, 0.43, 0.01, {}, 0.02);
  rbox(g, 0.6, 0.15, 0.62, M.boucle, 0, 0.375, -0.02, {}, 0.065);
  const back = rbox(g, 0.6, 0.48, 0.15, M.boucle, 0, 0.66, 0.28, {}, 0.07); back.rotation.x = -0.2;
  const p = rbox(g, 0.4, 0.34, 0.11, M.pillows[3], 0.04, 0.6, 0.15, {}, 0.05); p.rotation.set(-0.3, 0.15, 0.05);
  return place(parent, g, { x, z, rotY });
}

// ---------------- tables ----------------
/** Two nesting round tables: marble on a black pedestal, walnut on a brass ring; books and a vase on top. */
export function coffeeTables(parent, P, { x, z, rotY = 0 } = {}) {
  const M = furnishMats(P), g = new THREE.Group();
  mesh(g, cylGeo(0.48, 0.48, 0.035, 48), M.marble, 0, 0.385, 0);
  mesh(g, cylGeo(0.17, 0.22, 0.37, 32), M.black, 0, 0.185, 0);
  mesh(g, cylGeo(0.32, 0.32, 0.03, 40), M.walnut, 0.62, 0.315, 0.22);
  mesh(g, torGeo(0.29, 0.008, 8, 40), M.brass, 0.62, 0.03, 0.22, { rot: [Math.PI / 2, 0, 0] });
  for (const a of [0, 2.1, 4.2]) mesh(g, cylGeo(0.008, 0.008, 0.3, 8), M.brass, 0.62 + Math.cos(a) * 0.29, 0.15, 0.22 + Math.sin(a) * 0.29);
  // decor: book stack, a ceramic vase with dry branches, a tray with a candle
  [[0.24, 0.035, 0.17, 0], [0.22, 0.03, 0.16, 3], [0.2, 0.028, 0.15, 1]].reduce((y, [w, h, d, mi], i) => { const b = box(g, w, h, d, M.books[mi], -0.12, y + h / 2, 0.08, {}); b.rotation.y = i * 0.25; return y + h; }, 0.403);
  const vase = latheGeo('vase-tall', [[0, 0], [0.05, 0.01], [0.07, 0.08], [0.05, 0.18], [0.025, 0.24], [0.03, 0.26], [0, 0.26]], 28);
  mesh(g, vase, M.ceramicDark, 0.18, 0.403, -0.12);
  for (let i = 0; i < 5; i++) { const b = mesh(g, cylGeo(0.003, 0.004, 0.42, 5), M.walnut, 0.18 + Math.sin(i * 1.3) * 0.03, 0.85, -0.12 + Math.cos(i * 1.3) * 0.03); b.rotation.set(Math.sin(i * 2.1) * 0.35, 0, Math.cos(i * 1.7) * 0.35); }
  mesh(g, cylGeo(0.12, 0.12, 0.015, 32), M.brass, 0.62, 0.338, 0.22);
  mesh(g, cylGeo(0.035, 0.035, 0.08, 20), M.paper, 0.62, 0.385, 0.22);
  return place(parent, g, { x, z, rotY });
}

/** Side table with a ceramic table lamp (the shade glows in the evening). */
export function sideTableLamp(parent, P, { x, z, rotY = 0 } = {}) {
  const M = furnishMats(P), g = new THREE.Group();
  mesh(g, cylGeo(0.24, 0.24, 0.03, 36), M.marble, 0, 0.56, 0);
  for (const a of [0.4, 2.5, 4.6]) { const l = mesh(g, cylGeo(0.01, 0.01, 0.56, 8), M.brass, Math.cos(a) * 0.16, 0.28, Math.sin(a) * 0.16); l.rotation.set(Math.sin(a) * 0.12, 0, -Math.cos(a) * 0.12); }
  const base = latheGeo('lamp-base', [[0, 0], [0.08, 0.005], [0.11, 0.08], [0.09, 0.2], [0.03, 0.26], [0.02, 0.3], [0, 0.3]], 28);
  mesh(g, base, M.ceramic, 0.02, 0.575, 0.02);
  mesh(g, cylGeo(0.13, 0.17, 0.2, 32, true), M.opal, 0.02, 0.98, 0.02, { shadow: false });
  return place(parent, g, { x, z, rotY });
}

/** Arc floor lamp: marble foot, black arc, opal globe over the seat. */
export function arcLamp(parent, P, { x, z, rotY = 0 } = {}) {
  const M = furnishMats(P), g = new THREE.Group();
  mesh(g, cylGeo(0.16, 0.17, 0.05, 32), M.marble, 0, 0.025, 0);
  const pts = [[0, 0.05], [-0.02, 0.9], [-0.12, 1.55], [-0.36, 1.9], [-0.62, 1.93], [-0.82, 1.8]].map(([px, py]) => new THREE.Vector3(px, py, 0));
  const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.012, 8), M.black); tube.castShadow = true; g.add(tube); P.own(tube.geometry);
  const end = pts[pts.length - 1];
  mesh(g, cylGeo(0.004, 0.004, 0.1, 6), M.black, end.x, end.y - 0.05, 0);
  mesh(g, sphGeo(0.16, 28, 18), M.opal, end.x, end.y - 0.24, 0, { shadow: false });
  return place(parent, g, { x, z, rotY });
}

// ---------------- dining ----------------
function diningChair(g, M, x, z, rotY) {
  const c = new THREE.Group();
  for (const [lx, lz] of [[-0.19, -0.18], [0.19, -0.18], [-0.19, 0.18], [0.19, 0.18]]) { const l = mesh(c, cylGeo(0.016, 0.012, 0.44, 10), M.oak, lx, 0.22, lz); l.rotation.set(lz > 0 ? 0.06 : -0.04, 0, 0); }
  rbox(c, 0.47, 0.08, 0.46, M.linen, 0, 0.47, 0, {}, 0.03);
  const back = rbox(c, 0.45, 0.4, 0.06, M.linen, 0, 0.74, 0.21, {}, 0.028); back.rotation.x = -0.12;
  c.position.set(x, 0, z); c.rotation.y = rotY; g.add(c);
}
/** Dining table for six in front of the kitchen: oak top on black sled legs, linen chairs, runner and centrepiece, a linear pendant. */
export function diningSet(parent, P, { x, z, len = 2.0, d = 0.95, rotY = 0, pendantY = H.ceil } = {}) {
  const M = furnishMats(P), g = new THREE.Group();
  rbox(g, len, 0.045, d, M.oak, 0, 0.752, 0, {}, 0.012);
  for (const s of [-1, 1]) { // sled legs
    const lx = s * (len / 2 - 0.26);
    box(g, 0.05, 0.72, 0.05, M.black, lx, 0.37, -d / 2 + 0.12); box(g, 0.05, 0.72, 0.05, M.black, lx, 0.37, d / 2 - 0.12);
    box(g, 0.05, 0.04, d - 0.2, M.black, lx, 0.71, 0); box(g, 0.05, 0.03, d - 0.2, M.black, lx, 0.02, 0);
  }
  const per = 3, step = (len - 0.36) / per;
  for (let i = 0; i < per; i++) { const cx = -len / 2 + 0.18 + step * (i + 0.5); diningChair(g, M, cx, -d / 2 - 0.2, 0); diningChair(g, M, cx, d / 2 + 0.2, Math.PI); }
  rbox(g, len * 0.62, 0.004, 0.36, M.linen, 0, 0.776, 0, {}, 0.002); // runner
  const bowl = latheGeo('bowl-low', [[0, 0], [0.07, 0.005], [0.16, 0.05], [0.19, 0.09], [0.18, 0.09], [0.15, 0.055], [0, 0.02]], 32);
  mesh(g, bowl, M.ceramic, 0, 0.778, 0);
  [['#e8862a', -0.05, 0.02], ['#7ea34a', 0.05, -0.03], ['#d14d36', 0.0, 0.06], ['#e8862a', 0.07, 0.05]].forEach(([c, fx, fz], i) => mesh(g, sphGeo(0.035, 14, 10), i % 2 ? M.leaf2 : M.terracotta, fx, 0.83, fz));
  for (const s of [-1, 1]) { mesh(g, cylGeo(0.03, 0.035, 0.09, 20), M.brass, s * 0.42, 0.82, 0); mesh(g, cylGeo(0.012, 0.012, 0.22, 12), M.paper, s * 0.42, 0.975, 0); }
  // linear pendant: a slim black bar with a warm light line underneath
  const py = pendantY - 1.02;
  box(g, 1.3, 0.035, 0.06, M.black, 0, py, 0); box(g, 1.24, 0.006, 0.03, M.led, 0, py - 0.02, 0, { shadow: false });
  for (const s of [-1, 1]) mesh(g, cylGeo(0.0025, 0.0025, pendantY - py, 6), M.black, s * 0.55, (pendantY + py) / 2, 0, { shadow: false });
  return place(parent, g, { x, z, rotY });
}

// ---------------- textiles ----------------
/** A real area rug: 1 cm pile with rounded corners, pattern drawn for its own size. */
export function rug(parent, P, { x, z, w, d, rotY = 0, kind = 'living', seed = 5 } = {}) {
  const mat = P.own(new THREE.MeshStandardMaterial({ map: cachedTex(`rug-${kind}-${seed}`, () => rugTexture(kind, seed)), roughness: 1 }));
  const r = rbox(parent, w, 0.01, d, mat, x, RUG_Y + 0.005, z, { shadow: false }, 0.004);
  r.rotation.y = rotY; return r;
}

const wavyCache = new Map();
/** A curtain panel: a plane with soft vertical folds. */
function wavyGeo(w, h, folds, amp) {
  const k = [w, h, folds, amp].map((v) => v.toFixed(3)).join('|');
  if (!wavyCache.has(k)) {
    const geo = new THREE.PlaneGeometry(w, h, Math.max(16, Math.round(folds * 10)), 1), p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) { const u = p.getX(i) / w + 0.5; p.setZ(i, Math.sin(u * folds * Math.PI * 2) * amp); }
    geo.computeVertexNormals(); wavyCache.set(k, geo);
  }
  return wavyCache.get(k);
}
/**
 * Curtains for a window in a wall along x: a ceiling track, a sheer across the glass and two linen drapes at the sides.
 * at: the wall's inside face (z); facing: +1 when the room is toward +z.
 */
export function curtains(parent, P, { from, to, at, facing = 1, ceil = H.ceil } = {}) {
  const M = furnishMats(P), g = new THREE.Group(), z = at + facing * 0.11, w = to - from, cx = (from + to) / 2, h = ceil - 0.1;
  box(g, w + 0.9, 0.025, 0.04, M.black, cx, ceil - 0.05, z, { shadow: false });
  const sheer = mesh(g, wavyGeo(w + 0.3, h, (w + 0.3) * 4, 0.025), M.sheer, cx, h / 2 + 0.02, z - facing * 0.015, { shadow: false, receive: false });
  sheer.rotation.y = facing > 0 ? 0 : Math.PI;
  for (const s of [-1, 1]) {
    const dw = 0.5, dx = s < 0 ? from - 0.2 : to + 0.2;
    const drape = mesh(g, wavyGeo(dw, h, 3.2, 0.045), M.drape, dx, h / 2 + 0.02, z + facing * 0.02, { receive: true });
    drape.rotation.y = facing > 0 ? 0 : Math.PI;
  }
  parent.add(g); return g;
}

// ---------------- walls and ceilings ----------------
/** Framed canvas: frame, white mat and the print. rotY 0 faces +z. */
export function artwork(parent, P, { x, y = 1.6, z, w = 0.9, h = 1.2, rotY = 0, seed = 2, palette, frame = 'black', style = 'arches' } = {}) {
  const M = furnishMats(P), g = new THREE.Group(), fm = frame === 'brass' ? M.brass : frame === 'oak' ? M.oak : M.black;
  box(g, w, h, 0.035, fm, 0, 0, 0.0175);
  mesh(g, planeGeo(w - 0.04, h - 0.04), M.paper, 0, 0, 0.0355, { shadow: false });
  const art = P.own(new THREE.MeshStandardMaterial({ map: cachedTex(`fineart-${style}-${seed}-${palette || ''}`, () => fineArtTexture(style, seed, palette)), roughness: 0.85 }));
  mesh(g, planeGeo(w - 0.16, h - 0.16), art, 0, 0, 0.036, { shadow: false });
  return place(parent, g, { x, z, rotY, y });
}

/** A dropped gypsum panel under the ceiling with a hidden LED line around it (washes the ceiling in the evening). */
export function ceilingPanel(parent, P, { x, z, w, d, ceil = H.ceil } = {}) {
  const M = furnishMats(P), g = new THREE.Group(), t = 0.12;
  box(g, w, t, d, M.gypsum, x, ceil - t / 2 - 0.02, z, { shadow: false });
  for (const [bw, bd, bx, bz] of [[w, 0.012, x, z - d / 2], [w, 0.012, x, z + d / 2], [0.012, d, x - w / 2, z], [0.012, d, x + w / 2, z]]) box(g, bw, 0.02, bd, M.led, bx, ceil - 0.03, bz, { shadow: false });
  const glow = mesh(g, planeGeo(w + 0.7, d + 0.7), M.glow, x, ceil - 0.004, z, { shadow: false, receive: false, rot: [Math.PI / 2, 0, 0] });
  glow.renderOrder = 2;
  parent.add(g); return g;
}

// ---------------- entrance and dressing ----------------
/** Console table with decor; its round mirror goes on the wall (wallParent), so it hides with a cut-away wall. */
export function entranceConsole(parent, wallParent, P, { x, z, wallAt, facing = -1 } = {}) {
  const M = furnishMats(P), g = new THREE.Group();
  rbox(g, 1.15, 0.04, 0.36, M.walnut, 0, 0.8, 0, {}, 0.01);
  for (const s of [-1, 1]) { box(g, 0.025, 0.78, 0.3, M.black, s * 0.52, 0.39, 0); }
  box(g, 1.04, 0.02, 0.28, M.black, 0, 0.2, 0);
  const vase = latheGeo('vase-round', [[0, 0], [0.06, 0.01], [0.11, 0.09], [0.08, 0.2], [0.035, 0.25], [0.04, 0.27], [0, 0.27]], 28);
  mesh(g, vase, M.ceramic, -0.32, 0.82, 0);
  for (let i = 0; i < 4; i++) { const b = mesh(g, cylGeo(0.003, 0.004, 0.5, 5), M.walnut, -0.32, 1.25, 0); b.rotation.set(Math.sin(i * 1.9) * 0.4, i, Math.cos(i * 2.3) * 0.4); }
  [[0.26, 0.04, 0.2, 2], [0.24, 0.035, 0.18, 0]].reduce((y, [w, h, d, mi]) => { box(g, w, h, d, M.books[mi], 0.28, y + h / 2, 0); return y + h; }, 0.82);
  mesh(g, sphGeo(0.05, 16, 12), M.brass, 0.28, 0.945, 0);
  place(parent, g, { x, z, rotY: facing > 0 ? Math.PI : 0 }); // its front faces the room
  const mz = wallAt + facing * 0.03;
  mesh(wallParent, torGeo(0.42, 0.018, 12, 64), M.brass, x, 1.62, mz, { rot: [0, facing > 0 ? 0 : Math.PI, 0] });
  mesh(wallParent, circleGeo(0.41, 64), M.mirror, x, 1.62, mz + facing * 0.004, { shadow: false, rot: [0, facing > 0 ? 0 : Math.PI, 0] });
}

/** Dressing table against a wall along z (facing -x), with a lit mirror on that wall and a bouclé stool. */
export function vanity(parent, wallParent, P, { x, z, wallAt } = {}) {
  const M = furnishMats(P), g = new THREE.Group();
  rbox(g, 1.1, 0.04, 0.46, M.lacquer, 0, 0.76, 0, {}, 0.01);
  box(g, 1.1, 0.14, 0.44, M.lacquer, 0, 0.67, 0.0);
  box(g, 1.04, 0.004, 0.005, M.brass, 0, 0.67, -0.222);
  for (const s of [-1, 1]) box(g, 0.035, 0.6, 0.035, M.brass, s * 0.52, 0.3, -0.19), box(g, 0.035, 0.6, 0.035, M.brass, s * 0.52, 0.3, 0.19);
  for (let i = 0; i < 4; i++) mesh(g, cylGeo(0.025, 0.025, 0.09 + (i % 2) * 0.04, 16), i % 2 ? M.glass : M.ceramic, -0.38 + i * 0.07, 0.83 + (i % 2) * 0.02, -0.06);
  box(g, 0.2, 0.08, 0.14, M.walnut, 0.33, 0.82, -0.04);
  const stool = new THREE.Group();
  mesh(stool, cylGeo(0.23, 0.21, 0.42, 36), M.boucle, 0, 0.21, 0);
  stool.position.set(0, 0, -0.62); g.add(stool);
  place(parent, g, { x, z, rotY: Math.PI / 2 }); // its front (-z) turned to face -x, into the room
  // mirror with a soft LED halo on the wall above
  const mx = wallAt - 0.02;
  box(wallParent, 0.02, 1.05, 0.8, M.led, mx - 0.005, 1.48, z, { shadow: false });
  mesh(wallParent, planeGeo(0.74, 0.99), M.mirror, mx - 0.017, 1.48, z, { shadow: false, rot: [0, -Math.PI / 2, 0] });
}
