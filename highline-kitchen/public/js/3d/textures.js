// Procedural textures drawn on canvases. Every function returns THREE textures that tile
// seamlessly; floors also return a bump map (grout/joints) and their real-world period in meters.
import * as THREE from '/vendor/three.module.min.js';

let SCALE = 1; // 1 = desktop, 0.5 = phones (smaller canvases)
export const setTextureScale = (s) => { SCALE = s; };

export function rng(seed) {
  let a = seed >>> 0;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const hash = (...n) => { let h = 2166136261; for (const v of n) { h ^= Math.round(v * 1000); h = Math.imul(h, 16777619); } return h >>> 0; };

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(64, Math.round(w * SCALE)); c.height = Math.max(64, Math.round(h * SCALE));
  return c;
}
function toTex(c, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.generateMipmaps = true;
  return t;
}
/** Draw with a context scaled so callers can use "design pixels" (pre-SCALE coordinates). */
function draw(w, h, fn, srgb = true) {
  const c = makeCanvas(w, h), g = c.getContext('2d');
  g.scale(c.width / w, c.height / h); fn(g, w, h);
  return toTex(c, srgb);
}

const hex = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const rgba = (h, a) => { const [r, g, b] = hex(h); return `rgba(${r},${g},${b},${a})`; };
const shade = (h, k) => { const [r, g, b] = hex(h).map((v) => Math.max(0, Math.min(255, Math.round(v * k)))); return `rgb(${r},${g},${b})`; };

// ---------- marble ----------
/** Paint marble into rect (x,y,w,h). Veins wrap horizontally when wrap=true. */
export function paintMarble(g, x, y, w, h, base, vein, seed, { veins = 14, wrap = false } = {}) {
  const r = rng(seed);
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
  g.fillStyle = base; g.fillRect(x, y, w, h);
  const dark = hex(base)[0] < 90;
  for (let i = 0; i < 70; i++) { // soft clouds
    const cx = x + r() * w, cy = y + r() * h, rad = 30 + r() * Math.max(w, h) * 0.25;
    const grd = g.createRadialGradient(cx, cy, 0, cx, cy, rad);
    const tone = r() < 0.5 ? (dark ? '#000000' : '#ffffff') : vein;
    grd.addColorStop(0, rgba(tone, 0.035 + r() * 0.05)); grd.addColorStop(1, rgba(tone, 0));
    g.fillStyle = grd; g.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
  }
  g.lineCap = 'round'; g.lineJoin = 'round';
  const offsets = wrap ? [-w, 0, w] : [0];
  for (let v = 0; v < veins; v++) {
    const main = v < Math.ceil(veins / 4);
    const pts = []; let px = x + r() * w, py = y - 20 + r() * h * 0.3, ang = 0.35 + (r() - 0.5) * 0.9;
    const step = Math.max(w, h) / 45;
    for (let s = 0; s < 70; s++) { ang += (r() - 0.5) * 0.45; px += Math.cos(ang) * step; py += Math.sin(ang) * step * 0.6 + step * 0.25; pts.push([px, py]); }
    for (const ox of offsets) {
      const path = () => { g.beginPath(); g.moveTo(pts[0][0] + ox, pts[0][1]); for (const [a, b] of pts) g.lineTo(a + ox, b); };
      g.strokeStyle = rgba(vein, main ? 0.18 : 0.1); g.lineWidth = main ? 10 + r() * 8 : 4; g.shadowColor = rgba(vein, 0.4); g.shadowBlur = 14;
      path(); g.stroke();
      g.shadowBlur = 2; g.strokeStyle = rgba(vein, main ? 0.85 : 0.45); g.lineWidth = main ? 1.6 + r() * 2.2 : 0.6 + r() * 0.8;
      path(); g.stroke();
      if (main) { // branches
        for (let b = 0; b < 3; b++) {
          const i0 = Math.floor(r() * (pts.length - 12)); let [bx, by] = pts[i0]; let ba = ang + (r() - 0.5) * 2;
          g.beginPath(); g.moveTo(bx + ox, by); g.lineWidth = 0.6;
          for (let s = 0; s < 14; s++) { ba += (r() - 0.5) * 0.6; bx += Math.cos(ba) * step * 0.7; by += Math.sin(ba) * step * 0.7; g.lineTo(bx + ox, by); }
          g.stroke();
        }
      }
    }
  }
  g.shadowBlur = 0; g.restore();
}

