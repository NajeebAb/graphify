// /home3d: the customer's own kitchen, living room and walk-in closet as one apartment in live 3D, and a 360° photo tour of an earlier show home.
// Designs come from a project link (?p=…), else from this visit's designer session, else the showroom set; ?show=1 always shows the showroom set.
import { $, $$, waLink } from './common.js';
import { resolveDesign, summaryLines, encodeProject, decodeProject, projectQuery, excludedIn, TYPE_ORDER } from './designs.js';
import { homeDesigns, homePlan, PHOTO_HOME } from './3d/homeplan.js';
import { webglAvailable } from './kitchen3d.js';

const params = new URLSearchParams(location.search);
const touch = matchMedia('(pointer: coarse)').matches;

// ---------- which designs ----------
function customerDesigns() {
  const shared = params.has('p') ? decodeProject(params.get('p')) : null;
  if (shared) return { list: shared, left: excludedIn(params, shared) };
  if (params.get('show') === '1') return { list: [], left: [] };
  try {
    const saved = JSON.parse(sessionStorage.getItem('hl-project') || 'null');
    const list = (saved?.designs || []).map((x) => resolveDesign(x)).sort((a, b) => (b.type === saved.current) - (a.type === saved.current));
    return { list, left: saved?.excluded || [] };
  } catch { return { list: [], left: [] }; }
}
const { list: mine, left: leftOut } = customerDesigns(); // the design that was open comes first
const mineTypes = new Set(mine.map((d) => d.type));
const designs = homeDesigns(mine); // { kitchen, wardrobe, tv }
const all = TYPE_ORDER.map((t) => designs[t]);
const homeUrl = `${location.origin}/home3d?p=${encodeProject(all)}`;
/** The designer opened on one room, with the customer's other designs loaded; rooms we only suggested stay out of the order. */
const editUrl = (type) => `/design?${projectQuery([designs[type], ...mine.filter((d) => d.type !== type)], leftOut.filter((t) => t !== type))}`;
const backUrl = mine.length ? `/design?${projectQuery(mine, leftOut)}` : '/design';
const orderUrl = `${mine.length ? backUrl : `/design?${projectQuery(all)}`}#order`;

// ---------- panel ----------
const ROOM = { kitchen: { name: 'المطبخ', zone: 'kitchen' }, wardrobe: { name: 'غرفة الملابس', zone: 'closet' }, tv: { name: 'الجلسة ووحدة التلفزيون', zone: 'living' } };
$('#projList').replaceChildren(...TYPE_ORDER.map((t) => {
  const s = summaryLines(designs[t]), li = document.createElement('li');
  li.innerHTML = `<div class="t"><b></b><span class="tag"></span></div><span class="l1"></span><span class="l2"></span>
    <div class="acts"><button type="button" data-go="${ROOM[t].zone}">شوفها من الداخل</button><a href="${editUrl(t)}">عدّلها على ذوقك</a></div>`;
  li.querySelector('b').textContent = ROOM[t].name;
  const tag = li.querySelector('.tag'); tag.textContent = !mineTypes.has(t) ? 'تصميم مقترح' : leftOut.includes(t) ? 'تصميمك' : 'تصميمك • ضمن الطلب'; tag.classList.toggle('mine', mineTypes.has(t));
  li.querySelector('.l1').textContent = s.lines[0]; li.querySelector('.l2').textContent = s.lines[1];
  return li;
}));
for (const id of ['#orderBtn', '#headOrder', '#dockOrder']) $(id).href = orderUrl;
$('#dockBack').href = backUrl;
if (mine.length) { $('#orderBtn').lastChild.textContent = $('#dockOrder').lastChild.textContent = 'أكمل الطلب'; $('#dockBack').lastChild.textContent = 'رجوع لتصميمك'; $('#dockBack').classList.add('home'); $('#dockBack use').setAttribute('href', '/img/icons.svg#i-arrow'); $('#navDesign').href = backUrl; }
$('#waBtn').href = waLink(`السلام عليكم، هذا تصميم بيتي من موقع هاي لاين للمطابخ (مطبخ + جلسة + غرفة ملابس):\n${homeUrl}\nأبغى زيارة قياس.`);
$('#copyBtn').addEventListener('click', async () => {
  const span = $('#copyBtn span');
  try { await navigator.clipboard.writeText(homeUrl); span.textContent = 'تم نسخ الرابط ✓'; } catch { prompt('انسخ الرابط:', homeUrl); }
  setTimeout(() => (span.textContent = 'انسخ رابط بيتك'), 2500);
});
const panel = $('#panel'), panelBtn = $('#panelBtn');
const setPanel = (open) => { panel.classList.toggle('open', open); panelBtn.setAttribute('aria-expanded', String(open)); setTimeout(() => { viewer?.resize(); photo?.tour.resize(); }, 480); };
panelBtn.addEventListener('click', () => setPanel(!panel.classList.contains('open')));
$('#panelClose').addEventListener('click', () => setPanel(false));

