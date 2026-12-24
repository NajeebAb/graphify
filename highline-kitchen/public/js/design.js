// 3D design page: studio (options, lighting, camera), intro animation, order form.
import { $, $$, waLink, ads } from './common.js';
import { CONFIG } from './config.js';
import { STYLES, LAYOUTS, CABINETS, COUNTERS, FLOORS, WALLS, GLASS, WSTYLES, WLAYOUTS, WFRONTS, WFRAMES, ISLANDS, TVSTYLES, TVWALLS, DISPLAYS, NICHES, TVSIZES, MATS, matOf, resolveDesign, describeDesign,
  TYPE_ORDER, summaryLines, projectTitle, describeOrderDesigns, DESIGN_KEYS, slimDesign, encodeProject, decodeProject, projectQuery, excludedIn } from './designs.js';
import { drawSummary } from './summary.js';
import { sizeLimits } from './3d/layout.js';

const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const params = new URLSearchParams(location.search);
const KEYS = DESIGN_KEYS;
const ALL_KEYS = [...new Set(Object.values(KEYS).flat())];
// wording that changes with what is being designed
const TEXT = {
  kitchen: { title: 'خصّص مطبخك', sub: 'كل تغيير يظهر مباشرة في المطبخ', tab2: 'الخزائن والسطح', cab: 'لون الخزائن', what: 'مطبخك', mine: 'مطبخي', order: 'مطبخ', watch: 'شاهد مطبخك يتشكّل أمامك...' },
  wardrobe: { title: 'خصّص دولابك', sub: 'كل تغيير يظهر مباشرة في الدولاب', tab2: 'الواجهات واللون', cab: 'لون الدولاب', what: 'دولابك', mine: 'دولابي', order: 'دولاب', watch: 'شاهد دولابك يتشكّل أمامك...' },
  tv: { title: 'خصّص وحدة التلفزيون', sub: 'كل تغيير يظهر مباشرة في الصالة', tab2: 'الجدار واللون', cab: 'لون الوحدة والرفوف', what: 'وحدة التلفزيون', mine: 'وحدة التلفزيون', order: 'وحدة تلفزيون', watch: 'شاهد وحدة التلفزيون تتشكّل أمامك...' },
};
const txt = () => TEXT[state.design.type] || TEXT.kitchen;
const FIRST = { style: 'villa' }, asked = Object.fromEntries(ALL_KEYS.filter((k) => params.has(k)).map((k) => [k, params.get(k)])); // with no design in the link the studio opens on the kitchen we really built
const state = { design: resolveDesign(Object.keys(asked).length ? asked : FIRST), snapshot: '', sending: false };
const last = {}; // last design of each type, restored when switching back
const designUrl = (d) => `${location.origin}/design?${new URLSearchParams(KEYS[d.type].map((k) => [k, d[k]]))}`;
let studio = null;
const toOrder = location.hash === '#order'; // came to send the order: straight to the form, no opening sequence

// ---------- project: the designs the customer worked on (kitchen, wardrobe, TV unit) ----------
// A type belongs to the project once the customer changes something in it; the one on screen always counts.
const touched = new Set(), excluded = new Set();
const designOf = (t) => (t === state.design.type ? state.design : last[t]);
const projectTypes = () => TYPE_ORDER.filter((t) => (t === state.design.type || touched.has(t)) && designOf(t));
const projectDesigns = () => projectTypes().filter((t) => !excluded.has(t)).map(designOf);
const isProject = () => projectDesigns().length > 1;
const slim = slimDesign;
const projectUrl = () => `${location.origin}/design?p=${encodeProject(projectDesigns())}`;
function saveProject() {
  try { sessionStorage.setItem('hl-project', JSON.stringify({ designs: TYPE_ORDER.filter((t) => touched.has(t) && designOf(t)).map((t) => slim(designOf(t))), excluded: [...excluded], current: state.design.type })); } catch {}
}
// a shared project link (?p=…) opens every design; otherwise a reload keeps this visit's project
const shared = params.has('p') ? decodeProject(params.get('p')) : null;
if (shared) {
  for (const d of shared) { last[d.type] = d; touched.add(d.type); }
  for (const t of excludedIn(params, shared)) excluded.add(t);
  state.design = shared[0]; saveProject();
} else {
  try {
    const saved = JSON.parse(sessionStorage.getItem('hl-project') || 'null');
    // an address without a design in it (the menu, "design your wardrobe" on the home page): go on with what the customer made, instead of starting over
    const list = (saved?.designs || []).map((x) => resolveDesign(x)), want = params.get('type'), kept = ALL_KEYS.some((k) => k !== 'type' && params.has(k)) ? null : list.find((d) => d.type === (want || saved.current)) || (want ? null : list[0]);
    if (kept) state.design = kept;
    for (const x of saved?.designs || []) { const d = resolveDesign(x); if (d.type !== state.design.type) last[d.type] = d; touched.add(d.type); }
    for (const t of saved?.excluded || []) if (TYPE_ORDER.includes(t)) excluded.add(t);
  } catch {}
}

