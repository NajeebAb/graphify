// Furniture, lighting and styling props.
import * as THREE from '/vendor/three.module.min.js';
import { box, rbox, mesh, cylGeo, sphGeo, torGeo, latheGeo, planeGeo } from './kit.js';
import { model } from './models.js';
import { lum } from '../designs.js';

const modX = (run, type, last = false) => {
  let x = 0, found = null;
  for (const [t, w] of run.modules) { if (t === type) { found = x + w / 2; if (!last) return found; } x += w; }
  return found;
};

// ---------- small props ----------
/** A turned shape from a few outline points, with the curve between them rounded. */
export function turned(key, pts, seg = 48, round = 5) {
  if (!round) return latheGeo('t-' + key, pts, seg);
  const c = new THREE.SplineCurve(pts.map(([x, y]) => new THREE.Vector2(x, y))); return latheGeo('t-' + key, c.getPoints((pts.length - 1) * round).map((q) => [Math.max(0, q.x), q.y]), seg);
}
function boards(g, P, x, y) {
  rbox(g, 0.3, 0.44, 0.02, P.oak, x, y + 0.222, 0.05, { rot: [-0.12, 0, 0] }, 0.009);
  rbox(g, 0.24, 0.34, 0.022, P.darkWood, x + 0.1, y + 0.172, 0.08, { rot: [-0.1, 0, 0.03] }, 0.009);
}
function coffeeMachine(g, P, x, y) { model(g, 'espresso', { steel: P.steel, black: P.frame, chrome: P.chrome, white: P.ceramic, ceramic: P.ceramic }, { x, y, z: 0.24 }); }
function jars(g, P, x, y) {
  [[0, 0.18, 0.05], [0.115, 0.14, 0.046], [0.215, 0.1, 0.041]].forEach(([dx, h, r]) => {
    mesh(g, turned(`jar${h}`, [[0, 0], [r - 0.006, 0], [r - 0.001, 0.004], [r, 0.012], [r, h - 0.012], [r - 0.001, h - 0.004], [r - 0.005, h], [0, h]], 40, 0), P.ceramic, x + dx, y, 0.13);
    mesh(g, turned(`lid${h}`, [[0, 0], [r - 0.003, 0], [r - 0.001, 0.003], [r - 0.001, 0.014], [r - 0.004, 0.017], [0.012, 0.018], [0.011, 0.024], [0.012, 0.032], [0.008, 0.036], [0, 0.037]], 40, 0), P.oak, x + dx, y + h, 0.13);
  });
}
function vase(g, P, x, y, z = 0.25) {
  mesh(g, turned('vase', [[0, 0], [0.052, 0], [0.066, 0.012], [0.088, 0.085], [0.068, 0.19], [0.038, 0.25], [0.041, 0.28], [0.036, 0.281], [0.031, 0.25], [0.05, 0.19]]), lum(P.design.cabinet) < 0.02 ? P.ceramic : P.ceramicDark, x, y, z);
  model(g, 'stems', { 't-stems': P.mat('t-stems') }, { x, y: y + 0.17, z, rotY: x * 7, scale: 0.95 });
}
/** A closed book lying flat: boards, spine and the pages between them. */
export function book(g, P, m, w, h, d, x, y, z, turn) {
  const b = new THREE.Group(); b.position.set(x, y, z); b.rotation.y = turn; g.add(b);
  box(b, w, 0.003, d, m, 0, 0.0015, 0); box(b, w, 0.003, d, m, 0, h - 0.0015, 0); box(b, 0.004, h, d, m, -w / 2 + 0.002, h / 2, 0); box(b, w - 0.01, h - 0.006, d - 0.01, P.paper, 0.001, h / 2, 0);
}
function books(g, P, x, y, z = 0.3) {
  [[0.25, 0.034, 0.18, P.book1, 0.05], [0.23, 0.028, 0.17, P.book2, -0.1], [0.2, 0.024, 0.15, P.book3, 0.16]].reduce((yy, [w, h, d, m, t]) => { book(g, P, m, w, h, d, x, yy, z, t); return yy + h; }, y);
}
function fruitBowl(g, P, x, y, z) { model(g, 'fruit', { bowl: P.st.finish === 'wood' || P.st.finish === 'matte' ? P.oak : P.ceramic, 't-apple': P.mat('t-apple'), 't-lemon': P.mat('t-lemon') }, { x, y, z }); }
function plates(g, P, x, y, z) { const p = turned('plate', [[0, 0], [0.065, 0], [0.07, 0.004], [0.112, 0.013], [0.113, 0.015], [0.07, 0.008], [0, 0.007]], 48, 0); for (let i = 0; i < 6; i++) mesh(g, p, i % 3 === 2 ? P.ceramicDark : P.ceramic, x, y + i * 0.0075, z); }
function bowlsStack(g, P, x, y, z) {
  const b = turned('sbowl', [[0, 0], [0.034, 0], [0.036, 0.005], [0.066, 0.028], [0.079, 0.056], [0.0765, 0.057], [0.062, 0.03], [0.03, 0.009], [0, 0.008]], 36, 2);
  for (let i = 0; i < 3; i++) mesh(g, b, i === 1 ? P.ceramicDark : P.ceramic, x, y + i * 0.021, z);
}
export function smallPlant(g, P, x, y, z, seed = 1) { model(g, 'plant', { 't-plant': P.mat('t-plant') }, { x, y, z, rotY: seed * 2.4, scale: 0.82 + 0.12 * Math.sin(seed * 5) }); }

