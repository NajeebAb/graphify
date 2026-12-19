import { STYLES, LAYOUTS, CABINETS, COUNTERS, FLOORS, WALLS, resolveDesign, describeDesign } from './designs.js';
import { CONFIG } from './config.js';

const $ = (s, el = document) => el.querySelector(s);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const waLink = (num, text) => `https://wa.me/${num}?text=${encodeURIComponent(text)}`;

const state = { design: resolveDesign({ style: 'modern' }), snapshot: '', sending: false };
let studio = null, hero = null, has3D = false;

// ---------- static bits ----------
$('#year').textContent = new Date().getFullYear();
$('#respTime').textContent = CONFIG.responseTime;
$('#respTime2').textContent = CONFIG.responseTime;
const waGeneral = waLink(CONFIG.whatsapp, `السلام عليكم، أبغى استفسر عن تصميم مطبخ من ${CONFIG.brandAr}`);
$('#waFloat').href = waGeneral; $('#footWa').href = waGeneral;
$('#footPhone').href = 'tel:+' + CONFIG.whatsapp; $('#footPhone').textContent = CONFIG.phoneDisplay; $('#footPhone').dir = 'ltr';
$('#footEmail').href = 'mailto:' + CONFIG.email; $('#footEmail').textContent = CONFIG.email;
if (CONFIG.mapUrl) { $('#footMap').href = CONFIG.mapUrl; $('#visitCard').href = CONFIG.mapUrl; } else { $('#footMap').remove(); $('#visitCard').remove(); }
for (const c of CONFIG.cities) $('#f-city').append(el('option', { value: c, textContent: c }));
for (const t of CONFIG.contactTimes) $('#f-time').append(el('option', { value: t, textContent: t }));
$('#burger').addEventListener('click', () => $('#nav').classList.toggle('open'));
$('#nav').addEventListener('click', (e) => { if (e.target.tagName === 'A') $('#nav').classList.remove('open'); });

// ---------- design cards ----------
const cards = {};
for (const [id, s] of Object.entries(STYLES)) {
  const cab = CABINETS[s.defaults.cabinet];
  const img = el('img', { alt: 'مطبخ ' + s.nameAr, loading: 'lazy' });
  const thumb = el('div', { className: 'design-thumb' }, img, el('span', { className: 'tag', textContent: LAYOUTS[s.defaults.layout].nameAr }));
  thumb.style.setProperty('--c1', '#f1ebe2'); thumb.style.setProperty('--c2', cab.color);
  const card = el('button', { className: 'design-card', type: 'button' }, thumb,
    el('div', { className: 'design-body' }, el('h3', { textContent: s.nameAr }), el('p', { textContent: s.descAr }),
      el('span', { className: 'go', textContent: 'جرّب هذا التصميم ←' })));
  card.addEventListener('click', () => { setDesign(resolveDesign({ style: id })); $('#studio').scrollIntoView({ behavior: 'smooth' }); });
  $('#designsGrid').append(card); cards[id] = img;
}

// ---------- studio options ----------
function chipGroup(container, items, key, render) {
  for (const [id, item] of Object.entries(items)) {
    const b = render(id, item);
    b.dataset.id = id; b.type = 'button';
    b.addEventListener('click', () => {
      const next = key === 'style' ? resolveDesign({ style: id }) : { ...state.design, [key]: id };
      setDesign(next);
    });
    container.append(b);
  }
}
chipGroup($('#optStyle'), STYLES, 'style', (id, s) => el('button', { className: 'chip', textContent: s.nameAr }));
chipGroup($('#optLayout'), LAYOUTS, 'layout', (id, l) => el('button', { className: 'chip', textContent: l.nameAr, title: l.descAr }));
chipGroup($('#optCabinet'), CABINETS, 'cabinet', (id, c) => {
  const b = el('button', { className: 'swatch', title: c.nameAr, ariaLabel: c.nameAr });
  b.style.background = c.wood ? `repeating-linear-gradient(90deg, ${c.color} 0 5px, ${c.dark} 5px 6px)` : c.color; return b;
});
chipGroup($('#optCounter'), COUNTERS, 'counter', (id, c) => {
  const b = el('button', { className: 'swatch', title: c.nameAr, ariaLabel: c.nameAr });
  b.style.background = c.swatch; return b;
});
chipGroup($('#optFloor'), FLOORS, 'floor', (id, f) => {
  const b = el('button', { className: 'swatch', title: f.nameAr, ariaLabel: f.nameAr });
  b.style.background = f.swatch; return b;
});
chipGroup($('#optWall'), WALLS, 'wall', (id, w) => {
  const b = el('button', { className: 'swatch', title: w.nameAr, ariaLabel: w.nameAr });
  b.style.background = w.color; return b;
});

