// TV wall units, after HighLine's living-room work: a feature wall behind the screen (stone, marble, wood slats
// or paint), a floating console, tall display towers with LED-lit staggered shelves, and a panel with a lit niche.
// Run-local coordinates: x along the wall (0..L), z from the wall (0) into the room.
import * as THREE from '/vendor/three.module.min.js';
import { box, rbox, mesh, planeGeo, cylGeo, sphGeo, latheGeo, circleGeo, cachedTex, sized, RUG_Y } from './kit.js';
import { front, H, FRONT_T } from './builders.js';
import { concreteTexture, marbleTexture, rng } from './textures.js';
import { TVSTYLES, CABINETS } from '../designs.js';

const TD = 0.4; // tower / niche panel depth
const CD = 0.42, CB = 0.22, CH = 0.36; // floating console: depth, height above the floor, height
const T = 0.025; // shelf and side thickness
const TOP = H.ceil; // towers and panels run to the ceiling
const SHELVES = [0.53, 0.95, 1.37, 1.79, 2.21, 2.63];
const SOFA = { walnut: ['#6f7b66', '#d9cdb8'], marble: ['#d9d0c1', '#2b2b2d'], slats: ['#b9a58c', '#6f7b66'], white: ['#7f868e', '#e9e2d6'] };

/** Materials only TV units use, made once per palette. */
function mats(P) {
  if (P.tvm) return P.tvm;
  const S = (o) => P.own(new THREE.MeshStandardMaterial(o)), Ph = (o) => P.own(new THREE.MeshPhysicalMaterial(o));
  const id = TVSTYLES[P.design.tvstyle] ? P.design.tvstyle : 'walnut', st = TVSTYLES[id], [sofa, pillow] = SOFA[id];
  const stone = cachedTex('tv-stone', () => concreteTexture('#bcb9b3', 23)), marble = cachedTex('tv-marble', () => marbleTexture('#f2efe9', '#9a8a70', 17));
  const slab = (tex, w, h, pw, ph, i, o) => { const t = P.own(sized(tex, w, h, pw, ph)); t.offset.set(i * 0.37, i * 0.21); return o(t); };
  P.tvm = {
    accent: S({ color: st.accent, roughness: 0.82 }),
    liner: CABINETS[P.design.cabinet]?.wood ? P.front : P.darkWood, // the niche is lined with wood, as in the showroom
    stone: (w, h, i) => slab(stone, w, h, 2.4, 1.2, i, (map) => S({ map, roughness: 0.9 })),
    marble: (w, h, i) => slab(marble, w, h, 1.8, 0.9, i, (map) => Ph({ map, roughness: 0.12, clearcoat: 0.6, clearcoatRoughness: 0.08 })),
    joint: S({ color: '#77736d', roughness: 0.9 }),
    slat: CABINETS[P.design.cabinet]?.wood ? P.front : P.oak, backing: S({ color: '#24211f', roughness: 0.9 }),
    bezel: S({ color: '#0d0d0e', roughness: 0.4, metalness: 0.3 }),
    screen: Ph({ color: '#060607', roughness: 0.2, clearcoat: 0.45, clearcoatRoughness: 0.3 }), // soft sheen: sharp reflections read as stripes from afar
    speaker: S({ color: '#1b1b1c', roughness: 0.95 }),
    sofa: S({ color: sofa, roughness: 0.97 }), pillow: S({ color: pillow, roughness: 0.95 }),
  };
  return P.tvm;
}

// ---------- small display objects ----------
const VASE = [[0, 0], [0.05, 0.004], [0.075, 0.07], [0.05, 0.18], [0.03, 0.22], [0.035, 0.24]];
const BOTTLE = [[0, 0], [0.04, 0], [0.045, 0.12], [0.016, 0.2], [0.012, 0.28], [0.016, 0.29]];
const BOWL = [[0, 0], [0.05, 0.002], [0.075, 0.045], [0.072, 0.047]];
function ornament(g, P, x, y, z, seed, wide = 0.3) {
  const r = rng(seed), k = Math.floor(r() * 5);
  if (k === 0) mesh(g, latheGeo('tv-vase', VASE), r() < 0.5 ? P.ceramic : P.ceramicDark, x, y, z);
  else if (k === 1) { box(g, 0.1, 0.05, 0.1, P.darkWood, x, y + 0.025, z); mesh(g, sphGeo(0.06, 20, 14), P.accent, x, y + 0.11, z); }
  else if (k === 2) {
    [P.book1, P.book2, P.book3].forEach((m, i) => box(g, Math.min(0.22, wide * 0.7) - i * 0.02, 0.03, 0.16, m, x, y + 0.015 + i * 0.03, z));
    mesh(g, latheGeo('tv-bowl', BOWL), P.ceramic, x, y + 0.09, z);
  } else if (k === 3) {
    mesh(g, latheGeo('tv-bottle', BOTTLE), P.ceramicDark, x - 0.05, y, z);
    if (wide > 0.3) mesh(g, latheGeo('tv-vase', VASE), P.ceramic, x + 0.07, y, z, { shadow: false });
  } else { // upright books
    const n = Math.max(3, Math.floor(wide / 0.05)), m = [P.book1, P.book2, P.book3];
    for (let i = 0; i < Math.min(n, 6); i++) box(g, 0.03, 0.2 + r() * 0.05, 0.15, m[i % 3], x - 0.08 + i * 0.032, y + 0.11, z);
  }
}

