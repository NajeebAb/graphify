// Procedural 3D kitchen viewer (Three.js). Units are meters.
// World: floor y=0, back wall plane z=0, left wall plane x=0; the room opens toward +x/+z.
import * as THREE from '/vendor/three.module.min.js';
import { OrbitControls } from '/vendor/addons/controls/OrbitControls.js';
import { RoomEnvironment } from '/vendor/addons/environments/RoomEnvironment.js';
import { EffectComposer } from '/vendor/addons/postprocessing/EffectComposer.js';
import { RenderPass } from '/vendor/addons/postprocessing/RenderPass.js';
import { OutputPass } from '/vendor/addons/postprocessing/OutputPass.js';
import { UnrealBloomPass } from '/vendor/addons/postprocessing/UnrealBloomPass.js';
import { resolveDesign } from './designs.js';
import { setTextureScale } from './3d/textures.js';
import { createPalette, onTextureLoad, texturesSettled } from './3d/kit.js';
import { buildRun, H } from './3d/builders.js';
import { layoutSpec, wardrobeSpec, tvSpec } from './3d/layout.js';
import { buildWardrobeRun, buildWardrobeIsland, buildMirror } from './3d/wardrobe.js';
import { buildTvRun, buildLivingRoom } from './3d/tvunit.js';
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
const STATES = { day: { eve: 0, lamps: 1 }, evening: { eve: 1, lamps: 1 }, dark: { eve: 1, lamps: 0 } };
const STRIPS = 5, PENDANTS = 3;
const mix = (a, b, t) => a + (b - a) * t;
const ease = { inOut: (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2), out: (k) => 1 - Math.pow(1 - k, 3),
  back: (k) => { const c = 1.5; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); } };