for (const n of $$('#respTime, [data-resp]')) n.textContent = CONFIG.responseTime;
for (const c of CONFIG.cities) $('#f-city').append(el('option', { value: c, textContent: c }));
for (const t of CONFIG.contactTimes) $('#f-time').append(el('option', { value: t, textContent: t }));

// ---------- options ----------
const LAYOUT_ICONS = { // tiny plan views (cabinets as blocks)
  straight: '<rect x="4" y="6" width="32" height="7" rx="1.5"/>',
  l: '<rect x="4" y="6" width="32" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="21" rx="1.5"/>',
  u: '<rect x="4" y="6" width="32" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="21" rx="1.5"/><rect x="29" y="13" width="7" height="14" rx="1.5"/>',
  island: '<rect x="4" y="6" width="32" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="21" rx="1.5"/><rect x="16" y="22" width="16" height="7" rx="1.5"/>',
  grand: '<rect x="4" y="5" width="32" height="7" rx="1.5"/><rect x="4" y="12" width="7" height="22" rx="1.5"/><rect x="29" y="12" width="7" height="18" rx="1.5"/><rect x="15" y="16" width="10" height="6" rx="1.5"/><rect x="15" y="23" width="10" height="13" rx="1.5"/>',
};
/** The grand plan needs a bigger room than the others: going to it or away from it starts from its own usual sizes. */
const refit = (d) => { const next = resolveDesign(d), was = state.design; return was.type === 'kitchen' && next.type === 'kitchen' && (was.layout === 'grand') !== (next.layout === 'grand') ? resolveDesign({ ...next, wa: undefined, wb: undefined }) : next; };
function chipGroup(container, items, key, render) {
  for (const [id, item] of Object.entries(items)) {
    const b = render(id, item);
    b.dataset.id = id; b.type = 'button';
    b.addEventListener('click', () => setDesign(key === 'style' ? refit({ style: id, wa: state.design.wa, wb: state.design.wb })
      : key === 'wstyle' ? resolveDesign({ type: 'wardrobe', wstyle: id, ww: state.design.ww, wd: state.design.wd })
      : key === 'tvstyle' ? resolveDesign({ type: 'tv', tvstyle: id, tw: state.design.tw }) : refit({ ...state.design, [key]: id })));
    container.append(b);
  }
}
chipGroup($('#optStyle'), STYLES, 'style', (id, s) => el('button', { className: id === 'villa' ? 'style-card wide' : 'style-card', title: s.descAr },
  el('img', { src: `/img/designs/${id}.webp`, alt: '', loading: 'lazy', width: 300, height: 200 }), el('span', { textContent: s.nameAr })));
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
chipGroup($('#optTvStyle'), TVSTYLES, 'tvstyle', (id, s) => el('button', { className: 'style-card' }, el('img', { src: `/img/designs/tv-${id}.webp`, alt: '', loading: 'lazy', width: 300, height: 200 }), el('span', { textContent: s.nameAr })));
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
  const inProject = projectDesigns().map((x) => x.type), proj = inProject.length > 1;
  for (const b of $('#typeSeg').children) { b.setAttribute('aria-pressed', String(b.dataset.type === d.type)); b.classList.toggle('in-project', proj && inProject.includes(b.dataset.type)); }
  $('#shareBtn').lastChild.textContent = proj ? `ملخص مشروعي (${inProject.length}) وشاركه` : 'شارك تصميمك مع أهلك';
  $('#useDesign').lastChild.textContent = proj ? `أعجبني — اطلب المشروع كامل (${inProject.length})` : 'أعجبني — اطلب هذا التصميم';
  $('#projEdit').hidden = !proj;
  $('.chosen').classList.toggle('is-proj', proj);
  $('#panelTitle').textContent = T.title;
  $('#panelSub').textContent = T.sub;
  $('#tab2Label').textContent = T.tab2;
  $('#cabLabel').textContent = T.cab;
  $('#introWhat').textContent = T.what;
  $('#studioLabel').textContent = w ? `${WSTYLES[d.wstyle].nameAr} • ${WLAYOUTS[d.wlayout].nameAr}`
    : tv ? `وحدة تلفزيون • ${TVSTYLES[d.tvstyle].nameAr}` : `${STYLES[d.style].nameAr} • ${LAYOUTS[d.layout].nameAr}`;
  if (w) { $('#sizeW1').value = d.ww; $('#sizeW2').value = d.wd; showWSizes(d.ww, d.wd); $('#rowW2').hidden = d.wlayout === 'wall'; }
  else if (tv) { $('#sizeT').value = d.tw; $('#valT').textContent = fmt(d.tw); }
  else { for (const [el, k] of [[$('#sizeA'), 'wa'], [$('#sizeB'), 'wb']]) { const { min, max } = sizeLimits(k, d.layout); el.min = min; el.max = max; } $('#sizeA').value = d.wa; $('#sizeB').value = d.wb; showSizes(d.wa, d.wb); $('#rowB').hidden = d.layout === 'straight'; }
  const tab = $('#tab-2').getAttribute('aria-selected') === 'true' ? 1 : $('#tab-1').getAttribute('aria-selected') === 'true' ? 0 : 2;
  if (NEXT_TEXT[tab]) $('#nextTab').firstChild.textContent = NEXT_TEXT[tab]() + ' ';
  history.replaceState(null, '', designUrl(d).replace(location.origin, ''));
  moveHint(d.type === 'kitchen' && d.layout === 'grand');
  $('#homeLink').href = `/home3d?${projectQuery(projectTypes().map(designOf).sort((a, b) => (b === d) - (a === d)), excluded)}&walk=1&room=${{ kitchen: 'kitchen', wardrobe: 'closet', tv: 'living' }[d.type]}`; // the whole home, with every design of this visit: one steps into the room on show
  $('#chosenText').textContent = proj ? `${projectTitle(projectDesigns())}\n${describeOrderDesigns({ designs: projectDesigns() })}` : describeDesign(d);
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
  setDesign(last[b.dataset.type] || resolveDesign(b.dataset.type === 'kitchen' ? FIRST : { type: b.dataset.type }), false); // switching alone adds nothing to the project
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