// ---------- parts ----------
/** Feature wall behind the screen, from x0 to x1, floor to ceiling. `hole`: the screen's outline (run-local). */
function featureWall(g, P, x0, x1, kind, hole) {
  const M = mats(P), w = x1 - x0, slabs = Math.max(1, Math.round(w / 1.2)), sw = w / slabs;
  if (kind === 'stone' || kind === 'marble') {
    for (let i = 0; i < slabs; i++) box(g, sw - 0.004, TOP, 0.03, M[kind](sw, TOP, i), x0 + sw * (i + 0.5), TOP / 2, 0.015, { shadow: false });
    for (let i = 1; i < slabs; i++) box(g, 0.004, TOP, 0.026, M.joint, x0 + sw * i, TOP / 2, 0.013, { shadow: false });
  } else if (kind === 'slats') {
    box(g, w, TOP, 0.012, M.backing, (x0 + x1) / 2, TOP / 2, 0.006, { shadow: false });
    const n = Math.floor((w - 0.02) / 0.065), gap = (w - n * 0.04) / (n + 1);
    // No slat behind the screen: their edge-on sides get extrapolated depth at anti-aliasing samples and
    // would bleed through it. Slats there stop below and resume above the screen.
    const slat = (x, y0, y1) => y1 - y0 > 0.005 && box(g, 0.04, y1 - y0, 0.028, M.slat, x, (y0 + y1) / 2, 0.026, { shadow: false });
    for (let i = 0; i < n; i++) {
      const x = x0 + gap + 0.02 + i * (0.04 + gap);
      if (hole && x + 0.02 > hole.x0 && x - 0.02 < hole.x1) { slat(x, 0, hole.y0); slat(x, hole.y1, TOP); }
      else slat(x, 0, TOP);
    }
  }
}

/** Wall-mounted screen with a soundbar; a warm halo behind it in the evening. */
function screen(g, P, tv, zWall) {
  const M = mats(P), z = zWall + 0.06; // TV body centre, as on a wall bracket
  mesh(g, planeGeo(tv.w + 1.3, tv.h + 1.0), P.pool, tv.x, tv.y, zWall + 0.004, { shadow: false, receive: false });
  rbox(g, tv.w + 0.012, tv.h + 0.012, 0.04, M.bezel, tv.x, tv.y, z, {}, 0.004);
  mesh(g, planeGeo(tv.w, tv.h), M.screen, tv.x, tv.y, z + 0.024, { shadow: false, receive: false }); // 4 mm proud of the body
}

/** Floating console under the screen, with drawers and an LED wash underneath. */
function consoleUnit(g, P, x0, x1, seed) {
  const M = mats(P), len = x1 - x0, cx = (x0 + x1) / 2, top = CB + CH;
  box(g, len, CH, CD - FRONT_T, P.carcass, cx, CB + CH / 2, (CD - FRONT_T) / 2);
  const n = Math.max(2, Math.round(len / 0.7)), cw = len / n;
  for (let i = 0; i < n; i++) front(g, P, cw, CH, x0 + cw * (i + 0.5), CB + CH / 2, CD - FRONT_T, 'drawer');
  // evening: LED strip under the front edge washing the floor
  box(g, len - 0.06, 0.008, 0.01, P.toe, cx, CB - 0.005, CD - 0.06, { shadow: false, receive: false });
  mesh(g, planeGeo(len, 0.5), P.toeGlow, cx, 0.003, CD - 0.06 + 0.25, { shadow: false, receive: false, rot: [-Math.PI / 2, 0, 0] });
  // soundbar and a few objects on top
  const sb = Math.min(1.0, len * 0.4);
  rbox(g, sb, 0.065, 0.1, M.speaker, cx, top + 0.033, 0.22, {}, 0.02);
  if (len > 2.2) { ornament(g, P, x0 + 0.28, top, 0.22, seed + 2, 0.4); ornament(g, P, x1 - 0.3, top, 0.22, seed + 5, 0.4); }
}

