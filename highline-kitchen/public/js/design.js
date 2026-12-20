// 3D design page: studio (options, lighting, camera), intro animation, order form.
import { $, $$, waLink } from './common.js';
import { CONFIG } from './config.js';
import { STYLES, LAYOUTS, CABINETS, COUNTERS, FLOORS, WALLS, GLASS, WSTYLES, WLAYOUTS, WFRONTS, WFRAMES, ISLANDS, TVSTYLES, TVWALLS, DISPLAYS, NICHES, TVSIZES, MATS, matOf, resolveDesign, describeDesign } from './designs.js';

const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const params = new URLSearchParams(location.search);
const KEYS = { kitchen: ['style', 'layout', 'cabinet', 'counter', 'floor', 'wall', 'glass', 'wa', 'wb'],
  wardrobe: ['type', 'wstyle', 'wlayout', 'wfront', 'wframe', 'island', 'cabinet', 'floor', 'wall', 'ww', 'wd'],
  tv: ['type', 'tvstyle', 'tvwall', 'display', 'niche', 'tvsize', 'cabinet', 'floor', 'wall', 'tw'] };
const ALL_KEYS = [...new Set(Object.values(KEYS).flat())];
// wording that changes with what is being designed
const TEXT = {
  kitchen: { title: 'خصّص مطبخك', sub: 'كل تغيير يظهر مباشرة في المطبخ', tab2: 'الخزائن والسطح', cab: 'لون الخزائن', what: 'مطبخك', mine: 'مطبخي', order: 'مطبخ', watch: 'شاهد مطبخك يتشكّل أمامك...' },
  wardrobe: { title: 'خصّص دولابك', sub: 'كل تغيير يظهر مباشرة في الدولاب', tab2: 'الواجهات واللون', cab: 'لون الدولاب', what: 'دولابك', mine: 'دولابي', order: 'دولاب', watch: 'شاهد دولابك يتشكّل أمامك...' },
  tv: { title: 'خصّص وحدة التلفزيون', sub: 'كل تغيير يظهر مباشرة في الصالة', tab2: 'الجدار واللون', cab: 'لون الوحدة والرفوف', what: 'وحدة التلفزيون', mine: 'وحدة التلفزيون', order: 'وحدة تلفزيون', watch: 'شاهد وحدة التلفزيون تتشكّل أمامك...' },
};
const txt = () => TEXT[state.design.type] || TEXT.kitchen;
const state = { design: resolveDesign(Object.fromEntries(ALL_KEYS.filter((k) => params.has(k)).map((k) => [k, params.get(k)]))), snapshot: '', sending: false };
const last = {}; // last design of each type, restored when switching back
const designUrl = (d) => `${location.origin}/design?${new URLSearchParams(KEYS[d.type].map((k) => [k, d[k]]))}`;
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
    b.addEventListener('click', () => setDesign(key === 'style' ? resolveDesign({ style: id, wa: state.design.wa, wb: state.design.wb })
      : key === 'wstyle' ? resolveDesign({ type: 'wardrobe', wstyle: id, ww: state.design.ww, wd: state.design.wd })
      : key === 'tvstyle' ? resolveDesign({ type: 'tv', tvstyle: id, tw: state.design.tw }) : { ...state.design, [key]: id }));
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
// HighLine's catalogue colours, shown as their sample photos; one material line at a time
const REAL_COLOURS = Object.fromEntries(Object.entries(CABINETS).filter(([, c]) => c.mat));
chipGroup($('#optCabinet'), REAL_COLOURS, 'cabinet', (id, c) => { const b = swatch(`${c.nameAr} — ${c.code}`, `center / cover url(${c.img})`); b.dataset.mat = c.mat; return b; });
const lastColour = {}; // switching line returns to the colour last picked in that line
for (const [id, m] of Object.entries(MATS)) {
  const b = el('button', { className: 'chip', type: 'button', textContent: m.nameAr }); b.dataset.id = id;
  b.addEventListener('click', () => {
    const cur = matOf(state.design.cabinet);
    if (cur) lastColour[cur] = state.design.cabinet;
    if (cur !== id) setDesign({ ...state.design, cabinet: lastColour[id] || m.def });
  });
  $('#optMat').append(b);
}
chipGroup($('#optCounter'), COUNTERS, 'counter', (id, c) => swatch(c.nameAr, c.swatch));
chipGroup($('#optFloor'), FLOORS, 'floor', (id, f) => swatch(f.nameAr, f.swatch));
chipGroup($('#optWall'), WALLS, 'wall', (id, w) => swatch(w.nameAr, w.color));
chipGroup($('#optGlass'), GLASS, 'glass', (id, g) => el('button', { className: 'chip', textContent: g.nameAr }));
// wardrobe options (preset cards use HighLine's own wardrobe photos)
chipGroup($('#optWStyle'), WSTYLES, 'wstyle', (id, s) => el('button', { className: 'style-card' }, el('img', { src: s.img, alt: '', loading: 'lazy', width: 300, height: 180 }), el('span', { textContent: s.nameAr })));
const chip = (id, o) => el('button', { className: 'chip', textContent: o.nameAr });
chipGroup($('#optWLayout'), WLAYOUTS, 'wlayout', chip);
chipGroup($('#optIsland'), ISLANDS, 'island', chip);
chipGroup($('#optWFront'), WFRONTS, 'wfront', chip);
chipGroup($('#optWFrame'), WFRAMES, 'wframe', (id, f) => swatch(f.nameAr, f.color));
// TV units (preset cards are renders of each preset)
chipGroup($('#optTvStyle'), TVSTYLES, 'tvstyle', (id, s) => el('button', { className: 'style-card' }, el('img', { src: `/img/designs/tv-${id}.jpg`, alt: '', loading: 'lazy', width: 300, height: 200 }), el('span', { textContent: s.nameAr })));
chipGroup($('#optDisplay'), DISPLAYS, 'display', chip);
chipGroup($('#optNiche'), NICHES, 'niche', chip);
chipGroup($('#optTvWall'), TVWALLS, 'tvwall', chip);
chipGroup($('#optTvSize'), TVSIZES, 'tvsize', chip);