export function marbleTexture(base, vein, seed = 7) {
  return draw(2048, 1024, (g, w, h) => paintMarble(g, 0, 0, w, h, base, vein, seed, { veins: 16, wrap: true }));
}
export function speckleTexture(base, dots, seed = 3) {
  return draw(1024, 512, (g, w, h) => {
    const r = rng(seed); g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 30000; i++) { g.fillStyle = dots[i % dots.length]; g.globalAlpha = 0.3 + r() * 0.7;
      const s = 0.5 + r() * 2; g.fillRect(r() * w, r() * h, s, s); }
    g.globalAlpha = 1;
  });
}
export function concreteTexture(base, seed = 11, size = 1024) {
  return draw(size, size / 2, (g, w, h) => paintConcrete(g, 0, 0, w, h, base, seed));
}
function paintConcrete(g, x, y, w, h, base, seed, k = 1) {
  const r = rng(seed); g.fillStyle = base; g.fillRect(x, y, w, h);
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
  for (let i = 0; i < 260; i++) {
    const cx = x + r() * w, cy = y + r() * h, rad = 8 + r() * 60, grd = g.createRadialGradient(cx, cy, 0, cx, cy, rad);
    const t = r() < 0.5 ? '#ffffff' : '#2a2a2a'; grd.addColorStop(0, rgba(t, (0.03 + r() * 0.05) * k)); grd.addColorStop(1, rgba(t, 0));
    g.fillStyle = grd; g.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
  }
  for (let i = 0; i < (w * h) / 60; i++) { g.fillStyle = `rgba(20,20,20,${r() * 0.22 * k})`; g.fillRect(x + r() * w, y + r() * h, 1, 1); }
  g.restore();
}

// ---------- wood ----------
function paintWoodPlank(g, x, y, w, h, base, dark, seed, vertical) {
  const r = rng(seed); const k = 0.88 + r() * 0.24;
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
  g.fillStyle = shade(base, k); g.fillRect(x, y, w, h);
  const along = vertical ? h : w, across = vertical ? w : h;
  const lines = Math.max(6, Math.round(across / 2.2));
  for (let i = 0; i < lines; i++) {
    const p0 = r() * across, amp = 0.5 + r() * across * 0.06, freq = (2 + r() * 5) / along, ph = r() * 6;
    g.strokeStyle = rgba(dark, 0.06 + r() * 0.22); g.lineWidth = 0.4 + r() * 1.6; g.beginPath();
    for (let s = 0; s <= along; s += 6) {
      const q = p0 + Math.sin(s * freq * 6.28 + ph) * amp;
      vertical ? (s ? g.lineTo(x + q, y + s) : g.moveTo(x + q, y + s)) : (s ? g.lineTo(x + s, y + q) : g.moveTo(x + s, y + q));
    }
    g.stroke();
  }
  if (r() < 0.45) { // knot
    const kx = x + r() * w, ky = y + r() * h, kr = 2 + r() * 5;
    g.strokeStyle = rgba(dark, 0.35);
    for (let i = 1; i < 5; i++) { g.lineWidth = 0.6; g.beginPath(); g.ellipse(kx, ky, kr * i * (vertical ? 0.6 : 1.6), kr * i * (vertical ? 1.6 : 0.6), 0, 0, 7); g.stroke(); }
  }
  g.restore();
}
export function woodTexture(base, dark, seed = 5) {
  return draw(512, 1024, (g, w, h) => paintWoodPlank(g, 0, 0, w, h, base, dark, seed, true));
}

