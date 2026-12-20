// 3D design page: studio (options, lighting, camera), intro animation, order form.
import { $, $$, waLink } from './common.js';
import { CONFIG } from './config.js';
import { STYLES, LAYOUTS, CABINETS, COUNTERS, FLOORS, WALLS, GLASS, resolveDesign, describeDesign } from './designs.js';

const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const params = new URLSearchParams(location.search);
const KEYS = ['style', 'layout', 'cabinet', 'counter', 'floor', 'wall', 'glass', 'wa', 'wb'];
const state = { design: resolveDesign(Object.fromEntries(KEYS.filter((k) => params.has(k)).map((k) => [k, params.get(k)]))), snapshot: '', sending: false };
const designUrl = (d) => `${location.origin}/design?${new URLSearchParams(KEYS.map((k) => [k, d[k]]))}`;
let studio = null;

for (const n of $$('#respTime, [data-resp]')) n.textContent = CONFIG.responseTime;
for (const c of CONFIG.cities) $('#f-city').append(el('option', { value: c, textContent: c }));
for (const t of CONFIG.contactTimes) $('#f-time').append(el('option', { value: t, textContent: t }));

// ---------- options ----------
const LAYOUT_ICONS = { // tiny plan views (cabinets as blocks)
  straight: '<rect x="4" y="6" width="32" height="7" rx="1.5"/>',
  l: '<rect x="4" y="6" width="32" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="21" rx="1.5"/>',
  u: '<rect x="4" y="6" width="32" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="21" rx="1.5"/><rect x="29" y="13" width="7" height="14" rx="1.5"/>',
  island: '<rect x="4" y="6" width="32" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="21" rx="1.5"/><rect x="16" y="22" width="16" height="7" rx="1.5"/>',
};
function chipGroup(container, items, key, render) {
  for (const [id, item] of Object.entries(items)) {
    const b = render(id, item);
    b.dataset.id = id; b.type = 'button';
    b.addEventListener('click', () => setDesign(key === 'style' ? resolveDesign({ style: id, wa: state.design.wa, wb: state.design.wb }) : { ...state.design, [key]: id }));
    container.append(b);
  }
}
chipGroup($('#optStyle'), STYLES, 'style', (id, s) => el('button', { className: 'style-card', title: s.descAr },
  el('img', { src: `/img/designs/${id}.jpg`, alt: '', loading: 'lazy', width: 300, height: 200 }), el('span', { textContent: s.nameAr })));
chipGroup($('#optLayout'), LAYOUTS, 'layout', (id, l) => {
  const b = el('button', { className: 'layout-card', title: l.descAr });
  b.innerHTML = `<svg viewBox="0 0 40 40" aria-hidden="true">${LAYOUT_ICONS[id] || ''}</svg>`;
  b.append(el('span', { textContent: l.nameAr })); return b;
});
const swatch = (name, bg) => { const b = el('button', { className: 'swatch', title: name, ariaLabel: name }); b.style.background = bg; return b; };
chipGroup($('#optCabinet'), CABINETS, 'cabinet', (id, c) => swatch(c.nameAr, c.wood ? `repeating-linear-gradient(90deg, ${c.color} 0 5px, ${c.dark} 5px 6px)` : c.color));
chipGroup($('#optCounter'), COUNTERS, 'counter', (id, c) => swatch(c.nameAr, c.swatch));
chipGroup($('#optFloor'), FLOORS, 'floor', (id, f) => swatch(f.nameAr, f.swatch));
chipGroup($('#optWall'), WALLS, 'wall', (id, w) => swatch(w.nameAr, w.color));
chipGroup($('#optGlass'), GLASS, 'glass', (id, g) => el('button', { className: 'chip', textContent: g.nameAr }));

const GROUPS = [['#optStyle', 'style', STYLES, '#valStyle'], ['#optLayout', 'layout', LAYOUTS, '#valLayout'], ['#optCabinet', 'cabinet', CABINETS, '#valCabinet'],
  ['#optCounter', 'counter', COUNTERS, '#valCounter'], ['#optFloor', 'floor', FLOORS, '#valFloor'], ['#optWall', 'wall', WALLS, '#valWall'], ['#optGlass', 'glass', GLASS, '#valGlass']];