// ---------- two ways to look: the photo tour of the showroom home, and the customer's own designs in live 3D ----------
let viewer = null, photo = null; // live 3D viewer, photo view
let mapBase = null, mapScale = 1;
const body = document.body;
const stage = $('#stage'), labelsBox = $('#labels'), hint = $('#hint'), map = $('#map'), rooms = $('#rooms');
const gl = webglAvailable();
const inPhoto = () => body.dataset.view === 'photo';
const loading = (on) => $('#loading').classList.toggle('done', !on);
const mood = () => body.dataset.mood;
$$('#viewSeg button').forEach((b) => b.addEventListener('click', () => show(b.dataset.view)));

function show(view, first = false) {
  if (!first && view === body.dataset.view) return;
  if (inPhoto() && photo) { photo.close(); photo.tour.rest(); photo.tour.pause(); } else if (viewer) { if (viewer.touring) viewer.stopTour(); if (viewer.mode === 'walk') viewer.exit(); }
  body.dataset.view = view; $$('#viewSeg button').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.view === view)));
  tourOff(); caption.classList.remove('on'); mapBase = null; setMode('doll');
  if (view === 'photo') { if (photo) { photo.tour.resume(); if (photo.tour.mood !== mood()) photo.tour.setMood(mood()); } else startPhoto(); } else if (viewer) { viewer.setMood(mood()); viewer.resize(); } else startLive();
}

async function startPhoto() {
  loading(true);
  try {
    const { createPhotoView } = await import('./photo-view.js');
    photo = createPhotoView({
      mood: mood(), start: params.get('at'),
      onReady: () => { loading(false); if (params.get('enter') === '1') enter(params.get('room')); else if (params.get('tour') === '1') setTimeout(() => tourBtn.click(), 1600); },
      onMove: (p) => { if (!inPhoto()) return; drawMap(p); markRoom(p.room); },
      onPoint: () => { if (inPhoto() && body.dataset.mode === 'walk') hint.classList.add('fade'); },
      onTourEnd: () => { tourEnd(); if (inPhoto()) setMode('walk'); },
      onError: (e) => { console.warn(e); if (!photo?.tour.position || !$('#loading').classList.contains('done')) { $('#viewSeg').hidden = true; show('live'); } },
    });
    window.photoTour = photo.tour; // for the showroom team's screen recordings and tests
  } catch (e) { console.warn(e); $('#viewSeg').hidden = true; show('live'); }
}

async function startLive() {
  loading(true);
  const { createHomeViewer } = await import('./home3d.js');
  const labels = new Map();
  const stepIn = params.get('walk') === '1'; // the link leads straight into a room
  viewer = createHomeViewer($('#c'), {
    intro: !stepIn,
    onLabels(list) {
      for (const l of list) {
        let b = labels.get(l.id);
        if (!b) {
          b = document.createElement('button'); b.type = 'button'; b.className = 'h3d-label';
          b.innerHTML = '<i></i><span></span><small>ادخل ←</small>'; b.querySelector('span').textContent = l.nameAr;
          b.setAttribute('aria-label', `ادخل ${l.nameAr}`);
          b.addEventListener('click', () => viewer.enter(l.id));
          labelsBox.append(b); labels.set(l.id, b);
        }
        b.style.transform = `translate(${Math.round(l.x)}px, ${Math.round(l.y)}px) translate(-50%, calc(-100% - 16px))`;
        b.toggleAttribute('data-off', !l.visible);
      }
      if (!list.length) for (const b of labels.values()) b.toggleAttribute('data-off', true);
    },
    onWalk: (p) => { if (inPhoto()) return; drawMap(p); markRoom(p.zone); },
    onMode: (m) => { if (!inPhoto()) setMode(m); },
    onReady: () => {
      loading(false);
      if (inPhoto()) return;
      if (mood() !== 'day') viewer.setMood(mood());
      if (stepIn) viewer.enter(params.get('room') || null, { direct: true });
      else if (params.get('tour') === '1') setTimeout(() => tourBtn.click(), 3200);
    },
  });
  viewer.setDesigns(designs);
  window.home3d = viewer; // for the showroom team's screen recordings and tests
}
function enter(room) {
  if (!inPhoto()) { viewer?.enter(room || undefined); return; }
  if (!photo) return; setMode('walk'); photo.tour.begin(room);
}

