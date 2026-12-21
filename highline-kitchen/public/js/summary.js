// Project summary image: the customer's designs on one branded card (1080 × 1350, sized for WhatsApp and stories).
import { CONFIG } from './config.js';

const W = 1080, H = 1350, PAD = 46, TOP = 150, FOOT = 150, GAP = 22;
const RED = '#e31e25', INK = '#0f1011', MUTED = '#6c6761';
const HEAD = 'Alexandria, sans-serif', BODY = '"IBM Plex Sans Arabic", sans-serif';

const loadImg = (src) => new Promise((ok, fail) => { const i = new Image(); i.onload = () => ok(i); i.onerror = fail; i.src = src; });
function round(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
function cover(g, img, x, y, w, h) {
  const s = Math.max(w / img.width, h / img.height), sw = w / s, sh = h / s;
  g.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, x, y, w, h);
}
/** Right-aligned text wrapped to maxW, at most `max` lines (the last one shortened with …). */
function text(g, str, xRight, y, maxW, lineH, max = 2) {
  const words = str.split(' '), out = [];
  let line = '';
  for (const w of words) {
    const t = line ? line + ' ' + w : w;
    if (g.measureText(t).width > maxW && line) { out.push(line); line = w; } else line = t;
  }
  if (line) out.push(line);
  if (out.length > max) { out.length = max; out[max - 1] = out[max - 1].replace(/\s*\S*$/, '') + ' …'; }
  out.forEach((l, i) => g.fillText(l, xRight, y + i * lineH));
  return out.length;
}
function tile(g, img, n, item, x, y, w, h, small) {
  g.save(); round(g, x, y, w, h, 22); g.clip();
  g.fillStyle = '#d9d4cc'; g.fillRect(x, y, w, h);
  if (img) cover(g, img, x, y, w, h);
  const shade = g.createLinearGradient(0, y + h * 0.45, 0, y + h);
  shade.addColorStop(0, 'rgba(0,0,0,0)'); shade.addColorStop(1, 'rgba(0,0,0,.82)');
  g.fillStyle = shade; g.fillRect(x, y, w, h);
  const right = x + w - 22, base = y + h - (small ? 66 : 74);
  g.fillStyle = '#fff'; g.font = `700 ${small ? 24 : 30}px ${HEAD}`;
  g.fillText(item.title, right, base - (small ? 18 : 22));
  const tw = g.measureText(item.title).width; // number badge after the title
  const bx = right - tw - 14 - 30, by = base - (small ? 18 : 22) - (small ? 22 : 26);
  g.fillStyle = RED; round(g, bx, by, 30, small ? 26 : 28, 13); g.fill();
  g.fillStyle = '#fff'; g.font = `700 ${small ? 15 : 16}px ${HEAD}`; g.textAlign = 'center';
  g.fillText(String(n), bx + 15, by + (small ? 18 : 20)); g.textAlign = 'right';
  g.font = `400 ${small ? 15 : 17}px ${BODY}`; g.fillStyle = 'rgba(255,255,255,.92)';
  let ly = base + (small ? 6 : 8);
  for (const l of item.lines) ly += text(g, l, right, ly, w - 44, small ? 21 : 24, 1) * (small ? 22 : 26);
  g.restore();
}

/**
 * items: [{ title, lines: [two short lines], img: image URL or null }] in display order.
 * Returns a canvas. Images must be same-origin (snapshots or the site's preset images).
 */
export async function drawSummary(items, { label = 'ملخص مشروعي', code = '' } = {}) {
  await Promise.all(['800 34px Alexandria', '700 26px Alexandria', '400 17px "IBM Plex Sans Arabic"'].map((f) => document.fonts.load(f).catch(() => {})));
  const [logo, ...imgs] = await Promise.all(['/img/site/logo-mark.png', ...items.map((i) => i.img)].map((s) => (s ? loadImg(s).catch(() => null) : null)));
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.direction = 'rtl'; g.textAlign = 'right'; g.textBaseline = 'alphabetic';
  g.fillStyle = '#f7f5f1'; g.fillRect(0, 0, W, H);
  // header
  g.fillStyle = INK; g.fillRect(0, 0, W, TOP);
  const glow = g.createRadialGradient(80, -20, 0, 80, -20, 330); glow.addColorStop(0, 'rgba(227,30,37,.42)'); glow.addColorStop(1, 'rgba(227,30,37,0)');
  g.fillStyle = glow; g.fillRect(0, 0, W, TOP);
  if (logo) g.drawImage(logo, W - PAD - 68, 40, 68, 68 * (logo.height / logo.width));
  g.fillStyle = '#fff'; g.font = `800 34px ${HEAD}`; g.fillText(CONFIG.brandAr, W - PAD - 86, 78);
  g.fillStyle = 'rgba(255,255,255,.6)'; g.font = `500 16px ${BODY}`; g.direction = 'ltr'; g.textAlign = 'right';
  g.fillText('HIGHLINE KITCHEN', W - PAD - 86, 108); g.direction = 'rtl';
  g.font = `700 22px ${HEAD}`; const lw = g.measureText(label).width + 40;
  g.fillStyle = RED; round(g, PAD, 38, lw, 46, 23); g.fill();
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.fillText(label, PAD + lw / 2, 69);
  g.textAlign = 'left'; g.fillStyle = 'rgba(255,255,255,.55)'; g.font = `500 17px ${BODY}`;
  const date = new Date().toLocaleDateString('en-GB'), count = items.length === 1 ? 'تصميم واحد' : items.length === 2 ? 'تصميمان' : `${items.length} تصاميم`;
  g.fillText([count, `\u2066${date}\u2069`, code && `\u2066${code}\u2069`].filter(Boolean).join('  •  '), PAD, 112);
  g.textAlign = 'right';
  // tiles
  const y0 = TOP + 30, avail = H - FOOT - 30 - y0, full = W - PAD * 2;
  if (items.length >= 3) {
    const big = Math.round(avail * 0.62), small = avail - big - GAP, half = (full - GAP) / 2;
    tile(g, imgs[0], 1, items[0], PAD, y0, full, big, false);
    tile(g, imgs[1], 2, items[1], PAD + half + GAP, y0 + big + GAP, half, small, true); // right-to-left: second design on the right
    tile(g, imgs[2], 3, items[2], PAD, y0 + big + GAP, half, small, true);
  } else {
    const each = (avail - GAP * (items.length - 1)) / items.length;
    items.forEach((it, i) => tile(g, imgs[i], i + 1, it, PAD, y0 + i * (each + GAP), full, each, false));
  }
  // footer
  g.fillStyle = '#fff'; g.fillRect(0, H - FOOT, W, FOOT);
  g.fillStyle = '#e6e1d9'; g.fillRect(0, H - FOOT, W, 1);
  g.fillStyle = '#1c1c1e'; g.font = `700 24px ${HEAD}`; g.fillText('صمّمته بنفسي بالـ 3D', W - PAD, H - FOOT + 64);
  g.fillStyle = MUTED; g.font = `400 17px ${BODY}`; g.fillText(`${location.host.replace(/^www\./, '')}/design — صمّم مشروعك كامل`, W - PAD, H - FOOT + 98);
  g.direction = 'ltr'; g.textAlign = 'left';
  g.fillStyle = RED; g.font = `700 27px ${HEAD}`; g.fillText(CONFIG.phones[0].display, PAD, H - FOOT + 66);
  g.direction = 'rtl'; g.fillStyle = MUTED; g.font = `400 16px ${BODY}`; g.textAlign = 'left'; g.fillText('اتصال • واتساب', PAD, H - FOOT + 98);
  return c;
}
