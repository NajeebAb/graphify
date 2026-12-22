// Shared geometry helpers.
import * as THREE from '/vendor/three.module.min.js';
import { RoundedBoxGeometry } from '/vendor/addons/geometries/RoundedBoxGeometry.js';

const geoCache = new Map(); // shapes are shared by everything that is the same size
const geo = (key, make) => { if (!geoCache.has(key)) geoCache.set(key, make()); return geoCache.get(key); };
const k3 = (...n) => n.map((v) => (typeof v === 'number' ? v.toFixed(4) : v)).join('|');

export const boxGeo = (w, h, d) => geo(k3('b', w, h, d), () => new THREE.BoxGeometry(w, h, d));
export const rboxGeo = (w, h, d, r = 0.004) => {
  const rr = Math.min(r, w / 2.2, h / 2.2, d / 2.2);
  return geo(k3('r', w, h, d, rr), () => { const g = new RoundedBoxGeometry(w, h, d, 2, rr); g.type = 'BoxGeometry'; g.userData.r = rr; return g; });
};
export const cylGeo = (rt, rb, h, seg = 24, open = false) => geo(k3('c', rt, rb, h, seg, open), () => new THREE.CylinderGeometry(rt, rb, h, seg, 1, open));
export const sphGeo = (r, ws = 20, hs = 14) => geo(k3('s', r, ws, hs), () => new THREE.SphereGeometry(r, ws, hs));
export const torGeo = (r, t, rs = 8, ts = 32, arc = Math.PI * 2) => geo(k3('t', r, t, rs, ts, arc), () => new THREE.TorusGeometry(r, t, rs, ts, arc));
export const planeGeo = (w, h) => geo(k3('p', w, h), () => new THREE.PlaneGeometry(w, h));
export const circleGeo = (r, s = 24) => geo(k3('ci', r, s), () => new THREE.CircleGeometry(r, s));
export const latheGeo = (key, points, seg = 32) => geo('l|' + key, () => new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), seg));

// Rugs lie this far above the floor.
export const RUG_Y = 0.0015;

/** Add a mesh to parent at (x,y,z). opts: {shadow, receive, rot:[x,y,z]} */
export function mesh(parent, geometry, material, x = 0, y = 0, z = 0, { shadow = true, receive = true, rot } = {}) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z); if (rot) m.rotation.set(...rot);
  m.castShadow = shadow; m.receiveShadow = receive; parent.add(m); return m;
}
export const box = (p, w, h, d, mat, x, y, z, o) => mesh(p, boxGeo(w, h, d), mat, x, y, z, o);
export const rbox = (p, w, h, d, mat, x, y, z, o, r) => mesh(p, rboxGeo(w, h, d, r), mat, x, y, z, o);

/** Repeatable random numbers: the same seed always gives the same row. */
export function rng(seed) {
  let a = seed >>> 0;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
