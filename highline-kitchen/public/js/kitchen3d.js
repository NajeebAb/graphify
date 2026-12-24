// The live 3D studio: shows one design (kitchen, wardrobe or TV wall) as a real, lit room. Units are meters.
// World: floor y=0, back wall plane z=0, left wall plane x=0; the plan opens toward +x/+z.
// The builders place the parts, real.js turns them into a lit room, this file runs the camera, the moods and the opening sequence.
import * as THREE from '/vendor/three.module.min.js';
import { OrbitControls } from '/vendor/addons/controls/OrbitControls.js';
import { resolveDesign, STYLES } from './designs.js';
import { createPalette } from './3d/palette.js';
import { createReal } from './3d/real.js';
import { createScreen } from './3d/screen.js';
import { loadModels } from './3d/models.js';
import { buildRun, H } from './3d/builders.js';
import { layoutSpec, wardrobeSpec, tvSpec } from './3d/layout.js';
import { buildWardrobeRun, buildWardrobeIsland, buildWardrobeCentre, buildMirror } from './3d/wardrobe.js';
import { buildTvRun, buildLivingRoom } from './3d/tvunit.js';
import { buildRoom, roomLight } from './3d/room.js';
import { pendant, linearPendant, floorPlant } from './3d/decor.js';
import { buildGrand, grandLight } from './3d/villa.js';
import { createWalker, KEYS } from './3d/walker.js';
import { bindHand, floorGrid, tapTarget, goTo } from './3d/hand.js';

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
  spec.views.close ||= { t, c: T.clone().lerp(C, 0.55).toArray() };
  spec.views.top ||= { t, c: [t[0] + 1.4, 5.2, t[2] + 2.6] };
  return spec;
}

// ---------- viewer ----------
/** The furniture and plants a design uses. */
export function modelsFor(design) {
  if (design.type === 'tv') return ['sofa', 'pachira'];
  if (design.type === 'wardrobe') return ['pachira'];
  if (design.layout === 'grand') return ['plant'];
  const st = STYLES[design.style]; return ['espresso', 'fruit', 'stems', 'plant', 'pachira', st.stool === 'wood' ? 'stool-wood' : st.stool === 'classic' ? 'stool-classic' : 'stool', ...(st.pendant === 'rattan' ? ['rattan'] : [])];
}
/** Fetches what the first design needs while the page is still settling. */
export const preloadLighting = (design = { type: 'kitchen' }) => loadModels(modelsFor(resolveDesign(design)));

/** Places every part of a design. Returns the group and what the light calculation has to know about the room. */
export function assemble(design, P) {
  const isWardrobe = design.type === 'wardrobe', isTv = design.type === 'tv', plan = withViews(isWardrobe ? wardrobeSpec(design) : isTv ? tvSpec(design) : layoutSpec(design)), g = new THREE.Group();
  if (plan.grand) { const { shell, parts } = buildGrand(P, plan.grand); g.add(shell); for (const p of parts) { p.userData.run = true; g.add(p); } return { g, plan, room: { ...grandLight(plan.grand), metered: true, exposure: 0.8 } }; }
  g.add(buildRoom(P, { windowX: plan.windowX, artZ: 'artZ' in plan ? plan.artZ : 4.1, lamp: !!(plan.pendants || plan.centre) }));
  for (const run of plan.runs) {
    const { group } = isWardrobe ? buildWardrobeRun(run, P, design) : isTv ? buildTvRun(run, P, design, plan.tv) : buildRun(run, P);
    group.position.set(...run.pos); group.rotation.y = run.rotY; group.userData.run = true; g.add(group);
  }
  if (isWardrobe && plan.island) { const isl = buildWardrobeIsland(P, plan.island); isl.userData.run = true; g.add(isl); }
  if (isWardrobe && plan.centre) g.add(buildWardrobeCentre(P, plan.centre));
  if (isTv && plan.sofa) { const r = buildLivingRoom(P, plan.sofa); r.userData.noAssembly = true; g.add(r); } // the sofa is right by the camera: dropping it in would sweep big blocks across the view
  if (isWardrobe && plan.mirror) { const mir = buildMirror(P, plan.mirror.z); mir.userData.run = true; g.add(mir); }
  if (plan.pendants) { // over the island or peninsula
    const { line, a, len } = plan.pendants, type = P.st.pendant, at = (f) => (line === 'x' ? [a[0] + len * f, a[1]] : [a[0], a[1] + len * f]);
    if (type === 'linear') { const [px, pz] = at(0.5); linearPendant(g, P, px, pz, len * 0.7, H.ceil, line === 'x' ? 0 : Math.PI / 2); }
    else for (let i = 0; i < 3; i++) { const [px, pz] = at((i + 0.5) / 3); pendant(g, P, type, px, pz, H.ceil); }
  }
  if (plan.plant) floorPlant(g, P, plan.plant[0], plan.plant[1]);
  return { g, plan, room: { ...roomLight({ windowX: plan.windowX }), metered: true } };
}

