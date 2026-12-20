// Room shell: floor, back + left walls (window in the back wall), ceiling with downlights, skirting.
import * as THREE from '/vendor/three.module.min.js';
import { box, rbox, mesh, planeGeo, circleGeo, torGeo, cachedTex } from './kit.js';
import { artTexture } from './textures.js';
import { H } from './builders.js';
import { smallPlant } from './decor.js';

export const ROOM = { W: 5.6, D: 5.6 };

export function buildRoom(P, { windowX = null, windowW = 0.86, artZ = 4.1 } = {}) {
  const g = new THREE.Group();
  const { W, D } = ROOM, C = H.ceil;

  // floor (larger than the room so it never ends in view)
  const FS = 11;
  const floor = mesh(g, planeGeo(FS, FS), P.floorMat(FS), W / 2, 0, D / 2, { shadow: false, rot: [-Math.PI / 2, 0, 0] });
  floor.receiveShadow = true;

  // back wall (z = 0), with a window opening
  const wallPiece = (w, h, x, y) => { if (w > 0.001 && h > 0.001) mesh(g, planeGeo(w, h), P.wall, x, y, 0); }; // casts: shapes the sunlight through the window
  if (windowX === null) wallPiece(W, C, W / 2, C / 2);
  else {
    const x0 = windowX - windowW / 2, x1 = windowX + windowW / 2, y0 = H.sill, y1 = H.winTop;
    wallPiece(x0, C, x0 / 2, C / 2);
    wallPiece(W - x1, C, (x1 + W) / 2, C / 2);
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
    for (const dx of [-0.25, 0, 0.25]) smallPlant(g, P, windowX + dx, y0 + 0.025, 0.03, 11 + dx * 10);
  }

  // left wall (x = 0)
  mesh(g, planeGeo(D, C), P.wall, 0, C / 2, D / 2, { shadow: false, rot: [0, Math.PI / 2, 0] });

  // framed art on the free part of the left wall
  if (artZ) {
    const fw = 0.62, fh = 0.82, y = 1.5;
    rbox(g, 0.03, fh + 0.06, fw + 0.06, P.st.handleColor === '#1b1b1b' || P.st.finish === 'matte' ? P.darkWood : P.accent, 0.016, y, artZ, {}, 0.004);
    const art = P.own(new THREE.MeshStandardMaterial({ map: cachedTex('art', () => artTexture(3)), roughness: 0.8 }));
    mesh(g, planeGeo(fw, fh), art, 0.033, y, artZ, { shadow: false, rot: [0, Math.PI / 2, 0] });
  }

  // skirting
  box(g, W, 0.08, 0.012, P.skirting, W / 2, 0.04, 0.006, { shadow: false });
  box(g, 0.012, 0.08, D, P.skirting, 0.006, 0.04, D / 2, { shadow: false });

  // ceiling (faces down: invisible from above, so top views still work)
  mesh(g, planeGeo(W, D), P.ceiling, W / 2, C, D / 2, { shadow: false, rot: [Math.PI / 2, 0, 0] });
  for (const x of [1.5, 2.9, 4.3]) for (const z of [1.7, 3.1, 4.5]) {
    mesh(g, circleGeo(0.045, 20), P.spot, x, C - 0.001, z, { shadow: false, receive: false, rot: [Math.PI / 2, 0, 0] });
    mesh(g, torGeo(0.05, 0.005, 6, 24), P.spotRing, x, C - 0.002, z, { shadow: false, rot: [Math.PI / 2, 0, 0] });
    mesh(g, planeGeo(1.4, 1.4), P.pool, x, 0.004, z, { shadow: false, receive: false, rot: [-Math.PI / 2, 0, 0] }); // evening light pool
  }
  return g;
}
