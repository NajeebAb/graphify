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
import { makeGrid, blockRect, inflate, nearestFree, findPath, moveWithCollision, isFree, lineFree } from './3d/nav.js';
import { track, chaikin, polyPath, glideProfile, damp, dampAngle, smoothstep } from './3d/camrig.js';

const MOODS = {
  day: { exposure: 0.95, env: 0.38, hemi: 0.24, key: 1.7, fill: 4.2, fillColor: '#fff3e2', pendant: 0, bloom: [0.1, 0.35, 1.6], bgTop: '#f1ede7', bgBottom: '#d9d2c7', sky: '#fffaf2', ground: '#a8957d' },
  evening: { exposure: 1.05, env: 0.12, hemi: 0.1, key: 0, fill: 3.6, fillColor: '#ffcf9a', pendant: 3.2, bloom: [0.42, 0.45, 0.95], bgTop: '#26282d', bgBottom: '#121214', sky: '#6d7fa8', ground: '#3a2c20' },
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
  controls.enableDamping = true; controls.dampingFactor = 0.05; controls.rotateSpeed = 0.45; controls.zoomSpeed = 0.6; // heavy, smooth hand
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
  let mode = 'doll', move = null, film = null, swaying = true, swayFrom = performance.now(), dollHome = null;
  const walk = { x: 0, z: 0, yaw: 0, pitch: 0, gyaw: 0, gpitch: 0, glide: null, vel: [0, 0], keys: new Set(), gyro: null };
  let onTourEnd = null;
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
    for (const l of fills) { l.intensity = l.userData.on ? mix(D.fill, E.fill, e) * fillScale : 0; l.color.lerpColors(new THREE.Color(D.fillColor), new THREE.Color(E.fillColor), e); }
    hemi.intensity += (1 - fillScale) * 0.12 * e + fillScale * 0.4 * (1 - e); // and daylight bounces around inside
    for (const l of pendants) l.intensity = l.userData.on ? mix(D.pendant, E.pendant, e) : 0;
    if (bloom) { bloom.strength = mix(D.bloom[0], E.bloom[0], e); bloom.radius = mix(D.bloom[1], E.bloom[1], e); bloom.threshold = mix(D.bloom[2], E.bloom[2], e); }
    const g = bgCanvas.getContext('2d'), grad = g.createLinearGradient(0, 0, 0, 256);
    const c = (a, b) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), e).getHexString();
    grad.addColorStop(0, c(D.bgTop, E.bgTop)); grad.addColorStop(1, c(D.bgBottom, E.bgBottom));
    g.fillStyle = grad; g.fillRect(0, 0, 2, 256); bgTex.needsUpdate = true;
    if (palettes) for (const p of Object.values(palettes)) p.applyLight({ eve: e, lamps: 1 }, { real: false });
    if (apt) {
      apt.ceiling.emissiveIntensity = mix(0.45, 0.05, e);
      for (const fm of apt.glow) { fm.led.emissiveIntensity = mix(0.5, 4.2, e); fm.glow.opacity = mix(0.05, 0.55, e); fm.gypsum.emissiveIntensity = mix(0.45, 0.06, e); }
    }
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
  function setVisibility(m) { setDetails(m === 'walk', true); setInside(m === 'walk', true); } // a new model starts in the current mode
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
    if (!plan || mode !== 'doll' || move) return;
    const t = controls.target, { W, D } = plan.size;
    t.x = Math.min(W, Math.max(0, t.x)); t.z = Math.min(D, Math.max(0, t.z)); t.y = Math.min(1.5, Math.max(0, t.y));
  }
  controls.addEventListener('start', () => { swaying = false; });

  /** Opening shot: the camera sweeps down around the model while its walls rise. */
  function startIntro() {
    const v = dollHome, C = v.t.toArray(), off = v.pos.clone().sub(v.t), r = Math.hypot(off.x, off.z), a = Math.atan2(off.x, off.z);
    const at = (da, h, rr) => [v.t.x + Math.sin(a + da) * rr, v.t.y + h, v.t.z + Math.cos(a + da) * rr];
    const walls = apt.group.children.filter((o) => o.name?.startsWith('wall-') || o.name?.startsWith('stub-'));
    walls.forEach((o) => (o.scale.y = 0.02));
    startMove([{ t: 0, p: at(0.85, v.dist * 1.05, r * 0.45), l: C, f: DOLL_FOV }, { t: 2.3, p: at(0.3, off.y * 1.2, r * 0.92), l: C }, { t: 4.4, p: v.pos.toArray(), l: C }], {
      onTick: (t) => { const k = easeOut(Math.min(1, t / 2)); walls.forEach((o) => (o.scale.y = 0.02 + 0.98 * k)); if (k < 1) renderer.shadowMap.needsUpdate = true; },
      done: () => { walls.forEach((o) => (o.scale.y = 1)); renderer.shadowMap.needsUpdate = true; controls.target.copy(v.t); controls.enabled = true; controls.update(); swaying = true; swayFrom = performance.now(); },
    });
  }

  // ---- labels (doll view) ----
  const lv = new THREE.Vector3();
  function emitLabels() {
    if (!onLabels || !plan) return;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    onLabels(mode !== 'doll' || move ? [] : plan.zones.map((z) => {
      lv.set(...z.label).project(camera);
      return { id: z.id, nameAr: z.nameAr, x: (lv.x * 0.5 + 0.5) * w, y: (-lv.y * 0.5 + 0.5) * h, visible: lv.z < 1 && Math.abs(lv.x) < 1.1 && Math.abs(lv.y) < 1.1 };
    }));
  }

  // ---- walk: the camera glides like a gimbal, never jerks ----
  // walk.x/z/yaw/pitch is what is drawn; walk.gyaw/gpitch is where the visitor wants to look (drag, keys, phone tilt).
  // The view eases toward the goal every frame, and moves follow softened paths with gentle starts and stops.
  const look = () => { camera.rotation.set(walk.pitch, walk.yaw, 0, 'YXZ'); };
  const walkFov = () => (camera.aspect < 0.8 ? 76 : 66);
  // tall screens look a little further down: the floor you tap to walk sits above the control bar
  const walkPitch = (p) => (p ?? -0.08) - (camera.aspect < 0.8 ? 0.17 : 0);
  function emitWalk() { onWalk?.({ x: walk.x, z: walk.z, yaw: walk.yaw, zone: zoneAt(walk.x) }); }
  const zoneAt = (x) => plan.zones.find((z) => x >= z.x0 - 0.06 && x <= z.x1 + 0.06)?.id || null;
  const ahead = (x, z, yaw, pitch, d = 3) => [x - Math.sin(yaw) * d, HOME.EYE + Math.tan(pitch) * d, z - Math.cos(yaw) * d];
  const standOf = (zoneId) => (zoneId ? plan.zones.find((z) => z.id === zoneId)?.stand : plan.spawn);

  // keyframed camera moves (dive in, rise out, the film tour, doll moves)
  function startMove(keys, { onTick, done } = {}) { move = { tr: track(keys), start: performance.now(), onTick, done }; controls.enabled = false; swaying = false; }
  function stepMove(now) {
    const t = Math.min(move.tr.duration, (now - move.start) / 1000), k = move.tr(t);
    camera.position.set(...k.p); camera.lookAt(k.l[0], k.l[1], k.l[2]); camera.fov = k.f; camera.updateProjectionMatrix();
    move.onTick?.(t, k);
    if (mode === 'doll') updateCutaway();
    if (t >= move.tr.duration) { const d = move.done; move = null; d?.(); }
  }
  // what is shown follows where the camera is: room details below the ceiling, full walls once inside
  let details = false, inside = false;
  function setDetails(on, force = false) { if (on === details && !force) return; details = on; for (const o of apt.dollHidden) o.visible = on; invalidate(); }
  function setInside(on, force = false) {
    if (on === inside && !force) return; inside = on;
    const was = mode; mode = on ? 'walk' : 'doll'; applyMood(); if (!on) updateCutaway(true); else { for (const w of apt.outer) { w.full.visible = true; w.stub.visible = false; } cutKey = ''; renderer.shadowMap.needsUpdate = true; } mode = was;
    camera.near = on ? 0.1 : 0.5; camera.updateProjectionMatrix();
  }
  const isInside = (p) => p[0] > 0.1 && p[0] < plan.size.W - 0.1 && p[2] > 0.1 && p[2] < plan.size.D - 0.35 && p[1] < 2.6;

  function enter(zoneId = null) {
    if (!plan || move || mode === 'walk') return;
    const st = standOf(zoneId), p = nearestFree(grid, st.pos[0], st.pos[1], 2.5) || st.pos, pitch = walkPitch(st.pitch);
    const above = [p[0], 4.6, Math.min(p[1] + 1.8, plan.size.D - 0.35)];
    const fast = reducedMotion() ? 0.05 : 1;
    onMode?.('entering');
    startMove([
      { t: 0, p: camera.position.toArray(), l: controls.target.toArray(), f: camera.fov },
      { t: 1.9 * fast, p: above, l: [p[0] - Math.sin(st.yaw) * 2.5, 0.4, p[1] - Math.cos(st.yaw) * 2.5], f: 52 },
      { t: 3.7 * fast, p: [p[0], HOME.EYE, p[1]], l: ahead(p[0], p[1], st.yaw, pitch, 4), f: walkFov() },
    ], {
      onTick: (t, k) => { if (k.p[1] < 3.3) setInside(true); if (k.p[1] < 2.7) setDetails(true); },
      done: () => { setInside(true); setDetails(true); mode = 'walk'; Object.assign(walk, { x: p[0], z: p[1], yaw: st.yaw, pitch, gyaw: st.yaw, gpitch: pitch, glide: null }); look(); emitWalk(); onMode?.('walk'); },
    });
  }
  function exit() {
    stopTour(true);
    if (!plan || move || mode !== 'walk') return;
    walk.glide = null; walk.keys.clear(); setGyro(false);
    const v = fitDoll(), { x, z, yaw } = walk, D = plan.size.D, fast = reducedMotion() ? 0.05 : 1;
    onMode?.('leaving');
    startMove([
      { t: 0, p: camera.position.toArray(), l: ahead(x, z, yaw, walk.pitch, 3), f: camera.fov },
      { t: 1.3 * fast, p: [x, 2.15, Math.min(z + 0.25, D - 0.3)], l: [x - Math.sin(yaw) * 1.6, 0.2, z - Math.cos(yaw) * 1.6], f: 60 },
      { t: 3.0 * fast, p: [x, 5.2, Math.min(z + 1.6, D - 0.3)], l: [x - Math.sin(yaw) * 2, 0, z - Math.cos(yaw) * 2], f: 48 },
      { t: 5.0 * fast, p: v.pos.toArray(), l: v.t.toArray(), f: DOLL_FOV },
    ], {
      onTick: (t, k) => { if (k.p[1] > 2.3) setDetails(false); if (k.p[1] > 3.0) { setInside(false); mode = 'doll'; } },
      done: () => { setDetails(false); setInside(false); mode = 'doll'; dollHome = v; setDollCamera(v); controls.enabled = true; onMode?.('doll'); },
    });
  }

  /** Glide to a floor point along the shortest free path, rounded at the turns, at a calm pace. */
  function glideTo(x, z, { endYaw = null, endPitch = null, vmax = 0.85 } = {}) {
    if (mode !== 'walk' || !grid) return false;
    const raw = findPath(grid, [walk.x, walk.z], [x, z]);
    if (!raw || raw.length < 2) return false;
    let pts = chaikin(raw, 3);
    for (let i = 0; i < pts.length - 1; i++) if (!lineFree(grid, pts[i], pts[i + 1])) { pts = raw; break; } // rounding may not cut into furniture
    const path = polyPath(pts);
    if (path.length < 0.05 && endYaw == null) return false;
    const prof = glideProfile(path.length, endYaw != null ? Math.min(1.6, Math.max(0.9, path.length / 5)) : vmax);
    walk.glide = { path, prof, start: performance.now(), yaw0: walk.gyaw, pitch0: walk.gpitch, endYaw, endPitch, turn: true };
    invalidate(); return true;
  }
  function stepWalk(dt, now) {
    let moved = false;
    const g = walk.glide;
    if (g) {
      const t = (now - g.start) / 1000, s = g.prof.s(t), L = g.path.length, u = L > 0 ? s / L : Math.min(1, t / g.prof.T);
      [walk.x, walk.z] = g.path.at(s);
      if (g.turn) { // face the way you walk, then settle on the room's view at the end
        const head = L > 0.3 ? g.path.heading(Math.min(L, s + 0.9)) : g.yaw0;
        let yaw = g.yaw0 + Math.atan2(Math.sin(head - g.yaw0), Math.cos(head - g.yaw0)) * smoothstep(0.02, 0.4, u);
        let pitch = g.pitch0 + (-0.06 - g.pitch0) * smoothstep(0.02, 0.4, u);
        if (g.endYaw != null) { const k = smoothstep(0.55, 1, u); yaw += Math.atan2(Math.sin(g.endYaw - yaw), Math.cos(g.endYaw - yaw)) * k; pitch += ((g.endPitch ?? -0.06) - pitch) * k; }
        walk.gyaw = yaw; walk.gpitch = pitch;
      }
      if (t >= g.prof.T) walk.glide = null;
      moved = true;
    }
    // keys: speed eases in and out instead of starting and stopping dead
    const k = walk.keys, run = k.has('shift') ? 1.9 : 1.1;
    const f = (k.has('w') || k.has('up') ? 1 : 0) - (k.has('s') || k.has('down') ? 1 : 0), sd = (k.has('d') ? 1 : 0) - (k.has('a') ? 1 : 0), turn = (k.has('left') ? 1 : 0) - (k.has('right') ? 1 : 0);
    if (f || sd) walk.glide = null;
    if (turn) { walk.gyaw += turn * dt * 1.3; moved = true; }
    const fx = -Math.sin(walk.yaw), fz = -Math.cos(walk.yaw), rx = Math.cos(walk.yaw), rz = -Math.sin(walk.yaw);
    let tx = fx * f + rx * sd, tz = fz * f + rz * sd; const n = Math.hypot(tx, tz); if (n) { tx *= run / n; tz *= run / n; }
    walk.vel[0] = damp(walk.vel[0], tx, 5, dt); walk.vel[1] = damp(walk.vel[1], tz, 5, dt);
    if (Math.hypot(...walk.vel) > 0.01) { [walk.x, walk.z] = moveWithCollision(grid, [walk.x, walk.z], [walk.vel[0] * dt, walk.vel[1] * dt]); moved = true; }
    // the view eases toward where the visitor is looking
    const ny = dampAngle(walk.yaw, walk.gyaw, walk.gyro ? 14 : 8, dt), np = damp(walk.pitch, walk.gpitch, walk.gyro ? 14 : 8, dt);
    if (Math.abs(ny - walk.yaw) > 1e-5 || Math.abs(np - walk.pitch) > 1e-5) { walk.yaw = ny; walk.pitch = np; moved = true; }
    if (moved) { camera.position.set(walk.x, HOME.EYE, walk.z); look(); emitWalk(); }
    return moved;
  }

  // ---- the film: a drone establishing shot, a glide in over the dining table, the kitchen, the living room,
  // through the closet door, and a rise back out. Any touch hands the camera back to the visitor where it is.
  function stopTour(quiet = false) {
    if (!film) return;
    film = null; move = null;
    const p = camera.position;
    if (isInside(p.toArray())) {
      const q = nearestFree(grid, p.x, p.z, 2) || [p.x, p.z], e = new THREE.Euler().setFromQuaternion(camera.quaternion, 'YXZ');
      setInside(true); setDetails(true); mode = 'walk';
      Object.assign(walk, { x: q[0], z: q[1], yaw: e.y, pitch: e.x, gyaw: e.y, gpitch: e.x, glide: null });
      camera.fov = walkFov(); camera.updateProjectionMatrix(); look(); emitWalk(); onMode?.('walk');
    } else {
      setDetails(false); setInside(false); mode = 'doll';
      controls.target.set(plan.size.W / 2, 0.4, plan.size.D / 2); camera.fov = DOLL_FOV; camera.updateProjectionMatrix(); controls.enabled = true; controls.update(); onMode?.('doll');
    }
    if (!quiet) onTourEnd?.();
  }
  function filmKeys() {
    const { W, D } = plan.size, C = [W / 2, 0.6, D / 2], [kz, lz, cz] = plan.zones, R = (dollHome || fitDoll()).dist;
    const s = lz.spec.sofa, tvX = lz.ox + 0.3 + lz.spec.tv.x, door = plan.walls.find((w) => w.id === 'partition').openings[0];
    const isl = cz.spec.island, ix = cz.ox + (isl ? isl.x : 2.6), iz = isl ? isl.z : 2.4, doorZ = (door.from + door.to) / 2;
    const orbit = (az, el, r) => [C[0] + Math.sin(az) * Math.cos(el) * r, C[1] + Math.sin(el) * r, C[2] + Math.cos(az) * Math.cos(el) * r];
    const from = mode === 'walk' ? ahead(walk.x, walk.z, walk.yaw, walk.pitch, 3) : controls.target.toArray();
    const start = mode === 'walk' ? [{ t: 0, p: camera.position.toArray(), l: from, f: camera.fov }, { t: 3, p: [walk.x, 5.4, Math.min(walk.z + 1.2, D - 0.3)], l: C, f: 46 }] : [{ t: 0, p: camera.position.toArray(), l: from, f: camera.fov }];
    const o = start[start.length - 1].t;
    // a peninsula has lamps hanging over it: swing around its end instead of over it
    const pen = kz.spec.runs.find((r) => r.role === 'pen'), arcZ = pen ? Math.max(3.4, pen.pos[2] + pen.modules.reduce((a, [, w]) => a + w, 0) + 0.8) : 3.4;
    // tall phone screens: a wider lens inside, or rooms are cropped to a sliver
    const lens = (k) => (camera.aspect < 0.8 && k.f != null && k.f > 45 ? { ...k, f: Math.min(82, k.f * 1.24) } : k);
    return [...start,
      { t: o + 4, p: orbit(0.15, 0.62, R * 0.95), l: C, f: DOLL_FOV },
      { t: o + 8, p: orbit(-0.35, 0.52, R * 0.8), l: C },
      { t: o + 12, p: [4.45, 3.3, D + 2.6], l: [2.6, 0.9, D / 2], f: 50, room: 'kitchen' }, // in over the solid wall, clear of the curtains
      { t: o + 16, p: [4.3, 2.05, D - 0.55], l: [2.3, 1.0, 2.6], f: 62 },
      { t: o + 21, p: [4.75, 1.55, Math.max(D - 2.95, arcZ + 0.3)], l: [1.7, 1.05, 1.3], f: 64 },
      { t: o + 26.5, p: [5.35, 1.55, arcZ], l: [2.2, 1.0, 2.2] },
      { t: o + 32.5, p: [Math.min(lz.x1 - 1.2, tvX + 1.7), 1.6, D - 0.85], l: [tvX - 0.3, 1.1, 0.3], room: 'living' },
      { t: o + 38, p: [tvX + 0.5, 1.5, s.z + 0.95], l: [tvX, 1.2, 0] },
      { t: o + 43, p: [lz.x1 - 0.6, 1.58, doorZ], l: [cz.x0 + 2.0, 1.35, doorZ - 0.6] },
      { t: o + 46.5, p: [cz.x0 + 0.85, 1.58, doorZ - 0.1], l: [cz.x0 + 3.0, 1.25, 2.4], room: 'closet' },
      { t: o + 52, p: [cz.x0 + 3.5, 1.58, D - 1.3], l: [cz.x0 + 1.6, 1.15, 1.2] },
      { t: o + 57, p: [cz.x1 - 0.95, 1.6, 3.5], l: [ix - 0.6, 1.1, 1.6] },
      { t: o + 60.5, p: [cz.x1 - 1.6, 2.2, 4.3], l: [ix, 0.4, iz] },
      { t: o + 64.5, p: [(cz.x0 + cz.x1) / 2, 6.2, D + 1.8], l: C, f: 46 },
      { t: o + 69.5, p: fitDoll().pos.toArray(), l: fitDoll().t.toArray(), f: DOLL_FOV },
    ].map(lens);
  }
  async function tour({ onStep, onEnd } = {}) {
    if (!plan || film) return;
    if (move) move = null;
    walk.glide = null; walk.keys.clear(); setGyro(false);
    const keys = filmKeys(), rooms = keys.filter((k) => k.room);
    film = { onStep }; onTourEnd = onEnd; let next = 0;
    onMode?.('film');
    startMove(keys, {
      onTick: (t, k) => {
        if (next < rooms.length && t >= rooms[next].t - 1.5) onStep?.(rooms[next++].room);
        const inNow = isInside(k.p);
        if (k.p[1] < 2.7) setDetails(true); else if (!inNow) setDetails(false);
        if (inNow) setInside(true); else if (k.p[1] > 2.95 || k.p[2] > plan.size.D + 0.2) setInside(false);
        mode = inside ? 'walk' : 'doll';
      },
      done: () => { film = null; setDetails(false); setInside(false); mode = 'doll'; dollHome = fitDoll(); setDollCamera(dollHome); controls.enabled = true; swaying = true; onMode?.('doll'); onEnd?.(); },
    });
  }
  /** Show the film's frame at time t (s), without playing it: for checking shots. */
  let previewTrack = null;
  function previewFilm(t) {
    previewTrack ??= track(filmKeys()); // one film for every preview: it starts from where the camera was at the first call
    return shot(previewTrack(t));
  }
  /** One still from anywhere: { p: position, l: look-at, f: field of view }. */
  function shot(k) {
    const inNow = isInside(k.p);
    setDetails(k.p[1] < 2.7 || inNow); setInside(inNow); mode = inNow ? 'walk' : 'doll';
    camera.position.set(...k.p); camera.lookAt(k.l[0], k.l[1], k.l[2]); camera.fov = k.f; camera.updateProjectionMatrix();
    if (!inNow) updateCutaway(true);
    controls.enabled = false; swaying = false; render(); return { p: k.p, inside: inNow };
  }
  /** For tests: film samples that would pass through something at head height, 1.25-2.1 m (door heads at 2.15 pass over). Should be none. */
  function filmClearance() {
    const { W, D } = plan.size, g = makeGrid({ x0: -0.4, z0: -0.4, x1: W + 0.4, z1: D + 0.4, cell: 0.08 }), b = new THREE.Box3();
    apt.group.traverse((o) => { if (!o.isMesh || !o.geometry || o.parent?.name?.startsWith('stub-')) return; b.setFromObject(o); if (b.max.y < 1.25 || b.min.y > 2.1 || b.max.x - b.min.x > W) return; blockRect(g, b.min.x, b.min.z, b.max.x, b.max.z); });
    const gi = inflate(g, 0.15), tr = track(filmKeys()), bad = [];
    for (let t = 0; t <= tr.duration; t += 0.05) { const k = tr(t); if (isInside(k.p) && !isFree(gi, k.p[0], k.p[2])) bad.push({ t: +t.toFixed(2), p: k.p.map((v) => +v.toFixed(2)) }); }
    return { duration: tr.duration, bad };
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
    if (mode !== 'walk' || move) return;
    down = { lx: e.clientX, ly: e.clientY, t: performance.now(), moved: 0, id: e.pointerId };
    canvas.setPointerCapture?.(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (mode !== 'walk' || move) return;
    if (down && down.id === e.pointerId) {
      const dx = e.clientX - down.lx, dy = e.clientY - down.ly; down.lx = e.clientX; down.ly = e.clientY; // movementX is missing on some phones
      down.moved += Math.abs(dx) + Math.abs(dy);
      if (down.moved > 4) {
        const k = 0.0034 * (camera.fov / 66);
        walk.gyaw += dx * k; walk.gpitch = Math.max(-1.25, Math.min(1.1, walk.gpitch + dy * k));
        if (walk.gyro) walk.gyro.yawOffset += dx * k;
        if (walk.glide) walk.glide.turn = false; // the visitor is looking around: the glide stops steering the view
        invalidate();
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
    if (click && mode === 'walk' && !move) { const p = floorHit(e.clientX, e.clientY); if (p && glideTo(p.x, p.z)) pulse(p); }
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
    if (typing(e)) return;
    const k = KEYMAP[e.key.toLowerCase()]; if (!k) return;
    if (on) stopTour();
    if (mode !== 'walk') return;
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
    if (walk.gyro.yawOffset == null) walk.gyro.yawOffset = walk.gyaw - eu.y;
    walk.gyaw = eu.y + walk.gyro.yawOffset; walk.gpitch = Math.max(-1.25, Math.min(1.1, eu.x));
    invalidate();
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
    if (mode === 'walk' && !move) camera.fov = walkFov();
    camera.updateProjectionMatrix();
    if (plan && mode === 'doll' && !move && swaying) { dollHome = fitDoll(); setDollCamera(dollHome); }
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
    if (move) { stepMove(now); dirty = true; }
    else if (mode === 'walk') { if (stepWalk(dt, now)) dirty = true; }
    else if (swaying && dollHome) {
      const t = (now - swayFrom) / 1000, off = dollHome.pos.clone().sub(dollHome.t);
      const r = Math.hypot(off.x, off.z), a0 = Math.atan2(off.x, off.z) + Math.sin(t * 0.12) * 0.13; // a slow drone drift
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
    enter, exit, tour, stopTour: () => stopTour(),
    walkTo: (x, z) => glideTo(x, z),
    get touring() { return !!film; },
    get mode() { return move ? 'moving' : mode; },
    get inside() { return inside; },
    get cameraPos() { return camera.position.toArray(); },
    filmClearance, previewFilm, shot,
    get plan() { return plan; },
    /** Glide to a room's standing point and settle on its view (walk mode). */
    jumpTo(id) { const z = plan?.zones.find((q) => q.id === id); if (z && mode === 'walk' && !move) glideTo(z.stand.pos[0], z.stand.pos[1], { endYaw: z.stand.yaw, endPitch: walkPitch(z.stand.pitch) }); },
    /** Doll view: move closer to one room, keeping the angle. */
    focus(id) {
      const z = plan?.zones.find((q) => q.id === id); if (!z || mode !== 'doll' || move) return;
      const off = camera.position.clone().sub(controls.target).normalize(), t = new THREE.Vector3((z.x0 + z.x1) / 2, 0.4, plan.size.D / 2);
      const pos = t.clone().addScaledVector(off, dollHome.dist * 0.5);
      startMove([{ t: 0, p: camera.position.toArray(), l: controls.target.toArray(), f: camera.fov }, { t: 1.8, p: pos.toArray(), l: t.toArray(), f: DOLL_FOV }], { done: () => { controls.target.copy(t); controls.enabled = true; controls.update(); } });
    },
    home() { if (mode === 'doll' && !move) { dollHome = fitDoll(); const v = dollHome; startMove([{ t: 0, p: camera.position.toArray(), l: controls.target.toArray(), f: camera.fov }, { t: 1.8, p: v.pos.toArray(), l: v.t.toArray(), f: DOLL_FOV }], { done: () => { setDollCamera(v); controls.enabled = true; swaying = true; } }); } },
    setMood(m, animate = true) { const to = m === 'evening' ? 1 : 0; if (animate && !reducedMotion()) lightTween = { from: light.eve, to, start: performance.now(), dur: 1200 }; else { light = { eve: to }; applyMood(); } },
    get moodName() { return (lightTween ? lightTween.to : light.eve) > 0.5 ? 'evening' : 'day'; },
    setGyro,
    /** For the mini-map: room bands and the walls/furniture grid (unpadded). */
    mapData() { return plan && rawGrid ? { W: plan.size.W, D: plan.size.D, zones: plan.zones.map((z) => ({ id: z.id, nameAr: z.nameAr, x0: z.x0, x1: z.x1 })), walls: plan.walls, grid: rawGrid } : null; },
    get position() { return { x: walk.x, z: walk.z, yaw: walk.yaw, walking: !!walk.glide }; },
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
