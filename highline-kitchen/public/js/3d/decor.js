// Furniture, lighting and styling props.
import * as THREE from '/vendor/three.module.min.js';
import { box, rbox, mesh, cylGeo, sphGeo, torGeo, latheGeo, circleGeo, planeGeo } from './kit.js';
import { rng } from './textures.js';
import { lum } from '../designs.js';

const modX = (run, type, last = false) => {
  let x = 0, found = null;
  for (const [t, w] of run.modules) { if (t === type) { found = x + w / 2; if (!last) return found; } x += w; }
  return found;
};

// ---------- small props ----------
function boards(g, P, x, y) {
  rbox(g, 0.3, 0.44, 0.02, P.oak, x, y + 0.22, 0.05, { rot: [-0.12, 0, 0] }, 0.03);
  rbox(g, 0.24, 0.34, 0.022, P.darkWood, x + 0.1, y + 0.17, 0.08, { rot: [-0.1, 0, 0.04] }, 0.03);
}
function coffeeMachine(g, P, x, y) {
  const dark = P.st.finish === 'gloss' && lum(P.design.cabinet) < 0.6 ? P.brushed : P.ceramicDark;
  rbox(g, 0.26, 0.36, 0.36, P.brushed, x, y + 0.18, 0.2, {}, 0.02);
  rbox(g, 0.22, 0.12, 0.02, P.blackGlass, x, y + 0.27, 0.385, {}, 0.005);
  box(g, 0.2, 0.012, 0.12, dark, x, y + 0.03, 0.36);
  mesh(g, cylGeo(0.035, 0.028, 0.07, 18), P.ceramic, x, y + 0.072, 0.35);
}
function jars(g, P, x, y) {
  [[0, 0.18, 0.05], [0.11, 0.14, 0.045], [0.2, 0.1, 0.04]].forEach(([dx, h, r]) => {
    mesh(g, cylGeo(r, r, h, 20), P.ceramic, x + dx, y + h / 2, 0.12);
    mesh(g, cylGeo(r + 0.002, r + 0.002, 0.02, 20), P.oak, x + dx, y + h + 0.01, 0.12);
  });
}
function vase(g, P, x, y, z = 0.25) {
  const v = latheGeo('vase', [[0, 0], [0.06, 0.005], [0.085, 0.08], [0.06, 0.2], [0.035, 0.26], [0.04, 0.28]]);
  mesh(g, v, P.st.finish === 'gloss' && lum(P.design.cabinet) < 0.02 ? P.ceramic : P.ceramicDark, x, y, z);
  const r = rng(Math.round(x * 100));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + r(), lean = 0.15 + r() * 0.3, len = 0.32 + r() * 0.25;
    const sg = new THREE.Group(); sg.position.set(x, y + 0.25, z); sg.rotation.set(Math.sin(a) * lean, 0, -Math.cos(a) * lean);
    mesh(sg, cylGeo(0.003, 0.004, len, 6), P.leaf, 0, len / 2, 0, { shadow: false });
    for (let k = 0; k < 7; k++) {
      const leaf = mesh(sg, sphGeo(0.024, 8, 6), k % 2 ? P.leaf : P.leaf2, (k % 2 ? 0.018 : -0.018), len * (0.3 + k * 0.1), 0, { shadow: false });
      leaf.scale.set(1, 0.6, 0.22);
    }
    g.add(sg);
  }
}
function books(g, P, x, y, z = 0.3) {
  [[0.24, 0.04, P.book1], [0.22, 0.035, P.book2], [0.2, 0.03, P.book3]].reduce((yy, [w, h, m], i) => {
    rbox(g, w, h, 0.17, m, x + (i % 2 ? 0.01 : -0.01), yy + h / 2, z, {}, 0.004); return yy + h;
  }, y);
}
function fruitBowl(g, P, x, y, z) {
  const bowl = latheGeo('bowl', [[0, 0], [0.07, 0.003], [0.15, 0.05], [0.17, 0.085], [0.165, 0.088], [0.14, 0.055], [0.06, 0.014], [0, 0.012]], 40);
  mesh(g, bowl, P.st.finish === 'wood' || P.st.finish === 'matte' ? P.oak : P.ceramic, x, y, z);
  const r = rng(7); const fr = [P.orange, P.lemon, P.apple, P.orange, P.lemon, P.orange, P.apple];
  fr.forEach((m, i) => {
    const a = (i / fr.length) * Math.PI * 2, rad = i < 5 ? 0.075 : 0.02;
    mesh(g, sphGeo(0.037 + r() * 0.006, 18, 12), m, x + Math.cos(a) * rad, y + 0.055 + (i >= 5 ? 0.05 : 0), z + Math.sin(a) * rad);
  });
}
function plates(g, P, x, y, z) { for (let i = 0; i < 5; i++) mesh(g, cylGeo(0.11, 0.1, 0.012, 32), P.ceramic, x, y + 0.008 + i * 0.014, z); }
function bowlsStack(g, P, x, y, z) {
  const b = latheGeo('sbowl', [[0, 0], [0.04, 0.002], [0.075, 0.035], [0.08, 0.055], [0.075, 0.055], [0.068, 0.036], [0.035, 0.008], [0, 0.007]], 32);
  for (let i = 0; i < 3; i++) mesh(g, b, i === 1 ? P.ceramicDark : P.ceramic, x, y + i * 0.022, z);
}
export function smallPlant(g, P, x, y, z, seed = 1, trailing = false) {
  mesh(g, cylGeo(0.06, 0.045, 0.1, 20), trailing ? P.ceramic : P.terracotta, x, y + 0.05, z);
  mesh(g, circleGeo(0.056, 16), P.soil, x, y + 0.095, z, { rot: [-Math.PI / 2, 0, 0], shadow: false });
  const r = rng(seed);
  for (let i = 0; i < (trailing ? 22 : 16); i++) {
    const a = r() * Math.PI * 2, d = 0.02 + r() * 0.06;
    const lx = x + Math.cos(a) * d * (trailing ? 1.6 : 1), lz = z + Math.sin(a) * d, ly = trailing ? y + 0.1 - r() * 0.12 : y + 0.11 + r() * 0.1;
    const leaf = mesh(g, sphGeo(0.028, 8, 6), r() < 0.5 ? P.leaf : P.leaf2, lx, ly, lz, { shadow: false });
    leaf.scale.set(1, 0.3, 0.6); leaf.rotation.set(r() * 3, a, r() * 1.5);
  }
}

