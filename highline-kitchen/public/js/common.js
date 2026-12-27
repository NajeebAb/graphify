// Shared behaviour for every public page: contact links from CONFIG, header, mobile menu, scroll reveals.
import { CONFIG } from './config.js';
import { createAds, clickKind } from './ads.js';

export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];
export const waLink = (text) => `https://wa.me/${CONFIG.whatsapp}?text=${encodeURIComponent(text)}`;
const DEFAULT_WA = `السلام عليكم، أبغى أستفسر عن مطابخ ${CONFIG.brandAr}`;
const ext = (a, href) => { a.href = href; a.target = '_blank'; a.rel = 'noopener'; };

// ad results: a click on our WhatsApp or phone number (the order itself is reported by the design page)
export const ads = createAds(CONFIG.googleAds, window, document);
addEventListener('click', (e) => { const k = clickKind(e.target.closest?.('a')?.href, CONFIG.whatsapp); if (k) ads.track(k); }, { capture: true });

// contact data
$$('[data-wa]').forEach((a) => ext(a, waLink(a.dataset.wa || DEFAULT_WA)));
$$('[data-tel]').forEach((a) => (a.href = 'tel:' + (CONFIG.phones[+a.dataset.tel] || CONFIG.phones[0]).tel));
$$('[data-phone]').forEach((n) => (n.textContent = (CONFIG.phones[+n.dataset.phone] || CONFIG.phones[0]).display));
$$('[data-phones]').forEach((n) => n.replaceChildren(...CONFIG.phones.flatMap((p, i) => {
  const a = Object.assign(document.createElement('a'), { href: 'tel:' + p.tel, textContent: p.display });
  return i ? [document.createElement('br'), a] : [a];
})));
$$('[data-mail]').forEach((a) => (a.href = 'mailto:' + CONFIG.email));
$$('[data-email]').forEach((n) => (n.textContent = CONFIG.email));
$$('[data-address]').forEach((n) => (n.textContent = CONFIG.address));
$$('[data-map]').forEach((a) => ext(a, CONFIG.mapUrl));
// showroom hours, and whether it is open right now (Saudi time)
const HRS = CONFIG.hours;
$$('[data-hours]').forEach((n) => n.replaceChildren(...[HRS.daysAr, ...HRS.periodsAr, HRS.closedAr].flatMap((t, i) => (i ? [document.createElement('br'), t] : [t]))));
export function openNow(now = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Riyadh', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(now).map((x) => [x.type, x.value]));
  const day = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday), t = `${p.hour}:${p.minute}`;
  return HRS.days.includes(day) && HRS.periods.some(([a, b]) => t >= a && t < b);
}
$$('[data-open-now]').forEach((n) => { const o = openNow(); n.textContent = o ? 'مفتوح الآن' : 'مغلق الآن'; n.classList.toggle('open', o); });
$$('[data-social]').forEach((a) => { const u = CONFIG.socials[a.dataset.social]; if (u) ext(a, u); else a.remove(); });
$$('[data-link]').forEach((a) => { const u = CONFIG.links[a.dataset.link]; if (!u) a.closest('li')?.remove(); else if (u.startsWith('/')) a.href = u; else ext(a, u); });
$$('[data-year]').forEach((n) => (n.textContent = new Date().getFullYear()));

// header: solid once the page scrolls
const header = $('#header');
if (header && !header.classList.contains('solid')) {
  const onScroll = () => header.classList.toggle('scrolled', scrollY > 30);
  addEventListener('scroll', onScroll, { passive: true }); onScroll();
}

// mobile menu
const burger = $('#burger'), menu = $('#nav');
const setMenu = (open) => {
  document.body.classList.toggle('menu-open', open);
  burger?.setAttribute('aria-expanded', String(open)); burger?.setAttribute('aria-label', open ? 'إغلاق القائمة' : 'القائمة');
};
if (menu) [...menu.children].forEach((a, i) => a.style.setProperty('--i', Math.min(i, 8)));
burger?.addEventListener('click', () => setMenu(!document.body.classList.contains('menu-open')));
menu?.addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(false); });
addEventListener('keydown', (e) => { if (e.key === 'Escape' && document.body.classList.contains('menu-open')) { setMenu(false); burger?.focus(); } });
matchMedia('(min-width: 921px)').addEventListener('change', (e) => { if (e.matches) setMenu(false); });

// reveal on scroll (+ stagger children of [data-stagger])
$$('[data-stagger]').forEach((g) => [...g.querySelectorAll('[data-reveal]')].forEach((el, i) => el.style.setProperty('--d', `${Math.min(i, 8) * 0.09}s`)));
const io = new IntersectionObserver((entries) => entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px', threshold: 0.12 });
$$('[data-reveal]').forEach((el) => io.observe(el));

// scrollspy for in-page nav links
const links = $$('#nav a[href^="#"]');
const spied = links.map((a) => document.getElementById(a.getAttribute('href').slice(1))).filter(Boolean);
if (spied.length) {
  const spy = new IntersectionObserver((entries) => entries.forEach((e) => {
    if (e.isIntersecting) links.forEach((a) => { const on = a.getAttribute('href') === '#' + e.target.id; a.classList.toggle('active', on); if (on) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
  }), { rootMargin: '-45% 0px -50% 0px' });
  spied.forEach((s) => spy.observe(s));
}
