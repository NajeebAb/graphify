// Home page: the kitchen that changes colour, 3D style strip, colour samples, photo viewer, project videos, map.
import { $, $$ } from './common.js';
import { CONFIG } from './config.js';
import { STYLES, CABINETS } from './designs.js';

const make = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };

// ---------- hero: tap a real colour, see it on the kitchen ----------
const stage = $('#stage'), stageSizes = $('#stageImg')?.sizes; // read once: the first picture leaves the page when another colour is picked
const picture = (id, name) => {
  const im = make('img', { alt: `مطبخ بجزيرة رخام، لون الخزائن ${name}`, width: 1440, height: 1080, sizes: stageSizes });
  im.srcset = `/img/hero/${id}-m.webp 800w, /img/hero/${id}.webp 1440w`; im.src = `/img/hero/${id}.webp`;
  return im;
};
const ready = new Map(); // colour id → its picture, fetched once
const fetchColour = (r) => { if (!ready.has(r.value)) ready.set(r.value, picture(r.value, r.dataset.name)); return ready.get(r.value); };
let wanted = '';
async function paint(r) {
  wanted = r.value;
  $('#frontName').textContent = r.dataset.name; $('#frontCode').textContent = r.dataset.code;
  $('#frontLink').href = `/design?style=modern&cabinet=${r.value}`;
  const im = fetchColour(r);
  try { await im.decode(); } catch { ready.delete(r.value); return; } // offline: the picture that is already there stays
  if (wanted !== r.value) return; // another colour was picked meanwhile
  const box = $('.stage-pic', stage), next = im.cloneNode();
  next.className = 'next'; box.append(next);
  const settle = () => { while (box.children.length > 1 && box.lastElementChild === next) box.firstElementChild.remove(); next.classList.remove('next'); };
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) settle(); else next.addEventListener('animationend', settle, { once: true });
}
if (stage) {
  const radios = $$('input[name="front"]', stage);
  radios.forEach((r) => {
    r.addEventListener('change', () => paint(r));
    r.parentElement.addEventListener('pointerenter', () => fetchColour(r));
  });
  const kept = radios.find((r) => r.checked); // the browser may restore an earlier choice on "back"
  if (kept && kept.value !== radios[0].value) paint(kept);
}

// ---------- 3D style strip (links straight into the studio) ----------
$('#styleStrip')?.append(...Object.entries(STYLES).map(([id, s]) =>
  make('a', { href: `/design?style=${id}` }, make('img', { loading: 'lazy', src: `/img/designs/${id}.webp`, alt: '', width: 960, height: 640 }), s.nameAr)));

// ---------- materials: every catalogue colour as its sample photo, linking to the 3D designer ----------
for (const box of $$('[data-swatches]')) {
  box.append(...Object.entries(CABINETS).filter(([, c]) => c.mat === box.dataset.swatches).map(([id, c]) =>
    make('a', { className: 'sample', href: `/design?cabinet=${id}` },
      make('img', { loading: 'lazy', src: c.img, alt: '', width: 320, height: 320 }), make('b', { textContent: c.nameAr }), make('bdi', { textContent: c.code }))));
}

// ---------- sideways strips on the phone: a thin bar shows there is more and how far along you are ----------
for (const strip of $$('.run, .samples')) {
  const thumb = make('i'), bar = make('div', { className: 'strip-bar', ariaHidden: 'true' }, thumb);
  strip.after(bar);
  const place = () => {
    const all = strip.scrollWidth, seen = strip.clientWidth;
    bar.hidden = all <= seen + 4;
    thumb.style.width = `${(seen / all) * 100}%`;
    thumb.style.transform = `translateX(${(strip.scrollLeft / seen) * 100}%)`; // right-to-left pages scroll towards negative numbers
  };
  strip.addEventListener('scroll', () => requestAnimationFrame(place), { passive: true });
  new ResizeObserver(place).observe(strip);
}

// ---------- the promise line: words light up in reading order as it passes the middle of the screen ----------
const promise = $('#promise');
if (promise && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const words = $$('b', promise).flatMap((line) => {
    const row = line.textContent.trim().split(/\s+/).map((w) => make('span', { textContent: w, className: 'off' }));
    line.replaceChildren(...row.flatMap((w) => [w, ' ']));
    return row;
  });
  let queued = false;
  const light = () => {
    queued = false;
    const r = promise.getBoundingClientRect(), from = innerHeight * .88, to = innerHeight * .5;
    const lit = Math.ceil(words.length * (from - r.top) / (from - to + r.height * .4));
    words.forEach((w, i) => { if (i < lit) w.classList.remove('off'); }); // once lit, a word stays lit
    if (lit >= words.length) removeEventListener('scroll', onScroll);
  };
  const onScroll = () => { if (!queued) { queued = true; requestAnimationFrame(light); } };
  addEventListener('scroll', onScroll, { passive: true }); light();
}

// ---------- map (loaded only when near the viewport) ----------
const map = $('#mapFrame');
if (map) new IntersectionObserver((e, o) => { if (e[0].isIntersecting) { map.src = CONFIG.mapEmbed; o.disconnect(); } }, { rootMargin: '400px' }).observe(map);

// ---------- photo viewer (each [data-gallery] browses its own photos) ----------
const lb = $('#lightbox');
let items = [], li = 0, from = null;
function show(i) {
  li = (i + items.length) % items.length;
  $('#lbImg').src = items[li].dataset.full; $('#lbImg').alt = items[li].querySelector('img').alt;
  $('#lbCap').textContent = items[li].querySelector('.cap').textContent;
}
const close = () => { lb.hidden = true; document.body.style.overflow = ''; from?.focus({ preventScroll: true }); };
$$('[data-gallery]').forEach((g) => {
  const set = $$('.shot', g);
  set.forEach((it, i) => it.addEventListener('click', () => {
    items = set; from = it; show(i); lb.hidden = false; document.body.style.overflow = 'hidden'; $('#lbClose').focus({ preventScroll: true });
  }));
});
$('#lbClose')?.addEventListener('click', close);
$('#lbPrev')?.addEventListener('click', () => show(li - 1));
$('#lbNext')?.addEventListener('click', () => show(li + 1));
lb?.addEventListener('click', (e) => { if (e.target === lb) close(); });
lb?.addEventListener('keydown', (e) => { // Tab stays inside the viewer
  if (e.key !== 'Tab') return;
  const b = $$('button', lb), at = b.indexOf(document.activeElement);
  e.preventDefault(); b[(at + (e.shiftKey ? -1 : 1) + b.length) % b.length].focus();
});
addEventListener('keydown', (e) => {
  if (lb.hidden) return;
  if (e.key === 'Escape') close(); else if (e.key === 'ArrowRight') show(li - 1); else if (e.key === 'ArrowLeft') show(li + 1);
});

// ---------- project videos: load and play only when tapped; one plays at a time ----------
for (const card of $$('.reel')) {
  card.addEventListener('click', () => {
    for (const v of $$('.run video')) v.pause();
    const v = make('video', { src: card.dataset.src, controls: true, playsInline: true, preload: 'auto', poster: card.querySelector('img').src });
    v.setAttribute('aria-label', card.querySelector('.cap').lastChild.textContent);
    v.addEventListener('play', () => { for (const o of $$('.run video')) if (o !== v) o.pause(); });
    card.replaceWith(make('div', { className: 'panel' }, v)); // a player inside a button would swallow its own controls
    v.focus({ preventScroll: true }); v.play().catch(() => {});
  });
}