export function shelfDecor(g, P, cx, y, z, w, seed) {
  const k = Math.round(seed * 10) % 3;
  if (k === 0) { plates(g, P, cx - w * 0.25, y, z); jars(g, P, cx + 0.02, y); }
  else if (k === 1) { bowlsStack(g, P, cx - w * 0.22, y, z); smallPlant(g, P, cx + w * 0.2, y, z, 3, true); }
  else { books(g, P, cx - w * 0.18, y, z); vase(g, P, cx + w * 0.22, y, z); }
}

/** Props on a run's worktop, chosen by the run's role. */
export function counterDecor(g, P, role, L, y, run) {
  if (role === 'back' || role === 'straight') {
    const bx = modX(run, 'corner') ?? modX(run, 'drawers');
    if (bx !== null) boards(g, P, bx, y);
    const jx = modX(run, 'dish'); if (jx !== null) jars(g, P, jx - 0.08, y);
    const cx = modX(run, 'base', true); if (cx !== null) coffeeMachine(g, P, cx, y);
  } else if (role === 'left') {
    const vx = modX(run, 'drawers'); if (vx !== null) vase(g, P, vx, y);
    const bx = modX(run, 'base', true); if (bx !== null) books(g, P, bx, y, 0.3);
  } else if (role === 'island' || role === 'pen') {
    fruitBowl(g, P, L * 0.36, y, 0.12);
    if (role === 'island') vase(g, P, L * 0.72, y, 0.12); else books(g, P, L * 0.75, y, 0.12);
  }
}

