// Runs the light calculation in background workers and keeps each result in two pictures (daylight and lamps).
import * as THREE from '/vendor/three.module.min.js';
import { shares, createShare } from './lightcore.js';

const picture = (w, h) => { const t = new THREE.DataTexture(new Uint16Array(w * h * 4), w, h, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true; return t; };
/** Copies one share's patches into the picture, with a one-patch margin so neighbours never bleed in. */
function place(sc, tex, src, c0, c1) {
  const D = tex.image.data, W = tex.image.width, base = sc.chart[c0 * 8];
  for (let c = c0; c < c1; c++) {
    const q = c * 8, w = sc.chart[q + 1], h = sc.chart[q + 2], s0 = (sc.chart[q] - base) * 4, X = sc.rect[c * 2], Y = sc.rect[c * 2 + 1];
    for (let y = -1; y <= h; y++) {
      const s = s0 + Math.min(h - 1, Math.max(0, y)) * w * 4, d = ((Y + y) * W + X) * 4; D.set(src.subarray(s, s + w * 4), d);
      for (let k = 0; k < 4; k++) { D[d - 4 + k] = src[s + k]; D[d + w * 4 + k] = src[s + (w - 1) * 4 + k]; }
    }
  }
}
const mean = (a, n, o) => { let s = 0, m = 0; for (let i = 0; i < n; i += 7) { const v = a[i * 6 + o + 1]; if (v > 0) { s += v; m++; } } return m ? s / m : 0; };

/** Works like a Worker, on the page itself, in small bites: for browsers without module workers. */
function inline() {
  const self = { onmessage: null, terminate() { self.onmessage = null; } }; let share = [], job = 0;
  self.postMessage = (m) => { if (m.again) job = m.job; if (m.sc) { job = m.job; const [c0, c1, v0, v1] = m.share, n = 24, step = (a, b, k) => Math.floor(a + ((b - a) * k) / n); share = Array.from({ length: n }, (_, k) => createShare(m.sc, [step(c0, c1, k), step(c0, c1, k + 1), step(v0, v1, k), step(v0, v1, k + 1)])); }
    if (m.job !== job) return; const mine = job, parts = []; let k = 0;
    const bite = () => { if (mine !== job || !self.onmessage) return; const s = share[k++]; if (m.recolour) s.recolour(...m.recolour); if (m.light) s.setLight(m.light); parts.push(s.pass(m.bounce)); if (k < share.length) return setTimeout(bite, 0);
      const cat = (key, T) => { const a = parts.map((p) => p[key]), out = new T(a.reduce((x, y) => x + y.length, 0)); let o = 0; for (const x of a) { out.set(x, o); o += x.length; } return out; };
      const tx = parts.map((p, i) => p.light.subarray(0, (share[i].range[1] - share[i].range[0]) * 6)), vx = parts.map((p, i) => p.light.subarray((share[i].range[1] - share[i].range[0]) * 6)), light = new Float32Array([...tx, ...vx].reduce((x, y) => x + y.length, 0)); let o = 0; for (const x of [...tx, ...vx]) { light.set(x, o); o += x.length; }
      self.onmessage({ data: { job: mine, part: 0, range: [share[0].range[0], share[n - 1].range[1], share[0].range[2], share[n - 1].range[3]], light, N: cat('N', Uint16Array), L: cat('L', Uint16Array), lone: cat('lone', Float32Array) } }); };
    const n = share.length; setTimeout(bite, 0); };
  return self;
}

/**
 * threads: how many workers. start(sc, passes, onPass) begins a room and returns its result { N, L, lone, gain, pass, dispose };
 * onPass(result) follows every pass. gain: how much brighter each layer will get once the last bounces are in.
 */
export function createBaker({ threads = 2 } = {}) {
  let workers = null, job = 0, now = null, dead = false;
  function hire() {
    try { workers = Array.from({ length: threads }, () => { const w = new Worker(new URL('./lightworker.js', import.meta.url), { type: 'module' }); w.onmessage = got; w.onerror = (e) => { e.preventDefault?.(); if (now && !now.pass && !dead) { console.warn('light workers unavailable, using the page'); workers.forEach((x) => x.terminate()); workers = [inline()]; workers[0].onmessage = got; begin(now); } }; return w; }); }
    catch { workers = [inline()]; workers[0].onmessage = got; }
  }
  function begin(r) {
    r.job = ++job; r.parts = shares(r.sc, workers.length); r.waiting = workers.length;
    const { rect: _, ...sc } = r.sc; workers.forEach((w, part) => w.postMessage({ job, sc, share: r.parts[part], part, bounce: 3 }));
  }
  function got({ data: m }) {
    const r = now; if (dead || !r || m.job !== r.job) return;
    const [t0, t1, v0, v1] = m.range, n = (t1 - t0) * 6, sc = r.sc;
    r.full.set(m.light.subarray(0, n), t0 * 6); r.full.set(m.light.subarray(n), v0 * 6); r.newLone.set(m.lone, (v0 - sc.texels) * 6); r.fresh.push(m);
    if (--r.waiting) return;
    r.pass++;
    if (r.pass > r.hold) { for (const f of r.fresh) { const [c0, c1] = workers.length === 1 ? [0, sc.chart.length / 8] : r.parts[f.part]; if (c1 > c0) { place(sc, r.N, f.N, c0, c1); place(sc, r.L, f.L, c0, c1); } } r.N.needsUpdate = r.L.needsUpdate = true; r.lone.set(r.newLone); }
    r.fresh = [];
    const m1 = [mean(r.full, r.full.length / 6, 0), mean(r.full, r.full.length / 6, 3)], [a, b] = r.means; r.means = [b, m1];
    r.gain = m1.map((x, i) => { if (r.steady || !x) return 1; if (!b) return i ? 1.45 : 1.25; const up = x - b[i], q = a ? Math.min(0.75, Math.max(0, up / Math.max(1e-6, b[i] - a[i]))) : 0.55; return Math.min(1.5, Math.max(1, 1 + (up * q) / (1 - q) / x)); });
    if (r.pass < r.passes) { r.waiting = workers.length; workers.forEach((w) => w.postMessage({ job: r.job, light: r.full, bounce: r.pass < 2 ? 3 : 4 })); }
    r.onPass(r);
  }
  return {
    get busy() { return !!now && now.pass < now.passes; },
    start(sc, passes, onPass) {
      if (!workers) hire();
      const nv = sc.phase.length - sc.texels; now = { sc, passes, onPass, pass: 0, hold: 0, steady: false, gain: [1, 1], means: [null, null], fresh: [], N: picture(...sc.atlas), L: picture(...sc.atlas), lone: new Float32Array(nv * 6), newLone: new Float32Array(nv * 6), full: new Float32Array(sc.phase.length * 6), dispose() { this.N.dispose(); this.L.dispose(); } };
      begin(now); return now;
    },
    /** Same shapes, new colours: the light seen so far stays up while its bounce is worked out again. */
    recolour(r, sc, passes, onPass) {
      if (r !== now) return false;
      r.job = ++job; r.sc = sc; r.pass = 0; r.hold = 1; r.passes = passes; r.steady = true; r.gain = [1, 1]; r.onPass = onPass; r.fresh = []; r.waiting = workers.length;
      workers.forEach((w) => w.postMessage({ job, again: true, recolour: [sc.chartAlbedo, sc.triAlbedo], light: r.full, bounce: 5 })); return true;
    },
    dispose() { dead = true; now = null; workers?.forEach((w) => w.terminate()); },
  };
}