/** How to move, said once each time it changes: round a corner kitchen, or on foot inside the room that is built all round. */
function moveHint(roam) {
  const h = $('#dragHint'); if (h.classList.contains('roam') === roam && h.dataset.said) return; h.dataset.said = '1'; h.classList.toggle('roam', roam);
  h.textContent = roam ? (matchMedia('(pointer: coarse)').matches ? 'اسحب وتلفّت • المس أي مكان وتمشي له' : 'اسحب وتلفّت • اضغط أي مكان وتمشي له، أو بالأسهم') : 'اسحب للتدوير • قرّب بالعجلة أو بإصبعين';
  h.style.animation = 'none'; void h.offsetWidth; h.style.animation = '';
}
function setDesign(d, touch = true) {
  state.design = resolveDesign(d);
  last[state.design.type] = state.design;
  if (touch) { touched.add(state.design.type); excluded.delete(state.design.type); }
  saveProject();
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

/** The picture of what is being ordered, beside the form. */
async function showChosen() {
  if (isProject()) {
    try {
      const card = await projectCard();
      state.snapshot = card.small;
      $('#chosenImg').src = card.small; $('#chosenImg').hidden = false; $('#chosenPh').hidden = true;
    } catch { state.snapshot = ''; }
  } else captureSnapshot();
}
async function orderNow() {
  await showChosen();
  $('#order').scrollIntoView({ behavior: 'smooth' }); setTimeout(() => $('#f-name').focus({ preventScroll: true }), 700);
}
$('#useDesign').addEventListener('click', orderNow);

// ---------- project summary image ----------
const shotCache = new Map(); // design → snapshot, so ticking designs on and off does not re-render
const keyOf = (d) => JSON.stringify(slim(d));
const presetImg = (d) => (d.type === 'wardrobe' ? WSTYLES[d.wstyle].img : d.type === 'tv' ? `/img/designs/tv-${d.tvstyle}.webp` : `/img/designs/${d.style}.webp`);
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));
async function shotsFor(ds) {
  if (studio && ds.some((d) => !shotCache.has(keyOf(d)))) {
    const cur = state.design;
    $('#stageBusy').hidden = false;
    try {
      // the design on screen first, then the others one by one behind the overlay
      for (const d of [...ds].sort((a, b) => (keyOf(b) === keyOf(studio.design)) - (keyOf(a) === keyOf(studio.design)))) {
        if (shotCache.has(keyOf(d))) continue;
        if (keyOf(d) !== keyOf(studio.design)) studio.setDesign(d, { quiet: true });
        await studio.settled(); await nextFrame();
        shotCache.set(keyOf(d), studio.capture(1200, 800));
      }
    } catch (e) { console.warn('summary shots', e); }
    finally {
      if (keyOf(studio.design) !== keyOf(cur)) { studio.setDesign(cur, { quiet: true }); await studio.settled().catch(() => {}); }
      $('#stageBusy').hidden = true;
    }
  }
  return ds.map((d) => shotCache.get(keyOf(d)) || presetImg(d)); // no 3D (old devices): the preset pictures
}
let cardJob = null;
/** The summary card for the current project: { full: data URL for sharing, small: data URL for the order }. */
function projectCard() {
  const ds = projectDesigns(), key = ds.map(keyOf).join('|');
  if (cardJob?.key === key) return cardJob.promise;
  const promise = (async () => {
    const shots = await shotsFor(ds);
    const canvas = await drawSummary(ds.map((d, i) => ({ ...summaryLines(d), img: shots[i] })), { label: ds.length > 1 ? 'ملخص مشروعي' : 'ملخص تصميمي' });
    const small = document.createElement('canvas'); small.width = 720; small.height = 900;
    small.getContext('2d').drawImage(canvas, 0, 0, 720, 900);
    return { full: canvas.toDataURL('image/jpeg', 0.88), small: small.toDataURL('image/jpeg', 0.8), canvas };
  })();
  cardJob = { key, promise };
  promise.catch(() => { if (cardJob?.promise === promise) cardJob = null; });
  return promise;
}
const TYPE_LABEL = { kitchen: 'المطبخ', wardrobe: 'الدولاب', tv: 'وحدة التلفزيون' };
const projDlg = $('#projDlg');
function fillProjList() {
  const list = $('#projList');
  list.replaceChildren(list.querySelector('legend'));
  for (const t of projectTypes()) {
    const box = el('input', { type: 'checkbox', checked: !excluded.has(t) }); box.dataset.type = t;
    box.addEventListener('change', () => {
      if (!box.checked && projectDesigns().length <= 1) { box.checked = true; return; } // keep at least one design
      if (box.checked) excluded.delete(t); else excluded.add(t);
      saveProject(); state.snapshot = ''; syncUI(); refreshProjDlg();
    });
    list.append(el('label', {}, box, el('span', {}, el('b', { textContent: TYPE_LABEL[t] + ' ' }), el('small', { textContent: summaryLines(designOf(t)).lines[0] }))));
  }
}
async function refreshProjDlg() {
  $('#projImg').hidden = true; $('#projWait').hidden = false;
  const ds = projectDesigns(), url = projectUrl();
  const text = `شوف ${ds.length > 1 ? 'مشروعي' : 'تصميمي'} من هاي لاين للمطابخ 👇\n${describeOrderDesigns({ design: ds[0], designs: ds })}\n${url}`;
  $('#projWa').href = `https://wa.me/?text=${encodeURIComponent(text)}`;
  $('#projCopy').onclick = async () => {
    try { await navigator.clipboard.writeText(url); $('#projCopy').textContent = '✓ تم النسخ'; } catch { prompt('انسخ الرابط:', url); }
    setTimeout(() => ($('#projCopy').textContent = 'نسخ رابط المشروع'), 2000);
  };
  try {
    const card = await projectCard();
    if (projectDesigns().map(keyOf).join('|') !== ds.map(keyOf).join('|')) return; // changed while drawing
    $('#projImg').src = card.full; $('#projImg').hidden = false; $('#projWait').hidden = true;
    $('#projSave').href = card.full;
    const blob = await new Promise((r) => card.canvas.toBlob(r, 'image/jpeg', 0.88));
    const file = blob && new File([blob], 'مشروعي-هاي-لاين.jpg', { type: 'image/jpeg' });
    const canFile = !!(file && navigator.canShare?.({ files: [file] }));
    $('#projShareImg').hidden = !canFile;
    $('#projShareImg').onclick = () => navigator.share({ files: [file], text: `${projectTitle(ds) || 'تصميمي'} — هاي لاين للمطابخ\n${url}` }).catch(() => {});
  } catch (e) {
    console.warn('summary', e);
    $('#projWait').textContent = 'تعذّر تجهيز الصورة — تقدر ترسل الرابط.';
  }
}
function openProject() { fillProjList(); projDlg.showModal(); refreshProjDlg(); }
$('#projClose').addEventListener('click', () => projDlg.close());
projDlg.addEventListener('click', (e) => { if (e.target === projDlg) projDlg.close(); });
$('#projOrder').addEventListener('click', () => { projDlg.close(); orderNow(); });
$('#projEdit').addEventListener('click', openProject);

