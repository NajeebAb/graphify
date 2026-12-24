// The real renderer: one room, a few large meshes, light calculated beforehand (lightcore.js), reflections of the room itself.
//   diffuse light   = calculated daylight × its strength now + calculated lamp light × its strength now (+ the sun's own patch, sharp)
//   reflections     = a picture of the room taken from its middle, corrected for where each surface stands; polished floors get an exact mirror image
// A home has several closed rooms (spaces): each has its own picture, and every surface mirrors the one it stands in.
import * as THREE from '/vendor/three.module.min.js';
import { gather } from './gather.js';
import { createBaker } from './bake.js';
import { linear } from './looks.js';

// How light becomes a picture, like a camera does it: deep blacks, straight middle tones, whites that roll off softly instead of turning grey.
// It takes the place of three.js's AgX curve, so that everything that develops a picture (screen.js) uses it.
{
  const key = 'tonemapping_pars_fragment', src = THREE.ShaderChunk[key], from = src.indexOf('vec3 AgXToneMapping('), to = src.indexOf('vec3 NeutralToneMapping(');
  if (!src.includes('hlFilm') && from > 0 && to > from) THREE.ShaderChunk[key] = src.slice(0, from) + `float hlFilm( float x ) { return 1. - exp( - pow( x * 1.29, 1.24 ) * .77 ); }
    vec3 AgXToneMapping( vec3 color ) {
      color = max( color, vec3( 0. ) ) * toneMappingExposure; const vec3 w = vec3( .2126, .7152, .0722 ); float y = dot( color, w );
      vec3 a = vec3( hlFilm( color.r ), hlFilm( color.g ), hlFilm( color.b ) ), b = min( color * hlFilm( y ) / max( y, 1e-5 ), vec3( 1.2 ) );
      a = mix( b, a, .65 ); return clamp( mix( vec3( dot( a, w ) ), a, 1.02 ), 0., 1. );
    }
    ` + src.slice(to);
}

// ---------------- pictures ----------------
const pics = new Map(), loader = new THREE.TextureLoader();
/** A picture from /img/tex, loaded once and kept. kind: 'colour' or 'data' (weaves and reliefs). */
function picture(name, kind) {
  const key = name + kind; if (pics.has(key)) return pics.get(key);
  const p = {}; p.done = new Promise((res) => { p.tex = loader.load(`/img/tex/${name}.webp`, res, undefined, () => { console.warn('picture missing: ' + name); res(); }); });
  p.tex.wrapS = p.tex.wrapT = THREE.RepeatWrapping; p.tex.anisotropy = 8; p.tex.colorSpace = kind === 'colour' ? THREE.SRGBColorSpace : THREE.NoColorSpace; pics.set(key, p); return p;
}
const within = (p, ms) => Promise.race([p, new Promise((r) => setTimeout(r, ms))]);

/** How strong each kind of light is. eve: 0 day - 1 evening; lamps: 0 off - 1 on. */
export function strengths({ eve = 0, lamps = 1 }) {
  const m = (a, b) => a + (b - a) * eve;
  return { N: [m(1, 0.028), m(1, 0.04), m(1, 0.075)], L: m(0.42, 1) * lamps, sun: Math.max(0, 1 - eve * 1.6), exposure: m(1, 1.02) + (1 - lamps) * 0.25, glow: m(0.55, 1) * lamps };
}

const METER = 0.1, BRIGHT = 0.4; // how bright a room should look at least, and at most (see opened)

// centroid: along a surface's edge the light may not be read from beyond that edge (it would show as bright hairlines)
const VERT_HEAD = `#include <common>
  attribute vec2 aLm; attribute vec3 aN, aL; centroid varying vec2 vLm; centroid varying vec3 vBN, vBL, vWp;`;
const DROP = `
  #ifdef DROP
    if (aFx.x >= 0.) { float hk = clamp((uT - aFx.x) / .62, 0., 1.); transformed.y += pow(1. - hk, 3.) * aFx.y; if (hk <= 0.) transformed = vec3(0., -60., 0.); }
  #endif
  `;
const DROP_HEAD = `
  #ifdef DROP
    attribute vec2 aFx; uniform float uT;
  #endif
`;
const FRAG_HEAD = `#include <common>
  uniform sampler2D tN, tL, tFloor; uniform vec3 wN, wL, uLo, uHi, uEye; uniform float uOcc, uFloorOn, uFloorLod, uFloorFine; uniform mat4 mFloor; centroid varying vec2 vLm; centroid varying vec3 vBN, vBL, vWp;`;