function syncUI() {
  const d = state.design;
  for (const [sel, key, items, val] of GROUPS) {
    for (const b of $(sel).children) b.setAttribute('aria-pressed', String(b.dataset.id === d[key]));
    $(val).textContent = items[d[key]].nameAr;
  }
  $('#studioLabel').textContent = `${STYLES[d.style].nameAr} • ${LAYOUTS[d.layout].nameAr}`;
  $('#sizeA').value = d.wa; $('#sizeB').value = d.wb; showSizes(d.wa, d.wb);
  $('#rowB').hidden = d.layout === 'straight';
  history.replaceState(null, '', designUrl(d).replace(location.origin, ''));
  $('#chosenText').textContent = describeDesign(d);
}
// ---------- wall lengths ----------
const fmt = (cm) => (cm / 100).toFixed(1) + ' م';
function showSizes(a, b) { $('#valA').textContent = fmt(a); $('#valB').textContent = fmt(b); }
let sizeTimer = 0;
for (const id of ['sizeA', 'sizeB']) {
  $('#' + id).addEventListener('input', () => {
    const a = +$('#sizeA').value, b = +$('#sizeB').value;
    showSizes(a, b);
    clearTimeout(sizeTimer); // rebuild once the finger slows down, not on every pixel
    sizeTimer = setTimeout(() => setDesign({ ...state.design, wa: a, wb: b }), 220);
  });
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

// ---------- tabs ----------
const tabs = $$('.tabs [role="tab"]'), panes = $$('.pane');
const NEXT = ['التالي: الخزائن والسطح', 'التالي: الأرضية والجدران', ''];
function openTab(i) {
  tabs.forEach((t, k) => t.setAttribute('aria-selected', String(k === i)));
  panes.forEach((p, k) => { p.hidden = k !== i; p.classList.toggle('active', k === i); });
  const next = $('#nextTab');
  next.hidden = !NEXT[i];
  if (NEXT[i]) next.firstChild.textContent = NEXT[i] + ' ';
  next.dataset.to = i + 1;
}
tabs.forEach((t, i) => t.addEventListener('click', () => openTab(i)));
$('#nextTab').addEventListener('click', (e) => openTab(+e.currentTarget.dataset.to));
openTab(0);

$('#useDesign').addEventListener('click', () => { captureSnapshot(); $('#order').scrollIntoView({ behavior: 'smooth' }); setTimeout(() => $('#f-name').focus({ preventScroll: true }), 700); });

// ---------- share ----------
const shareDlg = $('#shareDlg');
$('#shareBtn').addEventListener('click', () => {
  const url = designUrl(state.design);
  const text = `شوف تصميم مطبخي من هاي لاين للمطابخ 👇\n${describeDesign(state.design)}\n${url}`;
  let img = '';
  try { img = studio ? studio.snapshot(1200, 750) : ''; } catch { img = ''; }
  $('#shareImg').hidden = !img; if (img) $('#shareImg').src = img;
  $('#shareSave').hidden = !img; if (img) $('#shareSave').href = img;
  $('#shareWa').href = `https://wa.me/?text=${encodeURIComponent(text)}`;
  $('#shareCopy').onclick = async () => {
    try { await navigator.clipboard.writeText(url); $('#shareCopy').textContent = '✓ تم النسخ'; } catch { prompt('انسخ الرابط:', url); }
    setTimeout(() => ($('#shareCopy').textContent = 'نسخ الرابط'), 2000);
  };
  $('#shareNative').hidden = !navigator.share;
  $('#shareNative').onclick = () => navigator.share({ title: 'تصميم مطبخي — هاي لاين للمطابخ', text: describeDesign(state.design), url }).catch(() => {});
  shareDlg.showModal();
});
$('#shareClose').addEventListener('click', () => shareDlg.close());
shareDlg.addEventListener('click', (e) => { if (e.target === shareDlg) shareDlg.close(); });

// ---------- viewer controls ----------
const press = (seg, attr, val) => { for (const b of $(seg).children) b.setAttribute('aria-pressed', String(b.dataset[attr] === val)); };
$('#moodSeg').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b || !studio) return;
  studio.setMood(b.dataset.mood); press('#moodSeg', 'mood', b.dataset.mood);
});
$('#viewSeg').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b || !studio) return;
  studio.setView(b.dataset.view); press('#viewSeg', 'view', b.dataset.view);
});
$('#studioCanvas').addEventListener('pointerdown', () => press('#viewSeg', 'view', ''));
const stage = $('#stage');
if (!document.fullscreenEnabled) $('#fullBtn').hidden = true;
$('#fullBtn').addEventListener('click', () => { const p = document.fullscreenElement ? document.exitFullscreen() : stage.requestFullscreen(); p?.catch?.(() => {}); });