// ---------- stools ----------
export function stool(g, P, x, z, rotY = 0) {
  const s = new THREE.Group(), type = P.st.stool, leg = P.stoolLeg;
  const seatY = 0.66;
  if (type === 'wood') {
    mesh(s, cylGeo(0.18, 0.18, 0.04, 32), P.oak, 0, seatY, 0);
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4;
      mesh(s, cylGeo(0.014, 0.018, seatY, 10), P.oak, Math.cos(a) * 0.13, seatY / 2, Math.sin(a) * 0.13, { rot: [Math.sin(a) * -0.08, 0, Math.cos(a) * 0.08] }); }
    mesh(s, torGeo(0.14, 0.008, 8, 32), P.oak, 0, 0.24, 0, { rot: [Math.PI / 2, 0, 0] });
  } else {
    rbox(s, 0.42, 0.07, 0.4, P.fabric, 0, seatY, 0, {}, 0.03);
    const backH = type === 'classic' ? 0.42 : type === 'gold' ? 0.3 : 0.22;
    rbox(s, 0.42, backH, 0.05, type === 'classic' ? P.fabric : P.fabric, 0, seatY + 0.05 + backH / 2, -0.19, { rot: [-0.08, 0, 0] }, 0.025);
    const legMat = type === 'classic' ? P.darkWood : leg;
    for (const [dx, dz] of [[-0.17, -0.16], [0.17, -0.16], [-0.17, 0.16], [0.17, 0.16]])
      mesh(s, cylGeo(type === 'classic' ? 0.016 : 0.01, type === 'classic' ? 0.012 : 0.01, seatY - 0.03, 10), legMat, dx, (seatY - 0.03) / 2, dz);
    if (type === 'classic') for (const dx of [-0.17, 0.17]) box(s, 0.025, backH, 0.025, P.darkWood, dx, seatY + 0.05 + backH / 2, -0.2);
    box(s, 0.36, 0.012, 0.012, legMat, 0, 0.24, 0.16); box(s, 0.36, 0.012, 0.012, legMat, 0, 0.24, -0.16);
    box(s, 0.012, 0.012, 0.32, legMat, -0.17, 0.24, 0); box(s, 0.012, 0.012, 0.32, legMat, 0.17, 0.24, 0);
  }
  s.position.set(x, 0, z); s.rotation.y = rotY; g.add(s);
  // soft floor shadow
  mesh(g, planeGeo(0.6, 0.6), P.aoBlob, x, 0.003, z, { shadow: false, receive: false, rot: [-Math.PI / 2, 0, 0] });
}