/** Tall display tower: closed base with doors, then open shelves with LED under each and a staggered divider. */
function tower(g, P, x0, w, seed, mirror) {
  const cx = x0 + w / 2, inW = w - 2 * T;
  box(g, T, TOP, TD, P.carcass, x0 + T / 2, TOP / 2, TD / 2);
  box(g, T, TOP, TD, P.carcass, x0 + w - T / 2, TOP / 2, TD / 2);
  box(g, inW, TOP, 0.012, P.carcass, cx, TOP / 2, 0.006);
  box(g, inW, 0.06, TD - 0.04, P.plinth, cx, 0.03, (TD - 0.04) / 2);
  const dh = SHELVES[0] - 0.06 - 0.01, zf = TD - FRONT_T;
  if (inW >= 0.55) { front(g, P, inW / 2, dh, cx - inW / 4, 0.06 + dh / 2, zf, 'doorR'); front(g, P, inW / 2, dh, cx + inW / 4, 0.06 + dh / 2, zf, 'doorL'); }
  else front(g, P, inW, dh, cx, 0.06 + dh / 2, zf, 'doorR');
  const r = rng(seed);
  SHELVES.forEach((y, i) => {
    box(g, inW, T, TD - 0.012, P.carcass, cx, y, (TD + 0.012) / 2);
    const next = SHELVES[i + 1];
    if (!next) return;
    const gap = next - y - T, mid = y + T / 2 + gap / 2;
    const f = (i % 2 === 0) !== mirror ? 0.36 : 0.64, dx = x0 + T + inW * f; // staggered divider, alternating per row
    box(g, T * 0.8, gap, TD - 0.03, P.carcass, dx, mid, (TD + 0.012) / 2);
    box(g, inW - 0.02, 0.008, 0.012, P.led, cx, next - T / 2 - 0.006, TD - 0.05, { shadow: false }); // LED under the shelf above
    mesh(g, planeGeo(inW - 0.02, gap - 0.01), P.glow, cx, mid, 0.013, { shadow: false, receive: false });
    const wideLeft = f > 0.5, ox = wideLeft ? (x0 + T + dx) / 2 : (dx + x0 + w - T) / 2, room = inW * (wideLeft ? f : 1 - f);
    if (r() < 0.85) ornament(g, P, ox, y + T / 2, TD * 0.5, seed * 7 + i, room);
  });
  box(g, w, TOP - SHELVES[5] - T / 2, 0.02, P.carcass, cx, (TOP + SHELVES[5] + T / 2) / 2, TD - 0.01); // top fascia hides the LED
  box(g, w, T, TD, P.carcass, cx, TOP - T / 2, TD / 2); // closed top
}

/** Full-height panel in the accent colour with a lit, wood-lined niche. */
function nichePanel(g, P, x0, w, seed) {
  const M = mats(P), cx = x0 + w / 2, ow = Math.min(0.36, w * 0.5), oy = 1.05, oh = 0.8, side = (w - ow) / 2, dep = 0.22;
  box(g, side, TOP, TD, M.accent, x0 + side / 2, TOP / 2, TD / 2);
  box(g, side, TOP, TD, M.accent, x0 + w - side / 2, TOP / 2, TD / 2);
  box(g, ow, oy, TD, M.accent, cx, oy / 2, TD / 2);
  box(g, ow, TOP - oy - oh, TD, M.accent, cx, (TOP + oy + oh) / 2, TD / 2);
  box(g, ow, oh, TD - dep, M.accent, cx, oy + oh / 2, (TD - dep) / 2); // solid behind the recess
  box(g, ow, oh, 0.01, M.liner, cx, oy + oh / 2, TD - dep + 0.005);
  box(g, ow, 0.012, dep, M.liner, cx, oy + 0.006, TD - dep / 2);
  box(g, ow, 0.012, dep, M.liner, cx, oy + oh - 0.006, TD - dep / 2);
  for (const sx of [-1, 1]) box(g, 0.012, oh, dep, M.liner, cx + sx * (ow / 2 - 0.006), oy + oh / 2, TD - dep / 2);
  box(g, ow - 0.04, 0.008, 0.012, P.led, cx, oy + oh - 0.02, TD - 0.04, { shadow: false });
  mesh(g, planeGeo(ow - 0.03, oh - 0.03), P.glow, cx, oy + oh / 2, TD - dep + 0.012, { shadow: false, receive: false });
  ornament(g, P, cx, oy + 0.012, TD - dep / 2, seed, ow);
}

