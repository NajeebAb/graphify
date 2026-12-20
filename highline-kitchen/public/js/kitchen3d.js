// Procedural 3D kitchen viewer (Three.js). Units are meters.
// World: floor y=0, back wall plane z=0, left wall plane x=0; the room opens toward +x/+z.
import * as THREE from '/vendor/three.module.min.js';
import { OrbitControls } from '/vendor/addons/controls/OrbitControls.js';
import { RoomEnvironment } from '/vendor/addons/environments/RoomEnvironment.js';
import { EffectComposer } from '/vendor/addons/postprocessing/EffectComposer.js';
import { RenderPass } from '/vendor/addons/postprocessing/RenderPass.js';
import { GTAOPass } from '/vendor/addons/postprocessing/GTAOPass.js';
import { OutputPass } from '/vendor/addons/postprocessing/OutputPass.js';
import { UnrealBloomPass } from '/vendor/addons/postprocessing/UnrealBloomPass.js';
import { resolveDesign } from './designs.js';
import { setTextureScale } from './3d/textures.js';
import { createPalette } from './3d/kit.js';
import { buildRun, sumW, H } from './3d/builders.js';
import { buildRoom } from './3d/room.js';
import { pendant, linearPendant, floorPlant } from './3d/decor.js';

export function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch { return false; }
}

export function defaultQuality() {
  const forced = new URLSearchParams(location.search).get('q'); // ?q=low|high (testing)
  if (forced === 'low' || forced === 'high') return forced;
  const coarse = window.matchMedia && matchMedia('(pointer: coarse)').matches;
  const small = Math.min(screen.width, screen.height) < 700;
  return coarse || small ? 'low' : 'high';
}

// ---------- layouts ----------
const BACK = [['corner', 0.6], ['drawers', 0.6], ['sink', 0.9], ['dish', 0.6], ['hob', 0.8], ['base', 0.6]];
const BACK_STRAIGHT = [['tall-fridge', 0.7], ['tall-oven', 0.6], ['drawers', 0.6], ['sink', 0.9], ['dish', 0.6], ['hob', 0.8], ['base', 0.6]];
const LEFT = [['tall-fridge', 0.7], ['tall-oven', 0.6], ['drawers', 0.6], ['base', 0.6]];
const ISLAND = [['drawers', 0.6], ['base', 0.6], ['base', 0.6], ['drawers', 0.6]];
const PEN = [['base', 0.6], ['drawers', 0.6], ['base', 0.6], ['base', 0.6]];

function layoutSpec(layout) {
  const backLen = sumW(BACK), leftLen = sumW(LEFT);
  const back = { modules: BACK, pos: [0, 0, 0], rotY: 0, wall: true, window: true, role: 'back' };
  const left = { modules: LEFT, pos: [0, 0, 0.6 + leftLen], rotY: Math.PI / 2, wall: true, role: 'left' };
  const sinkX = 0.6 + 0.6 + 0.45;
  switch (layout) {
    case 'straight':
      return { runs: [{ modules: BACK_STRAIGHT, pos: [0.4, 0, 0], rotY: 0, wall: true, window: true, role: 'straight' }],
        windowX: 0.4 + 1.9 + 0.45, plant: [0.4, 1.35], artZ: 2.6,
        views: { overview: { t: [2.8, 1.15, 0.9], c: [4.9, 1.7, 4.4] } } };
    case 'u': {
      const L = sumW(PEN);
      return { runs: [back, left, { modules: PEN, pos: [backLen, 0, 0.6], rotY: -Math.PI / 2, wall: false, peninsula: true, role: 'pen' }],
        windowX: sinkX, plant: [5.05, 0.4],
        pendants: { line: 'z', a: [backLen - 0.14, 0.6], len: L },
        views: { overview: { t: [2.1, 1.0, 1.55], c: [5.25, 1.9, 5.25] } } };
    }
    case 'island': {
      const L = sumW(ISLAND), x0 = 1.6, zc = 2.45;
      return { runs: [back, left, { modules: ISLAND, pos: [x0 + L, 0, zc], rotY: Math.PI, wall: false, island: true, role: 'island' }],
        windowX: sinkX, plant: [4.75, 0.42],
        pendants: { line: 'x', a: [x0, zc - 0.11], len: L },
        views: { overview: { t: [2.15, 1.0, 1.7], c: [5.2, 1.85, 5.35] } } };
    }
    default:
      return { runs: [back, left], windowX: sinkX, plant: [4.75, 0.42],
        views: { overview: { t: [1.75, 1.1, 1.3], c: [4.9, 1.75, 4.7] } } };
  }
}
function withViews(spec) {
  const { t, c } = spec.views.overview;
  const T = new THREE.Vector3(...t), C = new THREE.Vector3(...c);
  spec.views.close = { t, c: T.clone().lerp(C, 0.55).toArray() };
  spec.views.top = { t, c: [t[0] + 1.4, 5.2, t[2] + 2.6] };
  return spec;
}

