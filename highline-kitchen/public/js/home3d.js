// Whole-home 3D viewer: the customer's kitchen, living room and walk-in closet as one apartment.
// Two ways to look:
//   'doll': orbit the cut-away model from above (outer walls facing the camera drop to a low stub),
//   'walk': first person inside: drag to look, click/tap the floor to walk there (A* through doors), arrows / WASD,
//           and on phones, optionally, turn the phone to look around.
import * as THREE from '/vendor/three.module.min.js';
import { OrbitControls } from '/vendor/addons/controls/OrbitControls.js';
import { RoomEnvironment } from '/vendor/addons/environments/RoomEnvironment.js';
import { EffectComposer } from '/vendor/addons/postprocessing/EffectComposer.js';
import { RenderPass } from '/vendor/addons/postprocessing/RenderPass.js';
import { OutputPass } from '/vendor/addons/postprocessing/OutputPass.js';
import { UnrealBloomPass } from '/vendor/addons/postprocessing/UnrealBloomPass.js';
import { defaultQuality } from './kitchen3d.js';
import { setTextureScale } from './3d/textures.js';
import { createPalette, onTextureLoad, texturesSettled } from './3d/kit.js';
import { homePlan, HOME } from './3d/homeplan.js';
import { buildApartment } from './3d/apartment.js';
import { makeGrid, blockRect, inflate, nearestFree, findPath, moveWithCollision, isFree } from './3d/nav.js';

const MOODS = {
  day: { exposure: 0.95, env: 0.38, hemi: 0.24, key: 1.7, fill: 0, pendant: 0, bloom: [0.1, 0.35, 1.6], bgTop: '#f1ede7', bgBottom: '#d9d2c7', sky: '#fffaf2', ground: '#a8957d' },
  evening: { exposure: 1.05, env: 0.12, hemi: 0.1, key: 0, fill: 3.6, pendant: 3.2, bloom: [0.42, 0.45, 0.95], bgTop: '#26282d', bgBottom: '#121214', sky: '#6d7fa8', ground: '#3a2c20' },
};
const mix = (a, b, t) => a + (b - a) * t;
const ease = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
const easeOut = (k) => 1 - Math.pow(1 - k, 3);
const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const BODY = 0.27; // walking keeps this far from walls and furniture
const DOLL_FOV = 38;