// ---------- floors ----------
// Each floor builder paints color + height (white = top surface, black = joint) with the same layout.
function floorPair(size, period, paintFn, opts = {}) {
  const map = draw(size, size, (g, w, h) => paintFn(g, w, h, false));
  const bump = draw(size, size, (g, w, h) => paintFn(g, w, h, true), false);
  return { map, bump, period, rotation: opts.rotation || 0, roughness: opts.roughness ?? 0.5, clearcoat: opts.clearcoat ?? 0, bumpScale: opts.bumpScale ?? 1.5 };
}
function grid(g, w, h, cols, rows, joint, color, heightMode, painter, { stagger = 0 } = {}) {
  const cw = w / cols, rh = h / rows;
  g.fillStyle = heightMode ? '#000' : color; g.fillRect(0, 0, w, h);
  for (let j = 0; j < rows; j++) {
    const off = (j % 2) * stagger * cw;
    for (let i = -1; i < cols; i++) {
      const x = i * cw + off, y = j * rh;
      if (x + cw < 0 || x > w) continue;
      if (heightMode) {
        g.fillStyle = '#fff'; g.fillRect(x + joint, y + joint, cw - joint * 2, rh - joint * 2);
        if (off) { g.fillRect(x + joint + w, y + joint, cw - joint * 2, rh - joint * 2); }
      } else {
        painter(x + joint, y + joint, cw - joint * 2, rh - joint * 2, hash(((i % cols) + cols) % cols, j));
        if (off && x < 0) painter(x + joint + w, y + joint, cw - joint * 2, rh - joint * 2, hash(((i % cols) + cols) % cols, j));
      }
    }
  }
}