const GROUPS = [['#optStyle', 'style'], ['#optLayout', 'layout'], ['#optCabinet', 'cabinet'], ['#optCounter', 'counter'], ['#optFloor', 'floor'], ['#optWall', 'wall']];
function syncUI() {
  const d = state.design;
  for (const [sel, key] of GROUPS) for (const b of $(sel).children) b.setAttribute('aria-pressed', String(b.dataset.id === d[key]));
  $('#valCabinet').textContent = CABINETS[d.cabinet].nameAr;
  $('#valCounter').textContent = COUNTERS[d.counter].nameAr;
  $('#valFloor').textContent = FLOORS[d.floor].nameAr;
  $('#valWall').textContent = WALLS[d.wall].nameAr;
  $('#studioLabel').textContent = `${STYLES[d.style].nameAr} • ${LAYOUTS[d.layout].nameAr}`;
  $('#chosenText').textContent = describeDesign(d);
}

function setDesign(d) {
  state.design = resolveDesign(d);
  state.snapshot = ''; // stale once the design changes
  $('#chosenImg').hidden = true; $('#chosenPh').hidden = false;
  if (studio) studio.setDesign(state.design);
  syncUI();
}

function captureSnapshot() {
  if (!studio) return '';
  try { state.snapshot = studio.snapshot(800, 500); } catch { state.snapshot = ''; }
  if (state.snapshot) { $('#chosenImg').src = state.snapshot; $('#chosenImg').hidden = false; $('#chosenPh').hidden = true; }
  return state.snapshot;
}

$('#useDesign').addEventListener('click', () => { captureSnapshot(); $('#order').scrollIntoView({ behavior: 'smooth' }); setTimeout(() => $('#f-name').focus({ preventScroll: true }), 700); });

// viewer controls: lighting mood, camera views, fullscreen
const press = (seg, attr, val) => { for (const b of $(seg).children) b.setAttribute('aria-pressed', String(b.dataset[attr] === val)); };
$('#moodSeg').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b || !studio) return;
  studio.setMood(b.dataset.mood); press('#moodSeg', 'mood', b.dataset.mood);
});
$('#viewSeg').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b || !studio) return;
  studio.setView(b.dataset.view); press('#viewSeg', 'view', b.dataset.view);
});
$('#studioCanvas').addEventListener('pointerdown', () => press('#viewSeg', 'view', '')); // free orbit: no preset active
const view = $('#studioView');
if (!document.fullscreenEnabled) $('#fullBtn').hidden = true;
$('#fullBtn').addEventListener('click', () => (document.fullscreenElement ? document.exitFullscreen() : view.requestFullscreen()).catch(() => {}));

// ---------- 3D ----------
async function init3D() {
  const { webglAvailable, createKitchenViewer, preloadLighting } = await import('./kitchen3d.js');
  if (!webglAvailable()) throw new Error('no webgl');
  await preloadLighting();
  hero = createKitchenViewer($('#heroCanvas'), { sway: true, mood: 'evening' });
  hero.setDesign({ style: 'modern', layout: 'island' });
  studio = createKitchenViewer($('#studioCanvas'));
  studio.setDesign(state.design);
  has3D = true;
  requestAnimationFrame(() => requestAnimationFrame(() => $('#studioLoading').classList.add('done')));
  // thumbnails, one at a time when the browser is idle
  setTimeout(() => {
    const thumbs = createKitchenViewer($('#thumbCanvas'), { interactive: false });
    thumbs.pause();
    const ids = Object.keys(STYLES);
    const next = () => {
      const id = ids.shift();
      if (!id) { thumbs.dispose(); $('#thumbCanvas').remove(); return; }
      thumbs.setDesign({ style: id });
      const img = cards[id];
      img.onload = () => img.classList.add('loaded');
      img.src = thumbs.snapshot(600, 400);
      setTimeout(next, 60);
    };
    next();
  }, 900);
}
init3D().catch((e) => {
  console.warn('3D disabled:', e.message);
  document.querySelectorAll('.fallback').forEach((f) => (f.hidden = false));
  document.querySelectorAll('#heroCanvas, #studioCanvas, .hint-3d, .tools-3d, #studioLoading').forEach((n) => (n.hidden = true));
  $('#thumbCanvas')?.remove();
});
syncUI();