// ---------- share ----------
const shareDlg = $('#shareDlg');
$('#shareBtn').addEventListener('click', () => {
  if (isProject()) return openProject();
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
  studio = createKitchenViewer($('#studioCanvas'), { intro: !toOrder, onIntroEnd: endIntroUI });
  studio.setDesign(state.design);
  await studio.ready;
  if (toOrder) { endIntroUI(); studio.settled().then(() => { if (!state.snapshot && !state.sending) return showChosen(); }); return; }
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
if (toOrder) $('#order').scrollIntoView({ behavior: 'instant' }); // syncUI rewrites the address, so the browser no longer goes there by itself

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
  const ds = projectDesigns(), proj = ds.length > 1;
  const what = proj ? `مشروع (${projectTitle(ds).replace('مشروع: ', '')})` : txt().order;
  return [`السلام عليكم، أرسلت طلب ${what} من الموقع.`, `رقم الطلب: ${id}`, `الاسم: ${data.name}`, `المدينة: ${data.city}${data.district ? ' - ' + data.district : ''}`,
    proj ? `التصاميم:\n${describeOrderDesigns({ designs: ds })}` : `التصميم: ${describeDesign(state.design)}`, data.area ? `المساحة التقريبية: ${data.area} م²` : ''].filter(Boolean).join('\n');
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
  const ds = projectDesigns(), proj = ds.length > 1;
  if (!state.snapshot) {
    if (proj) { try { state.snapshot = (await projectCard()).small; } catch { state.snapshot = ''; } } else captureSnapshot();
  }
  try {
    const res = await fetch(CONFIG.api + '/api/orders', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ...data, area: data.area ? toLatin(data.area) : '', design: state.design, ...(proj ? { designs: ds } : {}), snapshot: state.snapshot }),
    });
    const out = await res.json().catch(() => ({}));
    if (!res.ok || !out.id) throw new Error(out.error || 'server');
    ads.track('order', { id: out.id });

    // email notification copy via Netlify Forms (best effort, the order is already saved)
    const nf = new URLSearchParams({ 'form-name': 'order-notification', orderId: out.id, name: data.name, phone: data.phone, city: data.city,
      district: data.district || '', area: data.area || '', contactTime: data.contactTime || '', design: proj ? describeOrderDesigns({ designs: ds }) : describeDesign(state.design),
      notes: data.notes || '', dashboard: location.origin + '/admin#' + out.id, subject: `طلب ${proj ? 'مشروع' : txt().order} جديد ${out.id} - ${data.name}`, website: '' });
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
