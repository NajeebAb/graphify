// Shared geometry helpers + the material palette for one design.
import * as THREE from '/vendor/three.module.min.js';
import { RoundedBoxGeometry } from '/vendor/addons/geometries/RoundedBoxGeometry.js';
import { STYLES, CABINETS, COUNTERS, WALLS, lum } from '../designs.js';
import { marbleTexture, speckleTexture, concreteTexture, woodTexture, floorTextures, skyTexture, nightSkyTexture, fadeTexture, radialTexture, rattanTexture, scallopTexture } from './textures.js';

// Module-level caches: textures and geometries are reusable across viewers.
const texCache = new Map(), geoCache = new Map();
export const cachedTex = (key, make) => { if (!texCache.has(key)) texCache.set(key, make()); return texCache.get(key); };
// Sample photos load in the background: viewers redraw when one arrives.
const loader = new THREE.TextureLoader(), texListeners = new Set();
export const onTextureLoad = (f) => { texListeners.add(f); return () => texListeners.delete(f); };
const pendingTex = new Set();
/** Resolves once every sample photo requested so far has loaded (or failed). */
export const texturesSettled = () => Promise.all([...pendingTex]);
const photoTex = (url) => {
  let settle; const p = new Promise((r) => (settle = r)); pendingTex.add(p);
  const done = () => { pendingTex.delete(p); settle(); };
  const t = loader.load(url, () => { done(); texListeners.forEach((f) => f()); }, undefined, done);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
};
const geo = (key, make) => { if (!geoCache.has(key)) geoCache.set(key, make()); return geoCache.get(key); };
const k3 = (...n) => n.map((v) => (typeof v === 'number' ? v.toFixed(4) : v)).join('|');

export const boxGeo = (w, h, d) => geo(k3('b', w, h, d), () => new THREE.BoxGeometry(w, h, d));
export const rboxGeo = (w, h, d, r = 0.004) => {
  const rr = Math.min(r, w / 2.2, h / 2.2, d / 2.2);
  return geo(k3('r', w, h, d, rr), () => new RoundedBoxGeometry(w, h, d, 2, rr));
};
export const cylGeo = (rt, rb, h, seg = 24, open = false) => geo(k3('c', rt, rb, h, seg, open), () => new THREE.CylinderGeometry(rt, rb, h, seg, 1, open));
export const sphGeo = (r, ws = 20, hs = 14) => geo(k3('s', r, ws, hs), () => new THREE.SphereGeometry(r, ws, hs));
export const torGeo = (r, t, rs = 8, ts = 32, arc = Math.PI * 2) => geo(k3('t', r, t, rs, ts, arc), () => new THREE.TorusGeometry(r, t, rs, ts, arc));
export const planeGeo = (w, h) => geo(k3('p', w, h), () => new THREE.PlaneGeometry(w, h));
export const circleGeo = (r, s = 24) => geo(k3('ci', r, s), () => new THREE.CircleGeometry(r, s));
export const latheGeo = (key, points, seg = 32) => geo('l|' + key, () => new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), seg));

// Floor layers: floor 0, rugs RUG_Y, then the see-through soft shadows (0.002-0.003) and evening light pools (0.004).
// The see-through layers write no depth, so each must sit clearly above the opaque surface under it: a pool exactly
// level with a rug flickers in blocks as the camera moves.
export const RUG_Y = 0.0015;

/** Add a mesh to parent at (x,y,z). opts: {shadow, receive, rot:[x,y,z]} */
export function mesh(parent, geometry, material, x = 0, y = 0, z = 0, { shadow = true, receive = true, rot } = {}) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z); if (rot) m.rotation.set(...rot);
  m.castShadow = shadow; m.receiveShadow = receive; parent.add(m); return m;
}
export const box = (p, w, h, d, mat, x, y, z, o) => mesh(p, boxGeo(w, h, d), mat, x, y, z, o);
export const rbox = (p, w, h, d, mat, x, y, z, o, r) => mesh(p, rboxGeo(w, h, d, r), mat, x, y, z, o);

