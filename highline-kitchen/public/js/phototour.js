// The photo tour: walk through 360° photo-quality renders of the showroom home, the way street-level maps do it.
// Each photo carries a distance map, so going from one to the next is a real move through the room (both photos are
// projected on the room's shape and the camera travels between them), not a cut from picture to picture.
import * as THREE from '/vendor/three.module.min.js';
import { dirOf, anglesOf, turn, depthMap, roomMesh, bestLink, route, openness } from './3d/pano.js';
import { damp, smoothstep } from './3d/camrig.js';

const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const easeInOut = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
const PITCH = [-1.12, 1.0], FOV = [34, 88];

const VERT = `attribute float weight; varying vec3 vP; varying float vW;
void main(){ vP = position; vW = weight; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`;
const FRAG = `precision highp float; uniform sampler2D map; uniform vec3 eye; uniform float solid; varying vec3 vP; varying float vW;
void main(){ vec3 d = normalize(vP - eye);
  vec2 uv = vec2(0.5 + atan(d.x, -d.z) / 6.283185307, 0.5 + asin(clamp(d.y, -1.0, 1.0)) / 3.141592654);
  gl_FragColor = vec4(texture2D(map, uv).rgb, max(vW, solid)); }`;
const MIX = `precision highp float; uniform sampler2D a; uniform sampler2D b; uniform float t; varying vec2 vUv;
void main(){ vec4 A = texture2D(a, vUv), B = texture2D(b, vUv); float wa = A.a * (1.0 - t) + 1e-4 * (1.0 - t), wb = B.a * t + 1e-4 * t;
  gl_FragColor = vec4((A.rgb * wa + B.rgb * wb) / (wa + wb), 1.0); }`;

/**
 * data: { eye, points: {id: {x, z, room, nameAr, look:[x,y,z], links:[ids]}}, tags: [{id, at:[x,y,z], …}], tour: [ids] }
 * Callbacks: onMove({x, z, yaw, room, id}), onPoint(id), onTags([{id, x, y, visible}]), onReady(), onLoading(bool), onError(e)
 */
