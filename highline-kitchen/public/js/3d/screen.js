// Puts the room on the screen. While the view moves, one light picture per frame, as fine as the device keeps up with (pace.js).
// As soon as it stands still, a full-sharpness picture is made: many pictures, each a fraction of a pixel to the side, averaged,
// so that thin edges (door gaps, brass frames, folded cloth) look as smooth as in a photograph. The glow around lamps, the film curve and a last fine grain
// against banding are added here too, the same in both.
import * as THREE from '/vendor/three.module.min.js';
import { FullScreenQuad } from '/vendor/addons/postprocessing/Pass.js';
import { createPace } from './pace.js';

const van = (i, b) => { let f = 1, r = 0; for (; i > 0; i = Math.floor(i / b)) { f /= b; r += f * (i % b); } return r; };
/** Where each picture sits inside the pixel: spread evenly, the first in the middle. */
export const SPOTS = Array.from({ length: 16 }, (_, i) => (i ? [van(i, 2) - 0.5, van(i, 3) - 0.5] : [0, 0]));
const SHOW = 4, CALM = 130; // the sharp picture replaces the light one once this many are averaged, this long (ms) after the last movement

const HEAD = 'precision highp float; varying vec2 v; uniform sampler2D map;';
const GRAIN = 'float grain() { return (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255.; }';
const pass = (fragmentShader, uniforms = {}, more = {}) => new FullScreenQuad(new THREE.RawShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { map: { value: null }, ...uniforms }, fragmentShader: HEAD + fragmentShader,
  vertexShader: 'precision highp float; attribute vec3 position; attribute vec2 uv; varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0., 1.); }', ...more }));

/** The finest ratio a w x h picture (CSS pixels) may have: the screen's own, within what the memory of the device can take. */
export const sharpRatio = (w, h, dpr, high) => Math.max(0.5, Math.min(dpr, high ? 2 : 2.5, Math.sqrt((high ? 4.4e6 : 2e6) / Math.max(1, w * h))));
/** The ratios used while moving, coarse to fine, and where to start. */
export function movingRatios(dpr, high) { const max = Math.min(dpr, high ? 1.5 : 2), steps = [0.6, 0.75, 0.9, 1, 1.25, 1.5, 1.75, 2].filter((x) => x <= max + 0.01), from = high ? 1 : 1.5; return { steps, start: steps.filter((x) => x <= from).length - 1 }; }

/**
 * prepare(camera, lite) runs before every picture (the floor's mirror image). frame(now): a picture of a moving view. rest(now): call it on frames where nothing moved;
 * refresh(): something other than the view changed (the light got better): the sharp picture is made anew while the old one stays up.
 */