// ---------- viewer ----------
// Real under-cabinet area lights need a lookup table (~300 KB) that only capable devices download.
let areaLightsReady = false;
export async function preloadLighting(quality = defaultQuality()) {
  if (quality !== 'high' || areaLightsReady) return;
  try {
    const { RectAreaLightUniformsLib } = await import('/vendor/addons/lights/RectAreaLightUniformsLib.js');
    RectAreaLightUniformsLib.init(); areaLightsReady = true;
  } catch (e) { console.warn('area lights unavailable', e); }
}

// Lighting per mood. Day: soft key + sun through the window. Evening: dusk outside, warm lamps.
const MOODS = {
  day: { exposure: 0.95, env: 0.34, hemi: 0.22, hemiSky: '#fffaf2', hemiGround: '#a8957d', key: 1.6, sun: 6, pendant: 0, strip: 0.5, bg: '#e6e0d7', bloom: [0.12, 0.35, 1.6] },
  evening: { exposure: 1.05, env: 0.12, hemi: 0.07, hemiSky: '#6d7fa8', hemiGround: '#3a2c20', key: 0, sun: 0, pendant: 3.2, strip: 9, bg: '#1d1b19', bloom: [0.42, 0.45, 0.95] },
};
const STRIPS = 5, PENDANTS = 3;