// Behind the room (seen only when the camera steps outside it), and the soft glow around lamps.
const MOODS = { day: { bg: '#e9e4dc', glow: [0.03, 3] }, evening: { bg: '#1b1917', glow: [0.045, 2.4] } };
const STATES = { day: { eve: 0, lamps: 1 }, evening: { eve: 1, lamps: 1 }, dark: { eve: 1, lamps: 0 } };
const mix = (a, b, t) => a + (b - a) * t;
const ease = { inOut: (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2), out: (k) => 1 - Math.pow(1 - k, 3),
  back: (k) => { const c = 1.5; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); } };
const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Lets the page draw itself (the button just pressed, for one) before the next piece of work. */
const breath = () => new Promise((r) => { const go = () => setTimeout(r, 0); if (document.hidden) go(); else { requestAnimationFrame(go); setTimeout(r, 80); } });

export function createKitchenViewer(canvas, { sway = false, interactive = true, quality = defaultQuality(), mood: startMood = 'day', intro = false, onFrame, onIntroEnd } = {}) {
  const high = quality === 'high';
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false; // the scene is static: shadows are re-rendered only when it changes

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(MOODS.day.bg);

  const camera = new THREE.PerspectiveCamera(45, 1, 0.12, 60); // near 0.12: enough depth precision for 16-bit depth buffers at the far views
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true; controls.dampingFactor = 0.08;
  controls.minDistance = 1.2; controls.maxDistance = 8.5;
  controls.minPolarAngle = 0.25; controls.maxPolarAngle = 1.5;
  controls.minAzimuthAngle = 0.05; controls.maxAzimuthAngle = 1.52;
  controls.enablePan = false; controls.enabled = interactive; controls.rotateSpeed = 0.7;
  // a closed room is seen from inside: there the visitor looks around and walks instead of turning the room like a model
  const walk = createWalker(); let floor = null, own = false; // the room's plain meshes, for taps; own: the camera follows the visitor
  const roaming = () => interactive && !!spec?.inside;

  let light = { ...(STATES[startMood] || STATES.day) }, lightTween = null, lightQueue = [];
  const cDay = new THREE.Color(MOODS.day.bg), cEve = new THREE.Color(MOODS.evening.bg);

  let palette = null, spec = null, current = null, dirty = true, assemblyEnd = 0;
  const invalidate = () => { dirty = true; };
  const real = createReal({ renderer, scene, high, onChange: () => screen.refresh() }), screen = createScreen({ renderer, scene, camera, high, prepare: (cam, lite) => real.prepare(cam, !lite) });
  controls.addEventListener('change', invalidate);

  let buildDone = Promise.resolve();
  /** When each part drops into place: cabinets first, then wall units, small things last, sweeping across the room. */
  function dropPlan(g) {
    g.updateMatrixWorld(true); const list = [], v = new THREE.Vector3(), out = new Map(); let lo = Infinity, hi = -Infinity;
    g.children.forEach((child, idx) => {
      if (idx === 0 || child.userData.noAssembly) return; const inRun = !!child.userData.run; // the room itself stays
      child.traverse((o) => {
        if (!o.isMesh) return; o.getWorldPosition(v); if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
        const cat = !inRun ? 2 : v.y < 0.95 ? 0 : o.geometry.boundingSphere.radius < 0.16 ? 2 : 1, sweep = v.x + v.z; lo = Math.min(lo, sweep); hi = Math.max(hi, sweep); list.push([o, cat, sweep, cat === 2 && !inRun ? 0.9 : 0.45]);
      });
    });
    for (const [o, cat, sweep, h] of list) out.set(o, [cat * 0.65 + ((sweep - lo) / (hi - lo || 1)) * 0.9, h]);
    assemblyEnd = Math.max(0, ...[...out.values()].map(([d]) => d)) + 0.65; return (m) => out.get(m) || null;
  }
  async function build(design, reframe, quiet) {
    const token = ++buildToken; await Promise.all([loadModels(modelsFor(design)), breath()]); if (token !== buildToken) return;
    const P = createPalette(design), { g, plan, room } = assemble(design, P), dropOf = dropPlan(g); await breath(); if (token !== buildToken) return P.dispose();
    if (!(await real.mount(g, { room, dropOf, target: screen.target, camera })) || token !== buildToken) return;
    await screen.warm(); if (token !== buildToken) return; palette?.dispose(); palette = P; spec = plan; applyMood(); if (reframe) own = false; controls.enabled = interactive && !plan.inside;
    if (plan.inside) { floor = g; walk.grid = floorGrid(g, { W: plan.inside[0], D: plan.inside[1] }).grid; } else floor = walk.grid = null;
    if (reframe) setView('overview', false);
    const key = design.type === 'wardrobe' ? 'w-' + design.wlayout : design.type === 'tv' ? 'tv-' + design.display + '-' + design.niche : design.layout, relayout = !quiet && reframe && !introPending && previousLayout && previousLayout !== key; previousLayout = key;
    if (introPending) { introPending = false; startIntro(); } else if (relayout && !reducedMotion()) startAssembly(1.8);
    invalidate(); markReady();
  }
  let previousLayout = null;
  let buildToken = 0, markReady;
  const ready = new Promise((r) => (markReady = r));

  function applyMood() {
    const D = MOODS.day.glow, E = MOODS.evening.glow, e = light.eve;
    scene.background.lerpColors(cDay, cEve, e); [screen.glow.strength, screen.glow.threshold] = D.map((d, i) => mix(d, E[i], e));
    real.setLight(light); invalidate();
  }
  function fadeLight(to, dur = 1100) { lightTween = { from: { ...light }, to: { ...to }, start: performance.now(), dur }; }

  // ---------- assembly animation: cabinets drop into place, decor last ----------
  let assembly = null, introRunning = false, introPending = intro && !reducedMotion(), rebaseAt = 0;
  function startAssembly(speed = 1) {
    assembly = { speed, start: performance.now() }; real.clock = 0;
    rebaseAt = performance.now(); // the first frame may stall on shader compiles: start the clocks once it is drawn
  }
  function stepAssembly(now) { const t = ((now - assembly.start) / 1000) * assembly.speed; if (t >= assemblyEnd) finishAssembly(); else real.clock = Math.max(0, t); }
  function finishAssembly() { if (!assembly) return; assembly = null; real.clock = 99; invalidate(); }
  // Opening sequence: dark room, camera glides in while the kitchen assembles, lamps switch on, then morning light.
  function startIntro() {
    introRunning = true;
    light = { ...STATES.dark }; applyMood();
    startAssembly(1);
    const v = viewOf('overview'), T = new THREE.Vector3(...v.t), off = new THREE.Vector3(...v.c).sub(T);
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
    if (tween) { controls.target.copy(tween.toT); camera.position.copy(tween.toC); tween = null; settle(); swayFrom = performance.now(); }
    light = { ...STATES.day }; applyMood(); onIntroEnd?.();
  }

  // ---------- camera ----------
  let tween = null, swaying = sway, viewName = 'overview';
  /** The place a view is seen from: a tall phone screen has its own for wide rooms. */
  const viewOf = (name) => (name === 'overview' && camera.aspect < 0.9 && spec?.views.narrow) || spec?.views[name];
  /** After the camera or its target was set: let the orbit controls take over from there (in a closed room there is nothing to orbit). */
  const settle = () => { own = false; if (spec?.inside) camera.lookAt(controls.target); else controls.update(); };
  /** The visitor takes over from wherever the camera is. */
  function adopt() {
    if (own) return; own = true; const p = camera.position, d = controls.target.clone().sub(p).normalize();
    walk.place({ x: p.x, y: p.y, z: p.z, yaw: Math.atan2(-d.x, -d.z), pitch: Math.asin(Math.max(-1, Math.min(1, d.y))) });
  }
  function followVisitor(dt, now) {
    if (!walk.step(dt, now)) return; camera.position.set(walk.x, walk.y, walk.z); camera.rotation.set(walk.pitch, walk.yaw, 0, 'YXZ');
    controls.target.set(0, 0, -2.5).applyQuaternion(camera.quaternion).add(camera.position); dirty = true;
  }
  const takeOver = () => { if (!roaming()) return false; endIntro(); finishAssembly(); swaying = false; tween = null; adopt(); return true; };
  bindHand(canvas, { active: roaming, onStart: takeOver, onLook(dx, dy) { const k = camera.fov / 62 * 0.0044; walk.look(dx * k, dy * k * 0.8); }, onWalk: (f, r) => walk.push(f, r), onTap: (x, y) => goTo(walk, tapTarget(canvas, camera, floor, walk.grid, x, y)) });
  if (interactive) for (const type of ['keydown', 'keyup']) window.addEventListener(type, (e) => { // arrows and W A S D, as in the whole home
    const k = KEYS[e.key.toLowerCase()]; if (!k || !visible || /input|textarea|select/i.test(e.target?.tagName || '')) return;
    if (type === 'keyup') { walk.keys.delete(k); return; } if (!takeOver()) return; e.preventDefault(); walk.keys.add(k);
  });
  let swayFrom = performance.now(); // the sway starts from wherever the camera is, so it never jumps
  controls.addEventListener('start', () => { endIntro(); swaying = false; tween = null; });
  function setView(name, animate = true) {
    const v = viewOf(name); if (!v) return;
    viewName = name;
    const toT = new THREE.Vector3(...v.t), toC = new THREE.Vector3(...v.c);
    own = false; if (!animate) { controls.target.copy(toT); camera.position.copy(toC); settle(); swayFrom = performance.now(); invalidate(); return; }
    tween = { fromT: controls.target.clone(), fromC: camera.position.clone(), toT, toC, start: performance.now(), dur: 900 };
    swaying = false;
  }

  function resize() {
    const w = canvas.clientWidth || 800, h = canvas.clientHeight || 500;
    screen.resize(w, h);
    camera.aspect = w / h;
    camera.fov = w / h < 0.8 ? 62 : w / h < 1.2 ? 52 : 45;
    camera.updateProjectionMatrix(); invalidate();
  }
  const ro = new ResizeObserver(resize); ro.observe(canvas);
  let visible = false, running = true, frameReq = 0; // nothing is drawn until the canvas is on screen
  // GPU reset (driver crash, too many tabs): stop drawing, then rebuild what the GPU lost once it is back
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); running = false; }, false);
  canvas.addEventListener('webglcontextrestored', () => { running = true; real.capture(2); renderer.shadowMap.needsUpdate = true; invalidate(); }, false);
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) invalidate(); }); io.observe(canvas);

  let lastSway = 0, before = 0;
  function loop(now) {
    frameReq = requestAnimationFrame(loop); const dt = Math.min(0.1, (now - before) / 1000); before = now;
    if (running && !real.photographed && screen.waiting(now) < 2) { real.work(dirty ? 1 : 2); screen.mark(); } if (!visible || !running || !spec) return;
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
      camera.lookAt(controls.target); dirty = true; if (k === 1) { tween = null; settle(); swayFrom = now; }
    } else if (swaying && spec) {
      if (now - lastSway < 32) return; // the slow hero sway looks the same at 30 fps, for half the GPU work
      lastSway = now;
      const t = (now - swayFrom) / 1000, v = viewOf('overview');
      const T = new THREE.Vector3(...v.t), off = new THREE.Vector3(...v.c).sub(T);
      const r = Math.hypot(off.x, off.z), a0 = Math.atan2(off.x, off.z) + Math.sin(t * 0.22) * 0.28;
      camera.position.set(T.x + Math.sin(a0) * r, T.y + off.y, T.z + Math.cos(a0) * r); camera.lookAt(T); controls.target.copy(T);
      dirty = true;
    } else if (roaming()) { if (own) followVisitor(dt, now); } else controls.update();
    if (!dirty) { screen.rest(now); return; }
    if (!screen.frame(now, !swaying)) return; dirty = false; onFrame?.();
    if (rebaseAt) { // shift every animation clock by the time the first frame took
      const d = performance.now() - rebaseAt; rebaseAt = 0;
      if (assembly) assembly.start += d;
      if (tween) tween.start += d;
      for (const q of lightQueue) q.at += d;
    }
  }

  const api = {
    /** quiet: no assembly animation (used while rendering a project summary behind an overlay). */
    setDesign(d, { quiet = false } = {}) {
      endIntro(); finishAssembly();
      const next = resolveDesign(d);
      const reframe = !current || ['type', 'layout', 'wa', 'wb', 'wlayout', 'ww', 'wd', 'tw', 'display', 'niche'].some((k) => current[k] !== next[k]);
      current = next; buildDone = build(current, reframe, quiet).catch((e) => { console.error(e); markReady(); });
      return current;
    },
    /** Resolves once the latest design is on show and its light has been worked out (or after 12 s). */
    async settled() { await buildDone; const t = performance.now(); while (!real.settled && performance.now() - t < 12000) await new Promise((r) => setTimeout(r, 60)); },
    /** Snapshot from the design's overview camera; the visitor's own camera is put back afterwards. */
    capture(w = 1200, h = 800) {
      endIntro(); finishAssembly(); tween = null;
      const pos = camera.position.clone(), target = controls.target.clone(), name = viewName;
      setView('overview', false);
      const shot = api.snapshot(w, h);
      camera.position.copy(pos); controls.target.copy(target); settle(); viewName = name; invalidate();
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
    /** Puts the camera at c, looking at t (for pictures). */
    look(t, c, fov = 0) { endIntro(); finishAssembly(); tween = null; swaying = own = false; controls.target.set(...t); camera.position.set(...c); if (fov) { camera.fov = fov; camera.updateProjectionMatrix(); } camera.lookAt(controls.target); invalidate(); },
    snapshot(w = 640, h = 400) {
      endIntro(); finishAssembly();
      screen.finish(10);
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const g = c.getContext('2d');
      const sw = canvas.width, sh = canvas.height, ratio = Math.max(w / sw, h / sh);
      g.drawImage(canvas, (w - sw * ratio) / 2, (h - sh * ratio) / 2, sw * ratio, sh * ratio);
      return c.toDataURL('image/jpeg', 0.8);
    },
    pause() { running = false; }, resume() { running = true; invalidate(); },
    resize,
    /** For tests: how far the light has got, and how big the scene is. */
    get stats() { return { pass: real.pass, bright: +real.brightness.toFixed(4), exposure: +renderer.toneMappingExposure.toFixed(2), ...real.counts, ratio: screen.ratio, sharp: +screen.sharp.toFixed(2), done: screen.done, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles }; },
    get quality() { return high ? 'high' : 'standard'; },
    dispose() {
      cancelAnimationFrame(frameReq); ro.disconnect(); io.disconnect(); controls.dispose();
      palette?.dispose(); screen.dispose(); real.dispose(); renderer.dispose(); renderer.forceContextLoss();
    },
  };
  resize();
  frameReq = requestAnimationFrame(loop);
  return api;
}