/** Clone a texture (sharing the image) with a repeat sized to w x h meters for a given period. */
export function sized(tex, w, h, pw, ph) {
  const t = tex.clone(); t.repeat.set(w / pw, h / ph); t.needsUpdate = true; return t;
}

export function createPalette(design, { fake = false } = {}) {
  const st = STYLES[design.style], cab = CABINETS[design.cabinet], ct = COUNTERS[design.counter];
  const owned = []; // materials + cloned textures to dispose on rebuild
  const own = (x) => { owned.push(x); return x; };
  const S = (o) => own(new THREE.MeshStandardMaterial(o));
  const Ph = (o) => own(new THREE.MeshPhysicalMaterial(o));

  // cabinet fronts
  let front;
  if (cab.tex) { // HighLine's own sample photo as the surface
    const map = cachedTex('img-' + design.cabinet, () => photoTex(cab.img));
    front = st.finish === 'gloss' ? Ph({ map, roughness: 0.32, clearcoat: 0.6, clearcoatRoughness: 0.15 })
      : st.finish === 'matte' ? S({ map, roughness: 0.7 }) : Ph({ map, roughness: 0.5, clearcoat: 0.25, clearcoatRoughness: 0.35 });
  } else if (cab.wood) {
    const map = cachedTex('wood-' + design.cabinet, () => woodTexture(cab.color, cab.dark, 5));
    front = st.finish === 'gloss' ? Ph({ map, roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.15 }) : S({ map, roughness: 0.6 });
  } else if (st.finish === 'gloss') front = Ph({ color: cab.color, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.05 });
  else if (st.finish === 'satin' || st.finish === 'wood') front = Ph({ color: cab.color, roughness: 0.5, clearcoat: 0.3, clearcoatRoughness: 0.35 });
  else front = S({ color: cab.color, roughness: 0.88 });

  // countertop
  let ctTex, ctRough = 0.15, ctCoat = 0.5;
  if (ct.kind === 'marble') ctTex = cachedTex('ct-' + design.counter, () => marbleTexture(ct.base, ct.vein, 7));
  else if (ct.kind === 'speckle') { ctTex = cachedTex('ct-' + design.counter, () => speckleTexture(ct.base, ct.dots)); ctRough = 0.25; ctCoat = 0.3; }
  else { ctTex = cachedTex('ct-' + design.counter, () => concreteTexture(ct.base)); ctRough = 0.7; ctCoat = 0; }
  const counterMat = (w, h) => Ph({ map: own(sized(ctTex, w, h, 1.6, 0.8)), roughness: ctRough, clearcoat: ctCoat, clearcoatRoughness: 0.1 });

  const wallColor = WALLS[design.wall].color;
  const metal = (c, r = 0.25) => S({ color: c, metalness: 1, roughness: r });
  const gold = st.handleColor === '#d4af37' || st.handleColor === '#c9a55c' || st.handleColor === '#b08d57';
  const P = {
    st, design, fake, own,
    front, carcass: front, counterMat,
    plinth: S({ color: '#1a1a1a', roughness: 0.7 }),
    handle: metal(st.handleColor, st.handleColor === '#1b1b1b' ? 0.45 : 0.2),
    accent: metal(st.handleColor, 0.18),
    steel: metal('#d9dbde', 0.22),
    brushed: metal('#b9bcc0', 0.38),
    darkSteel: metal('#55585d', 0.35),
    chrome: metal('#f2f3f5', 0.06),
    blackGlass: Ph({ color: '#070708', roughness: 0.04, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.02 }),
    clearGlass: Ph({ color: '#dfe8ec', roughness: 0.02, metalness: 0, transparent: true, opacity: 0.18, depthWrite: false }),
    shadow: S({ color: '#0c0c0c', roughness: 1 }),
    led: S({ color: '#fff1cf', emissive: '#ffe1a6', emissiveIntensity: 2.5 }),
    display: S({ color: '#111', emissive: '#69c6ff', emissiveIntensity: 1.2 }),
    wall: S({ color: wallColor, roughness: 0.93 }),
    ceiling: S({ color: '#f6f4ef', roughness: 0.95 }),
    bulkhead: S({ color: '#f3f0ea', roughness: 0.95 }),
    skirting: S({ color: wallColor, roughness: 0.7 }),
    frame: S({ color: '#2b2622', metalness: 0.6, roughness: 0.45 }),
    sky: new THREE.MeshBasicMaterial({ map: cachedTex('sky', skyTexture), toneMapped: false }),
    spot: S({ color: '#ffffff', emissive: '#fff4dc', emissiveIntensity: 2.2 }),
    spotRing: metal('#cfcfcf', 0.3),
    bulb: S({ color: '#fff4d6', emissive: '#ffd58a', emissiveIntensity: 3 }),
    shade: S({ color: st.pendant === 'dome' ? '#151515' : '#c9a55c', metalness: st.pendant === 'dome' ? 0.2 : 0.85, roughness: 0.32, side: THREE.DoubleSide }),
    opal: Ph({ color: '#fffaf0', emissive: '#ffe7b8', emissiveIntensity: 0.9, roughness: 0.3, transmission: 0, transparent: true, opacity: 0.92 }),
    rattan: S({ map: cachedTex('rattan', rattanTexture), roughness: 0.8, side: THREE.DoubleSide }),
    fabric: S({ color: lum(design.cabinet) < 0.02 ? '#d8cbb0' : st.stool === 'classic' ? '#e8dcc6' : '#3d3a37', roughness: 0.92 }),
    leather: S({ color: '#6b4429', roughness: 0.55 }),
    oak: S({ map: cachedTex('wood-oak-props', () => woodTexture('#c49a6c', '#8a6440', 9)), roughness: 0.55 }),
    darkWood: S({ map: cachedTex('wood-walnut-props', () => woodTexture('#6a4631', '#3b2416', 4)), roughness: 0.55 }),
    ceramic: Ph({ color: '#f4f1ea', roughness: 0.25, clearcoat: 0.6 }),
    ceramicDark: Ph({ color: '#2c2b29', roughness: 0.3, clearcoat: 0.5 }),
    terracotta: S({ color: '#b86f4c', roughness: 0.85 }),
    soil: S({ color: '#3b2b1f', roughness: 1 }),
    leaf: S({ color: '#3f6b35', roughness: 0.6, side: THREE.DoubleSide }),
    leaf2: S({ color: '#5a8a44', roughness: 0.6, side: THREE.DoubleSide }),
    orange: Ph({ color: '#e8862a', roughness: 0.45, clearcoat: 0.4 }),
    lemon: Ph({ color: '#e9cf3c', roughness: 0.45, clearcoat: 0.4 }),
    apple: Ph({ color: '#7fae3a', roughness: 0.4, clearcoat: 0.5 }),
    book1: S({ color: '#8b6a4e', roughness: 0.8 }), book2: S({ color: '#d9d2c3', roughness: 0.8 }), book3: S({ color: '#4c5a4a', roughness: 0.8 }),
    stoolLeg: gold || st.stool === 'gold' ? metal('#c9a55c', 0.22) : st.stool === 'wood' ? null : metal('#1d1d1d', 0.4),
    glow: new THREE.MeshBasicMaterial({ map: cachedTex('fade-w', () => fadeTexture('#ffe6b5')), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.55, toneMapped: false }),
    aoFade: new THREE.MeshBasicMaterial({ map: cachedTex('fade-k', () => fadeTexture('#000000')), transparent: true, depthWrite: false, opacity: fake ? 0.35 : 0.18 }),
    aoBlob: new THREE.MeshBasicMaterial({ map: cachedTex('radial-k', () => radialTexture('#000000')), transparent: true, depthWrite: false, opacity: fake ? 0.45 : 0.25 }),
  };
  if (!P.stoolLeg) P.stoolLeg = P.oak;
  // wardrobes: clothes, frame metal, mirror, rug, velvet trays
  P.cloth = ['#ece6dc', '#c8b49b', '#8c7b69', '#3e3b38', '#f6f3ee', '#6f7f8f', '#a8a29a', '#5b4a3c'].map((c) => S({ color: c, roughness: 0.95 }));
  P.wframe = design.wframe === 'black' ? metal('#1d1d1d', 0.35) : metal('#c9a55c', 0.22);
  P.mirror = Ph({ color: '#cfd6da', metalness: 0.2, roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.02 }); // reads as a silvered mirror without real reflections
  P.rug = S({ color: lum(design.cabinet) < 0.12 ? '#cfc4b4' : '#e3dacd', roughness: 1 }); // darker rug with dark units
  P.velvet = S({ color: '#3b3434', roughness: 0.9 });
  // evening-only light effects (hidden in day mode)
  const add = (map, opacity) => new THREE.MeshBasicMaterial({ map, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity, toneMapped: false });
  P.toe = S({ color: '#fff1cf', emissive: '#ffcf8a', emissiveIntensity: 5 });
  P.toeGlow = add(cachedTex('fade-toe', () => fadeTexture('#ffc983')), 0.55);
  P.scallop = add(cachedTex('scallop', () => scallopTexture('#ffd59c')), 0.5);
  P.pool = add(cachedTex('radial-warm', () => radialTexture('#ffcf92')), 0.22);
  owned.push(P.sky, P.glow, P.aoFade, P.aoBlob, P.toeGlow, P.scallop, P.pool);
  for (const v of Object.values(P)) if (v && v.isMaterial && !owned.includes(v)) owned.push(v);

  // floor
  const f = cachedTex('floor-' + design.floor, () => floorTextures(design.floor));
  P.floorMat = (size) => {
    const map = own(f.map.clone()), bump = own(f.bump.clone());
    for (const t of [map, bump]) { t.repeat.set(size / f.period, size / f.period); t.center.set(0.5, 0.5); t.rotation = f.rotation; t.needsUpdate = true; }
    return Ph({ map, bumpMap: bump, bumpScale: f.bumpScale, roughness: f.roughness, clearcoat: f.clearcoat, clearcoatRoughness: 0.15 });
  };
  /**
   * Lighting blend. eve: 0 = day, 1 = evening (dusk outside). lamps: 0 = all lamps off, 1 = on.
   * Day = {eve 0, lamps 1}, evening = {1, 1}, intro "dark" = {1, 0}. `real`: real area lights exist (glow planes stay subtle).
   */
  const mix = (a, b, t) => a + (b - a) * t;
  P.applyLight = ({ eve = 0, lamps = 1 }, { real = false } = {}) => {
    P.led.emissiveIntensity = mix(1.4, 7, eve) * lamps;
    P.bulb.emissiveIntensity = mix(0.35, 10, eve) * lamps;
    P.spot.emissiveIntensity = mix(1.1, 9, eve) * lamps;
    P.opal.emissiveIntensity = mix(0.2, 1.0, eve) * lamps;
    P.glow.opacity = mix(0.22, real ? 0.32 : 0.8, eve) * lamps;
    P.sky.map = eve > 0.5 ? cachedTex('sky-night', nightSkyTexture) : cachedTex('sky', skyTexture);
    const fx = eve * lamps; // evening-only effects
    P.toe.emissiveIntensity = 5 * fx; P.toeGlow.opacity = 0.55 * fx; P.scallop.opacity = 0.5 * fx; P.pool.opacity = 0.22 * fx;
    for (const m of [P.toe, P.toeGlow, P.scallop, P.pool]) m.visible = fx > 0.01;
    P.aoFade.visible = fx < 0.5;
  };
  P.setMood = (mood, o) => P.applyLight(mood === 'evening' ? { eve: 1, lamps: 1 } : { eve: 0, lamps: 1 }, o);
  P.dispose = () => owned.forEach((x) => x.dispose());
  return P;
}