export function floorTextures(id) {
  switch (id) {
    case 'marble': // 120x60 polished tiles, 2 per row, 2 rows -> 1.2 m period
      return floorPair(2048, 1.2, (g, w, h, hm) => grid(g, w, h, 1, 2, 2.5, '#d8d4cc', hm,
        (x, y, cw, ch, s) => paintMarble(g, x, y, cw, ch, '#f2f0eb', '#9d968a', s, { veins: 8 })), { roughness: 0.12, clearcoat: 0.6, bumpScale: 0.8 });
    case 'nero':
      return floorPair(2048, 1.2, (g, w, h, hm) => grid(g, w, h, 1, 2, 2.5, '#0c0c0c', hm,
        (x, y, cw, ch, s) => paintMarble(g, x, y, cw, ch, '#1c1c1e', '#9a968f', s, { veins: 8 })), { roughness: 0.14, clearcoat: 0.6, bumpScale: 0.8 });
    case 'porcelain': // 60x60 grey concrete-look tiles
      return floorPair(1024, 1.2, (g, w, h, hm) => grid(g, w, h, 2, 2, 2.5, '#8f8c86', hm,
        (x, y, cw, ch, s) => { paintConcrete(g, x, y, cw, ch, shade('#a7a39c', 0.96 + (s % 80) / 1000), s, 0.45); }), { roughness: 0.4, bumpScale: 1.2 });
    case 'travertine': // 60x40 staggered
      return floorPair(1024, 1.2, (g, w, h, hm) => grid(g, w, h, 2, 3, 2.5, '#bba98a', hm, (x, y, cw, ch, s) => {
        const r = rng(s); g.fillStyle = shade('#dccbaf', 0.94 + r() * 0.1); g.fillRect(x, y, cw, ch);
        for (let i = 0; i < 40; i++) { g.fillStyle = rgba('#a88f68', 0.05 + r() * 0.12); g.fillRect(x, y + r() * ch, cw, 0.6 + r() * 2.4); }
        for (let i = 0; i < 70; i++) { g.fillStyle = rgba('#8c7653', 0.35); g.beginPath(); g.ellipse(x + r() * cw, y + r() * ch, 0.6 + r() * 2.5, 0.4 + r(), 0, 0, 7); g.fill(); }
      }, { stagger: 0.5 }), { roughness: 0.55, bumpScale: 1.4 });
    case 'checker': // 40x40 black & white marble checkerboard, 3x3 -> must be even: 4x4 = 1.6 m
      return floorPair(1024, 1.6, (g, w, h, hm) => {
        const n = 4, s = w / n;
        g.fillStyle = hm ? '#000' : '#bdb8ae'; g.fillRect(0, 0, w, h);
        for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
          const dark = (i + j) % 2 === 1;
          if (hm) { g.fillStyle = '#fff'; g.fillRect(i * s + 1.5, j * s + 1.5, s - 3, s - 3); }
          else paintMarble(g, i * s + 1.5, j * s + 1.5, s - 3, s - 3, dark ? '#1d1d1d' : '#efede8', dark ? '#6e6b66' : '#b5afa5', hash(i, j), { veins: 3 });
        }
      }, { roughness: 0.2, clearcoat: 0.4, bumpScale: 0.9 });
    case 'planks': { // straight oak planks 20 cm wide, wrapping lengths, 1.2 m period
      return floorPair(1024, 1.2, (g, w, h, hm) => {
        const rows = 6, rh = h / rows, gap = 1.6;
        g.fillStyle = hm ? '#000' : '#6f5338'; g.fillRect(0, 0, w, h);
        for (let j = 0; j < rows; j++) {
          const r = rng(1000 + j); let x = -r() * w * 0.5; const end = x + w;
          while (x < end - 1) {
            let len = w * (0.35 + r() * 0.45); if (end - x - len < w * 0.2) len = end - x;
            const s = hash(j, ((x % w) + w) % w);
            for (const ox of [0, w]) {
              if (x + ox > w || x + ox + len < 0) continue;
              if (hm) { g.fillStyle = '#fff'; g.fillRect(x + ox + gap / 2, j * rh + gap / 2, len - gap, rh - gap); }
              else paintWoodPlank(g, x + ox + gap / 2, j * rh + gap / 2, len - gap, rh - gap, '#c7a276', '#7d5b39', s, false);
            }
            x += len;
          }
        }
      }, { roughness: 0.5, clearcoat: 0.25, bumpScale: 1.6 });
    }
    case 'herringbone': { // 90deg herringbone, lattice (w,w) and (L,-L); period 2L; rotated 45deg
      const L = 0.36, wd = 0.09, period = 2 * L;
      return floorPair(1024, period, (g, W, H, hm) => {
        const px = W / period, pw = wd * px, pl = L * px, gap = 1.4;
        g.fillStyle = hm ? '#000' : '#6c4f33'; g.fillRect(0, 0, W, H);
        const plank = (x, y, w, h, vertical) => {
          for (const ox of [-W, 0, W]) for (const oy of [-H, 0, H]) {
            const X = x + ox, Y = y + oy; if (X > W || Y > H || X + w < 0 || Y + h < 0) continue;
            if (hm) { g.fillStyle = '#fff'; g.fillRect(X + gap / 2, Y + gap / 2, w - gap, h - gap); }
            else paintWoodPlank(g, X + gap / 2, Y + gap / 2, w - gap, h - gap, '#bf9567', '#7a5634',
              hash(((x % W) + W) % W, ((y % H) + H) % H, vertical ? 1 : 0), vertical);
          }
        };
        for (let a = 0; a < 8; a++) { // 8 distinct lattice points per period (2L/w)
          const ox = a * pw, oy = a * pw;
          const x = ((ox % W) + W) % W, y = ((oy % H) + H) % H;
          plank(x, y, pl, pw, false);           // horizontal plank [0,L]x[0,w]
          plank(x + pl, y - pl + pw, pw, pl, true); // vertical plank [L,L+w]x[-L+w, w]
        }
      }, { rotation: Math.PI / 4, roughness: 0.5, clearcoat: 0.25, bumpScale: 1.6 });
    }
    default:
      return floorTextures('porcelain');
  }
}