export function createHomeViewer(canvas, { quality = defaultQuality(), mood: startMood = 'day', intro = true, onLabels, onWalk, onMode, onReady } = {}) {
  const high = quality === 'high';
  setTextureScale(high ? 1 : 0.5);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  let pixelRatio = Math.min(window.devicePixelRatio || 1, high ? 1.25 : 1.75);
  renderer.setPixelRatio(pixelRatio);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;

  const scene = new THREE.Scene();
  // a soft vertical gradient behind the model, redrawn with the mood
  const bgCanvas = Object.assign(document.createElement('canvas'), { width: 2, height: 256 });
  const bgTex = new THREE.CanvasTexture(bgCanvas); bgTex.colorSpace = THREE.SRGBColorSpace;
  scene.background = bgTex;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;

  const camera = new THREE.PerspectiveCamera(DOLL_FOV, 1, 0.5, 120);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true; controls.dampingFactor = 0.08; controls.rotateSpeed = 0.6;
  controls.minPolarAngle = 0.12; controls.maxPolarAngle = 1.32;
  controls.minAzimuthAngle = -1.45; controls.maxAzimuthAngle = 1.45; // always from the front half: the back wall never hides a room
  controls.screenSpacePanning = false;

  // ---- lights (a fixed set: counts never change, so shaders never recompile) ----
  const hemi = new THREE.HemisphereLight('#fffaf2', '#a8957d', 0.24); scene.add(hemi);
  const key = new THREE.DirectionalLight('#fff1dc', 1.7); key.castShadow = true;
  key.shadow.mapSize.set(high ? 2048 : 1024, high ? 2048 : 1024); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.03;
  Object.assign(key.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 1, far: 45 });
  scene.add(key, key.target);
  const fills = Array.from({ length: 3 }, () => { const l = new THREE.PointLight('#ffcf9a', 0, 0, 2); scene.add(l); return l; });
  const pendants = Array.from({ length: 3 }, (_, i) => {
    const l = new THREE.SpotLight('#ffd09a', 0, 0, 0.78, 0.85, 2);
    l.castShadow = high && i === 1; l.shadow.mapSize.set(512, 512); l.shadow.bias = -0.0004; l.shadow.normalBias = 0.02; l.shadow.camera.near = 0.05; l.shadow.camera.far = 4;
    scene.add(l, l.target); return l;
  });

  let composer = null, bloom = null;
  if (high && renderer.capabilities.isWebGL2) {
    const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
    composer = new EffectComposer(renderer, rt);
    composer.addPass(new RenderPass(scene, camera));
    bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.1, 0.35, 1.6); composer.addPass(bloom);
    composer.addPass(new OutputPass());
  }
  const dropComposer = () => { if (composer) { composer.dispose(); composer = null; bloom = null; pixelRatio = 1; renderer.setPixelRatio(1); resize(); } };

  // ---- state ----
  let plan = null, apt = null, palettes = null, grid = null, rawGrid = null, dirty = true, compiling = false;
  const retired = [];
  const invalidate = () => { dirty = true; };
  const stopTexWatch = onTextureLoad(() => { renderer.shadowMap.needsUpdate = true; invalidate(); });
  controls.addEventListener('change', () => { clampTarget(); invalidate(); });
  let light = { eve: startMood === 'evening' ? 1 : 0 }, lightTween = null;
  let mode = 'doll', trans = null, swaying = true, swayFrom = performance.now(), dollHome = null, introAnim = null;
  const walk = { x: 0, z: 0, yaw: 0, pitch: 0, path: null, leg: 0, speed: 0, turnTo: null, turnRate: 3, keys: new Set(), gyro: null };
  let tourToken = 0, onTourEnd = null;
  let readyResolve; const ready = new Promise((r) => (readyResolve = r));

  function applyMood() {
    const D = MOODS.day, E = MOODS.evening, e = light.eve;
    renderer.toneMappingExposure = mix(D.exposure, E.exposure, e);
    scene.environmentIntensity = mix(D.env, E.env, e);
    hemi.intensity = mix(D.hemi, E.hemi, e);
    hemi.color.lerpColors(new THREE.Color(D.sky), new THREE.Color(E.sky), e); hemi.groundColor.lerpColors(new THREE.Color(D.ground), new THREE.Color(E.ground), e);
    key.intensity = mix(D.key, E.key, e);
    // fill lamps light the rooms from inside; from above their reflections on polished marble read as glare spots,
    // so the view from above gets soft ambient light instead
    const fillScale = mode === 'walk' ? 1 : 0;
    for (const l of fills) l.intensity = l.userData.on ? mix(D.fill, E.fill, e) * fillScale : 0;
    hemi.intensity += (1 - fillScale) * 0.12 * e;
    for (const l of pendants) l.intensity = l.userData.on ? mix(D.pendant, E.pendant, e) : 0;
    if (bloom) { bloom.strength = mix(D.bloom[0], E.bloom[0], e); bloom.radius = mix(D.bloom[1], E.bloom[1], e); bloom.threshold = mix(D.bloom[2], E.bloom[2], e); }
    const g = bgCanvas.getContext('2d'), grad = g.createLinearGradient(0, 0, 0, 256);
    const c = (a, b) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), e).getHexString();
    grad.addColorStop(0, c(D.bgTop, E.bgTop)); grad.addColorStop(1, c(D.bgBottom, E.bgBottom));
    g.fillStyle = grad; g.fillRect(0, 0, 2, 256); bgTex.needsUpdate = true;
    if (palettes) for (const p of Object.values(palettes)) p.applyLight({ eve: e, lamps: 1 }, { real: false });
    if (apt) apt.ceiling.emissiveIntensity = mix(0.32, 0.05, e);
    invalidate();
  }

  // ---- build ----
  function build(designs) {
    if (apt) { scene.remove(apt.group); retired.push({ apt, palettes }); }
    plan = homePlan(designs);
    palettes = { kitchen: createPalette(designs.kitchen, { fake: true }), living: createPalette(designs.tv, { fake: true }), closet: createPalette(designs.wardrobe, { fake: true }) };
    apt = buildApartment(plan, palettes);
    scene.add(apt.group); apt.group.updateMatrixWorld(true);
    const { W, D } = plan.size;
    key.target.position.set(W / 2, 0, D / 2); key.position.set(W / 2 + 6, 13, D / 2 + 9); key.target.updateMatrixWorld();
    // evening fill lamps, high and back: softer reflections on glossy floors
    fills.forEach((l, i) => { const z = plan.zones[i]; l.position.set((z.x0 + z.x1) / 2, 2.6, D / 2 - 0.4); l.userData.on = true; });
    pendants.forEach((l, i) => {
      const lamp = apt.lamps[i]; l.userData.on = !!lamp;
      if (lamp) { l.position.set(...lamp.pos); l.target.position.set(lamp.pos[0], 0, lamp.pos[2]); l.target.updateMatrixWorld(); }
    });
    buildNav();
    applyMood(); setVisibility(mode); renderer.shadowMap.needsUpdate = true;
    compiling = true;
    const settle = new Promise((r) => setTimeout(r, 6000));
    Promise.race([renderer.compileAsync(scene, camera), settle]).catch(() => {}).then(() => {
      compiling = false; invalidate();
      if (!dollHome) { dollHome = fitDoll(); setDollCamera(dollHome); if (intro && !reducedMotion()) startIntro(); }
      readyResolve(); onReady?.();
      // dispose the previous model only after the new one has been drawn
      requestAnimationFrame(() => { while (retired.length) { const r = retired.pop(); r.apt.dispose(); Object.values(r.palettes).forEach((p) => p.dispose()); } });
    });
  }

  // occupancy grid from what is actually there: every mesh that stands between the floor and head height blocks
  function buildNav() {
    const { W, D } = plan.size, g = makeGrid({ x0: -0.4, z0: -0.4, x1: W + 0.4, z1: D + 0.4, cell: 0.08 }), b = new THREE.Box3();
    apt.group.traverse((o) => {
      if (!o.isMesh || !o.geometry) return;
      let vis = true; for (let p = o; p; p = p.parent) if (p.visible === false && !p.name.startsWith('wall-')) vis = false;
      if (!vis) return;
      b.setFromObject(o);
      if (b.max.y < 0.05 || b.min.y > 1.7) return; // flat on the floor (rugs, pools) or overhead (pendants, wall units)
      if (b.max.x - b.min.x > W || b.max.z - b.min.z > D) return; // the model base
      blockRect(g, b.min.x, b.min.z, b.max.x, b.max.z);
    });
    // stubs of the cut-away view are hidden while walking: they never block (their full walls do)
    rawGrid = g; grid = inflate(g, BODY);
  }

  // ---- visibility per mode ----
  let cutKey = '';
  function setVisibility(m) {
    for (const o of apt.dollHidden) o.visible = m === 'walk';
    const was = mode; mode = m; applyMood(); mode = was;
    if (m === 'walk') { for (const w of apt.outer) { w.full.visible = true; w.stub.visible = false; } cutKey = ''; renderer.shadowMap.needsUpdate = true; }
    else updateCutaway(true);
  }
  function updateCutaway(force = false) {
    if (!apt) return;
    const c = camera.position, k = apt.outer.map((w) => { const d = w.axis === 'x' ? (c.z - w.at) * w.normal[1] : (c.x - w.at) * w.normal[0]; return d > 0 ? 1 : 0; }).join('');
    if (k === cutKey && !force) return;
    cutKey = k;
    apt.outer.forEach((w, i) => { const out = k[i] === '1'; w.stub.visible = out; w.full.visible = !out; });
    renderer.shadowMap.needsUpdate = true;
  }

  // ---- doll camera ----
  const target = new THREE.Vector3();
  function boxCorners() {
    const { W, D } = plan.size, xs = [-0.5, W + 0.5], ys = [-0.3, HOME.CEIL], zs = [-0.5, D + 0.5], out = [];
    for (const x of xs) for (const y of ys) for (const z of zs) out.push(new THREE.Vector3(x, y, z));
    return out;
  }
  /** The doll view for this screen: from the front on wide screens, from the side on tall ones (the long model runs into depth). */
  function fitDoll() {
    const aspect = camera.aspect, tall = aspect < 0.9;
    const az = tall ? 1.05 : 0.38, polar = tall ? 0.78 : 0.92;
    const t = new THREE.Vector3(plan.size.W / 2, 0.3, plan.size.D / 2);
    const dir = new THREE.Vector3(Math.sin(polar) * Math.sin(az), Math.cos(polar), Math.sin(polar) * Math.cos(az));
    const cam = new THREE.PerspectiveCamera(DOLL_FOV, aspect, 0.5, 200), corners = boxCorners(), v = new THREE.Vector3();
    const fits = (d) => {
      cam.position.copy(t).addScaledVector(dir, d); cam.lookAt(t); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
      return corners.every((p) => { v.copy(p).project(cam); return Math.abs(v.x) <= 0.9 && Math.abs(v.y) <= (tall ? 0.78 : 0.84) && v.z < 1; });
    };
    let lo = 3, hi = 120;
    for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (fits(m)) hi = m; else lo = m; }
    return { t, pos: t.clone().addScaledVector(dir, hi), dist: hi };
  }
  function setDollCamera(v) {
    camera.fov = DOLL_FOV; camera.near = 0.5; camera.updateProjectionMatrix();
    controls.target.copy(v.t); camera.position.copy(v.pos); controls.minDistance = v.dist * 0.3; controls.maxDistance = v.dist * 1.6; controls.update();
    swayFrom = performance.now(); invalidate();
  }
  function clampTarget() {
    if (!plan || mode !== 'doll' || trans) return;
    const t = controls.target, { W, D } = plan.size;
    t.x = Math.min(W, Math.max(0, t.x)); t.z = Math.min(D, Math.max(0, t.z)); t.y = Math.min(1.5, Math.max(0, t.y));
  }
  controls.addEventListener('start', () => { swaying = false; introAnim = null; });

  function startIntro() {
    const v = dollHome, from = v.t.clone().add(new THREE.Vector3(0, v.dist * 1.15, v.dist * 0.18));
    introAnim = { start: performance.now(), dur: 2800, from, to: v.pos.clone() };
    camera.position.copy(from); camera.lookAt(v.t);
    for (const o of apt.group.children) if (o.name?.startsWith('wall-') || o.name?.startsWith('stub-')) o.scale.y = 0.02;
  }

  // ---- labels (doll view) ----
  const lv = new THREE.Vector3();
  function emitLabels() {
    if (!onLabels || !plan) return;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    onLabels(mode !== 'doll' || trans ? [] : plan.zones.map((z) => {
      lv.set(...z.label).project(camera);
      return { id: z.id, nameAr: z.nameAr, x: (lv.x * 0.5 + 0.5) * w, y: (-lv.y * 0.5 + 0.5) * h, visible: lv.z < 1 && Math.abs(lv.x) < 1.1 && Math.abs(lv.y) < 1.1 };
    }));
  }

  // ---- walk ----
  const look = () => { camera.rotation.set(walk.pitch, walk.yaw, 0, 'YXZ'); };
  const walkFov = () => (camera.aspect < 0.8 ? 76 : 66);
  // tall screens look a little further down: the floor you tap to walk sits above the control bar
  const walkPitch = (p) => (p ?? -0.08) - (camera.aspect < 0.8 ? 0.17 : 0);
  function placeAt(st) {
    const p = nearestFree(grid, st.pos[0], st.pos[1], 2.5) || st.pos;
    walk.x = p[0]; walk.z = p[1]; walk.yaw = st.yaw; walk.pitch = walkPitch(st.pitch); walk.path = null; walk.turnTo = null;
    camera.position.set(walk.x, HOME.EYE, walk.z); look(); emitWalk(); invalidate();
  }
  function emitWalk() { onWalk?.({ x: walk.x, z: walk.z, yaw: walk.yaw, zone: zoneAt(walk.x) }); }
  const zoneAt = (x) => plan.zones.find((z) => x >= z.x0 - 0.06 && x <= z.x1 + 0.06)?.id || null;

  function enter(zoneId = null) {
    if (!plan || trans || mode === 'walk') return;
    const st = zoneId ? plan.zones.find((z) => z.id === zoneId)?.stand : plan.spawn;
    const p = nearestFree(grid, st.pos[0], st.pos[1], 2.5) || st.pos;
    const eye = new THREE.Vector3(p[0], HOME.EYE, p[1]);
    const above = new THREE.Vector3(p[0], 5.2, Math.min(p[1] + 1.4, plan.size.D - 0.3));
    const pitch = walkPitch(st.pitch), qEnd = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, st.yaw, 0, 'YXZ'));
    const m = new THREE.Matrix4().lookAt(above, new THREE.Vector3(p[0] - Math.sin(st.yaw) * 2, 0.6, p[1] - Math.cos(st.yaw) * 2), camera.up);
    const qMid = new THREE.Quaternion().setFromRotationMatrix(m);
    swaying = false; introAnim = null; controls.enabled = false;
    const fast = reducedMotion();
    trans = { steps: [
      { dur: fast ? 1 : 1150, fromP: camera.position.clone(), toP: above, fromQ: camera.quaternion.clone(), toQ: qMid, fromF: camera.fov, toF: DOLL_FOV },
      { dur: fast ? 1 : 1350, fromP: above, toP: eye, fromQ: qMid, toQ: qEnd, fromF: DOLL_FOV, toF: walkFov(), onStart: () => { setVisibility('walk'); camera.near = 0.1; } },
    ], i: 0, start: performance.now(), done: () => { mode = 'walk'; walk.x = p[0]; walk.z = p[1]; walk.yaw = st.yaw; walk.pitch = pitch; look(); emitWalk(); onMode?.('walk'); } };
    trans.steps[0].onStart?.();
    onMode?.('entering');
  }
  function exit() {
    if (tourToken % 2) { tourToken++; walk.turnRate = 3; onTourEnd?.(); }
    if (!plan || trans || mode !== 'walk') return;
    walk.path = null; walk.keys.clear(); setGyro(false);
    const up = new THREE.Vector3(walk.x, 5.2, walk.z), v = fitDoll();
    const qUp = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(up, new THREE.Vector3(walk.x - Math.sin(walk.yaw) * 2, 0.4, walk.z - Math.cos(walk.yaw) * 2), camera.up));
    const qEnd = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(v.pos, v.t, camera.up));
    const fast = reducedMotion();
    trans = { steps: [
      { dur: fast ? 1 : 900, fromP: camera.position.clone(), toP: up, fromQ: camera.quaternion.clone(), toQ: qUp, fromF: camera.fov, toF: DOLL_FOV },
      { dur: fast ? 1 : 1300, fromP: up, toP: v.pos, fromQ: qUp, toQ: qEnd, fromF: DOLL_FOV, toF: DOLL_FOV, onStart: () => { mode = 'doll'; camera.near = 0.5; camera.updateProjectionMatrix(); setVisibility('doll'); } },
    ], i: 0, start: performance.now(), done: () => { mode = 'doll'; dollHome = v; setDollCamera(v); controls.enabled = true; swaying = false; onMode?.('doll'); } };
    onMode?.('leaving');
  }
  function stepTrans(now) {
    const s = trans.steps[trans.i], k = Math.min(1, (now - trans.start) / s.dur), e = ease(k);
    camera.position.lerpVectors(s.fromP, s.toP, e);
    camera.quaternion.slerpQuaternions(s.fromQ, s.toQ, e);
    camera.fov = mix(s.fromF, s.toF, e); camera.updateProjectionMatrix();
    if (mode === 'doll') updateCutaway();
    if (k === 1) {
      trans.i++; trans.start = now;
      if (trans.i < trans.steps.length) trans.steps[trans.i].onStart?.();
      else { const d = trans.done; trans = null; d(); }
    }
  }

  /** Walk to a floor point along the shortest free path. */
  function walkTo(x, z) {
    if (mode !== 'walk' || !grid) return false;
    const path = findPath(grid, [walk.x, walk.z], [x, z]);
    if (!path || path.length < 2) return false;
    walk.path = path; walk.leg = 1; walk.speed = 0; walk.turnTo = null;
    walk.turning = path.length > 2; // going around something: face the way you walk
    invalidate(); return true;
  }
  function stepWalk(dt) {
    let moved = false;
    if (walk.path) {
      const to = walk.path[walk.leg], dx = to[0] - walk.x, dz = to[1] - walk.z, dist = Math.hypot(dx, dz);
      let remaining = dist;
      for (let i = walk.leg + 1; i < walk.path.length; i++) remaining += Math.hypot(walk.path[i][0] - walk.path[i - 1][0], walk.path[i][1] - walk.path[i - 1][1]);
      const vmax = 1.5, target = Math.min(vmax, Math.max(0.25, remaining * 2.2));
      walk.speed = Math.min(target, walk.speed + dt * 2.6);
      const step = Math.min(dist, walk.speed * dt);
      if (dist > 1e-4) { walk.x += (dx / dist) * step; walk.z += (dz / dist) * step; }
      if (walk.turning && dist > 0.05) turnToward(Math.atan2(-dx, -dz), dt * 2.4);
      if (dist - step < 1e-3) { walk.leg++; if (walk.leg >= walk.path.length) { walk.path = null; } }
      moved = true;
    }
    if (walk.keys.size) {
      const k = walk.keys, run = k.has('shift') ? 2.2 : 1.3, f = (k.has('w') || k.has('up') ? 1 : 0) - (k.has('s') || k.has('down') ? 1 : 0);
      const sd = (k.has('d') ? 1 : 0) - (k.has('a') ? 1 : 0), turn = (k.has('left') ? 1 : 0) - (k.has('right') ? 1 : 0);
      if (turn) { walk.yaw += turn * dt * 1.7; moved = true; }
      if (f || sd) {
        walk.path = null;
        const fx = -Math.sin(walk.yaw), fz = -Math.cos(walk.yaw), rx = Math.cos(walk.yaw), rz = -Math.sin(walk.yaw);
        let mx = (fx * f + rx * sd), mz = (fz * f + rz * sd); const n = Math.hypot(mx, mz) || 1; mx *= (run * dt) / n; mz *= (run * dt) / n;
        [walk.x, walk.z] = moveWithCollision(grid, [walk.x, walk.z], [mx, mz]); moved = true;
      }
    }
    if (walk.turnTo != null) { if (turnToward(walk.turnTo, dt * walk.turnRate)) walk.turnTo = null; moved = true; }
    if (moved) { camera.position.set(walk.x, HOME.EYE, walk.z); look(); emitWalk(); }
    return moved;
  }
  function turnToward(yaw, maxStep) {
    let d = yaw - walk.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
    if (Math.abs(d) <= maxStep) { walk.yaw = yaw; return true; }
    walk.yaw += Math.sign(d) * maxStep; return false;
  }

  // ---- guided tour: dive in, walk kitchen → living room → closet, look around each, rise back out ----
  function stopTour() { if (tourToken % 2) { tourToken++; walk.path = null; walk.turnTo = null; walk.turnRate = 3; onTourEnd?.(); } }
  async function tour({ onStep, onEnd } = {}) {
    if (!plan || tourToken % 2) return;
    const my = ++tourToken; onTourEnd = onEnd; // odd = running
    const alive = () => my === tourToken;
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const until = async (fn, max = 25000) => { const t0 = performance.now(); while (alive() && !fn() && performance.now() - t0 < max) await wait(80); };
    if (mode !== 'walk') { enter(); await until(() => mode === 'walk' && !trans); }
    for (const id of ['kitchen', 'living', 'closet']) {
      if (!alive()) return;
      const st = plan.zones.find((q) => q.id === id).stand;
      onStep?.(id);
      if (walkTo(st.pos[0], st.pos[1])) { walk.turning = true; await until(() => !walk.path); }
      walk.turnRate = 1.6; walk.turnTo = st.yaw; walk.pitch = walkPitch(st.pitch); look(); await until(() => walk.turnTo == null);
      walk.turnRate = 0.55;
      for (const d of [0.5, -0.5, 0]) { walk.turnTo = st.yaw + d; await until(() => walk.turnTo == null); await wait(350); }
      walk.turnRate = 3;
    }
    if (!alive()) return;
    tourToken++; exit(); onEnd?.();
  }

  // ---- pointer: drag to look, click/tap to walk, hover shows where you would step ----
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const ringMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false });
  const discMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.18, depthWrite: false, toneMapped: false });
  const cursor = new THREE.Group();
  cursor.add(new THREE.Mesh(new THREE.RingGeometry(0.2, 0.235, 48), ringMat), new THREE.Mesh(new THREE.CircleGeometry(0.2, 48), discMat));
  cursor.rotation.x = -Math.PI / 2; cursor.visible = false; cursor.renderOrder = 20; cursor.children.forEach((c) => (c.renderOrder = 20)); scene.add(cursor);
  const visibleChain = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
  function floorHit(clientX, clientY) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hits = ray.intersectObject(apt.group, true);
    const h = hits.find((x) => visibleChain(x.object) && !(x.object.material?.transparent && x.object.material.opacity < 0.3 && x.point.y > 0.02));
    if (!h || h.point.y > 0.03) return null;
    return isFree(grid, h.point.x, h.point.z) || nearestFree(grid, h.point.x, h.point.z, 0.6) ? h.point : null;
  }
  let down = null, lastHover = 0;
  canvas.addEventListener('pointerdown', (e) => {
    stopTour();
    if (mode !== 'walk' || trans) return;
    down = { lx: e.clientX, ly: e.clientY, t: performance.now(), moved: 0, id: e.pointerId };
    canvas.setPointerCapture?.(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (mode !== 'walk' || trans) return;
    if (down && down.id === e.pointerId) {
      const dx = e.clientX - down.lx, dy = e.clientY - down.ly; down.lx = e.clientX; down.ly = e.clientY; // movementX is missing on some phones
      down.moved += Math.abs(dx) + Math.abs(dy);
      if (down.moved > 4) {
        const k = 0.0034 * (camera.fov / 66);
        walk.yaw += dx * k; walk.pitch = Math.max(-1.25, Math.min(1.1, walk.pitch + dy * k));
        if (walk.gyro) walk.gyro.yawOffset += dx * k;
        walk.turnTo = null; look(); emitWalk(); invalidate();
      }
      cursor.visible = false;
    } else if (e.pointerType === 'mouse' && performance.now() - lastHover > 40) {
      lastHover = performance.now();
      const p = floorHit(e.clientX, e.clientY);
      cursor.visible = !!p; if (p) cursor.position.set(p.x, 0.012, p.z);
      canvas.style.cursor = p ? 'pointer' : 'grab'; invalidate();
    }
  });
  const endDrag = (e) => {
    if (!down || down.id !== e.pointerId) return;
    const click = down.moved <= 6 && performance.now() - down.t < 600; down = null;
    if (click && mode === 'walk' && !trans) { const p = floorHit(e.clientX, e.clientY); if (p && walkTo(p.x, p.z)) pulse(p); }
  };
  canvas.addEventListener('pointerup', endDrag); canvas.addEventListener('pointercancel', () => { down = null; });
  canvas.addEventListener('pointerleave', () => { if (cursor.visible) { cursor.visible = false; invalidate(); } });
  canvas.addEventListener('wheel', (e) => {
    stopTour();
    if (mode !== 'walk') return;
    e.preventDefault();
    camera.fov = Math.max(40, Math.min(85, camera.fov + Math.sign(e.deltaY) * 4)); camera.updateProjectionMatrix(); invalidate();
  }, { passive: false });
  let pulseAnim = null;
  function pulse(p) { cursor.position.set(p.x, 0.012, p.z); cursor.visible = true; pulseAnim = { start: performance.now() }; }

  // keyboard (walk mode)
  const KEYMAP = { arrowup: 'up', arrowdown: 'down', arrowleft: 'left', arrowright: 'right', w: 'w', a: 'a', s: 's', d: 'd', shift: 'shift' };
  const typing = (e) => /input|textarea|select/i.test(e.target?.tagName || '');
  const onKey = (e, on) => {
    if (mode !== 'walk' || typing(e)) return;
    const k = KEYMAP[e.key.toLowerCase()]; if (!k) return;
    stopTour();
    e.preventDefault(); if (on) walk.keys.add(k); else walk.keys.delete(k); invalidate();
  };
  const kd = (e) => onKey(e, true), ku = (e) => onKey(e, false), blur = () => walk.keys.clear();
  window.addEventListener('keydown', kd); window.addEventListener('keyup', ku); window.addEventListener('blur', blur);

  // phone tilt to look around (DeviceOrientation, as in a VR viewer)
  const zee = new THREE.Vector3(0, 0, 1), qBack = new THREE.Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5)), qo = new THREE.Quaternion(), eu = new THREE.Euler(), qd = new THREE.Quaternion();
  function onOrient(e) {
    if (!walk.gyro || e.alpha == null) return;
    const D2R = Math.PI / 180, orient = (screen.orientation?.angle || window.orientation || 0) * D2R;
    eu.set(e.beta * D2R, e.alpha * D2R, -e.gamma * D2R, 'YXZ');
    qd.setFromEuler(eu).multiply(qBack).multiply(qo.setFromAxisAngle(zee, -orient));
    eu.setFromQuaternion(qd, 'YXZ');
    if (walk.gyro.yawOffset == null) walk.gyro.yawOffset = walk.yaw - eu.y;
    walk.yaw = eu.y + walk.gyro.yawOffset; walk.pitch = Math.max(-1.25, Math.min(1.1, eu.x));
    look(); emitWalk(); invalidate();
  }
  async function setGyro(on) {
    if (!on) { if (walk.gyro) { window.removeEventListener('deviceorientation', onOrient); walk.gyro = null; } return false; }
    if (typeof DeviceOrientationEvent === 'undefined') return false;
    try { if (typeof DeviceOrientationEvent.requestPermission === 'function' && (await DeviceOrientationEvent.requestPermission()) !== 'granted') return false; } catch { return false; }
    walk.gyro = { yawOffset: null }; window.addEventListener('deviceorientation', onOrient); return true;
  }

  // ---- render loop ----
  function resize() {
    const w = canvas.clientWidth || 800, h = canvas.clientHeight || 500;
    renderer.setSize(w, h, false); composer?.setPixelRatio(pixelRatio); composer?.setSize(w, h);
    camera.aspect = w / h;
    if (mode === 'walk' && !trans) camera.fov = walkFov();
    camera.updateProjectionMatrix();
    if (plan && mode === 'doll' && !trans && !introAnim && swaying) { dollHome = fitDoll(); setDollCamera(dollHome); }
    invalidate();
  }
  const ro = new ResizeObserver(resize); ro.observe(canvas);
  let running = true, frameReq = 0, last = 0, slow = 0, samples = 0, prev = performance.now();
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); running = false; }, false);
  function render() { if (composer) composer.render(); else renderer.render(scene, camera); }
  function loop(now) {
    frameReq = requestAnimationFrame(loop);
    const dt = Math.min(0.1, (now - prev) / 1000); prev = now; // slow devices still walk at real speed (walls are far thicker than one step)
    if (!running || compiling || !plan) return;
    if (lightTween) { const k = Math.min(1, (now - lightTween.start) / lightTween.dur); light = { eve: mix(lightTween.from, lightTween.to, ease(k)) }; applyMood(); if (k === 1) lightTween = null; }
    if (introAnim) {
      const k = Math.min(1, (now - introAnim.start) / introAnim.dur), e = ease(k), kw = easeOut(Math.min(1, (now - introAnim.start) / 1500));
      camera.position.lerpVectors(introAnim.from, introAnim.to, e); camera.lookAt(dollHome.t); controls.target.copy(dollHome.t);
      for (const o of apt.group.children) if (o.name?.startsWith('wall-') || o.name?.startsWith('stub-')) o.scale.y = 0.02 + 0.98 * kw;
      renderer.shadowMap.needsUpdate = true; updateCutaway(); dirty = true;
      if (k === 1) { introAnim = null; swayFrom = now; controls.update(); }
    } else if (trans) { stepTrans(now); dirty = true; }
    else if (mode === 'walk') { if (stepWalk(dt)) dirty = true; }
    else if (swaying && dollHome) {
      const t = (now - swayFrom) / 1000, off = dollHome.pos.clone().sub(dollHome.t);
      const r = Math.hypot(off.x, off.z), a0 = Math.atan2(off.x, off.z) + Math.sin(t * 0.18) * 0.14;
      camera.position.set(dollHome.t.x + Math.sin(a0) * r, dollHome.t.y + off.y, dollHome.t.z + Math.cos(a0) * r); camera.lookAt(dollHome.t); controls.target.copy(dollHome.t);
      updateCutaway(); dirty = true;
    } else { controls.update(); updateCutaway(); }
    if (pulseAnim) {
      const k = Math.min(1, (now - pulseAnim.start) / 700); cursor.scale.setScalar(1 + k * 0.8); ringMat.opacity = 0.9 * (1 - k); discMat.opacity = 0.18 * (1 - k);
      if (k === 1) { pulseAnim = null; cursor.visible = false; cursor.scale.setScalar(1); ringMat.opacity = 0.9; discMat.opacity = 0.18; } dirty = true;
    }
    if (!dirty) { last = 0; return; }
    render(); dirty = false; emitLabels();
    if (composer && last) { samples++; if (now - last > 55) slow++; if (samples >= 30) { if (slow > 18) dropComposer(); samples = 0; slow = 0; } }
    last = now;
  }

  const api = {
    ready,
    /** designs: { kitchen, wardrobe, tv } (resolved). */
    setDesigns(designs) { build(designs); },
    enter, exit, walkTo, tour, stopTour,
    get touring() { return tourToken % 2 === 1; },
    get mode() { return trans ? 'moving' : mode; },
    get plan() { return plan; },
    /** Jump straight to a room's standing point (walk mode). */
    jumpTo(id) { const z = plan?.zones.find((q) => q.id === id); if (z && mode === 'walk') placeAt(z.stand); },
    /** Doll view: move closer to one room, keeping the angle. */
    focus(id) {
      const z = plan?.zones.find((q) => q.id === id); if (!z || mode !== 'doll' || trans) return;
      swaying = false; introAnim = null;
      const off = camera.position.clone().sub(controls.target).normalize(), t = new THREE.Vector3((z.x0 + z.x1) / 2, 0.4, plan.size.D / 2);
      const pos = t.clone().addScaledVector(off, dollHome.dist * 0.5);
      trans = { steps: [{ dur: 900, fromP: camera.position.clone(), toP: pos, fromQ: camera.quaternion.clone(), toQ: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(pos, t, camera.up)), fromF: camera.fov, toF: DOLL_FOV }],
        i: 0, start: performance.now(), done: () => { controls.target.copy(t); controls.update(); } };
    },
    home() { if (mode === 'doll' && !trans) { dollHome = fitDoll(); const v = dollHome; trans = { steps: [{ dur: 900, fromP: camera.position.clone(), toP: v.pos, fromQ: camera.quaternion.clone(), toQ: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(v.pos, v.t, camera.up)), fromF: camera.fov, toF: DOLL_FOV }], i: 0, start: performance.now(), done: () => { setDollCamera(v); swaying = true; } }; } },
    setMood(m, animate = true) { const to = m === 'evening' ? 1 : 0; if (animate && !reducedMotion()) lightTween = { from: light.eve, to, start: performance.now(), dur: 1200 }; else { light = { eve: to }; applyMood(); } },
    get moodName() { return (lightTween ? lightTween.to : light.eve) > 0.5 ? 'evening' : 'day'; },
    setGyro,
    /** For the mini-map: room bands and the walls/furniture grid (unpadded). */
    mapData() { return plan && rawGrid ? { W: plan.size.W, D: plan.size.D, zones: plan.zones.map((z) => ({ id: z.id, nameAr: z.nameAr, x0: z.x0, x1: z.x1 })), walls: plan.walls, grid: rawGrid } : null; },
    get position() { return { x: walk.x, z: walk.z, yaw: walk.yaw, walking: !!walk.path }; },
    /** Screen position (CSS px, from the canvas' top left) of a world point; null when behind the camera. */
    project(x, y, z) { const v = new THREE.Vector3(x, y, z).project(camera); return v.z > 1 ? null : { x: (v.x * 0.5 + 0.5) * canvas.clientWidth, y: (-v.y * 0.5 + 0.5) * canvas.clientHeight }; },
    snapshot() { render(); return canvas.toDataURL('image/jpeg', 0.92); },
    texturesSettled,
    resize,
    dispose() {
      cancelAnimationFrame(frameReq); ro.disconnect(); controls.dispose(); stopTexWatch(); setGyro(false);
      window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku); window.removeEventListener('blur', blur);
      apt?.dispose(); if (palettes) Object.values(palettes).forEach((p) => p.dispose()); composer?.dispose(); envTex.dispose(); pmrem.dispose(); renderer.dispose();
    },
  };
  resize();
  frameReq = requestAnimationFrame(loop);
  return api;
}
