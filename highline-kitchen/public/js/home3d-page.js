// /home3d: the customer's kitchen, living room and walk-in closet as one apartment in 3D.
// Designs come from a project link (?p=…), else from this visit's designer session, else the showroom set.
import { $, $$, waLink } from './common.js';
import { resolveDesign, summaryLines, encodeProject, decodeProject, TYPE_ORDER } from './designs.js';
import { homeDesigns } from './3d/homeplan.js';
import { webglAvailable } from './kitchen3d.js';

const params = new URLSearchParams(location.search);
const touch = matchMedia('(pointer: coarse)').matches;

// ---------- which designs ----------
function customerDesigns() {
  const shared = params.has('p') ? decodeProject(params.get('p')) : null;
  if (shared) return shared;
  try {
    const saved = JSON.parse(sessionStorage.getItem('hl-project') || 'null');
    const list = (saved?.designs || []).map((x) => resolveDesign(x));
    return list.length ? list : null;
  } catch { return null; }
}
const mine = customerDesigns() || [];
const mineTypes = new Set(mine.map((d) => d.type));
const designs = homeDesigns(mine); // { kitchen, wardrobe, tv }
const all = TYPE_ORDER.map((t) => designs[t]);
const homeUrl = `${location.origin}/home3d?p=${encodeProject(all)}`;
/** The designer opened on one room, with the whole project loaded. */
const editUrl = (type) => `/design?p=${encodeProject([designs[type], ...all.filter((d) => d.type !== type)])}`;

// ---------- panel ----------
const ROOM = { kitchen: { name: 'المطبخ', zone: 'kitchen' }, wardrobe: { name: 'غرفة الملابس', zone: 'closet' }, tv: { name: 'الجلسة ووحدة التلفزيون', zone: 'living' } };
$('#projList').replaceChildren(...TYPE_ORDER.map((t) => {
  const s = summaryLines(designs[t]), li = document.createElement('li');
  li.innerHTML = `<div class="t"><b></b><span class="tag"></span></div><span class="l1"></span><span class="l2"></span>
    <div class="acts"><button type="button" data-go="${ROOM[t].zone}">شوفها من الداخل</button><a href="${editUrl(t)}">عدّلها على ذوقك</a></div>`;
  li.querySelector('b').textContent = ROOM[t].name;
  const tag = li.querySelector('.tag'); tag.textContent = mineTypes.has(t) ? 'تصميمك' : 'تصميم مقترح'; tag.classList.toggle('mine', mineTypes.has(t));
  li.querySelector('.l1').textContent = s.lines[0]; li.querySelector('.l2').textContent = s.lines[1];
  return li;
}));
$('#orderBtn').href = `/design?p=${encodeProject(all)}#order`;
$('#headOrder').href = $('#orderBtn').href;
$('#waBtn').href = waLink(`السلام عليكم، هذا تصميم بيتي من موقع هاي لاين للمطابخ (مطبخ + جلسة + غرفة ملابس):\n${homeUrl}\nأبغى زيارة قياس.`);
$('#copyBtn').addEventListener('click', async () => {
  const span = $('#copyBtn span');
  try { await navigator.clipboard.writeText(homeUrl); span.textContent = 'تم نسخ الرابط ✓'; } catch { prompt('انسخ الرابط:', homeUrl); }
  setTimeout(() => (span.textContent = 'انسخ رابط بيتك'), 2500);
});
const panel = $('#panel'), panelBtn = $('#panelBtn');
const setPanel = (open) => { panel.classList.toggle('open', open); panelBtn.setAttribute('aria-expanded', String(open)); setTimeout(() => viewer?.resize(), 480); };
panelBtn.addEventListener('click', () => setPanel(!panel.classList.contains('open')));
$('#panelClose').addEventListener('click', () => setPanel(false));

// ---------- 3D ----------
let viewer = null;
const body = document.body;
const stage = $('#stage'), labelsBox = $('#labels'), hint = $('#hint'), map = $('#map'), rooms = $('#rooms');
if (!webglAvailable()) {
  $('#nogl').hidden = false; $('#loading').classList.add('done'); $('#bar').hidden = true;
} else start();