const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export function createKitchenViewer(canvas, { sway = false, interactive = true, quality = defaultQuality(), mood: startMood = 'day', intro = false, onFrame, onIntroEnd } = {}) {
  const high = quality === 'high';
  setTextureScale(high ? 1 : 0.5);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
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

  const camera = new THREE.PerspectiveCamera(45, 1, 0.12, 60); // near 0.12: enough depth precision for 16-bit depth buffers at the far views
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
  let light = { ...(STATES[startMood] || STATES.day) }, lightTween = null, lightQueue = [];
  const cDay = { bg: new THREE.Color(MOODS.day.bg), sky: new THREE.Color(MOODS.day.hemiSky), ground: new THREE.Color(MOODS.day.hemiGround) };
  const cEve = { bg: new THREE.Color(MOODS.evening.bg), sky: new THREE.Color(MOODS.evening.hemiSky), ground: new THREE.Color(MOODS.evening.hemiGround) };

  // post-processing (ambient occlusion) on capable devices
  let composer = null;
  function setupComposer() {
    if (!high || !renderer.capabilities.isWebGL2) return;
    const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
    composer = new EffectComposer(renderer, rt);
    composer.addPass(new RenderPass(scene, camera));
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
  const stopTexWatch = onTextureLoad(() => { renderer.shadowMap.needsUpdate = true; invalidate(); });
  controls.addEventListener('change', invalidate);

  let buildDone = Promise.resolve(), finishBuild = () => {};
  function build(design, reframe, quiet = false) {
    buildDone = new Promise((r) => (finishBuild = r));
    if (kitchen) scene.remove(kitchen);
    // Dispose the old materials only after the new scene has rendered: disposing first would release their
    // shader programs, forcing a full recompile (a multi-second freeze on laptops) on every design change.
    if (palette) retired.push(palette);
    palette = createPalette(design, { fake: true });
    const isWardrobe = design.type === 'wardrobe', isTv = design.type === 'tv';
    spec = withViews(isWardrobe ? wardrobeSpec(design) : isTv ? tvSpec(design) : layoutSpec(design));
    kitchen = new THREE.Group();
    kitchen.add(buildRoom(palette, { windowX: spec.windowX, artZ: 'artZ' in spec ? spec.artZ : 4.1 }));
    const stripSlots = [];
    for (const run of spec.runs) {
      const res = isWardrobe ? buildWardrobeRun(run, palette, design) : isTv ? buildTvRun(run, palette, design, spec.tv) : buildRun(run, palette), group = res.group;
      group.position.set(...run.pos); group.rotation.y = run.rotY; group.userData.run = true; group.updateMatrixWorld(true);
      kitchen.add(group);
      const sy = res.stripY ?? H.wallBottom - 0.014, sz = res.stripZ ?? 0.3;
      for (const [a, b] of res.strips) stripSlots.push({ len: b - a, pos: group.localToWorld(new THREE.Vector3((a + b) / 2, sy, sz)), q: group.quaternion.clone().multiply(down) });
    }
    if (isWardrobe && spec.island) { const isl = buildWardrobeIsland(palette, spec.island); isl.userData.run = true; kitchen.add(isl); }
    if (isTv && spec.sofa) {
      const room = buildLivingRoom(palette, spec.sofa);
      room.userData.noAssembly = true; // the sofa sits in front of the camera: dropping it in would sweep big blocks across the view
      kitchen.add(room);
    }
    if (isWardrobe && spec.mirror) { const mir = buildMirror(palette, spec.mirror.z); mir.userData.run = true; kitchen.add(mir); }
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
    const wc = new THREE.Vector3(spec.windowX ?? 2.8, (H.sill + H.winTop) / 2, 0); // no window: the wall blocks the sun
    sun.position.set(wc.x - 1.4, 3.2, -2.4); sun.target.position.copy(wc); sun.target.updateMatrixWorld();
    scene.add(kitchen);
    applyMood(); renderer.shadowMap.needsUpdate = true;
    if (reframe) setView('overview', false);
    const plan = isWardrobe ? 'w-' + design.wlayout : isTv ? 'tv-' + design.display + '-' + design.niche : design.layout;
    const relayout = !quiet && reframe && current && !introPending && previousLayout && previousLayout !== plan;
    previousLayout = plan;
    // Compile shaders in the background (KHR_parallel_shader_compile) instead of freezing the page on first draw.
    const token = ++buildToken; compiling = true;
    const settle = new Promise((r) => setTimeout(r, 5000)); // never wait forever: after 5 s just draw
    Promise.race([renderer.compileAsync(scene, camera), settle])
      .catch((e) => console.warn('compileAsync', e))
      .then(() => {
        if (token !== buildToken) return;
        compiling = false; finishBuild();
        if (introPending) { introPending = false; startIntro(); } else if (relayout && !reducedMotion()) startAssembly(1.8);
        invalidate(); markReady();
      });
  }
  let previousLayout = null;
  let buildToken = 0, compiling = false, markReady;
  const ready = new Promise((r) => (markReady = r));

  function applyMood() {
    const D = MOODS.day, E = MOODS.evening, e = light.eve, L = light.lamps;
    renderer.toneMappingExposure = mix(D.exposure, E.exposure, e);
    scene.environmentIntensity = mix(D.env, E.env, e) + (1 - L) * 0.1; // keep the room readable while lamps are off
    scene.background.lerpColors(cDay.bg, cEve.bg, e); hemi.color.lerpColors(cDay.sky, cEve.sky, e); hemi.groundColor.lerpColors(cDay.ground, cEve.ground, e);
    hemi.intensity = mix(D.hemi, E.hemi, e) + (1 - L) * 0.1;
    key.intensity = mix(D.key, E.key, e); sun.intensity = mix(D.sun, E.sun, e);
    for (const l of pendants) l.intensity = l.userData.on ? mix(D.pendant, E.pendant, e) * L : 0;
    for (const l of strips) l.intensity = l.userData.on ? mix(D.strip, E.strip, e) * L : 0;
    if (bloom) { bloom.strength = mix(D.bloom[0], E.bloom[0], e); bloom.radius = mix(D.bloom[1], E.bloom[1], e); bloom.threshold = mix(D.bloom[2], E.bloom[2], e); }
    palette?.applyLight(light, { real: realStrips });
    invalidate();
  }
  function fadeLight(to, dur = 1100) { lightTween = { from: { ...light }, to: { ...to }, start: performance.now(), dur }; }

  // ---------- assembly animation: cabinets drop into place, decor last ----------
  let assembly = null, introRunning = false, introPending = intro && !reducedMotion(), rebaseAt = 0;
  function startAssembly(speed = 1) {
    finishAssembly();
    kitchen.updateMatrixWorld(true);
    const items = [], v = new THREE.Vector3();
    let lo = Infinity, hi = -Infinity;
    kitchen.children.forEach((child, idx) => {
      if (idx === 0 || child.userData.noAssembly) return; // the room shell (and furniture by the camera) stays
      const inRun = child.isGroup && child.userData.run;
      child.traverse((o) => {
        if (!o.isMesh) return;
        o.getWorldPosition(v);
        if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
        const r = o.geometry.boundingSphere.radius * Math.max(o.scale.x, o.scale.y, o.scale.z);
        const cat = !inRun ? 2 : v.y < 0.95 ? 0 : r < 0.16 ? 2 : 1;
        const sweep = v.x + v.z; lo = Math.min(lo, sweep); hi = Math.max(hi, sweep);
        items.push({ o, p0: o.position.clone(), s0: o.scale.clone(), cat, sweep, drop: cat === 2 && !inRun ? 0.9 : 0.45 });
      });
    });
    for (const it of items) { it.delay = (it.cat * 650 + ((it.sweep - lo) / (hi - lo || 1)) * 900) / speed; it.dur = 620 / speed; }
    assembly = { items, start: performance.now(), end: Math.max(...items.map((i) => i.delay + i.dur)) };
    rebaseAt = performance.now(); // the first frame may stall on shader compiles: start the clocks once it is drawn
    stepAssembly(assembly.start);
  }
  function stepAssembly(now) {
    const t = now - assembly.start;
    for (const it of assembly.items) {
      const k = Math.min(1, Math.max(0, (t - it.delay) / it.dur)), s = Math.max(1e-4, ease.back(k));
      it.o.scale.set(it.s0.x * s, it.s0.y * s, it.s0.z * s);
      it.o.position.y = it.p0.y + (1 - ease.out(k)) * it.drop;
    }
    if (t >= assembly.end) finishAssembly();
  }
  function finishAssembly() {
    if (!assembly) return;
    for (const it of assembly.items) { it.o.scale.copy(it.s0); it.o.position.copy(it.p0); }
    assembly = null; renderer.shadowMap.needsUpdate = true; invalidate();
  }
  // Opening sequence: dark room, camera glides in while the kitchen assembles, lamps switch on, then morning light.
  function startIntro() {
    introRunning = true;
    light = { ...STATES.dark }; applyMood();
    startAssembly(1);
    const v = spec.views.overview, T = new THREE.Vector3(...v.t), off = new THREE.Vector3(...v.c).sub(T);
    const r = Math.hypot(off.x, off.z) * 1.45, a = Math.atan2(off.x, off.z) + 0.5;
    const from = new THREE.Vector3(T.x + Math.sin(a) * r, T.y + off.y + 1.3, T.z + Math.cos(a) * r);
    camera.position.copy(from); camera.lookAt(T);
    tween = { fromT: T.clone(), fromC: from, toT: T, toC: new THREE.Vector3(...v.c), start: performance.now(), dur: 3400 };
    const t0 = performance.now();
    lightQueue = [{ at: t0 + 2900, to: STATES.evening, dur: 1300 }, { at: t0 + 5600, to: STATES.day, dur: 1900 }];
  }
  function endIntro() {
    if (!introRunning) return;
    introRunning = false; finishAssembly(); lightQueue = []; lightTween = null;
    if (tween) { controls.target.copy(tween.toT); camera.position.copy(tween.toC); tween = null; controls.update(); swayFrom = performance.now(); }
    light = { ...STATES.day }; applyMood(); onIntroEnd?.();
  }

  // ---------- camera ----------
  let tween = null, swaying = sway, viewName = 'overview';
  let swayFrom = performance.now(); // the sway starts from wherever the camera is, so it never jumps
  controls.addEventListener('start', () => { endIntro(); swaying = false; tween = null; });
  function setView(name, animate = true) {
    const v = spec?.views[name]; if (!v) return;
    viewName = name;
    const toT = new THREE.Vector3(...v.t), toC = new THREE.Vector3(...v.c);
    if (!animate) { controls.target.copy(toT); camera.position.copy(toC); controls.update(); swayFrom = performance.now(); invalidate(); return; }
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
    if (assembly) { stepAssembly(now); dirty = true; }
    if (lightQueue.length && now >= lightQueue[0].at) { const q = lightQueue.shift(); fadeLight(q.to, q.dur); }
    if (lightTween) {
      const k = Math.min(1, (now - lightTween.start) / lightTween.dur), e = ease.inOut(k);
      light = { eve: mix(lightTween.from.eve, lightTween.to.eve, e), lamps: mix(lightTween.from.lamps, lightTween.to.lamps, e) };
      applyMood();
      if (k === 1) { lightTween = null; if (introRunning && !lightQueue.length && !assembly) { introRunning = false; onIntroEnd?.(); } }
    }
    if (tween) {
      const k = Math.min(1, (now - tween.start) / tween.dur), e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      controls.target.lerpVectors(tween.fromT, tween.toT, e); camera.position.lerpVectors(tween.fromC, tween.toC, e);
      camera.lookAt(controls.target); dirty = true; if (k === 1) { tween = null; controls.update(); swayFrom = now; }
    } else if (swaying && spec) {
      if (now - lastSway < 32) return; // the slow hero sway looks the same at 30 fps, for half the GPU work
      lastSway = now;
      const t = (now - swayFrom) / 1000, v = spec.views.overview;
      const T = new THREE.Vector3(...v.t), off = new THREE.Vector3(...v.c).sub(T);
      const r = Math.hypot(off.x, off.z), a0 = Math.atan2(off.x, off.z) + Math.sin(t * 0.22) * 0.28;
      camera.position.set(T.x + Math.sin(a0) * r, T.y + off.y, T.z + Math.cos(a0) * r); camera.lookAt(T); controls.target.copy(T);
      dirty = true;
    } else controls.update();
    if (!dirty) { last = 0; return; }
    render(); dirty = false; onFrame?.();
    if (rebaseAt) { // shift every animation clock by the time the first frame took
      const d = performance.now() - rebaseAt; rebaseAt = 0;
      if (assembly) assembly.start += d;
      if (tween) tween.start += d;
      for (const q of lightQueue) q.at += d;
    }
    if (composer && last) {
      samples++; if (now - last > 50) slow++;
      if (samples >= 24) { if (slow > 14) dropComposer(); samples = 0; slow = 0; }
    }
    last = now;
  }

  const api = {
    /** quiet: no assembly animation (used while rendering a project summary behind an overlay). */
    setDesign(d, { quiet = false } = {}) {
      endIntro(); finishAssembly();
      const next = resolveDesign(d);
      const reframe = !current || ['type', 'layout', 'wa', 'wb', 'wlayout', 'ww', 'wd', 'tw', 'display', 'niche'].some((k) => current[k] !== next[k]);
      current = next; build(current, reframe, quiet);
      return current;
    },
    /** Resolves once the latest design is compiled and its sample photos are loaded. */
    async settled() { await buildDone; await texturesSettled(); },
    /** Snapshot from the design's overview camera; the visitor's own camera is put back afterwards. */
    capture(w = 1200, h = 800) {
      endIntro(); finishAssembly(); tween = null;
      const pos = camera.position.clone(), target = controls.target.clone(), name = viewName;
      setView('overview', false);
      renderer.shadowMap.needsUpdate = true;
      const shot = api.snapshot(w, h);
      camera.position.copy(pos); controls.target.copy(target); controls.update(); viewName = name; invalidate();
      return shot;
    },
    get design() { return current; },
    get view() { return viewName; },
    get mood() { return (lightTween ? lightTween.to : light).eve > 0.5 ? 'evening' : 'day'; },
    get introRunning() { return introRunning; },
    skipIntro: endIntro,
    /** Resolves once the first design is compiled and can be drawn without stalling. */
    ready,
    setMood(m, animate = true) {
      if (!STATES[m]) return;
      endIntro();
      if (animate && !reducedMotion()) fadeLight(STATES[m]); else { lightTween = null; light = { ...STATES[m] }; applyMood(); }
    },
    setView,
    resetView() { setView('overview'); },
    snapshot(w = 640, h = 400) {
      endIntro(); finishAssembly();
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
      cancelAnimationFrame(frameReq); ro.disconnect(); io.disconnect(); controls.dispose(); stopTexWatch();
      palette?.dispose(); retired.forEach((p) => p.dispose()); composer?.dispose(); envTex.dispose(); pmrem.dispose(); renderer.dispose(); renderer.forceContextLoss();
    },
  };
  resize();
  frameReq = requestAnimationFrame(loop);
  return api;
}