// ---------- modes ----------
let hintTimer = 0;
function setMode(m) {
  body.dataset.mode = m;
  const walking = m === 'walk';
  $('#enterBtn').hidden = m !== 'doll';
  if (m === 'film') { rooms.hidden = true; map.hidden = true; hideHint(); return; }
  $('#exitBtn').hidden = !walking;
  rooms.hidden = !walking; map.hidden = !walking;
  $('#gyroBtn').hidden = !(walking && touch && typeof DeviceOrientationEvent !== 'undefined');
  if (walking) {
    buildMapBase(); drawMap(where());
    const t = inPhoto(); if (t) showHint(touch ? 'اسحب للتلفّت • المس الدوائر البيضاء للمشي • والنقاط الحمراء للتفاصيل' : 'اسحب بالماوس للتلفّت • اضغط على الدوائر البيضاء للمشي، أو <kbd>↑</kbd><kbd>↓</kbd><kbd>←</kbd><kbd>→</kbd> • والنقاط الحمراء للتفاصيل');
    else if (!viewer.touring) showHint(touch ? 'اسحب للتلفّت • المس الأرض للمشي إليها • أو اضغط على الخريطة' : 'اسحب بالماوس للتلفّت • اضغط على الأرض للمشي • أو استخدم <kbd>↑</kbd><kbd>↓</kbd><kbd>←</kbd><kbd>→</kbd>');
  } else hideHint();
  if (m !== 'walk') { $('#gyroBtn').setAttribute('aria-pressed', 'false'); }
  if (m !== 'film' && !(inPhoto() ? photo?.tour.touring : viewer?.touring)) { tourOff(); caption.classList.remove('on'); }
}
function showHint(html) { clearTimeout(hintTimer); hint.innerHTML = html; hint.hidden = false; hint.classList.remove('fade'); hintTimer = setTimeout(() => hint.classList.add('fade'), 6500); }
function hideHint() { clearTimeout(hintTimer); hint.hidden = true; }