// ---------- order form ----------
const form = $('#orderForm');
const toLatin = (s) => s.replace(/[\u0660-\u0669]/g, (d) => d.charCodeAt(0) - 0x660).replace(/[\u06F0-\u06F9]/g, (d) => d.charCodeAt(0) - 0x6f0);
function normalizePhone(v) {
  let d = toLatin(v || '').replace(/[\s\-()+.]/g, '');
  if (!/^\d+$/.test(d)) return null;
  if (d.startsWith('00966')) d = d.slice(5); else if (d.startsWith('966')) d = d.slice(3); else if (d.startsWith('0')) d = d.slice(1);
  return /^5\d{8}$/.test(d) ? '966' + d : null;
}
function validate(data) {
  const bad = [];
  if ((data.name || '').trim().length < 2) bad.push('name');
  if (!normalizePhone(data.phone)) bad.push('phone');
  if (!data.city) bad.push('city');
  if (data.area && !(Number(toLatin(data.area)) >= 1 && Number(toLatin(data.area)) <= 200)) bad.push('area');
  return bad;
}
function showErrors(bad) {
  form.querySelectorAll('.field').forEach((f) => f.classList.remove('invalid'));
  for (const k of bad) form.querySelector(`[name="${k}"]`)?.closest('.field').classList.add('invalid');
  if (bad.length) form.querySelector(`[name="${bad[0]}"]`).focus();
}
form.addEventListener('input', (e) => e.target.closest('.field')?.classList.remove('invalid'));

function summary(id, data) {
  return [`السلام عليكم، أرسلت طلب مطبخ من الموقع.`, `رقم الطلب: ${id}`, `الاسم: ${data.name}`, `المدينة: ${data.city}${data.district ? ' - ' + data.district : ''}`,
    `التصميم: ${describeDesign(state.design)}`, data.area ? `المساحة التقريبية: ${data.area} م²` : ''].filter(Boolean).join('\n');
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (state.sending) return;
  const data = Object.fromEntries(new FormData(form));
  const bad = validate(data);
  showErrors(bad);
  if (bad.length) return;

  state.sending = true;
  const btn = $('#submitBtn'); btn.disabled = true; btn.textContent = 'جاري الإرسال...';
  $('#formError').hidden = true;
  if (!state.snapshot) captureSnapshot();
  try {
    const res = await fetch('/api/orders', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ...data, area: data.area ? toLatin(data.area) : '', design: state.design, snapshot: state.snapshot }),
    });
    const out = await res.json().catch(() => ({}));
    if (!res.ok || !out.id) throw new Error(out.error || 'server');

    // email notification copy via Netlify Forms (best effort, order is already saved)
    const nf = new URLSearchParams({ 'form-name': 'order-notification', orderId: out.id, name: data.name, phone: data.phone, city: data.city,
      district: data.district || '', area: data.area || '', contactTime: data.contactTime || '', design: describeDesign(state.design),
      notes: data.notes || '', dashboard: location.origin + '/admin#' + out.id, subject: `طلب مطبخ جديد ${out.id} - ${data.name}`, website: '' });
    fetch('/', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: nf.toString() }).catch(() => {});

    $('#orderIdOut').textContent = out.id;
    $('#waAfter').href = waLink(CONFIG.whatsapp, summary(out.id, data));
    $('#successDlg').showModal();
    form.reset();
  } catch (err) {
    const fallback = waLink(CONFIG.whatsapp, summary('—', data) + (data.phone ? `\nالجوال: ${data.phone}` : ''));
    const box = $('#formError');
    box.replaceChildren('صار خطأ في الإرسال. حاول مرة ثانية، أو ', el('a', { href: fallback, target: '_blank', rel: 'noopener', textContent: 'أرسل طلبك عبر واتساب' }), '.');
    box.hidden = false;
  } finally {
    state.sending = false; btn.disabled = false; btn.textContent = 'أرسل طلبي';
  }
});
$('#closeDlg').addEventListener('click', () => $('#successDlg').close());
