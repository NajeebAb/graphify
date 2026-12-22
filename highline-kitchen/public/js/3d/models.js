// Furniture and plants modelled for the photo renders, in a light web format (written by scripts/photoreal/web-models.py).
import * as THREE from '/vendor/three.module.min.js';

const cache = new Map(), loading = new Map();
async function load(name) {
  const res = await fetch(`/models/${name}.bin`); if (!res.ok) throw new Error(`model ${name}: ${res.status}`);
  const buf = await res.arrayBuffer(), n = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)));
  let at = 4 + n; const take = (T, len) => { at += at % T.BYTES_PER_ELEMENT; const a = new T(buf, at, len); at += a.byteLength; return a; };
  cache.set(name, head.parts.map((p) => {
    at += at % 2;
    const q = take(Uint16Array, p.n * 3), uq = p.uv && take(Uint16Array, p.n * 2), index = take(Uint16Array, p.i), nq = take(Int8Array, p.n * 3);
    const pos = new Float32Array(p.n * 3), nor = new Float32Array(p.n * 3), g = new THREE.BufferGeometry();
    for (let i = 0; i < p.n * 3; i++) { pos[i] = p.lo[i % 3] + (q[i] / 65535) * p.size[i % 3]; nor[i] = nq[i] / 127; }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setIndex(new THREE.BufferAttribute(index, 1));
    if (uq) { const uv = new Float32Array(p.n * 2); for (let i = 0; i < p.n * 2; i++) uv[i] = p.uv[i % 2] + (uq[i] / 65535) * p.uv[2 + (i % 2)]; g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); }
    return { slot: p.m, geo: g };
  }));
}
/** Loads the named models once; a model that fails is skipped (its simple stand-in is built instead). */
export const loadModels = (names) => Promise.all([...new Set(names)].map((n) => { if (!loading.has(n)) loading.set(n, load(n).catch((e) => { loading.delete(n); console.warn(e.message); })); return loading.get(n); }));

/** Places a model; slots names the material of each of its parts. Returns the group, or null when the model is not loaded. */
export function model(parent, name, slots, { x = 0, y = 0, z = 0, rotY = 0, scale = 1 } = {}) {
  const parts = cache.get(name); if (!parts) return null;
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = rotY; if (Array.isArray(scale)) g.scale.set(...scale); else g.scale.setScalar(scale);
  for (const { slot, geo } of parts) { const m = new THREE.Mesh(geo, slots[slot]); if (!slots[slot]) throw new Error(`model ${name}: no material for ${slot}`); g.add(m); }
  parent.add(g); return g;
}