const GROUPS = [['#optStyle', 'style', STYLES, '#valStyle'], ['#optLayout', 'layout', LAYOUTS, '#valLayout'], ['#optCabinet', 'cabinet', CABINETS, '#valCabinet'],
  ['#optCounter', 'counter', COUNTERS, '#valCounter'], ['#optFloor', 'floor', FLOORS, '#valFloor'], ['#optWall', 'wall', WALLS, '#valWall'], ['#optGlass', 'glass', GLASS, '#valGlass'],
  ['#optWStyle', 'wstyle', WSTYLES, '#valWStyle'], ['#optWLayout', 'wlayout', WLAYOUTS, '#valWLayout'], ['#optIsland', 'island', ISLANDS, '#valIsland'],
  ['#optWFront', 'wfront', WFRONTS, '#valWFront'], ['#optWFrame', 'wframe', WFRAMES, '#valWFrame'],
  ['#optTvStyle', 'tvstyle', TVSTYLES, '#valTvStyle'], ['#optDisplay', 'display', DISPLAYS, '#valDisplay'], ['#optNiche', 'niche', NICHES, '#valNiche'],
  ['#optTvWall', 'tvwall', TVWALLS, '#valTvWall'], ['#optTvSize', 'tvsize', TVSIZES, '#valTvSize']];