// ---------- misc ----------
export function skyTexture() {
  return draw(512, 512, (g, w, h) => {
    const sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#cfe3f3'); sky.addColorStop(0.55, '#eef3f2'); sky.addColorStop(0.62, '#b8c7a6'); sky.addColorStop(1, '#8da27a');
    g.fillStyle = sky; g.fillRect(0, 0, w, h);
    const r = rng(9); // soft tree shapes
    for (let i = 0; i < 26; i++) { g.fillStyle = rgba(i % 2 ? '#7f9a6a' : '#94ad7c', 0.55); g.beginPath();
      g.arc(r() * w, h * 0.6 + r() * h * 0.08, 20 + r() * 50, 0, 7); g.fill(); }
  });
}
/** Vertical gradient: opaque at top, transparent at bottom (LED glow / soft shadows). */
export function fadeTexture(color = '#ffffff') {
  return draw(16, 256, (g, w, h) => {
    const grd = g.createLinearGradient(0, 0, 0, h);
    grd.addColorStop(0, rgba(color, 1)); grd.addColorStop(0.35, rgba(color, 0.45)); grd.addColorStop(1, rgba(color, 0));
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
  });
}
export function radialTexture(color = '#000000') {
  return draw(128, 128, (g, w, h) => {
    const grd = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    grd.addColorStop(0, rgba(color, 1)); grd.addColorStop(0.5, rgba(color, 0.5)); grd.addColorStop(1, rgba(color, 0));
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
  });
}
/** Simple woven pattern for rattan lamp shades. */
export function rattanTexture() {
  return draw(256, 256, (g, w, h) => {
    g.fillStyle = '#c9a874'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(90,62,30,.55)'; g.lineWidth = 2;
    for (let i = -h; i < w; i += 12) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + h, h); g.stroke(); g.beginPath(); g.moveTo(i + h, 0); g.lineTo(i, h); g.stroke(); }
  });
}

/** Abstract canvas art for the wall frame. */
export function artTexture(seed = 2, palette = ['#c9a27a', '#e9dccb', '#6f7d6a', '#2f2f2f']) {
  return draw(512, 680, (g, w, h) => {
    const r = rng(seed); g.fillStyle = '#f3eee6'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 5; i++) {
      g.fillStyle = palette[i % palette.length]; g.globalAlpha = 0.85;
      g.beginPath(); const cx = w * (0.25 + r() * 0.5), cy = h * (0.2 + r() * 0.6), rad = 60 + r() * 120;
      if (i % 2) g.arc(cx, cy, rad, 0, Math.PI * (1 + r())); else g.ellipse(cx, cy, rad, rad * 0.6, r() * 3, 0, 7);
      g.fill();
    }
    g.globalAlpha = 1; g.strokeStyle = '#2f2f2f'; g.lineWidth = 3; g.beginPath(); g.moveTo(w * 0.15, h * 0.8); g.bezierCurveTo(w * 0.4, h * 0.5, w * 0.6, h * 0.95, w * 0.85, h * 0.6); g.stroke();
  });
}

/** Dusk view for the window in evening mode. */
export function nightSkyTexture() {
  return draw(512, 512, (g, w, h) => {
    const sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#0b1430'); sky.addColorStop(0.42, '#1f2c52'); sky.addColorStop(0.58, '#5a4a6a'); sky.addColorStop(0.63, '#141a22'); sky.addColorStop(1, '#0b0f14');
    g.fillStyle = sky; g.fillRect(0, 0, w, h);
    const r = rng(21);
    for (let i = 0; i < 26; i++) { g.fillStyle = rgba(i % 2 ? '#0f151c' : '#131b23', 0.9); g.beginPath(); g.arc(r() * w, h * 0.62 + r() * h * 0.06, 20 + r() * 50, 0, 7); g.fill(); }
    for (let i = 0; i < 40; i++) { g.fillStyle = rgba(r() < 0.7 ? '#ffd28a' : '#ffffff', 0.5 + r() * 0.5); g.fillRect(r() * w, h * (0.6 + r() * 0.12), 2 + r() * 3, 2 + r() * 3); }
    for (let i = 0; i < 30; i++) { g.fillStyle = rgba('#ffffff', 0.3 + r() * 0.5); g.fillRect(r() * w, r() * h * 0.4, 1.5, 1.5); }
  });
}
/** Downlight wash on a vertical surface: a bright cone from the top edge, fading down. */
export function scallopTexture(color = '#ffd9a3') {
  const c = makeCanvas(128, 256), g = c.getContext('2d'), W = c.width, Hh = c.height;
  const img = g.createImageData(W, Hh), [cr, cg, cb] = hex(color);
  for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) {
    const v = y / Hh, u = Math.abs(x / W - 0.5) * 2;
    const hw = 0.18 + 0.85 * Math.sqrt(v);                           // cone widens downwards
    const edge = Math.max(0, Math.min(1, (hw - u) / (0.35 * hw)));  // soft sides
    const core = Math.exp(-((v - 0.07) ** 2) / 0.004) * Math.max(0, 1 - u * 3) * 0.6; // hot spot under the light
    const a = Math.min(1, edge * Math.pow(1 - v, 1.6) * 0.9 + core);
    const i = (y * W + x) * 4; img.data[i] = cr; img.data[i + 1] = cg; img.data[i + 2] = cb; img.data[i + 3] = a * 255;
  }
  g.putImageData(img, 0, 0);
  return toTex(c, true);
}

