// Room shell: floor, back + left walls (window in the back wall), ceiling with downlights, skirting.
import { Group } from '/vendor/three.module.min.js';
import { box, rbox, mesh, planeGeo, circleGeo, torGeo } from './kit.js';
import { H } from './builders.js';
import { smallPlant } from './decor.js';

export const ROOM = { W: 5.6, D: 5.6 }; // the part the plans use
/** The whole room: it goes on past the plan, and closes behind the camera with a wall of tall windows. */
export const SHELL = { X: 6.9, Z: 7.2, WIN: [[0.7, 3.1], [3.9, 6.3]], Y0: 0.06, Y1: 2.45 };
const SUN = [-0.42, 0.5, 0.8].map((v) => v / Math.hypot(0.42, 0.5, 0.8));

/** What the light calculation has to know about the room: its size, the daylight openings and the sun. */
export function roomLight({ windowX = null, windowW = 0.86 } = {}) {
  const { X, Z, WIN, Y0, Y1 } = SHELL, sky = [1.98, 2.16, 2.42], windows = WIN.map(([a, b]) => ({ p: [a, Y0, Z + 0.03], u: [b - a, 0, 0], v: [0, Y1 - Y0, 0], n: [0, 0, -1], c: sky }));
  if (windowX !== null) windows.push({ p: [windowX - windowW / 2, H.sill, -0.16], u: [windowW, 0, 0], v: [0, H.winTop - H.sill, 0], n: [0, 0, 1], c: sky });
  return { lo: [0, 0, 0], hi: [X, H.ceil, Z], eye: [3.5, 1.45, 3.9], windows, sun: { dir: SUN, c: [5.6, 5.4, 4.9] } };
}

/** lamp: something hangs from the ceiling; without it the ceiling spots light the evening by themselves. */
export function buildRoom(P, { windowX = null, windowW = 0.86, artZ = 4.1, lamp = true } = {}) {
  const g = new Group();
  const { X, Z } = SHELL, C = H.ceil;

  mesh(g, planeGeo(X, Z), P.floorMat(X), X / 2, 0, Z / 2, { rot: [-Math.PI / 2, 0, 0] });

  // back wall (z = 0), with a window opening
  const wallPiece = (w, h, x, y) => { if (w > 0.001 && h > 0.001) mesh(g, planeGeo(w, h), P.wall, x, y, 0); }; // casts: shapes the sunlight through the window
  if (windowX === null) wallPiece(X, C, X / 2, C / 2);
  else {
    const x0 = windowX - windowW / 2, x1 = windowX + windowW / 2, y0 = H.sill, y1 = H.winTop;
    wallPiece(x0, C, x0 / 2, C / 2);
    wallPiece(X - x1, C, (x1 + X) / 2, C / 2);
    wallPiece(windowW, y0, windowX, y0 / 2);
    wallPiece(windowW, C - y1, windowX, (C + y1) / 2);
    const rev = 0.2; // wall thickness reveals
    box(g, 0.01, y1 - y0, rev, P.wall, x0 - 0.005, (y0 + y1) / 2, -rev / 2);
    box(g, 0.01, y1 - y0, rev, P.wall, x1 + 0.005, (y0 + y1) / 2, -rev / 2);
    box(g, windowW, 0.01, rev, P.wall, windowX, y1 + 0.005, -rev / 2);
    box(g, windowW, 0.01, rev, P.wall, windowX, y0 - 0.005, -rev / 2);
    const fz = -0.12, ft = 0.045; // frame + mullion
    box(g, windowW, ft, 0.06, P.frame, windowX, y0 + ft / 2, fz); box(g, windowW, ft, 0.06, P.frame, windowX, y1 - ft / 2, fz);
    box(g, ft, y1 - y0, 0.06, P.frame, x0 + ft / 2, (y0 + y1) / 2, fz); box(g, ft, y1 - y0, 0.06, P.frame, x1 - ft / 2, (y0 + y1) / 2, fz);
    box(g, ft * 0.7, y1 - y0, 0.05, P.frame, windowX, (y0 + y1) / 2, fz);
    mesh(g, planeGeo(windowW, y1 - y0), P.clearGlass, windowX, (y0 + y1) / 2, fz + 0.01, { shadow: false, receive: false });
    mesh(g, planeGeo(windowW + 1.6, y1 - y0 + 1.2), P.sky, windowX, (y0 + y1) / 2 + 0.1, -0.9, { shadow: false, receive: false });
    for (const dx of [-0.25, 0, 0.25]) smallPlant(g, P, windowX + dx, y0 + 0.025, -0.02, 11 + dx * 10);
  }

  // left and right walls
  mesh(g, planeGeo(Z, C), P.wall, 0, C / 2, Z / 2, { rot: [0, Math.PI / 2, 0] });
  mesh(g, planeGeo(Z, C), P.wall, X, C / 2, Z / 2, { rot: [0, -Math.PI / 2, 0] });
  // the window wall behind the camera: seen only from inside (and in every reflection)
  const front = (x0, x1, y0, y1) => mesh(g, planeGeo(x1 - x0, y1 - y0), P.wall, (x0 + x1) / 2, (y0 + y1) / 2, Z, { rot: [0, Math.PI, 0] }), { WIN, Y0, Y1 } = SHELL, edges = [0, ...WIN.flat(), X];
  for (let i = 0; i < edges.length; i += 2) front(edges[i], edges[i + 1], 0, C);
  for (const [a, b] of WIN) {
    front(a, b, 0, Y0); front(a, b, Y1, C);
    for (const x of [a + 0.02, (a + b) / 2, b - 0.02]) box(g, 0.04, Y1 - Y0, 0.05, P.frame, x, (Y0 + Y1) / 2, Z + 0.1);
    for (const y of [Y0 + 0.02, Y1 - 0.02]) box(g, b - a, 0.04, 0.05, P.frame, (a + b) / 2, y, Z + 0.1);
    mesh(g, planeGeo(b - a + 1.2, 3.4), P.sky, (a + b) / 2, 1.3, Z + 0.5, { rot: [0, Math.PI, 0] });
  }

  // framed art on the free part of the left wall
  if (artZ) {
    const fw = 0.62, fh = 0.82, y = 1.5;
    rbox(g, 0.03, fh + 0.06, fw + 0.06, P.st.handleColor === '#1b1b1b' || P.st.finish === 'matte' ? P.darkWood : P.accent, 0.016, y, artZ, {}, 0.004);
    mesh(g, planeGeo(fw, fh), P.art, 0.033, y, artZ, { shadow: false, rot: [0, Math.PI / 2, 0] });
  }

  // skirting
  box(g, X, 0.08, 0.012, P.skirting, X / 2, 0.04, 0.006);
  box(g, 0.012, 0.08, Z, P.skirting, 0.006, 0.04, Z / 2); box(g, 0.012, 0.08, Z, P.skirting, X - 0.006, 0.04, Z / 2);

  // ceiling (faces down: invisible from above, so top views still work)
  mesh(g, planeGeo(X, Z), P.ceiling, X / 2, C, Z / 2, { rot: [Math.PI / 2, 0, 0] });
  for (const x of [1.5, 2.9, 4.3]) for (const z of [1.7, 3.1, 4.5]) {
    mesh(g, circleGeo(0.045, 20), lamp ? P.spot : P.spotMain, x, C - 0.001, z, { shadow: false, receive: false, rot: [Math.PI / 2, 0, 0] });
    mesh(g, torGeo(0.05, 0.005, 6, 24), P.spotRing, x, C - 0.002, z, { shadow: false, rot: [Math.PI / 2, 0, 0] });
  }
  return g;
}