export function createScreen({ renderer, scene, camera, high, prepare = () => {} }) {
  const gl = renderer.getContext(), hdr = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float')), dpr = window.devicePixelRatio || 1;
  const target = (more = {}) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, ...more });
  const move = target({ samples: 4 }), glow = { strength: 0, threshold: 3 }, pace = createPace(movingRatios(dpr, high));
  const plain = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false }); // the developed light picture, before it is stretched over the canvas
  let still = null, sum = null, chain = [], w = 0, h = 0, n = 0, calm = 0, last = 0, tired = 0, sharp = 1, finest = 1;

  const bright = pass(`uniform float th; uniform vec2 px; void main() { vec3 c = vec3(0.); for (int i = 0; i < 4; i++) { vec2 o = vec2(i == 0 || i == 3 ? -1. : 1., i < 2 ? -1. : 1.) * px; vec3 s = min(texture2D(map, v + o).rgb, vec3(30.)); float l = dot(s, vec3(.2126, .7152, .0722)); c += s * smoothstep(th, th * 1.4, l) / (1. + l * .04); } gl_FragColor = vec4(c * .25, 1.); }`, { th: { value: 3 }, px: { value: new THREE.Vector2() } });
  const down = pass('uniform vec2 px; void main() { gl_FragColor = vec4((texture2D(map, v) * 4. + texture2D(map, v + px) + texture2D(map, v - px) + texture2D(map, v + vec2(px.x, -px.y)) + texture2D(map, v - vec2(px.x, -px.y))).rgb / 8., 1.); }', { px: { value: new THREE.Vector2() } });
  const upw = pass('uniform vec2 px; void main() { vec3 c = (texture2D(map, v + vec2(px.x, 0.)) + texture2D(map, v - vec2(px.x, 0.)) + texture2D(map, v + vec2(0., px.y)) + texture2D(map, v - vec2(0., px.y))).rgb; c += 2. * (texture2D(map, v + px * .5) + texture2D(map, v - px * .5) + texture2D(map, v + vec2(px.x, -px.y) * .5) + texture2D(map, v - vec2(px.x, -px.y) * .5)).rgb; gl_FragColor = vec4(c / 12., 1.); }',
    { px: { value: new THREE.Vector2() } }, { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
  const film = pass(`uniform sampler2D halo; uniform float k, part, fine; ${GRAIN}
    #include <tonemapping_pars_fragment>
    #include <colorspace_pars_fragment>
    void main() { vec3 c = texture2D(map, v).rgb; if (k > 0.) c += texture2D(halo, v).rgb * k; c = sRGBTransferOETF(vec4(AgXToneMapping(c), 1.)).rgb; gl_FragColor = vec4(c + grain() * fine, part); }`, { halo: { value: null }, k: { value: 0 }, part: { value: 1 }, fine: { value: 1 }, toneMappingExposure: { value: 1 } }, { transparent: true });
  const copy = pass(`${GRAIN} void main() { gl_FragColor = vec4(texture2D(map, v).rgb + grain(), 1.); }`);
  const passes = [bright, down, upw, film, copy];

  const put = (quad, from, to, clear = false) => { const auto = renderer.autoClear; renderer.autoClear = clear; quad.material.uniforms.map.value = from; renderer.setRenderTarget(to); quad.render(renderer); renderer.setRenderTarget(null); renderer.autoClear = auto; };
  function halo(from) { // bright spots only, blurred wide in a few small steps
    if (!glow.strength) return; const u = bright.material.uniforms; u.th.value = glow.threshold; u.px.value.set(1 / from.width, 1 / from.height); put(bright, from.texture, chain[0]);
    for (let i = 1; i < chain.length; i++) { down.material.uniforms.px.value.set(1 / chain[i - 1].width, 1 / chain[i - 1].height); put(down, chain[i - 1].texture, chain[i]); }
    for (let i = chain.length - 1; i > 0; i--) { upw.material.uniforms.px.value.set(1 / chain[i].width, 1 / chain[i].height); put(upw, chain[i].texture, chain[i - 1]); }
  }
  /** One picture of the scene, x/y of a pixel to the side, developed onto `to` with weight part. */
  function shoot(rt, to, x = 0, y = 0, part = 1) {
    const off = x || y; if (off) camera.setViewOffset(rt.width, rt.height, x, y, rt.width, rt.height);
    prepare(camera, pace.weak); renderer.setRenderTarget(rt); renderer.render(scene, camera); renderer.setRenderTarget(null); if (off) camera.clearViewOffset();
    halo(rt); const u = film.material.uniforms; u.halo.value = chain[0].texture; u.k.value = glow.strength; u.part.value = part; u.fine.value = to ? 0 : 1; u.toneMappingExposure.value = renderer.toneMappingExposure; put(film, rt.texture, to);
  }
  // Work handed to the graphics chip and not finished yet. Without this a slow chip gets a queue of pictures, and the view answers late to every touch.
  let queue = [];
  function waiting(now = performance.now()) { queue = queue.filter((q) => { if (now - q.at < 6000 && gl.clientWaitSync(q.sync, 0, 0) === gl.TIMEOUT_EXPIRED) return true; gl.deleteSync(q.sync); if (q.sharp) tired = now - q.at > 90 ? tired + 1 : 0; return false; }); return queue.length; }
  function mark(sharp = false) { const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); if (sync) { gl.flush(); queue.push({ sync, at: performance.now(), sharp }); } }
  const fit = (rt, ratio) => { const a = Math.max(4, Math.round(w * ratio)), b = Math.max(4, Math.round(h * ratio)); if (rt.width !== a || rt.height !== b) rt.setSize(a, b); return rt; };

  /** Returns false when the chip is still two pictures behind: ask again on the next frame. */
  function frame(now = performance.now(), timed = true) {
    if (waiting(now) > 1) return false;
    if (last && timed) pace.tick(now - last); last = now; calm = now; n = 0;
    if (!hdr) { prepare(camera, pace.weak); renderer.render(scene, camera); mark(); return true; }
    const k = Math.min(pace.ratio, finest); if (k > finest * 0.8) shoot(fit(move, k), null); else { shoot(fit(move, k), fit(plain, k)); put(copy, plain.texture, null); }
    mark(); return true;
  }
  function add() { still ||= target(); sum ||= target({ depthBuffer: false }); fit(still, sharp); fit(sum, sharp); const [x, y] = SPOTS[n]; shoot(still, sum, x, y, 1 / (n + 1)); n++; }
  function rest(now = performance.now()) {
    last = 0; if (!hdr || n >= SPOTS.length || now - calm < CALM || waiting(now)) return false;
    if (tired > 2 && sharp > pace.ratio) { sharp = Math.max(pace.ratio, sharp * 0.75); tired = 0; n = 0; } // too much for this device: a little less sharp, so that it answers at once when touched
    add(); if (n >= SHOW) put(copy, sum.texture, null); mark(true); return true;
  }
  /** Draws the new room once, tiny, in both ways: graphics drivers finish their shaders at the first draw, and that should happen before the room is on show. */
  async function warm() {
    if (!hdr) return; still ||= target(); for (const rt of [move, still]) { rt.setSize(4, 4); prepare(camera, pace.weak); renderer.setRenderTarget(rt); renderer.render(scene, camera); } renderer.setRenderTarget(null); mark();
    for (const t = performance.now(); waiting() && performance.now() - t < 3500;) await new Promise((r) => setTimeout(r, 16));
  }
  return {
    warm, frame, rest, waiting, mark, refresh() { n = 0; },
    /** The sharp picture at once, for snapshots, as fine as the canvas itself. */
    finish(count = 10) { if (!hdr) { prepare(camera, pace.weak); renderer.render(scene, camera); return; } const usual = sharp; sharp = finest; n = 0; while (n < count) add(); put(copy, sum.texture, null); sharp = usual; if (usual !== finest) n = SPOTS.length; },
    resize(cw, ch) {
      w = cw; h = ch; finest = sharp = sharpRatio(w, h, dpr, high); renderer.setPixelRatio(finest); renderer.setSize(w, h, false); n = 0; tired = 0;
      const first = !chain.length, k = 0.3; chain.forEach((t) => t.dispose()); chain = Array.from({ length: Math.max(2, Math.min(5, Math.floor(Math.log2(Math.min(w, h) * k)) - 2)) }, (_, i) => { const t = target({ depthBuffer: false }); t.setSize(Math.max(2, Math.round((w * k) / 2 ** i)), Math.max(2, Math.round((h * k) / 2 ** i))); return t; });
      if (first && hdr) { for (const q of passes) put(q, move.texture, chain[0]); } // their shaders are finished now, while the chip has nothing else to do
    },
    glow, hdr, get target() { return hdr ? move : null; }, get done() { return !hdr || n >= SPOTS.length; }, get ratio() { return Math.min(pace.ratio, finest); }, get sharp() { return sharp; }, get weak() { return pace.weak; },
    dispose() { [move, plain, still, sum, ...chain].forEach((t) => t?.dispose()); passes.forEach((q) => { q.material.dispose(); q.dispose(); }); },
  };
}