/** Two empty vases low enough to stand between shelves. */
function vasePair(g, P, x, y, z) {
  mesh(g, turned('svase', [[0, 0], [0.034, 0], [0.044, 0.008], [0.058, 0.055], [0.044, 0.125], [0.022, 0.165], [0.026, 0.185], [0.023, 0.186], [0.018, 0.165]], 40, 3), P.ceramicDark, x, y, z);
  mesh(g, turned('sround', [[0, 0], [0.028, 0], [0.048, 0.014], [0.056, 0.045], [0.042, 0.08], [0.02, 0.092], [0.021, 0.1], [0.018, 0.1], [0.016, 0.09]], 40, 3), P.ceramic, x + 0.115, y, z + 0.03);
}

export function shelfDecor(g, P, cx, y, z, w, seed) {
  const n = Math.round(seed * 10), k = n % 3;
  if (k === 0) { plates(g, P, cx - w * 0.25, y, z); jars(g, P, cx + 0.02, y); }
  else if (k === 1) { bowlsStack(g, P, cx - w * 0.22, y, z); if (n % 2) smallPlant(g, P, cx + w * 0.2, y, z, 3); else vasePair(g, P, cx + w * 0.12, y, z); }
  else { books(g, P, cx - w * 0.2, y, z); vasePair(g, P, cx + w * 0.14, y, z); }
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
  const type = P.st.stool, name = type === 'wood' ? 'stool-wood' : type === 'classic' ? 'stool-classic' : 'stool';
  if (model(g, name, { fabric: P.fabric, leg: P.stoolLeg, wood: P.oak }, { x, z, rotY: rotY + Math.PI + 0.05 * Math.sin(x * 9) })) return;
  const s = new THREE.Group(), leg = P.stoolLeg; // simple stand-in, only if the model could not be loaded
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
}

// ---------- pendants ----------
export function pendant(parent, P, type, x, z, ceil, hang = 0.85) {
  const y = ceil - hang;
  const cord = (yy) => mesh(parent, cylGeo(0.003, 0.003, ceil - yy, 6), P.darkSteel, x, (ceil + yy) / 2, z, { shadow: false });
  mesh(parent, cylGeo(0.05, 0.05, 0.02, 20), type === 'globe' ? P.accent : P.darkSteel, x, ceil - 0.01, z, { shadow: false });
  if (type === 'dome') {
    cord(y + 0.21);
    mesh(parent, turned('cap', [[0, 0], [0.024, 0], [0.02, 0.01], [0.015, 0.048], [0.012, 0.052], [0, 0.052]], 32, 0), P.accent, x, y + 0.185, z);
    mesh(parent, turned('dome', [[0.016, 0.187], [0.05, 0.181], [0.098, 0.154], [0.139, 0.108], [0.165, 0.05], [0.173, 0], [0.176, 0], [0.168, 0.05], [0.142, 0.11], [0.1, 0.158], [0.05, 0.186], [0.018, 0.192]], 72, 4), P.shade, x, y, z);
    mesh(parent, sphGeo(0.034, 20, 14), P.bulb, x, y + 0.075, z, { shadow: false });
  } else if (type === 'globe') {
    cord(y + 0.15);
    mesh(parent, sphGeo(0.13, 40, 28), P.opal, x, y, z, { shadow: false });
    mesh(parent, turned('gcap', [[0, 0], [0.043, 0], [0.04, 0.012], [0.016, 0.044], [0.012, 0.05], [0, 0.05]], 32, 0), P.accent, x, y + 0.118, z);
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
    model(parent, 'rattan', { cane: P.rattan }, { x, y, z });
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
export function floorPlant(parent, P, x, z, seed = 4) { model(parent, 'pachira', { 't-bark': P.mat('t-bark'), 't-pachira': P.mat('t-pachira'), pot: P.pot, soil: P.soil }, { x, z, rotY: seed * 1.3 }); }