async function start() {
  const { createHomeViewer } = await import('./home3d.js');
  const labels = new Map();
  viewer = createHomeViewer($('#c'), {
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
    onWalk: (p) => { drawMap(p); markRoom(p.zone); },
    onMode: setMode,
    onReady: () => {
      $('#loading').classList.add('done');
      if (params.get('walk') === '1') setTimeout(() => viewer.enter(params.get('room') || null), 600);
      else if (params.get('tour') === '1') setTimeout(() => tourBtn.click(), 3200);
    },
  });
  viewer.setDesigns(designs);
  window.home3d = viewer; // for the showroom team's screen recordings and tests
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
    buildMapBase(); drawMap(viewer.position);
    if (!viewer.touring) showHint(touch ? 'اسحب للتلفّت • المس الأرض للمشي إليها • أو اضغط على الخريطة' : 'اسحب بالماوس للتلفّت • اضغط على الأرض للمشي • أو استخدم <kbd>↑</kbd><kbd>↓</kbd><kbd>←</kbd><kbd>→</kbd>');
  } else hideHint();
  if (m !== 'walk') { $('#gyroBtn').setAttribute('aria-pressed', 'false'); }
  if (m !== 'film' && !viewer?.touring) { tourOff(); caption.classList.remove('on'); }
}
function showHint(html) { clearTimeout(hintTimer); hint.innerHTML = html; hint.hidden = false; hint.classList.remove('fade'); hintTimer = setTimeout(() => hint.classList.add('fade'), 6500); }
function hideHint() { clearTimeout(hintTimer); hint.hidden = true; }