export function createPhotoTour(canvas, data, { base = '/tour/', mood: mood0 = 'day', start, onMove, onPoint, onTags, onReady, onLoading, onError, onTourEnd } = {}) {
  const { points, eye: EYE } = data, eyeOf = (id) => [points[id].x, EYE, points[id].z];
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, preserveDrawingBuffer: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // photos are shown exactly as rendered: no second conversion
  renderer.autoClear = false;
  const maxTex = renderer.capabilities.maxTextureSize, phone = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 820;
  const FULL = (data.sizes.find((s) => s.w <= maxTex && (!phone || s.w <= 4096)) || data.sizes[data.sizes.length - 1]).id;
  const camera = new THREE.PerspectiveCamera(70, 1, 0.02, 80); camera.rotation.order = 'YXZ';

  // ---------- photos ----------
  const cache = new Map(); // key -> { tex, full, used }
  const depths = new Map(); // id -> { map, geometry }
  const jobs = new Map();
  const key = (id, mood) => `${mood}_${id}`;
  let tick = 0;
  async function bitmap(url) {
    const r = await fetch(url); if (!r.ok) throw new Error(`${url}: ${r.status}`);
    const blob = await r.blob();
    try { return await createImageBitmap(blob, { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); } catch {
      return await new Promise((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = no; im.src = URL.createObjectURL(blob); });
    }
  }
  function toTexture(img) {
    const t = new THREE.Texture(img); t.flipY = !(typeof ImageBitmap !== 'undefined' && img instanceof ImageBitmap);
    t.colorSpace = THREE.NoColorSpace; t.wrapS = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true;
    renderer.initTexture(t); img.close?.();
    return t;
  }
  const once = (k, fn) => { if (!jobs.has(k)) jobs.set(k, fn().finally(() => jobs.delete(k))); return jobs.get(k); };
  const loadDepth = (id) => (depths.has(id) ? Promise.resolve(depths.get(id)) : once(`d${id}`, async () => {
    const r = await fetch(`${base}depth/${id}.bin`); if (!r.ok) throw new Error(`depth ${id}: ${r.status}`);
    const map = depthMap(new Uint16Array(await r.arrayBuffer())), m = roomMesh(map, eyeOf(id), phone ? 192 : 320, phone ? 96 : 160), g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(m.position, 3)); g.setAttribute('weight', new THREE.BufferAttribute(m.weight, 1)); g.setIndex(new THREE.BufferAttribute(m.index, 1));
    const out = { map, geometry: g }; depths.set(id, out); return out;
  }));
  function loadPhoto(id, mood, full) {
    const k = key(id, mood), have = cache.get(k); if (have && (have.full || !full)) return Promise.resolve(have);
    return once(`${k}${full ? '+' : ''}`, async () => {
      const img = await bitmap(`${base}${full ? FULL : 's'}/${k}.webp`), old = cache.get(k);
      if (old?.full) { img.close?.(); return old; }
      const e = { tex: toTexture(img), full, used: ++tick }; cache.set(k, e);
      if (old) { for (const n of [A, B]) if (n.material.uniforms.map.value === old.tex) n.material.uniforms.map.value = e.tex; old.tex.dispose(); dirty = true; }
      trim(); return e;
    });
  }
  /** Keep only a few full-size photos in video memory; the small ones always stay. */
  function trim() {
    const big = [...cache].filter(([k, e]) => e.full && k !== key(cur, mood) && k !== key(going?.to, going?.mood ?? mood)).sort((a, b) => a[1].used - b[1].used);
    while (big.length > (phone ? 1 : 3)) { const [k, e] = big.shift(); e.tex.dispose(); cache.delete(k); loadPhoto(...split(k), false).catch(() => {}); }
  }
  const split = (k) => [k.slice(k.indexOf('_') + 1), k.slice(0, k.indexOf('_'))];

  // ---------- scene: two photo rooms, the floor marks, a mixer ----------
  const photoMat = () => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { map: { value: null }, eye: { value: new THREE.Vector3() }, solid: { value: 0 } }, side: THREE.DoubleSide, toneMapped: false });
  const mesh = () => { const m = new THREE.Mesh(new THREE.BufferGeometry(), photoMat()); m.frustumCulled = false; return m; };
  const A = mesh(), B = mesh(), sceneA = new THREE.Scene(), sceneB = new THREE.Scene(), marks = new THREE.Scene(); sceneA.add(A); sceneB.add(B);
  const rt = () => new THREE.WebGLRenderTarget(4, 4, { samples: 4, type: THREE.UnsignedByteType, generateMipmaps: false }); let rA = null, rB = null;
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: MIX, uniforms: { a: { value: null }, b: { value: null }, t: { value: 0 } }, depthTest: false, depthWrite: false, toneMapped: false }));
  const mixScene = new THREE.Scene(), flat = new THREE.Camera(); mixScene.add(quad); quad.frustumCulled = false;

  const ringTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
    const glow = g.createRadialGradient(128, 128, 20, 128, 128, 126); glow.addColorStop(0, 'rgba(0,0,0,.0)'); glow.addColorStop(0.62, 'rgba(0,0,0,.20)'); glow.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = glow; g.fillRect(0, 0, 256, 256);
    g.fillStyle = 'rgba(255,255,255,.30)'; g.beginPath(); g.arc(128, 128, 70, 0, 7); g.fill();
    g.strokeStyle = '#fff'; g.lineWidth = 13; g.beginPath(); g.arc(128, 128, 90, 0, 7); g.stroke();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(128, 128, 22, 0, 7); g.fill();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8; return t;
  })();
  const discGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), faceGeo = new THREE.PlaneGeometry(1, 1);
  const rings = new Map(Object.keys(points).map((id) => {
    const m = new THREE.Mesh(discGeo, new THREE.MeshBasicMaterial({ map: ringTex, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, opacity: 0 }));
    m.position.set(points[id].x, 0.03, points[id].z); m.visible = false; m.userData = { o: 0, s: 1, up: false }; marks.add(m); return [id, m];
  }));
  const cursor = new THREE.Mesh(discGeo, new THREE.MeshBasicMaterial({ map: ringTex, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, opacity: 0 })); cursor.scale.setScalar(0.34); marks.add(cursor);

  /** Lay the marks for the photo we stand in: on the floor, or, where furniture hides that piece of floor, standing in the air above it. */
  function layMarks() {
    const e = eyeOf(cur), d = depths.get(cur).map;
    for (const id of points[cur].links) {
      const m = rings.get(id), { x, z } = points[id], up = !d.sees(e, [x, 0.03, z], 0.3), y = up ? [1.05, 1.2, 1.35].find((h) => d.sees(e, [x, h, z], 0.25)) ?? 1.45 : 0.03;
      m.userData.up = up; m.geometry = up ? faceGeo : discGeo; m.position.set(x, y, z); if (!up) m.quaternion.identity();
    }
  }

  // ---------- state ----------
  let cur = start && points[start] ? start : data.tour[0], mood = mood0, going = null, dirty = true, ready = false, disposed = false, idle = true;
  let yaw = 0, pitch = 0, tyaw = 0, tpitch = 0, fov = 70, tfov = 70, vyaw = 0, vpitch = 0, spin = 0, hover = null, marksOn = false, W = 1, H = 1;
  let autop = null, gyro = null, gyroBase = 0;
  const pos = new THREE.Vector3(...eyeOf(cur));
  const lookAngles = (id) => { const e = eyeOf(id), l = points[id].look; return anglesOf([l[0] - e[0], l[1] - e[1], l[2] - e[2]]); };
  const baseFov = () => (W / H > 1.15 ? 66 : W / H > 0.8 ? 74 : 82);
  function aim(a) { yaw = tyaw = a.yaw; pitch = tpitch = a.pitch; vyaw = vpitch = 0; }
  function put(m, id, md) { const d = depths.get(id), c = cache.get(key(id, md)); c.used = ++tick; m.geometry = d.geometry; m.material.uniforms.map.value = c.tex; m.material.uniforms.eye.value.set(...eyeOf(id)); }

  async function need(id, md, { full = true } = {}) {
    await Promise.all([loadDepth(id), cache.has(key(id, md)) ? null : loadPhoto(id, md, false)]);
    if (full) loadPhoto(id, md, true).then(() => { dirty = true; }).catch((e) => onError?.(e));
  }
  /** Small versions of everything one step away, then the full version of where the eye is heading. */
  function preload() {
    const next = points[cur].links;
    Promise.all(next.map((id) => need(id, mood, { full: false }))).then(() => {
      if (disposed) return; const ahead = next.map((id) => [Math.abs(turn(yaw, Math.atan2(-(points[id].x - pos.x), -(points[id].z - pos.z)))), id]).sort((a, b) => a[0] - b[0])[0];
      if (ahead && !phone) loadPhoto(ahead[1], mood, true).catch(() => {});
      loadPhoto(cur, mood === 'day' ? 'evening' : 'day', false).catch(() => {});
    }).catch(() => {});
  }

  /** Travel to a neighbouring photo (or straight to any photo), arriving with the given view, or keeping the current one. */
  async function go(id, { view = null, dur, md = mood } = {}) {
    if (disposed || !points[id] || going || (id === cur && md === mood)) return false;
    going = { to: id, mood: md, t: 0, dur: 0, wait: true };
    const slow = setTimeout(() => onLoading?.(true), 350);
    try { await need(id, md); if (id !== cur) await Promise.race([loadPhoto(id, md, true), new Promise((r) => setTimeout(r, 900))]).catch(() => {}); } catch (e) { going = null; onError?.(e); return false; } finally { clearTimeout(slow); onLoading?.(false); }
    if (disposed) return false;
    const from = pos.clone(), to = new THREE.Vector3(...eyeOf(id)), dist = from.distanceTo(to);
    put(A, cur, mood); put(B, id, md);
    const D = reduced() ? 0.01 : dur ?? (dist < 0.01 ? 1.3 : clamp(1.0 + dist * 0.34, 1.2, 2.6));
    going = { to: id, mood: md, t: 0, dur: D, from, dest: to, y0: yaw, p0: pitch, view, wait: false };
    if (view) { going.dy = turn(yaw, view.yaw); going.dp = view.pitch - pitch; }
    dirty = true;
    await new Promise((r) => { going.done = r; });
    return true;
  }
  function arrive() {
    const g = going; cur = g.to; mood = g.mood; pos.copy(g.dest); put(A, cur, mood); layMarks(); going = null;
    if (g.view) { yaw = g.y0 + g.dy; pitch = g.p0 + g.dp; tyaw = yaw; tpitch = pitch; }
    // a walk keeps the walking direction; when that ends in front of a bare wall, turn gently to what this spot is for
    const m = depths.get(cur)?.map;
    if (!g.view && g.from.distanceTo(g.dest) > 0.01 && !autop && !gyro && !drag && !keys.size && m && openness(m, eyeOf(cur), yaw) < 2) { const v = lookAngles(cur), far = Math.abs(turn(yaw, v.yaw)); if (far > 0.4) glideView(v, 1.1 + far * 0.55); }
    trim(); preload(); onPoint?.(cur); dirty = true; g.done?.(true);
  }
  /** Go to any photo by walking the links. */
  async function walkTo(id, { view = null } = {}) {
    if (id === cur) { if (view) glideView(view); return; }
    const links = Object.fromEntries(Object.entries(points).map(([k, p]) => [k, p.links])), path = route(points, links, cur, id); if (!path) return go(id, { view });
    for (let i = 1; i < path.length; i++) {
      const last = i === path.length - 1, a = points[path[i - 1]], b = points[path[i]];
      const heading = { yaw: Math.atan2(-(b.x - a.x), -(b.z - a.z)), pitch: -0.04 };
      if (!(await go(path[i], { view: last ? view : heading }))) return;
    }
  }
  let glide = null;
  function glideView(v, dur = 1.6) { glide = { y0: yaw, dy: turn(yaw, v.yaw), p0: pitch, dp: v.pitch - pitch, t: 0, dur: reduced() ? 0.01 : dur }; vyaw = vpitch = 0; }

  // ---------- drawing ----------
  function resize() {
    const r = canvas.getBoundingClientRect(); if (!r.width || !r.height) return;
    const was = W / H; W = r.width; H = r.height; renderer.setSize(W, H, false); camera.aspect = W / H;
    if (Math.abs(was - W / H) > 0.01) { tfov = baseFov(); fov = tfov; }
    dirty = true;
  }
  const ro = new ResizeObserver(resize); ro.observe(canvas);
  const v3 = new THREE.Vector3();
  const project = (p) => { v3.set(...p).project(camera); return { x: (v3.x + 1) / 2 * W, y: (1 - v3.y) / 2 * H, front: v3.z < 1 }; };

  let last = performance.now(), raf = 0;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000); last = now; if (!ready || document.hidden) return;
    const before = [yaw, pitch, fov];
    if (going && !going.wait) {
      going.t = Math.min(1, going.t + dt / going.dur); const k = easeInOut(going.t); pos.lerpVectors(going.from, going.dest, k);
      if (going.view) { yaw = going.y0 + going.dy * k; pitch = going.p0 + going.dp * k; tyaw = yaw; tpitch = pitch; }
      dirty = true;
    }
    if (glide) { glide.t = Math.min(1, glide.t + dt / glide.dur); const k = easeInOut(glide.t); yaw = tyaw = glide.y0 + glide.dy * k; pitch = tpitch = glide.p0 + glide.dp * k; if (glide.t >= 1) glide = null; }
    else if (!(going && going.view)) {
      if (gyro) { tyaw = gyro.yaw + gyroBase; tpitch = gyro.pitch; } else if (!drag) {
        if (keys.size) { const s = 1.5 * (fov / 70); if (keys.has('left')) vyaw = damp(vyaw, s, 8, dt); if (keys.has('right')) vyaw = damp(vyaw, -s, 8, dt); }
        tyaw += (vyaw + spin) * dt; tpitch += vpitch * dt; if (!keys.size) vyaw *= Math.exp(-3.2 * dt); vpitch *= Math.exp(-3.2 * dt); if (Math.abs(vyaw) < 1e-4) vyaw = 0; if (Math.abs(vpitch) < 1e-4) vpitch = 0;
      }
      tpitch = clamp(tpitch, ...PITCH); yaw = damp(yaw, tyaw, gyro ? 16 : 22, dt); pitch = damp(pitch, tpitch, gyro ? 16 : 22, dt);
    }
    fov = damp(fov, tfov, 9, dt); if (Math.abs(fov - tfov) < 0.01) fov = tfov;
    if (Math.abs(before[0] - yaw) + Math.abs(before[1] - pitch) + Math.abs(before[2] - fov) > 1e-5) dirty = true;
    stepMarks(dt);
    if (!dirty) return; dirty = false;
    camera.position.copy(pos); camera.rotation.set(pitch, yaw, 0); camera.fov = fov; camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    if (going && !going.wait) {
      const w = Math.round(W * renderer.getPixelRatio()), h = Math.round(H * renderer.getPixelRatio()); A.material.uniforms.solid.value = 0; rA ||= rt(); rB ||= rt(); if (rA.width !== w || rA.height !== h) { rA.setSize(w, h); rB.setSize(w, h); }
      renderer.setRenderTarget(rA); renderer.clear(); renderer.render(sceneA, camera); renderer.setRenderTarget(rB); renderer.clear(); renderer.render(sceneB, camera);
      renderer.setRenderTarget(null); renderer.clear(); quad.material.uniforms.a.value = rA.texture; quad.material.uniforms.b.value = rB.texture; quad.material.uniforms.t.value = smoothstep(0.12, 0.88, easeInOut(going.t)); renderer.render(mixScene, flat);
    } else { A.material.uniforms.solid.value = 1; renderer.setRenderTarget(null); renderer.clear(); renderer.render(sceneA, camera); }
    renderer.render(marks, camera);
    onMove?.({ x: pos.x, z: pos.z, yaw, room: points[going && !going.wait && going.t > 0.5 ? going.to : cur].room, id: cur });
    sendTags();
    if (going && !going.wait && going.t >= 1) arrive();
  }
  const face = new THREE.Euler(0, 0, 0, 'YXZ');
  function stepMarks(dt) {
    face.set(pitch, yaw, 0);
    const live = marksOn && !(going && !going.wait) && !autop, links = points[cur].links;
    for (const [id, m] of rings) {
      const on = live && links.includes(id), h = hover === id, d = Math.hypot(points[id].x - pos.x, points[id].z - pos.z), size = (m.userData.up ? clamp(0.10 + d * 0.045, 0.16, 0.42) : clamp(0.30 + d * 0.045, 0.34, 0.62)) * (h ? 1.18 : 1);
      const o = damp(m.userData.o, on ? (h ? 1 : 0.78) : 0, 9, dt), s = damp(m.userData.s, size, 12, dt);
      if (Math.abs(o - m.userData.o) + Math.abs(s - m.userData.s) > 1e-4) dirty = true;
      m.userData.o = o; m.userData.s = s; m.material.opacity = o; m.scale.setScalar(s); m.visible = o > 0.01; if (m.userData.up) m.quaternion.setFromEuler(face);
    }
    const co = damp(cursor.material.opacity, live && spot && !hover ? 0.5 : 0, 14, dt); if (Math.abs(co - cursor.material.opacity) > 1e-3) dirty = true; cursor.material.opacity = co; cursor.visible = co > 0.01;
    if (spot && (cursor.position.x !== spot[0] || cursor.position.z !== spot[2])) { cursor.position.set(spot[0], 0.03, spot[2]); dirty = true; }
  }
  function sendTags() {
    if (!onTags) return; const moving = going && !going.wait, d = depths.get(cur)?.map, e = eyeOf(cur);
    onTags(data.tags.map((t) => { const q = project(t.at), far = Math.hypot(t.at[0] - pos.x, t.at[1] - pos.y, t.at[2] - pos.z); return { id: t.id, x: q.x, y: q.y, visible: marksOn && !autop && !moving && q.front && q.x > 20 && q.x < W - 20 && q.y > 60 && q.y < H - 90 && far < (t.reach || 5.2) && !!d && d.sees(e, t.at, 0.25) }; }));
  }

  // ---------- looking and pointing ----------
  let drag = null, pinch = null, spot = null; const keys = new Set(), fingers = new Map();
  const ray = (e) => { const r = canvas.getBoundingClientRect(); v3.set(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2, 0.5).unproject(camera).sub(camera.position).normalize(); return [v3.x, v3.y, v3.z]; };
  /** Where the pointer meets the floor, if it is really floor there. */
  function floorAt(d) { const m = depths.get(cur)?.map; if (!m) return null; const e = eyeOf(cur), p = m.hit(e, d); return d[1] < -0.02 && p[1] < 0.12 ? [p[0], 0, p[2]] : null; }
  function ringAt(d) {
    const e = eyeOf(cur); let best = null, bd = 1;
    for (const id of points[cur].links) {
      const m = rings.get(id), p = m.position, k = m.scale.x * (phone ? 1.1 : 0.75); let q = Infinity;
      if (m.userData.up) { const v = [p.x - e[0], p.y - e[1], p.z - e[2]], t = v[0] * d[0] + v[1] * d[1] + v[2] * d[2]; if (t > 0) q = Math.hypot(v[0] - d[0] * t, v[1] - d[1] * t, v[2] - d[2] * t) / k; }
      else if (d[1] < -0.01) { const t = (p.y - e[1]) / d[1]; q = Math.hypot(e[0] + d[0] * t - p.x, e[2] + d[2] * t - p.z) / k; }
      if (q < bd) { bd = q; best = id; }
    }
    return best;
  }
  function stopAuto() { glide = null; spin = 0; idle = false; if (autop) stopTour(); }
  function down(e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    fingers.set(e.pointerId, [e.clientX, e.clientY]); canvas.setPointerCapture?.(e.pointerId); stopAuto();
    if (fingers.size === 2) { const [a, b] = [...fingers.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), f: tfov }; drag = null; return; }
    drag = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now(), moved: false, v: [] }; vyaw = vpitch = 0;
  }
  function move(e) {
    if (fingers.has(e.pointerId)) fingers.set(e.pointerId, [e.clientX, e.clientY]);
    if (pinch && fingers.size === 2) { const [a, b] = [...fingers.values()]; tfov = clamp(pinch.f * pinch.d / Math.max(20, Math.hypot(a[0] - b[0], a[1] - b[1])), ...FOV); return; }
    if (!drag) { if (e.pointerType === 'mouse' && marksOn && !going) { const d = ray(e), h = ringAt(d); if (h !== hover) { hover = h; dirty = true; if (h) loadPhoto(h, mood, true).catch(() => {}); } spot = floorAt(d); canvas.style.cursor = h || spot ? 'pointer' : 'grab'; } return; }
    const k = (fov * Math.PI / 180) / H, dx = e.clientX - drag.x, dy = e.clientY - drag.y, now = performance.now();
    if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) > 6) drag.moved = true;
    if (gyro) gyroBase += dx * k; else { tyaw += dx * k; tpitch = clamp(tpitch + dy * k, ...PITCH); }
    drag.v.push([now, dx * k, dy * k]); while (drag.v.length && now - drag.v[0][0] > 90) drag.v.shift(); drag.x = e.clientX; drag.y = e.clientY; spot = null; canvas.style.cursor = 'grabbing';
  }
  function up(e) {
    fingers.delete(e.pointerId); if (pinch) { if (fingers.size < 2) pinch = null; drag = null; return; }
    if (!drag) return; const g = drag; drag = null; canvas.style.cursor = 'grab';
    if (g.moved) { const now = performance.now(), v = g.v.filter((q) => now - q[0] < 90); if (v.length > 1 && !gyro) { const s = Math.max(0.03, (now - v[0][0]) / 1000); vyaw = clamp(v.reduce((a, q) => a + q[1], 0) / s, -3.2, 3.2); vpitch = clamp(v.reduce((a, q) => a + q[2], 0) / s, -2, 2); } return; }
    if (!marksOn || going || performance.now() - g.t > 600) return;
    const d = ray(e), hit = ringAt(d); if (hit) { go(hit); return; }
    const m = depths.get(cur)?.map; if (!m) return; const p = m.hit(eyeOf(cur), d), next = bestLink(points, cur, points[cur].links, [p[0], p[2]]); if (next) go(next);
  }
  function wheel(e) { e.preventDefault(); tfov = clamp(tfov + e.deltaY * 0.03, ...FOV); }
  function keydown(e) {
    if (!marksOn || e.target.closest?.('input,textarea,select,[role=dialog]') || e.metaKey || e.ctrlKey || e.altKey) return;
    const k = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' }[e.code]; if (k) { stopAuto(); keys.add(k); e.preventDefault(); return; }
    const back = e.code === 'ArrowDown' || e.code === 'KeyS'; if (!back && e.code !== 'ArrowUp' && e.code !== 'KeyW') return; e.preventDefault(); if (going) return; stopAuto();
    const f = dirOf(yaw + (back ? Math.PI : 0), 0), next = bestLink(points, cur, points[cur].links, [pos.x + f[0] * 2, pos.z + f[2] * 2]); if (next) go(next);
  }
  function keyup(e) { const k = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' }[e.code]; if (k) keys.delete(k); }
  const lost = (e) => { fingers.delete(e.pointerId); drag = null; pinch = null; };
  const events = [[canvas, 'pointerdown', down], [canvas, 'pointermove', move], [canvas, 'pointerup', up], [canvas, 'pointercancel', lost], [canvas, 'pointerleave', () => { spot = null; hover = null; }], [window, 'keydown', keydown], [window, 'keyup', keyup], [window, 'blur', () => keys.clear()]];
  for (const [t, n, f] of events) t.addEventListener(n, f); canvas.addEventListener('wheel', wheel, { passive: false });

  // turning the phone to look around
  const Q = new THREE.Quaternion(), E = new THREE.Euler(), FIX = new THREE.Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2), Z = new THREE.Vector3(0, 0, 1), S = new THREE.Quaternion();
  function orient(e) {
    if (e.alpha == null) return; const r = Math.PI / 180, first = !gyro;
    E.set((e.beta || 0) * r, (e.alpha || 0) * r, -(e.gamma || 0) * r, 'YXZ'); Q.setFromEuler(E).multiply(FIX).multiply(S.setFromAxisAngle(Z, -(screen.orientation?.angle ?? window.orientation ?? 0) * r));
    v3.set(0, 0, -1).applyQuaternion(Q); const a = anglesOf([v3.x, v3.y, v3.z]);
    if (first) gyroBase = yaw - a.yaw; else a.yaw = gyro.yaw + turn(gyro.yaw, a.yaw); gyro = a;
  }
  async function setGyro(on) {
    if (!on) { window.removeEventListener('deviceorientation', orient); gyro = null; return true; }
    try { if (typeof DeviceOrientationEvent?.requestPermission === 'function' && (await DeviceOrientationEvent.requestPermission()) !== 'granted') return false; } catch { return false; }
    gyro = null; window.addEventListener('deviceorientation', orient); await new Promise((r) => setTimeout(r, 700));
    if (!gyro) { window.removeEventListener('deviceorientation', orient); return false; } return true;
  }

  // ---------- the guided visit ----------
  const wait = (s, token) => new Promise((r) => { const t0 = performance.now(), f = () => (autop !== token || performance.now() - t0 > s * 1000 ? r() : requestAnimationFrame(f)); f(); });
  async function tour({ onStep, stops = data.tour } = {}) {
    if (autop) return; const token = autop = {}; keys.clear(); spin = 0; dirty = true;
    for (let i = 0; i < stops.length && autop === token; i++) {
      const id = stops[i], v = lookAngles(id), side = i % 2 ? 1 : -1, begin = { yaw: v.yaw - side * 0.16, pitch: v.pitch };
      while (going && autop === token) await wait(0.05, token);
      if (id === cur) { glideView(begin, 1.4); await wait(1.4, token); } else if (points[cur].links.includes(id)) await go(id, { view: begin, dur: 2.6 }); else await walkTo(id, { view: begin });
      if (autop !== token) break; onStep?.(id, points[id].room); glideView({ yaw: v.yaw + side * 0.2, pitch: v.pitch }, 5.2); await wait(5.0, token);
    }
    if (autop === token) { autop = null; dirty = true; onTourEnd?.(); }
  }
  function stopTour() { if (!autop) return; autop = null; glide = null; dirty = true; onTourEnd?.(); }

  // ---------- begin ----------
  (async () => {
    try { resize(); aim(lookAngles(cur)); tfov = fov = baseFov(); await need(cur, mood); if (disposed) return; put(A, cur, mood); layMarks(); ready = true; dirty = true; if (!reduced()) spin = -0.035; onReady?.(); preload(); onPoint?.(cur); } catch (e) { onError?.(e); }
  })();
  raf = requestAnimationFrame(frame);

  return {
    go, walkTo, tour, stopTour, setGyro, resize,
    /** Start walking: marks, tags and arrows come alive. */
    begin(room) { marksOn = true; stopAuto(); dirty = true; if (room) return this.room(room); return Promise.resolve(); },
    rest() { marksOn = false; hover = null; spot = null; keys.clear(); if (autop) stopTour(); if (!reduced()) spin = -0.035; dirty = true; },
    room(room) { stopAuto(); const id = data.rooms[room]; return id ? walkTo(id, { view: lookAngles(id) }) : Promise.resolve(); },
    look: (p) => { const e = eyeOf(cur); stopAuto(); glideView(anglesOf([p[0] - e[0], p[1] - e[1], p[2] - e[2]]), 1.2); },
    setMood: (m) => go(cur, { md: m, dur: 1.4 }).then((ok) => ok && preload()),
    pause() { cancelAnimationFrame(raf); raf = 0; }, resume() { if (!raf && !disposed) { last = performance.now(); dirty = true; raf = requestAnimationFrame(frame); } },
    /** The current view as a photo file. */
    snapshot() { dirty = true; A.material.uniforms.solid.value = 1; const marksWere = marks.visible; marks.visible = false; camera.position.copy(pos); renderer.setRenderTarget(null); renderer.clear(); renderer.render(sceneA, camera); const u = canvas.toDataURL('image/jpeg', 0.93); marks.visible = marksWere; return u; },
    get touring() { return !!autop; }, get moving() { return !!going; }, get point() { return cur; }, get mood() { return mood; }, get view() { return { yaw, pitch, fov }; }, get position() { return { x: pos.x, z: pos.z, yaw, room: points[cur].room }; },
    get sharp() { return !!cache.get(key(cur, mood))?.full; }, fullSize: FULL,
    dispose() { disposed = true; cancelAnimationFrame(raf); ro.disconnect(); for (const [t, n, f] of events) t.removeEventListener(n, f); canvas.removeEventListener('wheel', wheel); setGyro(false); for (const e of cache.values()) e.tex.dispose(); for (const d of depths.values()) d.geometry.dispose(); rA?.dispose(); rB?.dispose(); renderer.dispose(); },
  };
}