// ---------- pendants ----------
export function pendant(parent, P, type, x, z, ceil, hang = 0.85) {
  const y = ceil - hang;
  const cord = (yy) => mesh(parent, cylGeo(0.003, 0.003, ceil - yy, 6), P.darkSteel, x, (ceil + yy) / 2, z, { shadow: false });
  mesh(parent, cylGeo(0.05, 0.05, 0.02, 20), type === 'globe' ? P.accent : P.darkSteel, x, ceil - 0.01, z, { shadow: false });
  if (type === 'dome') {
    cord(y + 0.18);
    mesh(parent, latheGeo('dome', [[0.012, 0.2], [0.05, 0.19], [0.12, 0.12], [0.17, 0.02], [0.175, 0], [0.17, 0.005], [0.115, 0.115], [0.045, 0.18], [0.01, 0.19]], 40), P.shade, x, y, z);
    mesh(parent, sphGeo(0.04, 16, 12), P.bulb, x, y + 0.04, z, { shadow: false });
  } else if (type === 'globe') {
    cord(y + 0.13);
    mesh(parent, sphGeo(0.13, 32, 24), P.opal, x, y, z, { shadow: false });
    mesh(parent, cylGeo(0.035, 0.045, 0.04, 20), P.accent, x, y + 0.13, z);
  } else if (type === 'lantern') {
    cord(y + 0.2);
    const s = 0.22;
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(parent, 0.012, 0.32, 0.012, P.accent, x + dx * s / 2, y + 0.04, z + dz * s / 2, { shadow: false });
    box(parent, s + 0.03, 0.025, s + 0.03, P.accent, x, y + 0.2, z); box(parent, s + 0.02, 0.02, s + 0.02, P.accent, x, y - 0.12, z);
    for (const [dx, dz, ry] of [[0, -1, 0], [0, 1, 0], [-1, 0, Math.PI / 2], [1, 0, Math.PI / 2]])
      mesh(parent, planeGeo(s, 0.3), P.clearGlass, x + dx * s / 2, y + 0.04, z + dz * s / 2, { shadow: false, rot: [0, ry, 0] });
    mesh(parent, sphGeo(0.035, 16, 12), P.bulb, x, y + 0.03, z, { shadow: false });
  } else if (type === 'rattan') {
    cord(y + 0.28);
    mesh(parent, latheGeo('rattan', [[0.02, 0.28], [0.1, 0.26], [0.19, 0.16], [0.22, 0.04], [0.21, 0], [0.2, 0.003], [0.18, 0.155], [0.095, 0.25], [0.018, 0.27]], 40), P.rattan, x, y, z);
    mesh(parent, sphGeo(0.045, 16, 12), P.bulb, x, y + 0.08, z, { shadow: false });
  }
}
export function linearPendant(parent, P, x, z, len, ceil, rotY = 0) {
  const g = new THREE.Group(); const y = ceil - 0.8;
  rbox(g, len, 0.035, 0.05, P.darkSteel, 0, y, 0, {}, 0.01);
  box(g, len - 0.04, 0.004, 0.03, P.led, 0, y - 0.019, 0, { shadow: false });
  for (const dx of [-len / 2 + 0.1, len / 2 - 0.1]) mesh(g, cylGeo(0.0025, 0.0025, 0.8, 6), P.darkSteel, dx, ceil - 0.4, 0, { shadow: false });
  g.position.set(x, 0, z); g.rotation.y = rotY; parent.add(g);
}

// ---------- big floor plant ----------
export function floorPlant(parent, P, x, z, seed = 4) {
  const pot = latheGeo('pot', [[0, 0], [0.15, 0], [0.19, 0.04], [0.2, 0.42], [0.21, 0.44], [0.19, 0.44], [0.18, 0.4], [0, 0.4]], 40);
  mesh(parent, pot, P.ceramicDark, x, 0, z);
  mesh(parent, circleGeo(0.18, 24), P.soil, x, 0.4, z, { rot: [-Math.PI / 2, 0, 0], shadow: false });
  const r = rng(seed);
  mesh(parent, cylGeo(0.015, 0.022, 0.9, 8), P.darkWood, x, 0.85, z);
  for (let i = 0; i < 70; i++) {
    const h = 0.7 + r() * 0.85, a = r() * Math.PI * 2, d = 0.05 + r() * 0.32 * Math.sin(((h - 0.6) / 1) * Math.PI);
    const leaf = mesh(parent, sphGeo(0.06, 10, 8), r() < 0.55 ? P.leaf : P.leaf2, x + Math.cos(a) * d, h, z + Math.sin(a) * d, { shadow: true });
    leaf.scale.set(0.9, 0.18, 1.5); leaf.rotation.set(-0.5 + r(), a, 0.3 * (r() - 0.5));
  }
  mesh(parent, planeGeo(0.8, 0.8), P.aoBlob, x, 0.003, z, { shadow: false, receive: false, rot: [-Math.PI / 2, 0, 0] });
}