/** The whole wall unit. Returns the group, its length and the LED strips used for area lights. */
export function buildTvRun(run, P, design, tv) {
  const g = new THREE.Group(), strips = [];
  let x = 0, k = 0;
  for (const [kind, w] of run.parts) {
    if (kind === 'tv') {
      featureWall(g, P, x, x + w, design.tvwall, { x0: tv.x - tv.w / 2 - 0.01, x1: tv.x + tv.w / 2 + 0.01, y0: tv.y - tv.h / 2 - 0.01, y1: tv.y + tv.h / 2 + 0.01 });
      const zWall = design.tvwall === 'paint' ? 0 : design.tvwall === 'slats' ? 0.04 : 0.03;
      screen(g, P, tv, zWall);
      consoleUnit(g, P, x, x + w, 11);
    } else if (kind === 'tower') { tower(g, P, x, w, 3 + k * 5, k % 2 === 1); strips.push([x + 0.05, x + w - 0.05]); k++; }
    else nichePanel(g, P, x, w, 19);
    x += w;
  }
  return { group: g, L: x, strips, stripY: SHELVES[5] - T / 2 - 0.02, stripZ: TD - 0.12 };
}

// ---------- living room ----------
/** Sofa facing the TV wall, rug and a floor lamp. World coordinates. */
export function buildLivingRoom(P, { x, z, len, lampSide = -1 }) {
  const g = new THREE.Group(), M = mats(P), d = 0.95, fz = z - d / 2;
  mesh(g, planeGeo(Math.min(3.4, len + 1.0), 2.5), P.rug, x, RUG_Y, z - 0.85, { shadow: false, rot: [-Math.PI / 2, 0, 0] });
  // sofa
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) mesh(g, cylGeo(0.02, 0.016, 0.06, 10), P.darkWood, x + sx * (len / 2 - 0.08), 0.03, z + sz * (d / 2 - 0.08));
  rbox(g, len, 0.2, d, M.sofa, x, 0.16, z, {}, 0.04);
  rbox(g, len, 0.46, 0.2, M.sofa, x, 0.49, z + d / 2 - 0.1, {}, 0.06);
  for (const sx of [-1, 1]) rbox(g, 0.18, 0.36, d, M.sofa, x + sx * (len / 2 - 0.09), 0.42, z, {}, 0.07);
  const inner = len - 0.36, n = inner > 2.0 ? 3 : 2, cw = inner / n;
  for (let i = 0; i < n; i++) {
    const cx = x - inner / 2 + cw * (i + 0.5);
    rbox(g, cw - 0.015, 0.14, d - 0.24, M.sofa, cx, 0.33, fz + (d - 0.24) / 2 + 0.02, {}, 0.05);
    const back = rbox(g, cw - 0.03, 0.4, 0.16, M.sofa, cx, 0.6, z + d / 2 - 0.27, {}, 0.07); back.rotation.x = -0.12;
  }
  for (const sx of [-1, 1]) { const p = rbox(g, 0.4, 0.38, 0.12, M.pillow, x + sx * (inner / 2 - 0.25), 0.58, z + d / 2 - 0.38, {}, 0.06); p.rotation.set(-0.2, sx * 0.15, sx * 0.08); }
  // floor lamp at one end of the sofa (the left by default, away from the single-room camera); glows in the evening
  const lx = x + lampSide * (len / 2 + 0.38);
  if (lx > 0.3 && lx < 5.3) {
    mesh(g, cylGeo(0.14, 0.14, 0.02, 32), P.darkSteel, lx, 0.01, z);
    mesh(g, cylGeo(0.01, 0.01, 1.45, 10), P.darkSteel, lx, 0.73, z);
    mesh(g, cylGeo(0.17, 0.2, 0.26, 32, true), P.opal, lx, 1.5, z);
  }
  mesh(g, circleGeo(0.9, 32), P.aoBlob, x, 0.003, z, { shadow: false, receive: false, rot: [-Math.PI / 2, 0, 0] });
  return g;
}