// the sun's shadow is looked up only where the sun can shine at all
const SUNLIT = THREE.ShaderChunk.lights_fragment_begin.replaceAll('( directLight.visible && receiveShadow )', '( directLight.visible && receiveShadow && directLight.color.r > 0. && dot( geometryNormal, directLight.direction ) > 0. )');
const ROOM_REFLECTION = `
  /** What the room looks like in the mirrored direction, seen from this very point. */
  vec3 roomSeen(vec3 viewDir, vec3 n, float rough) {
    vec3 r = reflect(-viewDir, n); r = normalize(mix(r, n, rough * rough)); r = inverseTransformDirection(r, viewMatrix);
    vec3 a = (uHi - vWp) / r, b = (uLo - vWp) / r, m = max(a, b); float t = max(.02, min(min(m.x, m.y), m.z));
    return textureCubeUV(envMap, vWp + r * t - uEye, rough).rgb;
  }`;

export function createReal({ renderer, scene, high = true, onChange = () => {} }) {
  const cores = navigator.hardwareConcurrency || 4, threads = Math.max(1, Math.min(high ? 4 : 2, cores - 1)), baker = createBaker({ threads });
  const black = new THREE.DataTexture(new Uint16Array(4), 1, 1, THREE.RGBAFormat, THREE.HalfFloatType); black.needsUpdate = true;
  const u = { tN: { value: black }, tL: { value: black }, tFloor: { value: black }, wN: { value: new THREE.Vector3(1, 1, 1) }, wL: { value: new THREE.Vector3(0.5, 0.5, 0.5) }, 
    uOcc: { value: 1 }, uFloorOn: { value: 0 }, uFloorFine: { value: 0 }, mFloor: { value: new THREE.Matrix4() }, uT: { value: 99 }, uGlow: { value: 1 }, uSky: { value: new THREE.Vector3(1, 1, 1) }, tSky: { value: null }, uCalm: { value: 1 } };
  const sun = new THREE.DirectionalLight('#ffffff', 0); sun.castShadow = true; sun.shadow.mapSize.setScalar(high ? 2048 : 1024); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.012; scene.add(sun, sun.target);

  // ---- the room's reflection, kept as daylight and lamp light, mixed to the present mood ----
  const pmrem = new THREE.PMREMGenerator(renderer), SIZE = high ? 512 : 256, spaces = [];
  /** One closed room: where it is, and its reflection by daylight (n), by lamps (l) and as it is now (env). */
  const spaceAt = (i) => spaces[i] ||= (() => { const sp = { u: { ...u, uLo: { value: new THREE.Vector3() }, uHi: { value: new THREE.Vector3(6.9, 2.75, 7.2) }, uEye: { value: new THREE.Vector3(3.4, 1.5, 3.8) } }, n: null, l: null, env: null }; blank(sp); return sp; })();
  const cubeT = new THREE.WebGLCubeRenderTarget(SIZE, { type: THREE.HalfFloatType, generateMipmaps: false }), cube = new THREE.CubeCamera(0.05, 40, cubeT);
  const mixMat = new THREE.ShaderMaterial({ uniforms: { a: { value: null }, b: { value: null }, wa: { value: new THREE.Vector3() }, wb: { value: 0 } }, depthTest: false, depthWrite: false, toneMapped: false,
    vertexShader: 'varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'uniform sampler2D a, b; uniform vec3 wa; uniform float wb; varying vec2 v; void main() { gl_FragColor = vec4(texture2D(a, v).rgb * wa + texture2D(b, v).rgb * wb, 1.); }' });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mixMat), quadCam = new THREE.Camera(); quad.frustumCulled = false;
  function mixEnv(only = spaces) {
    const w = strengths(light), old = renderer.getRenderTarget(); mixMat.uniforms.wa.value.set(...w.N); mixMat.uniforms.wb.value = w.L;
    for (const sp of only) { mixMat.uniforms.a.value = sp.n.texture; mixMat.uniforms.b.value = sp.l.texture; renderer.setRenderTarget(sp.env); renderer.render(quad, quadCam); }
    renderer.setRenderTarget(old);
  }
  function blank(sp) { // something to compile against before the first picture is taken
    const s = new THREE.Scene(); s.background = new THREE.Color(0.5, 0.5, 0.5); cube.update(renderer, s); sp.n = pmrem.fromCubemap(cubeT.texture); sp.l = pmrem.fromCubemap(cubeT.texture);
    sp.env = sp.n.clone(); sp.env.texture.mapping = THREE.CubeUVReflectionMapping; sp.env.texture.name = 'room'; mixEnv([sp]);
  }
  /** Runs fn with the room lit for its photograph: by daylight alone ('n') or by its lamps alone ('l'), nothing cut away. */
  function posed(k, fn) {
    const n = k === 'n' ? 1 : 0, keep = [u.wN, u.wL, u.uSky].map((x) => x.value.clone()), one = [u.uGlow, u.uFloorOn, u.uT, u.uCalm], old = one.map((x) => x.value), vis = glassGroup.visible, tone = renderer.toneMapping, bright = sun.intensity;
    const off = group.children.filter((m) => m.visible === cutaway(m)); off.forEach((m) => (m.visible = !m.visible)); glassGroup.visible = false; renderer.toneMapping = THREE.NoToneMapping; sun.intensity = 0;
    u.wN.value.setScalar(n * gain[0]); u.wL.value.setScalar((1 - n) * gain[1]); u.uSky.value.setScalar(n * 2.4); u.uGlow.value = 1 - n; u.uFloorOn.value = 0; u.uT.value = 99; u.uCalm.value = 0.25;
    fn(); off.forEach((m) => (m.visible = !m.visible)); glassGroup.visible = vis; renderer.toneMapping = tone; sun.intensity = bright; one.forEach((x, i) => (x.value = old[i])); [u.wN, u.wL, u.uSky].forEach((x, i) => x.value.copy(keep[i]));
  }
  /** Photographs the finished room (each closed room of a home) from its middle, once by daylight and once by lamp light: a list of small steps. */
  function photograph() {
    const steps = [], all = spaces.slice(0, used);
    for (const k of ['n', 'l']) for (const sp of all) { for (let f = 0; f < 6; f++) steps.push(() => posed(k, () => { cube.position.copy(sp.u.uEye.value); cube.updateMatrixWorld(true); const old = renderer.getRenderTarget(); renderer.setRenderTarget(cubeT, f); renderer.render(scene, cube.children[f]); renderer.setRenderTarget(old); })); steps.push(() => { sp[k] = pmrem.fromCubemap(cubeT.texture, sp[k]); }); }
    steps.push(() => { mixEnv(all); onChange(); }); return steps;
  }
  let photo = [];
  function capture(rounds = 1) { photo = []; if (group) for (let i = 0; i < rounds; i++) photograph().forEach((step) => step()); }
  /** The same, spread over the coming frames so that a moving view does not stutter. */
  const captureSoon = () => { photo = group ? photograph() : []; };
  function work(steps = 2) { while (photo.length && steps-- > 0) photo.shift()(); }
  /** Parts shown only while a wall is cut away: the low stubs that stand in for it. */
  const cutaway = (m) => !!m.userData.tag?.startsWith('stub');

  // ---- exact mirror image under a polished floor ----
  const mirrorT = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), FINE = high ? 0.4 : 0.5, mirrorCam = new THREE.PerspectiveCamera(), up = new THREE.Vector3(0, 1, 0), tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(), rot = new THREE.Matrix4();
  u.tFloor.value = mirrorT.texture; u.uFloorFine.value = Math.log2(FINE / 0.625); // drawn small, as the floor blurs it anyway; the same size while moving and when still, so it never jumps
  const FLIP = (v) => { v.y = -v.y; return v; };
  function floorMirror(camera, on = true) {
    if (!on || !floors.length || camera.position.y < 0.05) { u.uFloorOn.value = 0; return; }
    renderer.getSize(size); const w = Math.max(4, Math.round(size.x * FINE)), h = Math.max(4, Math.round(size.y * FINE)); if (mirrorT.width !== w || mirrorT.height !== h) mirrorT.setSize(w, h);
    camera.updateMatrixWorld(); rot.extractRotation(camera.matrixWorld); tmp.set(0, 0, -1).applyMatrix4(rot).add(camera.position);
    mirrorCam.position.copy(FLIP(tmp2.copy(camera.position))); mirrorCam.up.copy(FLIP(up.set(0, 1, 0).applyMatrix4(rot))); mirrorCam.lookAt(FLIP(tmp)); mirrorCam.updateMatrixWorld(); mirrorCam.projectionMatrix.copy(camera.projectionMatrix); mirrorCam.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    u.mFloor.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(mirrorCam.projectionMatrix).multiply(mirrorCam.matrixWorldInverse);
    u.uFloorOn.value = 0; floors.forEach((f) => (f.visible = false)); const old = renderer.getRenderTarget(); renderer.setRenderTarget(mirrorT); renderer.clear(); renderer.render(scene, mirrorCam); renderer.setRenderTarget(old); floors.forEach((f) => (f.visible = true)); u.uFloorOn.value = 1;
  }
  const size = new THREE.Vector2();

  // ---- surfaces ----
  const unseen = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, shadowSide: THREE.DoubleSide });
  const surfaces = new Map(); // look key → material, kept between designs so nothing is compiled twice
  const patch = (m, fn, key) => { m.onBeforeCompile = fn; m.customProgramCacheKey = () => key; };
  const lodOf = (l) => Math.max(0, Math.log2(1 + (l.ro || 0) * 60) - 1.6); // how blurred a floor's mirror image is
  function surface(l, drop, space = 0) {
    const sp = spaceAt(space), key = JSON.stringify(l) + drop + space; if (surfaces.has(key)) return surfaces.get(key);
    const m = new THREE.MeshStandardMaterial({ roughness: l.ro, metalness: l.me || 0, side: l.both ? THREE.DoubleSide : THREE.FrontSide, shadowSide: THREE.DoubleSide, envMap: sp.env.texture }), waits = [];
    m.color.setRGB(...(l.c ? linear(l.c) : [1, 1, 1]));
    if (l.t) { const p = picture(l.t, l.cloth ? 'data' : 'colour'); m.map = p.tex; waits.push(p.done); }
    if (l.hs && (high || /^(floor|panel)/.test(l.h || ''))) { const p = l.h ? picture(l.h, 'data') : picture(l.t, 'data'); m.bumpMap = p.tex; m.bumpScale = l.hs * 6; waits.push(p.done); }
    if (l.cut) m.alphaTest = l.cut;
    const floor = !!l.floor, cloth = !!l.cloth; m.defines = { ...m.defines, ...(drop ? { DROP: 1 } : {}), ...(floor ? { FLOOR: 1 } : {}), ...(cloth ? { CLOTH: 1 } : {}) };
    patch(m, (s) => {
      Object.assign(s.uniforms, sp.u, { uFloorLod: { value: lodOf(l) } });
      s.vertexShader = s.vertexShader.replace('#include <common>', VERT_HEAD + DROP_HEAD).replace('#include <begin_vertex>', `vec3 transformed = position; vLm = aLm; vBN = aN; vBL = aL; vWp = position;${DROP}`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', FRAG_HEAD).replace('#include <envmap_physical_pars_fragment>', '#include <envmap_physical_pars_fragment>' + ROOM_REFLECTION)
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n{ vec3 hv = normalize(vViewPosition); float hd = dot(normal, hv); if (hd < .04) normal = normalize(normal + hv * (.04 - hd)); }')
        .replace('#include <lights_fragment_begin>', SUNLIT).replace('#include <map_fragment>', cloth ? 'diffuseColor.rgb *= .32 + 1.36 * texture2D(map, vMapUv).r;' : '#include <map_fragment>')
        .replace('#include <lights_fragment_maps>', `
          vec3 bN = vLm.x >= 0. ? texture2D(tN, vLm).rgb : vBN, bL = vLm.x >= 0. ? texture2D(tL, vLm).rgb : vBL, baked = max(bN, 0.) * wN + max(bL, 0.) * wL;
          irradiance += baked * PI;
          vec3 seen = roomSeen(geometryViewDir, geometryNormal, material.roughness);
          seen *= clamp(dot(baked, vec3(.3333)) * uOcc, .08, 1.);
          #ifdef FLOOR
            { vec4 q = mFloor * vec4(vWp, 1.); vec2 p = q.xy / q.w + (geometryNormal - normalize(vNormal)).xy * .05; float d = max(0., uFloorLod + uFloorFine); vec2 e = exp2(d) * .5 / vec2(textureSize(tFloor, 0));
              vec3 f = (textureLod(tFloor, p + e, d).rgb + textureLod(tFloor, p - e, d).rgb + textureLod(tFloor, p + vec2(e.x, -e.y), d).rgb + textureLod(tFloor, p + vec2(-e.x, e.y), d).rgb) * .25; seen = mix(seen, f, uFloorOn); }
          #endif
          radiance += seen;`)
        .replace('#include <opaque_fragment>', cloth ? 'outgoingLight += diffuseColor.rgb * baked * .22 * pow(1. - saturate(dot(geometryNormal, geometryViewDir)), 3.);\n#include <opaque_fragment>' : '#include <opaque_fragment>')
        .replace('#include <dithering_fragment>', 'gl_FragColor.rgb = min(gl_FragColor.rgb, vec3(24.));\n#include <dithering_fragment>');
    }, 'hl' + [drop, floor, cloth, !!m.map, !!m.bumpMap].join());
    const rec = { m, waits: Promise.all(waits) }; surfaces.set(key, rec); return rec;
  }
  /** Lamps, the garden outside, panes of glass and sheer curtains: drawn by their own small shaders. */
  function plain(l, kind, drop, space = 0) {
    const sp = spaceAt(space), key = kind + JSON.stringify(l) + drop + space; if (surfaces.has(key)) return surfaces.get(key); let m, waits = [];
    const vertexShader = `${DROP_HEAD} varying vec3 vWp, vNo; void main() { vec3 transformed = position; ${DROP} vWp = transformed; vNo = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(transformed, 1.); }`, end = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n', defines = drop ? { DROP: 1 } : {};
    if (l.frost) m = new THREE.ShaderMaterial({ uniforms: u, defines, vertexShader, // daylight behind frosted glass, a little brighter towards its middle
      fragmentShader: `uniform vec3 uSky; varying vec3 vWp, vNo; void main() { float k = abs(dot(normalize(vNo), normalize(cameraPosition - vWp))); gl_FragColor = vec4(uSky * vec3(.78, .87, .98) * (.72 + .28 * k) * 2.1, 1.); ${end} }` });
    else if (l.sky) {
      const p = picture(high ? 'garden-band' : 'garden', 'colour'); p.tex.wrapT = THREE.ClampToEdgeWrapping; p.tex.generateMipmaps = false; p.tex.minFilter = THREE.LinearFilter; p.tex.anisotropy = 1; u.tSky.value = p.tex; waits.push(p.done);
      m = new THREE.ShaderMaterial({ uniforms: u, defines, vertexShader, fragmentShader: `uniform sampler2D tSky; uniform vec3 uSky; uniform float uCalm; varying vec3 vWp, vNo; void main() { vec3 d = normalize(vWp - cameraPosition); vec2 p = vec2(atan(d.z, d.x) * .15915494 + .62, asin(clamp(d.y, -1., 1.)) * .31830989 * ${high ? '2.' : '1.'} + .5);
        vec3 c = textureLod(tSky, p, 0.).rgb; c = mix(vec3(dot(c, vec3(.3, .55, .15)) * 1.25), c, uCalm); gl_FragColor = vec4(c * uSky * 6.2, 1.); ${end} }` });
    } else if (l.em) {
      const c = l.em.c.map((x) => x * l.em.v); m = new THREE.ShaderMaterial({ uniforms: { ...u, uC: { value: new THREE.Vector3(...c) }, uDay: { value: l.em.day } }, defines, vertexShader,
        fragmentShader: `uniform vec3 uC; uniform float uGlow; varying vec3 vWp, vNo; void main() { float k = abs(dot(normalize(vNo), normalize(cameraPosition - vWp))); gl_FragColor = vec4(uC * (.06 + uGlow) * (.55 + .45 * k), 1.); ${end} }` });
    } else if (l.flat) { // the model of a home seen from outside: evenly lit, a little darker on the shaded sides
      m = new THREE.ShaderMaterial({ uniforms: { ...u, uC: { value: new THREE.Vector3(...linear(l.c)) } }, defines, vertexShader, side: l.both ? THREE.DoubleSide : THREE.FrontSide,
        fragmentShader: `uniform vec3 uC, wN, wL; varying vec3 vWp, vNo; void main() { vec3 n = normalize(vNo); gl_FragColor = vec4(uC * (wN * 1.7 + wL * .2) * (.62 + .3 * max(n.y, 0.) + .16 * max(n.z, 0.) + .06 * n.x), 1.); ${end} }` });
    } else if (l.sheer) m = new THREE.ShaderMaterial({ uniforms: u, defines, vertexShader, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      fragmentShader: `uniform vec3 wN, wL; varying vec3 vWp, vNo; void main() { float k = abs(dot(normalize(vNo), normalize(cameraPosition - vWp))); gl_FragColor = vec4((wN * 1.5 + wL * .35) * vec3(.93, .9, .85), mix(.86, .42, k)); ${end} }` });
    else { // glass: nearly invisible, it only adds what it mirrors
      m = new THREE.MeshStandardMaterial({ color: 0, roughness: 0.03, metalness: 0, transparent: true, depthWrite: false, side: THREE.DoubleSide, envMap: sp.env.texture, premultipliedAlpha: true }); m.defines = { ...m.defines, ...defines };
      patch(m, (s) => {
        Object.assign(s.uniforms, sp.u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;' + DROP_HEAD).replace('#include <begin_vertex>', `vec3 transformed = position; vWp = position;${DROP}`);
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uLo, uHi, uEye; varying vec3 vWp;').replace('#include <envmap_physical_pars_fragment>', '#include <envmap_physical_pars_fragment>' + ROOM_REFLECTION).replace('#include <lights_fragment_maps>', 'radiance += min(roomSeen(geometryViewDir, geometryNormal, .03), vec3(2.2));')
          .replace('#include <opaque_fragment>', `gl_FragColor = vec4(outgoingLight * ${l.dim ? '.7' : '1.6'}, ${(l.dim || 0.035).toFixed(3)} + .5 * pow(1. - saturate(abs(dot(geometryNormal, geometryViewDir))), 5.));`).replace('#include <premultiplied_alpha_fragment>', '');
      }, 'hlglass' + drop + (l.dim || ''));
    }
    const rec = { m, waits: Promise.all(waits) }; surfaces.set(key, rec); return rec;
  }

  // ---- the room now on show ----
  let group = null, glassGroup = null, floors = [], used = 1, result = null, shown = null, light = { eve: 0, lamps: 1 }, token = 0, gain = [1, 1], sign = '', sunMax = 0;
  spaceAt(0);
  function setLight(x) {
    light = { ...x }; const w = strengths(light); u.wN.value.set(...w.N).multiplyScalar(gain[0]); u.wL.value.setScalar(w.L * gain[1]); u.uGlow.value = w.glow; u.uSky.value.set(...w.N);
    u.uOcc.value = 2.4 / Math.max(0.02, level[0] * (w.N[0] + w.N[1] + w.N[2]) / 3 + level[1] * w.L); sun.intensity = sunMax * w.sun; base = w.exposure * tone * (metered ? opened(w) : 1); renderer.toneMappingExposure = base * iris; mixEnv(); onChange();
  }
  /** Like a photographer's meter: how bright the whole room looks, its colours included, and how far to open up for a dark one or close down for one all in white. A room in between stays as it is. */
  function roomBrightness(w) {
    const sc = result?.sc, full = result?.full; if (!sc || !full || !full.length) return 0; const { points, size } = metering(sc), kN = w.N[1] * gain[0], kL = w.L * gain[1]; let sum = 0, all = 0;
    for (let k = 0; k < points.length; k++) { const i = points[k], v = full[i * 6 + 1] * kN + full[i * 6 + 4] * kL; if (v > 0) sum += Math.sqrt(v * shadeOf(sc)[i]) * size[k]; all += size[k]; }
    return all ? (sum / all) ** 2 : 0;
  }
  const opened = (w) => { const seen = roomBrightness(light.lamps < 1 ? { ...w, L: strengths({ ...light, lamps: 1 }).L } : w); return !seen ? 1 : seen > BRIGHT ? Math.max(0.7, (BRIGHT / seen) ** 0.5) : Math.min(4, Math.max(1, (METER / seen) ** 0.5)); };
  /** How much light the surface at each measured point gives back (0-1). */
  const shades = new WeakMap(), shadeOf = (sc) => {
    let a = shades.get(sc); if (a) return a; shades.set(sc, a = new Float32Array(sc.phase.length)); const lum = (c, i) => 0.2126 * c[i] + 0.7152 * c[i + 1] + 0.0722 * c[i + 2];
    for (let c = 0; c * 8 < sc.chart.length; c++) { const q = c * 8, from = sc.chart[q]; a.fill(lum(sc.chartAlbedo, c * 3), from, from + sc.chart[q + 1] * sc.chart[q + 2]); }
    for (let j = 0; j < sc.triSample.length; j++) a[sc.triSample[j]] = lum(sc.triAlbedo, Math.floor(j / 3) * 3); return a;
  };
  /** A few thousand points spread over the flat surfaces, each with the area it stands for. */
  const meters = new WeakMap(), metering = (sc) => {
    let m = meters.get(sc); if (m) return m; const points = [], size = [], step = Math.max(1, Math.floor(sc.texels / 5000)) | 1; let next = 0;
    for (let q = 0; q < sc.chart.length; q += 8) { const from = sc.chart[q], to = from + sc.chart[q + 1] * sc.chart[q + 2]; for (; next < to; next += step) { points.push(next); size.push(sc.chart[q + 5] * sc.chart[q + 6]); } }
    meters.set(sc, m = { points, size }); return m;
  };
  /** How much light falls on what the camera looks at, and how much of it the colours there give back (a few hundred points, the near ones counting most). */
  function lightAhead(camera, space = 0) {
    const s = result?.sc?.sample, full = result?.full; if (!s || !full) return { light: 0, back: 1 };
    const shade = shadeOf(result.sc), n = result.sc.phase.length, step = Math.max(1, Math.floor(n / 9001)) | 1, e = camera.matrixWorld.elements, [px, py, pz] = [e[12], e[13], e[14]], [dx, dy, dz] = [-e[8], -e[9], -e[10]], wide = Math.cos(Math.min(1.2, Math.atan(Math.tan(camera.fov * Math.PI / 360) * Math.max(1, camera.aspect)))), lo = spaceAt(space).u.uLo.value, hi = spaceAt(space).u.uHi.value;
    const kN = u.wN.value.y, kL = u.wL.value.y; let sum = 0, seen = 0, all = 0;
    for (let i = 0; i < n; i += step) {
      const o = i * 6, x = s[o] - px, y = s[o + 1] - py, z = s[o + 2] - pz; if (s[o] < lo.x || s[o] > hi.x) continue;
      const d = Math.hypot(x, y, z) || 1, face = -(x * s[o + 3] + y * s[o + 4] + z * s[o + 5]) / d; if (face <= 0 || (x * dx + y * dy + z * dz) / d < wide) continue;
      const w = face / (d * d + 0.6), v = full[i * 6 + 1] * kN + full[i * 6 + 4] * kL; if (v <= 0) continue; sum += Math.sqrt(v) * w; seen += Math.sqrt(v * shade[i]) * w; all += w;
    }
    return all ? { light: (sum / all) ** 2, back: (seen / sum) ** 2 } : { light: 0, back: 1 };
  }
  let base = 1, iris = 1;
  /** The eye getting used to a darker or brighter corner, and opening up further for dark colours. want: the light it likes to see (0: no change). Returns whether the picture changed. */
  function adapt(camera, space, want, dt) {
    const { light: seen, back } = want ? lightAhead(camera, space) : { light: 0 }, to = seen ? Math.min(1.35, Math.max(0.95, (want / seen) ** 0.6)) * Math.min(1.5, Math.max(1, (0.18 / back) ** 0.5)) * (tones[space] || 1) : 1, next = iris + (to - iris) * (1 - Math.exp(-dt / 0.45)); if (Math.abs(next - iris) < 0.002) return false;
    iris = next; renderer.toneMappingExposure = base * iris; return true;
  }
  let tones = [], metered = false, tone = 1, level = [1, 0.5]; // usual brightness of the room by daylight and by lamps: reflections fade in places much darker than that
  /** The light on curved parts, evened out between neighbouring corners. */
  function evenLone(src, { spots, web, probe }) {
    let a = new Float32Array(spots * 6), n = new Float32Array(spots); for (let s = 0; s < spots; s++) for (let k = 0; k < 6; k++) a[s * 6 + k] = src[probe[s] * 6 + k];
    for (let r = 0; r < 3; r++) { const b = a.map((x) => x * 1.5); n.fill(1.5); for (let t = 0; t < web.length; t += 3) { const p = web[t], q = web[t + 1], w = web[t + 2]; if (p === q || q === w || w === p) continue; n[p] += 2; n[q] += 2; n[w] += 2; for (let k = 0; k < 6; k++) { const x = a[p * 6 + k], y = a[q * 6 + k], z = a[w * 6 + k]; b[p * 6 + k] += y + z; b[q * 6 + k] += x + z; b[w * 6 + k] += x + y; } } for (let s = 0; s < spots; s++) for (let k = 0; k < 6; k++) b[s * 6 + k] /= n[s]; a = b; }
    return a;
  }
  const spreadLone = () => { const src = evenLone(result.lone, shown), spot = shown.spot; for (const m of group.children) { const L = m.userData.lone; if (!L?.length) continue; const n = m.geometry.attributes.aN, l = m.geometry.attributes.aL; for (let i = 0; i < L.length; i += 2) { const a = L[i] * 3, b = spot[L[i + 1]] * 6; for (let k = 0; k < 3; k++) { n.array[a + k] = src[b + k]; l.array[a + k] = src[b + 3 + k]; } } n.needsUpdate = l.needsUpdate = true; } };
  function showLight() { u.tN.value = result.N; u.tL.value = result.L; gain = result.gain; level = result.means[1] || level; spreadLone(); setLight(light); }

  /**
   * Builds the room from a scene made with createPalette(): root holds plain meshes whose materials carry looks.
   * room: { lo, hi, eye, windows, sun: { dir, c }, spaces?: [{ lo, hi, eye, tone? }] }; spaceOf(mesh) → which space it stands in. Resolves true once it is on show, false when a newer one took over.
   */
  async function mount(root, { room, cell = high ? 0.035 : 0.055, passes = high ? 14 : 8, tagOf = () => '', spaceOf = null, dropOf, first = high ? 2 : 1, wait = 9000, target = null, camera }) {
    const id = ++token, look = (m) => m.userData.look || null, tag = spaceOf ? (o) => `${spaceOf(o)}|${tagOf(o)}` : (o) => `0|${tagOf(o)}`, part = (t) => { const i = t.indexOf('|'); return [+t.slice(0, i), t.slice(i + 1)]; };
    const g = gather(root, look, { cell, bounds: [...room.lo, ...room.hi], windows: room.windows, sun: room.sun, tagOf: tag, dropOf }), drop = !!dropOf, next = new THREE.Group(), panes = new THREE.Group(), under = [], waits = [];
    for (const { look: l, tag: t, geo, lone } of g.meshes) { const [space, tag] = part(t), s = surface(l, drop, space), m = new THREE.Mesh(geo, s.m); waits.push(s.waits); m.castShadow = m.receiveShadow = true; m.userData = { tag, lone, look: l }; if (l.floor) under.push(m); next.add(m); }
    for (const [list, kind] of [[g.glow, 'glow'], [g.glass, 'glass']]) for (const { look: l, tag: t, geo } of list) { const [space, tag] = part(t), s = plain(l, kind, drop, space), m = new THREE.Mesh(geo, s.m); waits.push(s.waits); m.userData = { tag, look: l }; m.castShadow = !!l.flat; if (kind === 'glass') { m.renderOrder = 5; panes.add(m); } else next.add(m); }
    if (room.sun) for (const [lo, hi] of [[[-0.4, room.hi[1] - 0.02, -0.4], [room.hi[0] + 0.4, room.hi[1] + 0.3, room.hi[2] + 0.4]], [[-0.4, -0.2, -0.4], [0.015, room.hi[1], room.hi[2] + 0.4]], [[room.hi[0] - 0.015, -0.2, -0.4], [room.hi[0] + 0.4, room.hi[1], room.hi[2] + 0.4]]]) { // ceiling and side walls with real thickness, for the sun's shadow only: thin ones let light in along the corners
      const s = hi.map((x, i) => x - lo[i]), m = new THREE.Mesh(new THREE.BoxGeometry(...s).translate(...lo.map((x, i) => x + s[i] / 2)), unseen); m.castShadow = true; next.add(m); }
    for (const m of [...next.children, ...panes.children]) { m.matrixAutoUpdate = false; m.frustumCulled = false; }
    let h = g.sc.texels * 31 + g.counts.verts; for (let i = 0; i < g.sc.box.length; i += 5) h = (h * 33 + Math.round(g.sc.box[i] * 2000)) | 0; const same = shown && sign === `${h}/${g.sc.atlas}`; sign = `${h}/${g.sc.atlas}`;
    let ready; const lit = new Promise((r) => (ready = r));
    const onPass = (r) => {
      if (id !== token) return; if (r.pass >= first || r.pass >= r.passes) ready();
      if (group === next && r === result) { showLight(); if (r.pass === 3 || r.pass === 6 || r.pass >= r.passes) captureSoon(); }
    };
    let r = result; if (same && baker.recolour(result, g.sc, passes, onPass)) ready(); else r = baker.start(g.sc, passes, onPass);
    if (camera) { // compile in the background, for the picture on screen and for the reflections, instead of freezing the first frame
      const all = new THREE.Group(); all.add(...next.children, ...panes.children); const jobs = []; for (const t of [target || null, ...(target ? [] : [cubeT])]) { renderer.setRenderTarget(t); jobs.push(renderer.compileAsync(all, camera, scene)); } renderer.setRenderTarget(null);
      for (const m of [...all.children]) (m.renderOrder ? panes : next).add(m); waits.push(Promise.all(jobs).catch((e) => console.warn('compile', e)));
    }
    await within(Promise.all([lit, ...waits]), wait); if (id !== token) { if (r !== result) r.dispose(); next.children.concat(panes.children).forEach((m) => m.geometry.dispose()); return false; }
    // swap
    const old = group, oldPanes = glassGroup, oldR = result; group = next; glassGroup = panes; floors = under; result = r; shown = g; scene.add(group, glassGroup);
    if (old) { scene.remove(old, oldPanes); [...old.children, ...oldPanes.children].forEach((m) => m.geometry.dispose()); } if (oldR && oldR !== r) oldR.dispose();
    const all = room.spaces || [room]; used = all.length; metered = !!room.metered; tone = room.exposure || 1; tones = all.map((sp) => sp.tone || 1); all.forEach(({ lo, hi, eye }, i) => { const sp = spaceAt(i).u; sp.uLo.value.set(...lo); sp.uHi.value.set(...hi); sp.uEye.value.set(...eye); }); hidden.forEach((t) => api.show(t, false));
    if (room.sun) { const d = room.sun.dir, c = [(room.lo[0] + room.hi[0]) / 2, 0.6, (room.lo[2] + room.hi[2]) / 2], R = Math.hypot(room.hi[0] - room.lo[0], room.hi[2] - room.lo[2]) / 2 + 0.6, k = Math.max(...room.sun.c); sun.position.set(c[0] + d[0] * 12, c[1] + d[1] * 12, c[2] + d[2] * 12); sun.target.position.set(...c); sun.target.updateMatrixWorld(); sun.color.setRGB(...room.sun.c.map((x) => x / k)); sunMax = k * Math.PI; Object.assign(sun.shadow.camera, { left: -R, right: R, top: R, bottom: -R, near: 0.5, far: 24 }); sun.shadow.camera.updateProjectionMatrix(); } else sunMax = 0;
    renderer.shadowMap.needsUpdate = true; if (result.pass || same) showLight(); else setLight(light); if (same) captureSoon(); else capture(2);
    return true;
  }

  const hidden = new Set();
  const api = {
    mount, setLight, capture, adapt, lightAhead, get brightness() { return roomBrightness(strengths(light)); }, uniforms: u, get group() { return group; }, get counts() { return shown?.counts; }, get pass() { return result?.pass || 0; }, get settled() { return !baker.busy && !photo.length; }, get photographed() { return !photo.length; }, work,
    /** Before each frame: the floor's mirror image. */
    prepare: floorMirror,
    set clock(t) { u.uT.value = t; }, get clock() { return u.uT.value; },
    /** Shows or hides everything with this tag (cut-away walls). */
    show(tag, on) { if (on) hidden.delete(tag); else hidden.add(tag); for (const g of [group, glassGroup]) if (g) for (const m of g.children) if (m.userData.tag === tag && m.visible !== on) { m.visible = on; } },
    /** Raises everything whose tag matches out of the floor: k from 0 to 1. */
    rise(tags, k) { for (const g of [group, glassGroup]) if (g) for (const m of g.children) if (tags.test(m.userData.tag || '')) { m.scale.y = k; m.updateMatrix(); } },
    dispose() { token++; baker.dispose(); surfaces.forEach(({ m }) => m.dispose()); [group, glassGroup].forEach((g) => g?.children.forEach((m) => m.geometry.dispose())); spaces.forEach((sp) => [sp.n, sp.l, sp.env].forEach((t) => t.dispose())); photo = []; [cubeT, mirrorT].forEach((t) => t.dispose()); pmrem.dispose(); quad.geometry.dispose(); mixMat.dispose(); result?.dispose(); },
  };
  return api;
}