$('#enterBtn').addEventListener('click', () => viewer?.enter());
$('#exitBtn').addEventListener('click', () => viewer?.exit());
const tourBtn = $('#tourBtn'), tourLabel = tourBtn.querySelector('span');
const tourOff = () => { tourBtn.setAttribute('aria-pressed', 'false'); tourLabel.textContent = 'جولة سينمائية'; };
const caption = $('#caption');
let capTimer = 0;
function showCaption(room) {
  const type = { kitchen: 'kitchen', living: 'tv', closet: 'wardrobe' }[room], s = summaryLines(designs[type]);
  caption.querySelector('b').textContent = { kitchen: 'المطبخ', living: 'الجلسة', closet: 'غرفة الملابس' }[room];
  caption.querySelector('span').textContent = s.lines[0];
  caption.classList.add('on'); clearTimeout(capTimer); capTimer = setTimeout(() => caption.classList.remove('on'), 6500);
}
const tourEnd = () => { tourOff(); caption.classList.remove('on'); };
tourBtn.addEventListener('click', () => {
  if (!viewer) return;
  if (viewer.touring) { viewer.stopTour(); tourEnd(); return; }
  tourBtn.setAttribute('aria-pressed', 'true'); tourLabel.textContent = 'إيقاف الجولة'; hideHint();
  viewer.tour({ onStep: showCaption, onEnd: tourEnd });
});
$$('#moodSeg button').forEach((b) => b.addEventListener('click', () => {
  viewer?.setMood(b.dataset.mood); document.body.dataset.mood = b.dataset.mood;
  $$('#moodSeg button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
}));
$('#gyroBtn').addEventListener('click', async () => {
  const b = $('#gyroBtn'), on = b.getAttribute('aria-pressed') !== 'true';
  const ok = await viewer.setGyro(on);
  b.setAttribute('aria-pressed', String(on && ok));
  if (on && !ok) showHint('ما قدرنا نستخدم حساس الجوال — اسحب بإصبعك للتلفّت');
  else if (on) showHint('حرّك جوالك حولك كأنك واقف في البيت');
});
$('#fsBtn').addEventListener('click', () => {
  if (document.fullscreenElement) document.exitFullscreen?.();
  else (stage.requestFullscreen || stage.webkitRequestFullscreen)?.call(stage);
});
$('#shotBtn').addEventListener('click', () => {
  const a = document.createElement('a'); a.href = viewer.snapshot(); a.download = 'بيتي-هاي-لاين.jpg'; a.click();
});

// rooms (walk mode): a short fade, then stand in the room
const ZONES = [['kitchen', 'المطبخ'], ['living', 'الجلسة'], ['closet', 'غرفة الملابس']];
rooms.replaceChildren(...ZONES.map(([id, name]) => {
  const b = document.createElement('button'); b.type = 'button'; b.textContent = name; b.dataset.zone = id;
  b.addEventListener('click', () => goRoom(id)); return b;
}));
function goRoom(id) {
  if (!viewer) return;
  if (viewer.mode === 'doll') { viewer.enter(id); setPanelMobileClosed(); return; }
  if (viewer.mode !== 'walk') return;
  viewer.jumpTo(id); // a calm glide there, not a cut
}
function setPanelMobileClosed() { if (matchMedia('(max-width: 920px)').matches) setPanel(false); }
$('#projList').addEventListener('click', (e) => { const b = e.target.closest('[data-go]'); if (b) { goRoom(b.dataset.go); setPanelMobileClosed(); } });
function markRoom(zone) { for (const b of rooms.children) b.setAttribute('aria-current', String(b.dataset.zone === zone)); }

// ---------- mini-map ----------
let mapBase = null, mapScale = 1;
const MAP_PAD = 8;
function buildMapBase() {
  const d = viewer.mapData(); if (!d) return;
  const r = map.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
  map.width = Math.round(r.width * dpr); map.height = Math.round(r.height * dpr);
  mapScale = Math.min((map.width - 2 * MAP_PAD * dpr) / (d.W + 0.4), (map.height - 2 * MAP_PAD * dpr) / (d.D + 0.4));
  const c = document.createElement('canvas'); c.width = map.width; c.height = map.height;
  const g = c.getContext('2d'), ox = (map.width - mapScale * d.W) / 2, oz = (map.height - mapScale * d.D) / 2;
  const tint = { kitchen: 'rgba(255,255,255,.10)', living: 'rgba(255,255,255,.16)', closet: 'rgba(255,255,255,.10)' };
  for (const z of d.zones) { g.fillStyle = tint[z.id]; g.fillRect(ox + z.x0 * mapScale, oz, (z.x1 - z.x0) * mapScale, d.D * mapScale); }
  const gr = d.grid; g.fillStyle = 'rgba(255,255,255,.3)';
  for (let j = 0; j < gr.nz; j++) for (let i = 0; i < gr.nx; i++) if (gr.blocked[j * gr.nx + i]) g.fillRect(ox + (gr.x0 + i * gr.cell) * mapScale, oz + (gr.z0 + j * gr.cell) * mapScale, gr.cell * mapScale + 0.5, gr.cell * mapScale + 0.5);
  g.fillStyle = '#fff';
  for (const w of d.walls) {
    let a = w.from; const seg = (a0, a1) => (w.axis === 'x' ? g.fillRect(ox + a0 * mapScale, oz + (w.at - w.t / 2) * mapScale, (a1 - a0) * mapScale, Math.max(2, w.t * mapScale)) : g.fillRect(ox + (w.at - w.t / 2) * mapScale, oz + a0 * mapScale, Math.max(2, w.t * mapScale), (a1 - a0) * mapScale));
    for (const o of w.openings) { if (o.kind === 'window') continue; seg(a, o.from); a = o.to; }
    seg(a, w.to);
  }
  if (r.width >= 220) {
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
  if (!mapBase || viewer.mode !== 'walk') return;
  const r = map.getBoundingClientRect(), k = map.width / r.width;
  const x = ((e.clientX - r.left) * k - mapBase.ox) / mapScale, z = ((e.clientY - r.top) * k - mapBase.oz) / mapScale;
  viewer.walkTo(x, z);
});
addEventListener('resize', () => { if (viewer?.mode === 'walk') { buildMapBase(); drawMap(viewer.position); } });
