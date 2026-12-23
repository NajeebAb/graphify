// The palette the builders draw with. Every material is only a label here: it carries its look (looks.js), and the
// real renderer (real.js) makes the surface from that.
import * as THREE from '/vendor/three.module.min.js';
import { STYLES, CABINETS, TVSTYLES } from '../designs.js';
import { looksFor } from './looks.js';

const DOUBLE = new Set(['p.shade', 'p.rattan', 'p.leaf', 'p.leaf2', 'p.leafDark', 'p.petal', 'fm.sheer', 'fm.drape']);

export function createPalette(design) {
  const looks = looksFor(design), st = STYLES[design.style], made = new Map(), cab = CABINETS[design.cabinet];
  const mat = (name) => { if (!looks[name]) throw new Error('no look for ' + name); if (!made.has(name)) { const m = new THREE.MeshBasicMaterial({ side: DOUBLE.has(name) ? THREE.DoubleSide : name === 'p.basin' ? THREE.BackSide : THREE.FrontSide }); m.name = name; m.userData.look = looks[name]; made.set(name, m); } return made.get(name); };
  const slab = (name) => () => { const m = mat(name); m.map ||= new THREE.Texture(); return m; }; // builders shift the picture per slab; the renderer places it by position instead
  const P = { st, design, looks, mat, counterMat: slab('counter'), floorMat: slab('floor'), dispose() { made.forEach((m) => m.dispose()); } };
  for (const k of Object.keys(looks)) if (k.startsWith('p.') && !/^p\.cloth\d/.test(k)) Object.defineProperty(P, k.slice(2), { get: () => mat(k), enumerable: true });
  P.cloth = Array.from({ length: 8 }, (_, i) => mat('p.cloth' + i));
  // furniture (furnish.js): upholstery, tables, rugs, prints…; pillows, books, rugs and arts are lists
  P.fm = {}; for (const k of Object.keys(looks)) if (/^fm\.[a-zA-Z]+$/.test(k)) Object.defineProperty(P.fm, k.slice(3), { get: () => mat(k), enumerable: true });
  for (const k of ['pillows', 'books', 'rugs', 'arts']) Object.defineProperty(P.fm, k, { get: () => Object.keys(looks).filter((q) => q.startsWith('fm.' + k)).map(mat), enumerable: true });
  for (const k of ['ceramic', 'ceramicDark', 'opal']) Object.defineProperty(P.fm, k, { get: () => P[k] }); Object.defineProperty(P.fm, 'glass', { get: () => P.clearGlass });
  if (TVSTYLES[design.tvstyle] || design.type === 'tv') P.tvm = {
    accent: mat('tv.accent'), liner: cab?.wood ? P.front : P.darkWood, stone: slab('tv.stone'), marble: slab('tv.marble'), joint: mat('tv.joint'), slat: cab?.wood ? P.front : P.oak,
    backing: mat('tv.backing'), bezel: mat('tv.bezel'), screen: mat('tv.screen'), speaker: mat('tv.speaker'), sofa: mat('fm.sofa'), pillow: mat('fm.pillows0'),
  };
  return P;
}