/** Woven upholstery: fine warp/weft threads with slight slub, so fabric reads as fabric up close. */
export function fabricTexture(base = '#d9d2c5', seed = 3) {
  return draw(256, 256, (g, w, h) => {
    const r = rng(seed);
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    // a quiet weave: faint enough that stretching over any cushion never shows stripes, only a soft textile grain
    for (let y = 0; y < h; y += 2) { g.fillStyle = rgba(r() < 0.5 ? '#ffffff' : '#000000', 0.008 + r() * 0.012); g.fillRect(0, y, w, 1); }
    for (let x = 0; x < w; x += 2) { g.fillStyle = rgba(r() < 0.5 ? '#ffffff' : '#000000', 0.008 + r() * 0.01); g.fillRect(x, 0, 1, h); }
    const img = g.getImageData(0, 0, g.canvas.width, g.canvas.height), d = img.data;
    for (let i = 0; i < d.length; i += 4) { const n = (r() - 0.5) * 9; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
    g.putImageData(img, 0, 0);
  });
}

/**
 * Area rugs drawn whole (no tiling). kind: 'living' (soft abstract with a border), 'dining' (quiet geometric),
 * 'runner' (striped entrance runner). Fibre noise everywhere so the pile reads at eye level.
 */
export function rugTexture(kind = 'living', seed = 5) {
  const [W, H] = kind === 'runner' ? [384, 768] : [1024, 768];
  return draw(W, H, (g, w, h) => {
    const r = rng(seed);
    const pal = kind === 'dining' ? ['#d8cfc2', '#b9ab98', '#8a7d6c', '#efe9e0'] : kind === 'runner' ? ['#cdbfa9', '#6f6355', '#efe7da', '#a8957d'] : ['#e7dfd2', '#c9b9a2', '#9b8a73', '#5d5448'];
    g.fillStyle = pal[0]; g.fillRect(0, 0, w, h);
    if (kind === 'living') {
      for (let i = 0; i < 7; i++) { // soft abstract washes
        g.fillStyle = rgba(pal[1 + (i % 3)], 0.16 + r() * 0.12);
        g.beginPath(); g.ellipse(w * (0.15 + r() * 0.7), h * (0.2 + r() * 0.6), 90 + r() * 220, 40 + r() * 120, r() * 3, 0, 7); g.fill();
      }
      g.strokeStyle = rgba(pal[3], 0.55); g.lineWidth = 3;
      for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(r() * w * 0.3, r() * h); g.bezierCurveTo(w * 0.4, r() * h, w * 0.6, r() * h, w - r() * w * 0.3, r() * h); g.stroke(); }
    } else if (kind === 'dining') {
      g.strokeStyle = rgba(pal[2], 0.35); g.lineWidth = 2;
      for (let x = 60; x < w - 40; x += 46) for (let y = 60; y < h - 40; y += 46) { g.strokeRect(x, y, 30, 30); }
    } else {
      for (let y = 0; y < h; y += 64) { g.fillStyle = rgba(pal[1 + ((y / 64) % 3)], 0.5); g.fillRect(0, y, w, 10); }
    }
    // border
    g.strokeStyle = rgba(pal[kind === 'living' ? 3 : 2], 0.8); g.lineWidth = 10; g.strokeRect(26, 26, w - 52, h - 52);
    g.strokeStyle = rgba(pal[kind === 'living' ? 2 : 1], 0.6); g.lineWidth = 3; g.strokeRect(46, 46, w - 92, h - 92);
    // pile
    const img = g.getImageData(0, 0, g.canvas.width, g.canvas.height), d = img.data;
    for (let i = 0; i < d.length; i += 4) { const n = (r() - 0.5) * 22; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
    g.putImageData(img, 0, 0);
  });
}

/**
 * Gallery prints for the whole-home tour. style: 'arches' (layered arches in muted earth tones), 'horizon' (a soft
 * abstract landscape with a low sun), 'line' (a single fine line drawing on warm paper). Paper grain on all.
 */
export function fineArtTexture(style = 'arches', seed = 3, palette = ['#c9a27a', '#e9dccb', '#6f7d6a', '#2f2f2f']) {
  return draw(640, 820, (g, w, h) => {
    const r = rng(seed), [a, b, c, d] = palette;
    g.fillStyle = '#f2ece2'; g.fillRect(0, 0, w, h);
    if (style === 'arches') {
      const cx = w * (0.42 + r() * 0.16), base = h * 0.78;
      [[a, 0.36], [b, 0.29], [c, 0.22], [d, 0.12]].forEach(([col, rad], i) => {
        g.fillStyle = col; g.globalAlpha = 0.92; const R = w * rad;
        g.beginPath(); g.moveTo(cx - R, base); g.arc(cx, base - R * 0.2 - i * 6, R, Math.PI, 0); g.lineTo(cx + R, base); g.closePath(); g.fill();
      });
      g.globalAlpha = 1; g.fillStyle = a; g.beginPath(); g.arc(w * 0.72, h * 0.24, w * 0.07, 0, 7); g.fill();
    } else if (style === 'horizon') {
      const sky = g.createLinearGradient(0, 0, 0, h * 0.62); sky.addColorStop(0, b); sky.addColorStop(1, '#efe4d4'); g.fillStyle = sky; g.fillRect(0, 0, w, h * 0.62);
      g.fillStyle = a; g.beginPath(); g.arc(w * 0.62, h * 0.5, w * 0.11, 0, 7); g.fill();
      for (let i = 0; i < 3; i++) { g.fillStyle = [c, d, a][i]; g.globalAlpha = 0.55 + i * 0.15; g.beginPath(); g.moveTo(0, h * (0.58 + i * 0.07)); for (let x = 0; x <= w; x += 20) g.lineTo(x, h * (0.58 + i * 0.07) + Math.sin(x / (90 + i * 30) + seed + i) * (18 - i * 4)); g.lineTo(w, h); g.lineTo(0, h); g.fill(); }
      g.globalAlpha = 1;
    } else {
      g.strokeStyle = d; g.lineWidth = 3.2; g.lineCap = 'round'; g.beginPath();
      let x = w * 0.2, y = h * 0.75; g.moveTo(x, y);
      for (let i = 0; i < 7; i++) { const nx = w * (0.15 + r() * 0.7), ny = h * (0.2 + r() * 0.6); g.bezierCurveTo(x + (r() - 0.5) * 260, y - 120, nx + (r() - 0.5) * 260, ny + 120, nx, ny); x = nx; y = ny; }
      g.stroke(); g.fillStyle = a; g.globalAlpha = 0.85; g.beginPath(); g.ellipse(w * 0.58, h * 0.4, w * 0.16, w * 0.2, 0.4, 0, 7); g.fill(); g.globalAlpha = 1;
    }
    const img = g.getImageData(0, 0, g.canvas.width, g.canvas.height), px = img.data; // paper grain
    for (let i = 0; i < px.length; i += 4) { const n = (r() - 0.5) * 10; px[i] += n; px[i + 1] += n; px[i + 2] += n; }
    g.putImageData(img, 0, 0);
  });
}