export function createKitchenViewer(canvas, { sway = false, interactive = true, quality = defaultQuality(), mood: startMood = 'day', onFrame } = {}) {
  const high = quality === 'high';
  setTextureScale(high ? 1 : 0.5);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !high, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  let pixelRatio = Math.min(window.devicePixelRatio || 1, high ? 1.25 : 2); // AO/bloom cost scales with pixels
  renderer.setPixelRatio(pixelRatio);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 0.86;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false; // the scene is static: shadows are re-rendered only when it changes

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#e6e0d7');
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex; scene.environmentIntensity = 0.5;

  const camera = new THREE.PerspectiveCamera(45, 1, 0.05, 60);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true; controls.dampingFactor = 0.08;
  controls.minDistance = 1.2; controls.maxDistance = 8.5;
  controls.minPolarAngle = 0.25; controls.maxPolarAngle = 1.5;
  controls.minAzimuthAngle = 0.05; controls.maxAzimuthAngle = 1.52;
  controls.enablePan = false; controls.enabled = interactive; controls.rotateSpeed = 0.7;

  // lights: a fixed set (counts never change, so shaders never recompile when the design or mood changes)
  const hemi = new THREE.HemisphereLight('#fffaf2', '#a8957d', 0.3); scene.add(hemi);
  const key = new THREE.DirectionalLight('#fff1dc', 1.5);
  key.position.set(8, 5.4, 4.5); key.castShadow = true;
  key.shadow.mapSize.set(high ? 2048 : 1024, high ? 2048 : 1024); key.shadow.bias = -0.0003; key.shadow.normalBias = 0.025;
  Object.assign(key.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 22 });
  key.target.position.set(2.6, 0, 2.2); scene.add(key, key.target);
  // sun through the window: a narrow, crisp spot behind the back wall; the wall + frame shape the light patch
  const sun = new THREE.SpotLight('#fff0d4', 0, 0, 0.25, 0.2, 0);
  sun.castShadow = true; sun.shadow.mapSize.set(high ? 1024 : 512, high ? 1024 : 512); sun.shadow.bias = -0.0002; sun.shadow.normalBias = 0.015;
  sun.shadow.camera.near = 0.5; sun.shadow.camera.far = 14; scene.add(sun, sun.target);
  // pendant lamps: warm spots with soft shadows
  const pendants = Array.from({ length: PENDANTS }, (_, i) => {
    const l = new THREE.SpotLight('#ffd09a', 0, 0, 0.78, 0.85, 2);
    l.castShadow = high || i === 1; l.shadow.mapSize.set(high ? 1024 : 512, high ? 1024 : 512);
    l.shadow.bias = -0.0004; l.shadow.normalBias = 0.02; l.shadow.camera.near = 0.05; l.shadow.camera.far = 4;
    scene.add(l, l.target); return l;
  });
  // under-cabinet LED: real area lights on capable devices
  const strips = high && areaLightsReady ? Array.from({ length: STRIPS }, () => { const l = new THREE.RectAreaLight('#ffd39c', 0, 0.1, 0.05); scene.add(l); return l; }) : [];
  const realStrips = strips.length > 0;
  const down = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
  let mood = MOODS[startMood] ? startMood : 'day';

  // post-processing (ambient occlusion) on capable devices
  let composer = null;
  function setupComposer() {
    if (!high || !renderer.capabilities.isWebGL2) return;
    const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
    composer = new EffectComposer(renderer, rt);
    composer.addPass(new RenderPass(scene, camera));
    const gtao = new GTAOPass(scene, camera, 1, 1);
    gtao.output = GTAOPass.OUTPUT.Default; gtao.blendIntensity = 0.9;
    gtao.updateGtaoMaterial({ radius: 0.3, distanceExponent: 1.6, thickness: 1.2, scale: 1.1, samples: 16 });
    gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 5, rings: 2, samples: 16 });
    composer.addPass(gtao);
    bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.3, 0.5, 1);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
  }
  let bloom = null;
  setupComposer();
  function dropComposer() { if (composer) { composer.dispose(); composer = null; bloom = null; pixelRatio = 1; renderer.setPixelRatio(1); resize(); } }

  let kitchen = null, palette = null, spec = null, current = null, dirty = true;
  const retired = [];
  const invalidate = () => { dirty = true; };
  controls.addEventListener('change', invalidate);

  function build(design, reframe) {
    if (kitchen) scene.remove(kitchen);
    // Dispose the old materials only after the new scene has rendered: disposing first would release their
    // shader programs, forcing a full recompile (a multi-second freeze on laptops) on every design change.
    if (palette) retired.push(palette);
    palette = createPalette(design, { fake: !composer });
    spec = withViews(layoutSpec(design.layout));
    kitchen = new THREE.Group();
    kitchen.add(buildRoom(palette, { windowX: spec.windowX, artZ: spec.artZ ?? 4.1 }));
    const stripSlots = [];
    for (const run of spec.runs) {
      const { group, strips: runStrips } = buildRun(run, palette);
      group.position.set(...run.pos); group.rotation.y = run.rotY; group.updateMatrixWorld(true);
      kitchen.add(group);
      for (const [a, b] of runStrips) stripSlots.push({ len: b - a, pos: group.localToWorld(new THREE.Vector3((a + b) / 2, H.wallBottom - 0.014, 0.3)), q: group.quaternion.clone().multiply(down) });
    }
    // under-cabinet area lights on the longest strips
    stripSlots.sort((p, q) => q.len - p.len);
    strips.forEach((l, i) => {
      const slot = stripSlots[i]; l.userData.on = !!slot;
      if (slot) { l.position.copy(slot.pos); l.quaternion.copy(slot.q); l.width = slot.len; l.height = 0.05; }
    });
    // pendants over the island / peninsula, each with its own light
    pendants.forEach((l) => (l.userData.on = false));
    if (spec.pendants) {
      const { line, a, len } = spec.pendants, type = palette.st.pendant;
      const at = (f) => (line === 'x' ? [a[0] + len * f, a[1]] : [a[0], a[1] + len * f]);
      if (type === 'linear') { const [px, pz] = at(0.5); linearPendant(kitchen, palette, px, pz, len * 0.7, H.ceil, line === 'x' ? 0 : Math.PI / 2); }
      else for (let i = 0; i < 3; i++) { const [px, pz] = at((i + 0.5) / 3); pendant(kitchen, palette, type, px, pz, H.ceil); }
      pendants.forEach((l, i) => {
        const f = type === 'linear' ? 0.5 + (i - 1) * 0.27 : (i + 0.5) / 3, [px, pz] = at(f), y = H.ceil - (type === 'linear' ? 0.84 : 0.87);
        l.position.set(px, y, pz); l.target.position.set(px, 0, pz); l.target.updateMatrixWorld(); l.userData.on = true;
      });
    }
    if (spec.plant) floorPlant(kitchen, palette, spec.plant[0], spec.plant[1]);
    // sun: behind the back wall, aimed through the window, slightly from the right so the patch falls into view
    const wc = new THREE.Vector3(spec.windowX, (H.sill + H.winTop) / 2, 0);
    sun.position.set(wc.x - 1.4, 3.2, -2.4); sun.target.position.copy(wc); sun.target.updateMatrixWorld();
    scene.add(kitchen);
    applyMood();
    if (reframe) setView('overview', false);
    // Compile shaders in the background (KHR_parallel_shader_compile) instead of freezing the page on first draw.
    const token = ++buildToken; compiling = true;
    const settle = new Promise((r) => setTimeout(r, 5000)); // never wait forever: after 5 s just draw
    Promise.race([renderer.compileAsync(scene, camera), settle])
      .catch((e) => console.warn('compileAsync', e))
      .then(() => { if (token !== buildToken) return; compiling = false; invalidate(); markReady(); });
  }
  let buildToken = 0, compiling = false, markReady;
  const ready = new Promise((r) => (markReady = r));

  function applyMood() {
    const m = MOODS[mood];
    renderer.toneMappingExposure = m.exposure; scene.environmentIntensity = m.env;
    scene.background.set(m.bg); hemi.color.set(m.hemiSky); hemi.groundColor.set(m.hemiGround); hemi.intensity = m.hemi;
    key.intensity = m.key; sun.intensity = m.sun;
    for (const l of pendants) l.intensity = l.userData.on ? m.pendant : 0;
    for (const l of strips) l.intensity = l.userData.on ? m.strip : 0;
    if (bloom) [bloom.strength, bloom.radius, bloom.threshold] = m.bloom;
    palette?.setMood(mood, { real: realStrips });
    renderer.shadowMap.needsUpdate = true; invalidate();
  }

  // ---------- camera ----------
  let tween = null, swaying = sway, viewName = 'overview';
  const t0 = performance.now();
  controls.addEventListener('start', () => { swaying = false; tween = null; });
  function setView(name, animate = true) {
    const v = spec?.views[name]; if (!v) return;
    viewName = name;
    const toT = new THREE.Vector3(...v.t), toC = new THREE.Vector3(...v.c);
    if (!animate) { controls.target.copy(toT); camera.position.copy(toC); controls.update(); invalidate(); return; }
    tween = { fromT: controls.target.clone(), fromC: camera.position.clone(), toT, toC, start: performance.now(), dur: 900 };
    swaying = false;
  }

  function resize() {
    const w = canvas.clientWidth || 800, h = canvas.clientHeight || 500;
    renderer.setSize(w, h, false);
    composer?.setPixelRatio(pixelRatio); composer?.setSize(w, h);
    camera.aspect = w / h;
    camera.fov = w / h < 0.8 ? 62 : w / h < 1.2 ? 52 : 45;
    camera.updateProjectionMatrix(); invalidate();
  }
  const ro = new ResizeObserver(resize); ro.observe(canvas);
  let visible = false, running = true, frameReq = 0; // nothing is drawn until the canvas is on screen
  // GPU reset (driver crash, too many tabs): stop drawing, then rebuild what the GPU lost once it is back
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); running = false; }, false);
  canvas.addEventListener('webglcontextrestored', () => {
    const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose();
    running = true; renderer.shadowMap.needsUpdate = true; invalidate();
  }, false);
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) invalidate(); }); io.observe(canvas);

  function render() {
    if (composer) composer.render(); else renderer.render(scene, camera);
    while (retired.length) retired.pop().dispose();
  }

  // adaptive quality: if continuous rendering is slow, drop ambient occlusion
  let last = 0, slow = 0, samples = 0, lastSway = 0;
  function loop(now) {
    frameReq = requestAnimationFrame(loop);
    if (!visible || !running || compiling) { last = 0; return; }
    if (tween) {
      const k = Math.min(1, (now - tween.start) / tween.dur), e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      controls.target.lerpVectors(tween.fromT, tween.toT, e); camera.position.lerpVectors(tween.fromC, tween.toC, e);
      camera.lookAt(controls.target); dirty = true; if (k === 1) { tween = null; controls.update(); }
    } else if (swaying && spec) {
      if (now - lastSway < 32) return; // the slow hero sway looks the same at 30 fps, for half the GPU work
      lastSway = now;
      const t = (now - t0) / 1000, v = spec.views.overview;
      const T = new THREE.Vector3(...v.t), off = new THREE.Vector3(...v.c).sub(T);
      const r = Math.hypot(off.x, off.z), a0 = Math.atan2(off.x, off.z) + Math.sin(t * 0.22) * 0.28;
      camera.position.set(T.x + Math.sin(a0) * r, T.y + off.y, T.z + Math.cos(a0) * r); camera.lookAt(T); controls.target.copy(T);
      dirty = true;
    } else controls.update();
    if (!dirty) { last = 0; return; }
    render(); dirty = false; onFrame?.();
    if (composer && last) {
      samples++; if (now - last > 50) slow++;
      if (samples >= 24) { if (slow > 14) dropComposer(); samples = 0; slow = 0; }
    }
    last = now;
  }

  const api = {
    setDesign(d) {
      const next = resolveDesign(d);
      const reframe = !current || current.layout !== next.layout;
      current = next; build(current, reframe);
      return current;
    },
    get design() { return current; },
    get view() { return viewName; },
    get mood() { return mood; },
    /** Resolves once the first design is compiled and can be drawn without stalling. */
    ready,
    setMood(m) { if (MOODS[m] && m !== mood) { mood = m; applyMood(); } },
    setView,
    resetView() { setView('overview'); },
    snapshot(w = 640, h = 400) {
      render();
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const g = c.getContext('2d');
      const sw = canvas.width, sh = canvas.height, ratio = Math.max(w / sw, h / sh);
      g.drawImage(canvas, (w - sw * ratio) / 2, (h - sh * ratio) / 2, sw * ratio, sh * ratio);
      return c.toDataURL('image/jpeg', 0.8);
    },
    pause() { running = false; }, resume() { running = true; invalidate(); },
    resize,
    get quality() { return composer ? 'high' : 'standard'; },
    dispose() {
      cancelAnimationFrame(frameReq); ro.disconnect(); io.disconnect(); controls.dispose();
      palette?.dispose(); retired.forEach((p) => p.dispose()); composer?.dispose(); envTex.dispose(); pmrem.dispose(); renderer.dispose(); renderer.forceContextLoss();
    },
  };
  resize();
  frameReq = requestAnimationFrame(loop);
  return api;
}
