// While nothing moves, the picture is drawn a few more times, each a fraction of a pixel to the side, and averaged.
// Thin edges (door gaps, brass frames, folded cloth) then look as smooth as in a photograph. Moving views are not slowed down.
import * as THREE from '/vendor/three.module.min.js';
import { FullScreenQuad } from '/vendor/addons/postprocessing/Pass.js';

const van = (i, b) => { let f = 1, r = 0; for (; i > 0; i = Math.floor(i / b)) { f /= b; r += f * (i % b); } return r; };
/** Where each picture sits inside the pixel: spread evenly, the first in the middle. */
export const SPOTS = Array.from({ length: 16 }, (_, i) => (i ? [van(i, 2) - 0.5, van(i, 3) - 0.5] : [0, 0]));

/** draw() puts one ordinary picture on the canvas. Call moved() after every ordinary picture, step() on frames where nothing changed. */
export function createStill({ renderer, camera, draw }) {
  const quad = new FullScreenQuad(new THREE.RawShaderMaterial({ depthTest: false, depthWrite: false, transparent: true, uniforms: { map: { value: null }, part: { value: 1 } },
    vertexShader: 'attribute vec3 position; attribute vec2 uv; varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: 'precision highp float; uniform sampler2D map; uniform float part; varying vec2 v; void main() { gl_FragColor = vec4(texture2D(map, v).rgb, part); }' }));
  const size = new THREE.Vector2(), u = quad.material.uniforms; let shot = null, sum = null, n = 0;
  const free = () => { shot?.dispose(); sum?.dispose(); shot = sum = null; };
  const put = (to, tex, part) => { const auto = renderer.autoClear; renderer.autoClear = false; u.map.value = tex; u.part.value = part; renderer.setRenderTarget(to); quad.render(renderer); renderer.setRenderTarget(null); renderer.autoClear = auto; };
  function add() { renderer.setRenderTarget(null); renderer.copyFramebufferToTexture(shot); n++; put(sum, shot, 1 / n); }
  function step() {
    if (n >= SPOTS.length || !renderer.capabilities.isWebGL2) return false;
    renderer.getDrawingBufferSize(size); const w = size.x, h = size.y; if (w < 2 || h < 2) return false;
    if (!sum || sum.width !== w || sum.height !== h) { free(); n = 0; shot = new THREE.FramebufferTexture(w, h); sum = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); }
    if (!n) add(); // the picture already on the canvas is the first
    const [x, y] = SPOTS[n]; camera.setViewOffset(w, h, x, y, w, h); draw(); camera.clearViewOffset();
    add(); put(null, sum.texture, 1); return true;
  }
  return { step, moved() { n = 0; }, finish(count = SPOTS.length) { while (n < count && step()); }, dispose() { free(); quad.material.dispose(); quad.dispose(); } };
}