// ---------- 3D ----------
const intro = $('#intro');
function endIntroUI() {
  intro.classList.add('done'); document.body.classList.remove('intro-on');
  if (studio) press('#moodSeg', 'mood', studio.mood);
  setTimeout(() => (intro.hidden = true), 1000);
}
async function init3D() {
  const { webglAvailable, createKitchenViewer, preloadLighting } = await import('./kitchen3d.js');
  if (!webglAvailable()) throw new Error('no webgl');
  await preloadLighting();
  document.body.classList.add('intro-on');
  studio = createKitchenViewer($('#studioCanvas'), { intro: true, onIntroEnd: endIntroUI });
  studio.setDesign(state.design);
  await studio.ready;
  if (!studio.introRunning) return endIntroUI(); // reduced motion: no intro
  $('#introLine').textContent = 'شاهد مطبخك يتشكّل أمامك...';
  $('#skipIntro').hidden = false;
}
$('#skipIntro').addEventListener('click', () => studio?.skipIntro());
init3D().catch((e) => {
  console.warn('3D disabled:', e.message);
  $$('.fallback').forEach((f) => (f.hidden = false));
  $$('#studioCanvas, .tools-3d, #intro').forEach((n) => (n.hidden = true));
  document.body.classList.remove('intro-on');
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

const btn = $('#submitBtn'), btnLabel = btn.querySelector('span');
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (state.sending) return;
  const data = Object.fromEntries(new FormData(form));
  const bad = validate(data);
  showErrors(bad);
  if (bad.length) return;

  state.sending = true;
  btn.disabled = true; btnLabel.textContent = 'جاري الإرسال...';
  $('#formError').hidden = true;
  if (!state.snapshot) captureSnapshot();
  try {
    const res = await fetch('/api/orders', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ...data, area: data.area ? toLatin(data.area) : '', design: state.design, snapshot: state.snapshot }),
    });
    const out = await res.json().catch(() => ({}));
    if (!res.ok || !out.id) throw new Error(out.error || 'server');

    // email notification copy via Netlify Forms (best effort, the order is already saved)
    const nf = new URLSearchParams({ 'form-name': 'order-notification', orderId: out.id, name: data.name, phone: data.phone, city: data.city,
      district: data.district || '', area: data.area || '', contactTime: data.contactTime || '', design: describeDesign(state.design),
      notes: data.notes || '', dashboard: location.origin + '/admin#' + out.id, subject: `طلب مطبخ جديد ${out.id} - ${data.name}`, website: '' });
    fetch('/', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: nf.toString() }).catch(() => {});

    $('#orderIdOut').textContent = out.id;
    $('#waAfter').href = waLink(summary(out.id, data));
    $('#successDlg').showModal();
    form.reset();
  } catch (err) {
    const fallback = waLink(summary('—', data) + (data.phone ? `\nالجوال: ${data.phone}` : ''));
    $('#formError').replaceChildren('صار خطأ في الإرسال. حاول مرة ثانية، أو ', el('a', { href: fallback, target: '_blank', rel: 'noopener', textContent: 'أرسل طلبك عبر واتساب' }), '.');
    $('#formError').hidden = false;
  } finally {
    state.sending = false; btn.disabled = false; btnLabel.textContent = 'أرسل طلبي';
  }
});
$('#closeDlg').addEventListener('click', () => $('#successDlg').close());