$('#enterBtn').addEventListener('click', () => enter());
$('#exitBtn').addEventListener('click', () => { if (!inPhoto()) { viewer?.exit(); return; } photo.tour.setGyro(false); photo.tour.rest(); photo.close(); setMode('doll'); });
const tourBtn = $('#tourBtn'), tourLabel = tourBtn.querySelector('span');
const tourOff = () => { tourBtn.setAttribute('aria-pressed', 'false'); tourLabel.textContent = 'جولة سينمائية'; };
const caption = $('#caption');
let capTimer = 0;
function showCaption(room) {
  const type = { kitchen: 'kitchen', living: 'tv', closet: 'wardrobe' }[room], s = summaryLines(designs[type]);
  say({ kitchen: 'المطبخ', living: 'الجلسة', closet: 'غرفة الملابس' }[room], s.lines[0]);
}
function say(title, line) {
  caption.querySelector('b').textContent = title; caption.querySelector('span').textContent = line;
  caption.classList.add('on'); clearTimeout(capTimer); capTimer = setTimeout(() => caption.classList.remove('on'), 6500);
}
const tourEnd = () => { tourOff(); caption.classList.remove('on'); };
const LINES = { hall: 'مطبخ وجلسة على مساحة واحدة', kitchen: 'جزيرة رخام وواجهات جوز', cook: 'كل شيء في متناول يدك', dining: 'طاولة لستة بجانب الواجهة الزجاجية', tv: 'رخام، ورفوف بإضاءة مخفية', living: 'جلسة تطل على المطبخ', closet: 'مساحة كاملة لملابسك', island: 'ستة أدراج بسطح زجاج أسود', wardrobe: 'زجاج مدخّن وإضاءة من الداخل', vanity: 'مرآة بإضاءة محيطة' };
tourBtn.addEventListener('click', () => {
  if (inPhoto()) {
    if (!photo) return; if (photo.tour.touring) { photo.tour.stopTour(); return; }
    tourBtn.setAttribute('aria-pressed', 'true'); tourLabel.textContent = 'إيقاف الجولة'; photo.close(); setMode('film');
    photo.tour.begin().then(() => photo.tour.tour({ onStep: (id) => say(photo.data.points[id].nameAr, LINES[id]) })); return;
  }
  if (!viewer) return;
  if (viewer.touring) { viewer.stopTour(); tourEnd(); return; }
  tourBtn.setAttribute('aria-pressed', 'true'); tourLabel.textContent = 'إيقاف الجولة'; hideHint();
  viewer.tour({ onStep: showCaption, onEnd: tourEnd });
});
$$('#moodSeg button').forEach((b) => b.addEventListener('click', () => {
  if (!inPhoto()) viewer?.setMood(b.dataset.mood);
  else if (photo) { if (photo.tour.moving || !$('#loading').classList.contains('done')) return; photo.tour.setMood(b.dataset.mood); }
  document.body.dataset.mood = b.dataset.mood;
  $$('#moodSeg button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
}));
$('#gyroBtn').addEventListener('click', async () => {
  const b = $('#gyroBtn'), on = b.getAttribute('aria-pressed') !== 'true';
  const ok = await (inPhoto() ? photo.tour : viewer).setGyro(on);
  b.setAttribute('aria-pressed', String(on && ok));
  if (on && !ok) showHint('ما قدرنا نستخدم حساس الجوال — اسحب بإصبعك للتلفّت');
  else if (on) showHint('حرّك جوالك حولك كأنك واقف في البيت');
});
$('#fsBtn').addEventListener('click', () => {
  if (document.fullscreenElement) document.exitFullscreen?.();
  else (stage.requestFullscreen || stage.webkitRequestFullscreen)?.call(stage);
});
$('#shotBtn').addEventListener('click', () => {
  const a = document.createElement('a'); a.href = (inPhoto() ? photo.tour : viewer).snapshot(); a.download = 'بيتي-هاي-لاين.jpg'; a.click();
});

// rooms (walk mode): a short fade, then stand in the room
const ZONES = [['kitchen', 'المطبخ'], ['living', 'الجلسة'], ['closet', 'غرفة الملابس']];
rooms.replaceChildren(...ZONES.map(([id, name]) => {
  const b = document.createElement('button'); b.type = 'button'; b.textContent = name; b.dataset.zone = id;
  b.addEventListener('click', () => goRoom(id)); return b;
}));
function goRoom(id) {
  if (inPhoto()) { if (!photo) return; if (body.dataset.mode !== 'walk') enter(id); else photo.tour.room(id); return; }
  if (!viewer) return;
  if (viewer.mode === 'doll') { viewer.enter(id); setPanelMobileClosed(); return; }
  if (viewer.mode !== 'walk') return;
  viewer.jumpTo(id); // a calm glide there, not a cut
}
function setPanelMobileClosed() { if (matchMedia('(max-width: 920px)').matches) setPanel(false); }
$('#projList').addEventListener('click', (e) => { const b = e.target.closest('[data-go]'); if (!b) return; if (inPhoto()) { show('live'); whenLive(() => goRoom(b.dataset.go)); } else goRoom(b.dataset.go); setPanelMobileClosed(); });
/** The project panel is about the customer's own design, so its buttons always open the live 3D. */
function whenLive(fn, tries = 60) { if (viewer && $('#loading').classList.contains('done')) fn(); else if (tries) setTimeout(() => whenLive(fn, tries - 1), 250); }
function markRoom(zone) { for (const b of rooms.children) b.setAttribute('aria-current', String(b.dataset.zone === zone)); }

// ---------- mini-map ----------
const MAP_PAD = 8;
const where = () => (inPhoto() ? photo.tour.position : viewer.position);
let showroom = null;
function mapData() {
  if (!inPhoto()) return viewer.mapData();
  if (!showroom) { const p = homePlan(homeDesigns(Object.values(PHOTO_HOME))); showroom = { ...p.size, zones: p.zones, walls: p.walls, floor: photo.data.floor, points: Object.values(photo.data.points) }; }
  return showroom;
}
function buildMapBase() {
  const d = mapData(); if (!d) return;
  const r = map.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
  map.width = Math.round(r.width * dpr); map.height = Math.round(r.height * dpr);
  mapScale = Math.min((map.width - 2 * MAP_PAD * dpr) / (d.W + 0.4), (map.height - 2 * MAP_PAD * dpr) / (d.D + 0.4));
  const c = document.createElement('canvas'); c.width = map.width; c.height = map.height;
  const g = c.getContext('2d'), ox = (map.width - mapScale * d.W) / 2, oz = (map.height - mapScale * d.D) / 2;
  const tint = { kitchen: 'rgba(255,255,255,.10)', living: 'rgba(255,255,255,.16)', closet: 'rgba(255,255,255,.10)' };
  for (const z of d.zones) { g.fillStyle = tint[z.id]; g.fillRect(ox + z.x0 * mapScale, oz, (z.x1 - z.x0) * mapScale, d.D * mapScale); }
  const gr = d.grid; g.fillStyle = 'rgba(255,255,255,.3)';
  if (d.floor) for (const [x0, z0, x1, z1] of d.floor) g.fillRect(ox + x0 * mapScale, oz + z0 * mapScale, (x1 - x0) * mapScale, (z1 - z0) * mapScale);
  if (gr) for (let j = 0; j < gr.nz; j++) for (let i = 0; i < gr.nx; i++) if (gr.blocked[j * gr.nx + i]) g.fillRect(ox + (gr.x0 + i * gr.cell) * mapScale, oz + (gr.z0 + j * gr.cell) * mapScale, gr.cell * mapScale + 0.5, gr.cell * mapScale + 0.5);
  g.fillStyle = '#fff';
  for (const w of d.walls) {
    let a = w.from; const seg = (a0, a1) => (w.axis === 'x' ? g.fillRect(ox + a0 * mapScale, oz + (w.at - w.t / 2) * mapScale, (a1 - a0) * mapScale, Math.max(2, w.t * mapScale)) : g.fillRect(ox + (w.at - w.t / 2) * mapScale, oz + a0 * mapScale, Math.max(2, w.t * mapScale), (a1 - a0) * mapScale));
    for (const o of w.openings) { if (o.kind === 'window') continue; seg(a, o.from); a = o.to; }
    seg(a, w.to);
  }
  if (d.points) { g.fillStyle = '#fff'; for (const p of d.points) { g.beginPath(); g.arc(ox + p.x * mapScale, oz + p.z * mapScale, 2.6 * dpr, 0, 7); g.fill(); } }
  if (r.width >= 220 && !d.points) {
  g.fillStyle = 'rgba(255,255,255,.85)'; g.font = `700 ${Math.round(10 * dpr)}px Alexandria, sans-serif`; g.textAlign = 'center';
  for (const z of d.zones) g.fillText(z.nameAr, ox + ((z.x0 + z.x1) / 2) * mapScale, oz + d.D * mapScale * 0.55);
  }
  mapBase = { c, ox, oz, d };
}
function drawMap(p) {
  if (map.hidden || !mapBase || !p) return;
  const g = map.getContext('2d'), { ox, oz } = mapBase, x = ox + p.x * mapScale, y = oz + p.z * mapScale, s = map.width / 300;
  g.clearRect(0, 0, map.width, map.height); g.drawImage(mapBase.c, 0, 0);
  const a = -p.yaw - Math.PI / 2; // yaw 0 looks toward -z (up on the map)
  g.fillStyle = 'rgba(227,30,37,.28)'; g.beginPath(); g.moveTo(x, y); g.arc(x, y, 26 * s, a - 0.6, a + 0.6); g.closePath(); g.fill();
  g.fillStyle = '#e31e25'; g.strokeStyle = '#fff'; g.lineWidth = 2 * s; g.beginPath(); g.arc(x, y, 5 * s, 0, Math.PI * 2); g.fill(); g.stroke();
}
map.addEventListener('click', (e) => {
  if (!mapBase || body.dataset.mode !== 'walk') return;
  const r = map.getBoundingClientRect(), k = map.width / r.width;
  const x = ((e.clientX - r.left) * k - mapBase.ox) / mapScale, z = ((e.clientY - r.top) * k - mapBase.oz) / mapScale;
  if (inPhoto()) photo.tour.walkTo(photo.nearest(x, z)); else viewer.walkTo(x, z);
});
addEventListener('resize', () => { if (body.dataset.mode === 'walk') { buildMapBase(); drawMap(where()); } });

// ---------- begin (last, once everything above exists) ----------
if (!gl) {
  $('#nogl').hidden = false; loading(false); $('#bar').hidden = true; $('#dock').classList.add('top'); $('#viewSeg').hidden = true;
} else {
  if (params.get('mood') === 'evening') $('#moodSeg [data-mood=evening]').click();
  // the live home comes first: it holds the kitchen on show in the designer. The photo tour is an earlier home, opened by its button or by a link that names a photo
  show(params.get('view') === 'photo' || params.get('enter') === '1' || params.has('at') ? 'photo' : 'live', true);
}
