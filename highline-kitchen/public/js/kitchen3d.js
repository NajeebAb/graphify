// Procedural 3D kitchen viewer (Three.js). Units are meters.
// World: floor y=0, back wall plane z=0, left wall plane x=0, room opens toward +x/+z.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { STYLES, CABINETS, COUNTERS, resolveDesign } from './designs.js';

const H = { plinth: 0.1, base: 0.86, top: 0.04, wallBottom: 1.45, wallTop: 2.2, room: 2.8 };
const DEPTH = 0.58, WALL_DEPTH = 0.35, FRONT_T = 0.02, GAP = 0.004;

export function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch { return false; }
}

// ---------- seeded random + procedural textures ----------
function rng(seed) {
  let a = seed >>> 0;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function canvasTex(w, h, draw, { repeat = [1, 1], srgb = true } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); t.anisotropy = 8;
  return t;
}
function marble(base, vein, seed = 7) {
  return canvasTex(2048, 512, (g, w, h) => {
    const r = rng(seed);
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 1400; i++) { // soft cloudiness
      g.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '0,0,0'},${0.015 + r() * 0.02})`;
      g.beginPath(); g.arc(r() * w, r() * h, 10 + r() * 60, 0, 7); g.fill();
    }
    g.strokeStyle = vein; g.lineCap = 'round';
    for (let v = 0; v < 16; v++) {
      let x = r() * w, y = r() < 0.5 ? -10 : r() * h, ang = (r() - 0.3) * 1.2;
      const width = v < 4 ? 2 + r() * 4 : 0.6 + r() * 1.6;
      g.globalAlpha = v < 4 ? 0.75 : 0.35 + r() * 0.3;
      g.lineWidth = width; g.shadowColor = vein; g.shadowBlur = v < 4 ? 8 : 3;
      g.beginPath(); g.moveTo(x, y);
      for (let s = 0; s < 80; s++) {
        ang += (r() - 0.5) * 0.5; x += Math.cos(ang) * 22; y += Math.sin(ang) * 10 + 4;
        g.lineTo(x, y);
        if (r() < 0.04) { g.lineWidth = Math.max(0.4, width * (0.4 + r())); }
      }
      g.stroke();
    }
    g.globalAlpha = 1; g.shadowBlur = 0;
  });
}
function speckle(base, dots, seed = 3) {
  return canvasTex(1024, 512, (g, w, h) => {
    const r = rng(seed); g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 26000; i++) { g.fillStyle = dots[i % dots.length]; g.globalAlpha = 0.3 + r() * 0.7;
      const s = 0.6 + r() * 2.2; g.fillRect(r() * w, r() * h, s, s); }
    g.globalAlpha = 1;
  });
}
function concrete(base, seed = 11) {
  return canvasTex(1024, 512, (g, w, h) => {
    const r = rng(seed); g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2500; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '40,40,40'},${0.02 + r() * 0.05})`;
      g.beginPath(); g.arc(r() * w, r() * h, 2 + r() * 30, 0, 7); g.fill(); }
    for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(30,30,30,${r() * 0.25})`; g.fillRect(r() * w, r() * h, 1, 1); }
  });
}
function wood(base, dark, seed = 5) {
  return canvasTex(512, 1024, (g, w, h) => {
    const r = rng(seed); g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 140; i++) {
      const x0 = r() * w, amp = 2 + r() * 8, freq = 0.004 + r() * 0.01, ph = r() * 6;
      g.strokeStyle = dark; g.globalAlpha = 0.08 + r() * 0.22; g.lineWidth = 0.5 + r() * 2.5;
      g.beginPath();
      for (let y = 0; y <= h; y += 8) { const x = x0 + Math.sin(y * freq + ph) * amp; y ? g.lineTo(x, y) : g.moveTo(x, y); }
      g.stroke();
    }
    g.globalAlpha = 1;
  });
}
function floorTiles() {
  return canvasTex(1024, 1024, (g, w, h) => {
    const r = rng(21), n = 2, s = w / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const v = 212 + Math.floor(r() * 10); g.fillStyle = `rgb(${v},${v - 6},${v - 14})`; g.fillRect(i * s, j * s, s, s);
      for (let k = 0; k < 500; k++) { g.fillStyle = `rgba(150,140,125,${r() * 0.08})`;
        g.beginPath(); g.arc(i * s + r() * s, j * s + r() * s, 2 + r() * 18, 0, 7); g.fill(); }
    }
    g.strokeStyle = '#bdb4a7'; g.lineWidth = 4;
    for (let i = 0; i <= n; i++) { g.beginPath(); g.moveTo(i * s, 0); g.lineTo(i * s, h); g.stroke();
      g.beginPath(); g.moveTo(0, i * s); g.lineTo(w, i * s); g.stroke(); }
  }, { repeat: [10, 10] });
}

// ---------- layouts: runs of modules ----------
// Each run is built in local space: x along the run (0..length), cabinet back at z=0, fronts facing +z.
// rotY/pos place it in the world. Module order starts at local x=0.
const BACK = [['corner', 0.6], ['drawers', 0.6], ['sink', 0.9], ['dish', 0.6], ['hob', 0.8], ['base', 0.6]];
const BACK_STRAIGHT = [['tall-fridge', 0.7], ['tall-oven', 0.6], ['drawers', 0.6], ['sink', 0.9], ['dish', 0.6], ['hob', 0.8], ['base', 0.6]];
const LEFT = [['tall-fridge', 0.7], ['tall-oven', 0.6], ['drawers', 0.6], ['base', 0.6]];
const sum = (m) => m.reduce((a, [, w]) => a + w, 0);

function layoutRuns(layout) {
  const backLen = sum(BACK), leftLen = sum(LEFT);
  const back = { modules: BACK, pos: [0, 0, 0], rotY: 0, wall: true };
  const left = { modules: LEFT, pos: [0, 0, 0.6 + leftLen], rotY: Math.PI / 2, wall: true };
  switch (layout) {
    case 'straight':
      return { runs: [{ modules: BACK_STRAIGHT, pos: [0.4, 0, 0], rotY: 0, wall: true }], target: [2.6, 1.0, 1.1], cam: [6.0, 2.5, 5.6] };
    case 'u': {
      const pen = [['base', 0.6], ['drawers', 0.6], ['base', 0.6], ['base', 0.6]];
      return { runs: [back, left, { modules: pen, pos: [backLen, 0, 0.6], rotY: -Math.PI / 2, wall: false, peninsula: true }],
        target: [2.1, 0.9, 1.6], cam: [6.4, 3.0, 6.4] };
    }
    case 'island': {
      const isl = [['drawers', 0.6], ['base', 0.6], ['base', 0.6], ['drawers', 0.6]];
      return { runs: [back, left, { modules: isl, pos: [1.35 + sum(isl), 0, 2.35], rotY: Math.PI, wall: false, island: true }],
        target: [2.1, 0.9, 1.8], cam: [6.2, 3.1, 6.8] };
    }
    default:
      return { runs: [back, left], target: [1.9, 1.0, 1.2], cam: [5.3, 2.5, 5.3] };
  }
}

// ---------- viewer ----------
export function createKitchenViewer(canvas, { sway = false, interactive = true } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#ece6dd');
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex; scene.environmentIntensity = 0.42;

  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 60);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true; controls.dampingFactor = 0.08;
  controls.minDistance = 2.5; controls.maxDistance = 11;
  controls.minPolarAngle = 0.5; controls.maxPolarAngle = 1.45;
  controls.minAzimuthAngle = 0.08; controls.maxAzimuthAngle = 1.5;
  controls.enablePan = false; controls.enabled = interactive;

  // lights
  scene.add(new THREE.HemisphereLight('#fff8ee', '#a89884', 0.55));
  const sun = new THREE.DirectionalLight('#fff1dc', 2.9);
  sun.position.set(6, 7, 5); sun.castShadow = true;
  sun.shadow.mapSize.set(1536, 1536); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
  Object.assign(sun.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 1, far: 20 });
  sun.target.position.set(2, 0, 1.5); scene.add(sun, sun.target);

  // room shell
  const floorMat = new THREE.MeshStandardMaterial({ map: floorTiles(), roughness: 0.45, metalness: 0 });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), floorMat);
  floor.rotation.x = -Math.PI / 2; floor.position.set(3, 0, 3); floor.receiveShadow = true; scene.add(floor);
  const wallMat = new THREE.MeshStandardMaterial({ color: '#ebe3d7', roughness: 0.92 });
  const backWall = new THREE.Mesh(new THREE.PlaneGeometry(5.4, H.room), wallMat);
  backWall.position.set(2.7, H.room / 2, 0); backWall.receiveShadow = true; scene.add(backWall);
  const leftWall = new THREE.Mesh(new THREE.PlaneGeometry(5.4, H.room), wallMat);
  leftWall.rotation.y = Math.PI / 2; leftWall.position.set(0, H.room / 2, 2.7); leftWall.receiveShadow = true; scene.add(leftWall);
  const skirting = new THREE.MeshStandardMaterial({ color: '#e2d9cc', roughness: 0.8 });

  let kitchen = new THREE.Group(); scene.add(kitchen);
  const texCache = new Map();
  const cached = (key, make) => { if (!texCache.has(key)) texCache.set(key, make()); return texCache.get(key); };
  let disposables = [];

  function mats(design) {
    const st = STYLES[design.style], cab = CABINETS[design.cabinet], ct = COUNTERS[design.counter];
    const M = (o) => { const m = new THREE.MeshStandardMaterial(o); disposables.push(m); return m; };
    const front = cab.wood
      ? M({ map: cached('wood-' + design.cabinet, () => wood(cab.color, cab.dark)), roughness: Math.max(0.45, st.roughness), metalness: 0 })
      : M({ color: cab.color, roughness: st.roughness, metalness: 0 });
    let ctMap;
    if (ct.kind === 'marble') ctMap = cached('ct-' + design.counter, () => marble(ct.base, ct.vein));
    else if (ct.kind === 'speckle') ctMap = cached('ct-' + design.counter, () => speckle(ct.base, ct.dots));
    else ctMap = cached('ct-' + design.counter, () => concrete(ct.base));
    const metal = (c, r = 0.25) => M({ color: c, metalness: 1, roughness: r });
    return {
      st,
      front,
      carcass: front,
      counter: M({ map: ctMap, roughness: ct.kind === 'concrete' ? 0.7 : 0.18, metalness: 0 }),
      plinth: M({ color: '#1d1d1d', roughness: 0.8 }),
      handle: metal(st.handleColor, st.handleColor === '#1b1b1b' ? 0.5 : 0.22),
      steel: metal('#d4d6d9', 0.18),
      darkSteel: metal('#6d7075', 0.35),
      glass: M({ color: '#0b0b0c', roughness: 0.05, metalness: 0.2 }),
      shadow: M({ color: '#0e0e0e', roughness: 1 }),
      led: M({ color: '#fff1cf', emissive: '#ffe2a8', emissiveIntensity: 2.2 }),
      accent: metal(st.handleColor, 0.2),
      fabric: M({ color: design.cabinet === 'black' ? '#c9a55c' : '#3a3a3a', roughness: 0.85 }),
      bulb: M({ color: '#fff4d6', emissive: '#ffd58a', emissiveIntensity: 3 }),
      shade: M({ color: design.style === 'luxury' || design.style === 'neoclassic' ? '#c9a55c' : '#1c1c1c', metalness: 0.7, roughness: 0.35, side: THREE.DoubleSide }),
    };
  }

  const geoCache = new Map();
  const boxGeo = (w, h, d) => { const k = `${w.toFixed(3)}|${h.toFixed(3)}|${d.toFixed(3)}`;
    if (!geoCache.has(k)) geoCache.set(k, new THREE.BoxGeometry(w, h, d)); return geoCache.get(k); };
  function box(parent, w, h, d, mat, x, y, z, { shadow = true } = {}) {
    const m = new THREE.Mesh(boxGeo(w, h, d), mat); m.position.set(x, y, z);
    m.castShadow = shadow; m.receiveShadow = true; parent.add(m); return m;
  }

  // A door/drawer front centered at (cx, cy) on plane z = zf (front faces +z).
  function front(g, P, w, h, cx, cy, zf, kind) {
    const fw = w - GAP * 2, fh = h - GAP * 2;
    if (P.st.door === 'shaker') {
      const rail = Math.min(0.075, fw * 0.16, fh * 0.2);
      box(g, fw, fh, FRONT_T * 0.6, P.front, cx, cy, zf + FRONT_T * 0.3);
      const zr = zf + FRONT_T * 0.75;
      box(g, fw, rail, FRONT_T * 0.9, P.front, cx, cy + fh / 2 - rail / 2, zr);
      box(g, fw, rail, FRONT_T * 0.9, P.front, cx, cy - fh / 2 + rail / 2, zr);
      box(g, rail, fh - rail * 2, FRONT_T * 0.9, P.front, cx - fw / 2 + rail / 2, cy, zr);
      box(g, rail, fh - rail * 2, FRONT_T * 0.9, P.front, cx + fw / 2 - rail / 2, cy, zr);
    } else {
      box(g, fw, fh, FRONT_T, P.front, cx, cy, zf + FRONT_T / 2);
    }
    // handle
    const zh = zf + FRONT_T + 0.012, hs = P.st.handle;
    const top = kind.startsWith('wall');
    if (hs === 'bar') {
      if (kind === 'drawer') box(g, Math.min(0.32, fw * 0.55), 0.012, 0.016, P.handle, cx, cy + fh / 2 - 0.05, zh, { shadow: false });
      else { const len = Math.min(0.22, fh * 0.4); const side = kind.endsWith('R') ? 1 : -1;
        box(g, 0.012, len, 0.016, P.handle, cx + side * (fw / 2 - 0.045), top ? cy - fh / 2 + len / 2 + 0.04 : cy + fh / 2 - len / 2 - 0.05, zh, { shadow: false }); }
    } else if (hs === 'knob') {
      const k = new THREE.Mesh(new THREE.SphereGeometry(0.016, 16, 12), P.handle);
      const side = kind.endsWith('R') ? 1 : -1;
      if (kind === 'drawer') k.position.set(cx, cy, zh);
      else k.position.set(cx + side * (fw / 2 - 0.05), top ? cy - fh / 2 + 0.06 : cy + fh / 2 - 0.07, zh);
      g.add(k);
    } else if (hs === 'edge') {
      box(g, fw, 0.008, 0.012, P.accent, cx, top ? cy - fh / 2 + 0.004 : cy + fh / 2 - 0.004, zf + FRONT_T + 0.004, { shadow: false });
    } else { // handleless: shadow groove
      box(g, fw, 0.006, 0.004, P.shadow, cx, top ? cy - fh / 2 - 0.002 : cy + fh / 2 + 0.001, zf + FRONT_T + 0.001, { shadow: false });
    }
  }

  function doors(g, P, w, h, cx, cy, zf, prefix = 'door') {
    if (w >= 0.75) { front(g, P, w / 2, h, cx - w / 4, cy, zf, prefix + 'R'); front(g, P, w / 2, h, cx + w / 4, cy, zf, prefix + 'L'); }
    else front(g, P, w, h, cx, cy, zf, prefix + 'R');
  }

  function stool(parent, P, x, z) {
    const s = new THREE.Group();
    box(s, 0.36, 0.05, 0.36, P.fabric, 0, 0.66, 0);
    for (const [dx, dz] of [[-0.14, -0.14], [0.14, -0.14], [-0.14, 0.14], [0.14, 0.14]])
      box(s, 0.025, 0.64, 0.025, P.darkSteel, dx, 0.32, dz);
    box(s, 0.3, 0.015, 0.015, P.darkSteel, 0, 0.25, 0.14); box(s, 0.3, 0.015, 0.015, P.darkSteel, 0, 0.25, -0.14);
    s.position.set(x, 0, z); parent.add(s);
  }

  function pendant(parent, P, x, z) {
    const y = 1.95;
    box(parent, 0.008, H.room - y, 0.008, P.shade, x, (H.room + y) / 2, z, { shadow: false });
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.17, 0.2, 32, 1, true), P.shade);
    shade.position.set(x, y - 0.08, z); parent.add(shade);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.045, 16, 12), P.bulb);
    bulb.position.set(x, y - 0.13, z); parent.add(bulb);
  }

  function buildRun(run, P) {
    const g = new THREE.Group();
    const L = sum(run.modules);
    const zf = DEPTH; // front plane
    let x = 0;
    for (const [type, w] of run.modules) {
      const cx = x + w / 2;
      const tall = type.startsWith('tall');
      // plinth + carcass
      box(g, w, H.plinth, DEPTH - 0.06, P.plinth, cx, H.plinth / 2, (DEPTH - 0.06) / 2);
      const topY = tall ? H.wallTop : H.base;
      box(g, w, topY - H.plinth, DEPTH, P.carcass, cx, (topY + H.plinth) / 2, DEPTH / 2);
      const y0 = H.plinth;
      if (type === 'drawers' || type === 'hob') {
        const hs = type === 'hob' ? [0.38, 0.38] : [0.38, 0.22, 0.16]; let y = y0;
        for (const h of hs) { front(g, P, w, h, cx, y + h / 2, zf, 'drawer'); y += h; }
      } else if (type === 'tall-fridge') {
        doors(g, P, w, 1.3, cx, y0 + 0.65, zf); front(g, P, w, topY - y0 - 1.3, cx, y0 + 1.3 + (topY - y0 - 1.3) / 2, zf, 'doorR');
      } else if (type === 'tall-oven') {
        front(g, P, w, 0.42, cx, y0 + 0.21, zf, 'drawer');
        front(g, P, w, 0.32, cx, y0 + 0.58, zf, 'drawer');
        // built-in oven + microwave
        box(g, w - 0.03, 0.56, FRONT_T, P.glass, cx, y0 + 1.02, zf + FRONT_T / 2);
        box(g, w - 0.12, 0.015, 0.03, P.steel, cx, y0 + 1.26, zf + 0.035, { shadow: false });
        box(g, w - 0.03, 0.38, FRONT_T, P.glass, cx, y0 + 1.5, zf + FRONT_T / 2);
        box(g, w - 0.08, 0.03, FRONT_T * 1.2, P.darkSteel, cx, y0 + 1.66, zf + FRONT_T * 0.6);
        front(g, P, w, topY - (y0 + 1.69), cx, (topY + y0 + 1.69) / 2, zf, 'doorR');
      } else if (type === 'dish') {
        front(g, P, w, H.base - H.top - y0 - 0.01, cx, (H.base - H.top - 0.01 + y0) / 2, zf, 'drawer');
      } else {
        doors(g, P, w, H.base - H.top - y0 - 0.01, cx, (H.base - H.top - 0.01 + y0) / 2, zf);
      }

      // appliances on the worktop
      const ctY = H.base + H.top / 2;
      if (type === 'sink') {
        box(g, 0.62, 0.006, 0.44, P.steel, cx, H.base + H.top + 0.003, 0.3, { shadow: false });
        box(g, 0.54, 0.008, 0.36, P.shadow, cx, H.base + H.top + 0.005, 0.3, { shadow: false });
        const fz = 0.07, fh = 0.32;
        box(g, 0.035, fh, 0.035, P.steel, cx, H.base + H.top + fh / 2, fz);
        const arc = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.014, 10, 24, Math.PI), P.steel);
        arc.rotation.y = Math.PI / 2; arc.position.set(cx, H.base + H.top + fh, fz + 0.1); g.add(arc);
      }
      if (type === 'hob') {
        box(g, 0.62, 0.008, 0.5, P.glass, cx, H.base + H.top + 0.004, 0.3, { shadow: false });
        for (const [dx, dz, r] of [[-0.15, 0.17, 0.09], [0.15, 0.17, 0.07], [-0.15, 0.42, 0.07], [0.15, 0.42, 0.09]]) {
          const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.004, 6, 40), P.darkSteel);
          ring.rotation.x = -Math.PI / 2; ring.position.set(cx + dx, H.base + H.top + 0.01, dz - 0.06); g.add(ring);
        }
      }

      // wall units / hood
      if (run.wall && !tall) {
        const wh = H.wallTop - H.wallBottom, wy = (H.wallTop + H.wallBottom) / 2;
        if (type === 'hob') {
          box(g, 0.8, 0.12, 0.5, P.steel, cx, H.wallBottom + 0.12, 0.25);
          box(g, 0.32, H.room - H.wallBottom - 0.18, 0.28, P.steel, cx, (H.room + H.wallBottom + 0.18) / 2, 0.14);
        } else {
          box(g, w, wh, WALL_DEPTH, P.carcass, cx, wy, WALL_DEPTH / 2);
          doors(g, P, w, wh, cx, wy, WALL_DEPTH, 'wall');
          if (P.st.led) box(g, w - 0.04, 0.012, 0.02, P.led, cx, H.wallBottom - 0.008, WALL_DEPTH - 0.05, { shadow: false });
        }
      }
      if (P.st.crown && (tall || (run.wall && type !== 'hob')))
        box(g, w, 0.07, (tall ? DEPTH : WALL_DEPTH) + 0.04, P.front, cx, H.wallTop + 0.035, ((tall ? DEPTH : WALL_DEPTH) + 0.04) / 2);
      x += w;
    }

    // worktop: span the non-tall modules
    let s = 0, e = 0, acc = 0;
    run.modules.forEach(([t, w], i) => { if (t.startsWith('tall') && i === 0) s = acc + w; acc += w; });
    e = acc; let lastTall = run.modules.at(-1)[0].startsWith('tall'); if (lastTall) e -= run.modules.at(-1)[1];
    const ctDepth = run.peninsula ? DEPTH + 0.34 : run.island ? DEPTH + 0.45 : DEPTH + 0.03;
    const ctZ = run.peninsula || run.island ? (DEPTH + 0.03) - ctDepth / 2 : ctDepth / 2;
    const ctLen = e - s + (run.island ? 0.2 : 0);
    box(g, ctLen, H.top, ctDepth, P.counter, s + (e - s) / 2, H.base + H.top / 2, ctZ);
    if (run.wall) { // slab backsplash
      box(g, e - s, H.wallBottom - H.base - H.top, 0.012, P.counter, s + (e - s) / 2, (H.wallBottom + H.base + H.top) / 2, 0.006, { shadow: false });
    }
    if (run.peninsula || run.island) { // finished back panel + seating
      box(g, L, H.base - H.top - H.plinth, 0.02, P.front, L / 2, (H.base - H.top + H.plinth) / 2, -0.01);
      const n = run.island ? 3 : 3;
      for (let i = 0; i < n; i++) stool(g, P, L * (i + 0.5) / n, -0.45);
    }
    // finished end panels
    box(g, 0.02, H.base - H.plinth, DEPTH + 0.02, P.front, L + 0.01, (H.base + H.plinth) / 2 - H.top / 2, DEPTH / 2);
    g.position.set(...run.pos); g.rotation.y = run.rotY;
    return { g, L };
  }

  function build(design) {
    scene.remove(kitchen);
    disposables.forEach((m) => m.dispose()); disposables = [];
    kitchen = new THREE.Group();
    const P = mats(design);
    const lay = layoutRuns(design.layout);
    for (const run of lay.runs) {
      const { g, L } = buildRun(run, P);
      kitchen.add(g);
      if (run.island) for (let i = 0; i < 3; i++) pendant(kitchen, P, run.pos[0] - L * (i + 0.5) / 3, run.pos[2] - 0.25);
    }
    // skirting on walls
    box(kitchen, 5.4, 0.08, 0.012, skirting, 2.7, 0.04, 0.006, { shadow: false });
    box(kitchen, 0.012, 0.08, 5.4, skirting, 0.006, 0.04, 2.7, { shadow: false });
    scene.add(kitchen);
    return lay;
  }

  // ---------- camera, loop ----------
  let base = { target: new THREE.Vector3(2, 1, 1.4), cam: new THREE.Vector3(5.8, 2.7, 5.9) };
  let swaying = sway, t0 = performance.now(), visible = true, running = true, frameReq = 0;
  controls.addEventListener('start', () => { swaying = false; });

  function frame(lay) {
    base.target.set(...lay.target); base.cam.set(...lay.cam);
    controls.target.copy(base.target); camera.position.copy(base.cam); controls.update();
  }

  function resize() {
    const w = canvas.clientWidth || 800, h = canvas.clientHeight || 500;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = w / h < 0.9 ? 55 : 40; // portrait phones need a wider lens
    camera.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(resize); ro.observe(canvas);
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; }); io.observe(canvas);

  function loop() {
    frameReq = requestAnimationFrame(loop);
    if (!visible || !running) return;
    if (swaying) {
      const t = (performance.now() - t0) / 1000;
      const off = base.cam.clone().sub(base.target);
      const r = Math.hypot(off.x, off.z), a0 = Math.atan2(off.x, off.z) + Math.sin(t * 0.25) * 0.35;
      camera.position.set(base.target.x + Math.sin(a0) * r, base.cam.y, base.target.z + Math.cos(a0) * r);
      camera.lookAt(base.target);
    } else controls.update();
    renderer.render(scene, camera);
  }

  let current = null;
  const api = {
    setDesign(d) {
      current = resolveDesign(d);
      const lay = build(current);
      frame(lay);
      return current;
    },
    get design() { return current; },
    snapshot(w = 640, h = 400) {
      renderer.render(scene, camera);
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const g = c.getContext('2d');
      const sw = canvas.width, sh = canvas.height, ratio = Math.max(w / sw, h / sh);
      const dw = sw * ratio, dh = sh * ratio;
      g.drawImage(canvas, (w - dw) / 2, (h - dh) / 2, dw, dh);
      return c.toDataURL('image/jpeg', 0.78);
    },
    resetView() { swaying = false; controls.target.copy(base.target); camera.position.copy(base.cam); controls.update(); },
    pause() { running = false; }, resume() { running = true; },
    resize,
    dispose() {
      cancelAnimationFrame(frameReq); ro.disconnect(); io.disconnect(); controls.dispose();
      disposables.forEach((m) => m.dispose()); texCache.forEach((t) => t.dispose()); geoCache.forEach((g) => g.dispose());
      envTex.dispose(); pmrem.dispose(); renderer.dispose();
    },
  };
  resize();
  loop();
  return api;
}