function syncUI() {
  const d = state.design;
  for (const [sel, key, items, val] of GROUPS) {
    for (const b of $(sel).children) b.setAttribute('aria-pressed', String(b.dataset.id === d[key]));
    $(val).textContent = items[d[key]]?.nameAr || ''; // kitchen designs have no wardrobe fields and vice versa
  }
  const line = matOf(d.cabinet), c = CABINETS[d.cabinet];
  for (const b of $('#optMat').children) b.setAttribute('aria-pressed', String(b.dataset.id === line));
  for (const b of $('#optCabinet').children) b.hidden = b.dataset.mat !== (line || 'chipboard'); // old generic colours: show the first line
  $('#valMat').textContent = MATS[line]?.nameAr || '';
  $('#valCabinet').textContent = c?.mat ? `${c.nameAr} • ${c.code}` : c?.nameAr || '';
  const w = d.type === 'wardrobe', tv = d.type === 'tv', T = txt();
  document.body.dataset.type = d.type;
  document.body.classList.toggle('type-wardrobe', w);
  for (const b of $('#typeSeg').children) b.setAttribute('aria-pressed', String(b.dataset.type === d.type));
  $('#panelTitle').textContent = T.title;
  $('#panelSub').textContent = T.sub;
  $('#tab2Label').textContent = T.tab2;
  $('#cabLabel').textContent = T.cab;
  $('#introWhat').textContent = T.what;
  $('#studioLabel').textContent = w ? `${WSTYLES[d.wstyle].nameAr} • ${WLAYOUTS[d.wlayout].nameAr}`
    : tv ? `وحدة تلفزيون • ${TVSTYLES[d.tvstyle].nameAr}` : `${STYLES[d.style].nameAr} • ${LAYOUTS[d.layout].nameAr}`;
  if (w) { $('#sizeW1').value = d.ww; $('#sizeW2').value = d.wd; showWSizes(d.ww, d.wd); $('#rowW2').hidden = d.wlayout === 'wall'; }
  else if (tv) { $('#sizeT').value = d.tw; $('#valT').textContent = fmt(d.tw); }
  else { $('#sizeA').value = d.wa; $('#sizeB').value = d.wb; showSizes(d.wa, d.wb); $('#rowB').hidden = d.layout === 'straight'; }
  const tab = $('#tab-2').getAttribute('aria-selected') === 'true' ? 1 : $('#tab-1').getAttribute('aria-selected') === 'true' ? 0 : 2;
  if (NEXT_TEXT[tab]) $('#nextTab').firstChild.textContent = NEXT_TEXT[tab]() + ' ';
  history.replaceState(null, '', designUrl(d).replace(location.origin, ''));
  $('#chosenText').textContent = describeDesign(d);
}
// ---------- wall lengths ----------
const fmt = (cm) => (cm / 100).toFixed(1) + ' م';
function showSizes(a, b) { $('#valA').textContent = fmt(a); $('#valB').textContent = fmt(b); }
function showWSizes(a, b) { $('#valW1').textContent = fmt(a); $('#valW2').textContent = fmt(b); }
for (const id of ['sizeW1', 'sizeW2']) {
  $('#' + id).addEventListener('input', () => {
    const a = +$('#sizeW1').value, b = +$('#sizeW2').value;
    showWSizes(a, b);
    clearTimeout(sizeTimer);
    sizeTimer = setTimeout(() => setDesign({ ...state.design, ww: a, wd: b }), 220);
  });
}
$('#sizeT').addEventListener('input', () => {
  const t = +$('#sizeT').value;
  $('#valT').textContent = fmt(t);
  clearTimeout(sizeTimer);
  sizeTimer = setTimeout(() => setDesign({ ...state.design, tw: t }), 220);
});
// kitchen / wardrobe / TV: each keeps its own last design
$('#typeSeg').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b || b.dataset.type === state.design.type) return;
  last[state.design.type] = state.design;
  setDesign(last[b.dataset.type] || resolveDesign(b.dataset.type === 'kitchen' ? { style: 'modern' } : { type: b.dataset.type }));
  openTab(0);
});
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
const NEXT_TEXT = [() => 'التالي: ' + txt().tab2, () => 'التالي: الأرضية والجدران', null];
function openTab(i) {
  tabs.forEach((t, k) => t.setAttribute('aria-selected', String(k === i)));
  panes.forEach((p, k) => { p.hidden = k !== i; p.classList.toggle('active', k === i); });
  const next = $('#nextTab');
  next.hidden = !NEXT_TEXT[i];
  if (NEXT_TEXT[i]) next.firstChild.textContent = NEXT_TEXT[i]() + ' ';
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
  const mine = txt().mine;
  const text = `شوف تصميم ${mine} من هاي لاين للمطابخ 👇\n${describeDesign(state.design)}\n${url}`;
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
  $('#shareNative').onclick = () => navigator.share({ title: `تصميم ${mine} — هاي لاين للمطابخ`, text: describeDesign(state.design), url }).catch(() => {});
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
  $('#introLine').textContent = txt().watch;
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
  const what = txt().order;
  return [`السلام عليكم، أرسلت طلب ${what} من الموقع.`, `رقم الطلب: ${id}`, `الاسم: ${data.name}`, `المدينة: ${data.city}${data.district ? ' - ' + data.district : ''}`,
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
    const res = await fetch(CONFIG.api + '/api/orders', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ...data, area: data.area ? toLatin(data.area) : '', design: state.design, snapshot: state.snapshot }),
    });
    const out = await res.json().catch(() => ({}));
    if (!res.ok || !out.id) throw new Error(out.error || 'server');

    // email notification copy via Netlify Forms (best effort, the order is already saved)
    const nf = new URLSearchParams({ 'form-name': 'order-notification', orderId: out.id, name: data.name, phone: data.phone, city: data.city,
      district: data.district || '', area: data.area || '', contactTime: data.contactTime || '', design: describeDesign(state.design),
      notes: data.notes || '', dashboard: location.origin + '/admin#' + out.id, subject: `طلب ${txt().order} جديد ${out.id} - ${data.name}`, website: '' });
    fetch(CONFIG.api + '/', { method: 'POST', mode: CONFIG.api ? 'no-cors' : 'same-origin', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: nf.toString() }).catch(() => {});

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
