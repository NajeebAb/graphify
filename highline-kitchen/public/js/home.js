// Home page: hero slider, counters, design-style strip, gallery lightbox, map.
import { $, $$ } from './common.js';
import { CONFIG } from './config.js';
import { STYLES } from './designs.js';

// ---------- hero slider ----------
const slides = $$('#heroSlides .slide'), texts = $$('#heroTexts .hero-text'), dots = $$('#heroDots button');
let cur = 0, timer = 0;
function go(i) {
  cur = (i + slides.length) % slides.length;
  slides.forEach((s, k) => s.classList.toggle('active', k === cur));
  texts.forEach((s, k) => s.classList.toggle('active', k === cur));
  dots.forEach((d, k) => { d.classList.remove('active'); if (k === cur) { void d.offsetWidth; d.classList.add('active'); } });
  $('#slideNum').textContent = String(cur + 1).padStart(2, '0');
  clearTimeout(timer); timer = setTimeout(() => go(cur + 1), 6500);
}
dots.forEach((d, k) => d.addEventListener('click', () => go(k)));
if (!matchMedia('(prefers-reduced-motion: reduce)').matches) go(0);
let touchX = null;
$('.hero')?.addEventListener('touchstart', (e) => (touchX = e.touches[0].clientX), { passive: true });
$('.hero')?.addEventListener('touchend', (e) => { if (touchX === null) return; const dx = e.changedTouches[0].clientX - touchX; if (Math.abs(dx) > 50) go(cur + (dx > 0 ? 1 : -1)); touchX = null; });

// ---------- counters ----------
const cio = new IntersectionObserver((entries) => entries.forEach((e) => {
  if (!e.isIntersecting) return; cio.unobserve(e.target);
  const el = e.target, to = +el.dataset.count, t0 = performance.now();
  const step = (now) => { const k = Math.min(1, (now - t0) / 1400); el.textContent = Math.round(to * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}), { threshold: 0.6 });
$$('[data-count]').forEach((el) => cio.observe(el));

// ---------- 3D style strip (links straight into the studio) ----------
const strip = $('#styleStrip');
for (const [id, s] of Object.entries(STYLES)) {
  const a = Object.assign(document.createElement('a'), { href: `/design?style=${id}`, title: 'صمّم مطبخ ' + s.nameAr });
  a.append(Object.assign(document.createElement('img'), { src: `/img/designs/${id}.jpg`, alt: 'مطبخ ' + s.nameAr, loading: 'lazy' }),
    Object.assign(document.createElement('span'), { textContent: s.nameAr }));
  strip?.append(a);
}

// ---------- map (loaded only when near the viewport) ----------
const map = $('#mapFrame');
if (map) new IntersectionObserver((e, o) => { if (e[0].isIntersecting) { map.src = CONFIG.mapEmbed; o.disconnect(); } }, { rootMargin: '400px' }).observe(map);

// ---------- gallery lightbox (each [data-gallery] browses its own photos) ----------
const lb = $('#lightbox');
let items = [], li = 0;
function show(i) {
  li = (i + items.length) % items.length;
  $('#lbImg').src = items[li].dataset.full; $('#lbImg').alt = items[li].querySelector('img').alt;
  $('#lbCap').textContent = items[li].querySelector('figcaption').textContent;
  lb.hidden = false; document.body.style.overflow = 'hidden';
}
const close = () => { lb.hidden = true; document.body.style.overflow = ''; };
$$('[data-gallery]').forEach((g) => {
  const set = $$('.g-item', g);
  set.forEach((it, i) => it.addEventListener('click', () => { items = set; show(i); }));
});
$('#lbClose')?.addEventListener('click', close);
$('#lbPrev')?.addEventListener('click', () => show(li - 1));
$('#lbNext')?.addEventListener('click', () => show(li + 1));
lb?.addEventListener('click', (e) => { if (e.target === lb) close(); });
addEventListener('keydown', (e) => {
  if (lb.hidden) return;
  if (e.key === 'Escape') close(); else if (e.key === 'ArrowRight') show(li - 1); else if (e.key === 'ArrowLeft') show(li + 1);
});
