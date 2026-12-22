import { describeOrderDesigns, projectTitle, summaryLines, TYPE_NAME } from './designs.js';
import { CONFIG } from './config.js';
import { STATUS, localPhone, ordersWorkbook } from './orders-excel.js';
import { alertsOff, alertsOn, alertsState, onAlert } from './order-alerts.js';

const $ = (s) => document.querySelector(s);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };

const TOKEN_KEY = 'hk_admin_token';
let token = localStorage.getItem(TOKEN_KEY) || '';
let orders = [], filter = 'all', current = null, lastSync = null;

const fmt = new Intl.DateTimeFormat('ar', { calendar: 'gregory', numberingSystem: 'latn', dateStyle: 'medium', timeStyle: 'short' });
const fmtDate = (iso) => (iso ? fmt.format(new Date(iso)) : '—');
const clock = new Intl.DateTimeFormat('ar', { numberingSystem: 'latn', timeStyle: 'short' }), short = new Intl.DateTimeFormat('ar', { calendar: 'gregory', numberingSystem: 'latn', weekday: 'long', day: 'numeric', month: 'numeric' });
/** "اليوم 2:16 م", "أمس 9:40 ص", or the date. */
function when(iso) {
  const d = new Date(iso), days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 864e5);
  return days === 0 ? 'اليوم ' + clock.format(d) : days === 1 ? 'أمس ' + clock.format(d) : fmtDate(iso);
}
/** What the customer wants, in two short lines. */
function wish(o) {
  if (o.designs?.length > 1) return [projectTitle(o.designs).replace('مشروع: ', ''), `مشروع فيه ${o.designs.length === 2 ? 'تصميمين' : o.designs.length + ' تصاميم'}`];
  const d = o.design; if (!d?.style && !d?.type) return ['—', '']; return [TYPE_NAME[d.type || 'kitchen'], summaryLines(d).lines[0]];
}

async function api(path, opts = {}) {
  const res = await fetch(path, { ...opts, headers: { 'content-type': 'application/json', authorization: 'Bearer ' + token, ...(opts.headers || {}) } });
  if (res.status === 401) { logout(); throw new Error('unauthorized'); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'error');
  return data;
}

// ---------- auth ----------
function show(view) { $('#loginView').hidden = view !== 'login'; $('#dashView').hidden = view !== 'dash'; }
function logout() { token = ''; pics.clear(); localStorage.removeItem(TOKEN_KEY); show('login'); setTimeout(() => $('#pw').focus(), 50); }
$('#logoutBtn').addEventListener('click', logout);
$('#loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = $('#loginBtn'); btn.disabled = true; $('#loginErr').hidden = true;
  try {
    const res = await fetch('/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password: $('#pw').value }) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(res.status === 503 ? 'لم يتم إعداد كلمة المرور على السيرفر (ADMIN_PASSWORD).' : 'كلمة المرور غير صحيحة.');
    token = data.token; localStorage.setItem(TOKEN_KEY, token);
    $('#pw').value = ''; show('dash'); load(); alertButton();
  } catch (err) { $('#loginErr').textContent = err.message; $('#loginErr').hidden = false; }
  finally { btn.disabled = false; }
});

// ---------- the customers' design pictures ----------
const pics = new Map(); // order id → picture; the list fetches one only when its row comes into view
const near = new IntersectionObserver((entries) => { for (const e of entries) if (e.isIntersecting) { near.unobserve(e.target); picture(e.target); } }, { rootMargin: '200px' });
async function picture(box) {
  const id = box.dataset.id;
  try { if (!pics.has(id)) pics.set(id, (await api('/api/orders/' + encodeURIComponent(id))).order.snapshot || ''); } catch { return; }
  if (pics.get(id)) box.replaceChildren(el('img', { src: pics.get(id), alt: '' }));
}

// ---------- list ----------
async function load() {
  try {
    const data = await api('/api/orders');
    orders = data.orders; lastSync = new Date();
    render();
    if (current === null && location.hash.length > 1) { const id = decodeURIComponent(location.hash.slice(1)); if (orders.some((o) => o.id === id)) openOrder(id); }
  } catch (e) { if (e.message !== 'unauthorized') $('#syncInfo').textContent = 'تعذّر التحديث'; }
}
$('#refreshBtn').addEventListener('click', load);
$('#search').addEventListener('input', render);
$('#sort').addEventListener('change', render);

function render() {
  // stats
  const counts = { all: orders.length };
  for (const k of Object.keys(STATUS)) counts[k] = orders.filter((o) => o.status === k).length;
  const stats = $('#stats'); stats.replaceChildren();
  for (const [k, label, c] of [['all', 'الكل', '#141414'], ...Object.entries(STATUS).map(([k, v]) => [k, v.ar, v.c])]) {
    const b = el('button', { className: 'stat', type: 'button' }, el('b', { textContent: counts[k] }), el('span', { textContent: label }));
    b.style.setProperty('--c', c); b.setAttribute('aria-pressed', String(filter === k));
    b.addEventListener('click', () => { filter = k; render(); });
    stats.append(b);
  }
  document.title = (counts.new ? `(${counts.new}) ` : '') + 'لوحة الطلبات | هاي لاين للمطابخ';
  $('#syncInfo').textContent = lastSync ? 'آخر تحديث ' + lastSync.toLocaleTimeString('ar', { numberingSystem: 'latn', hour: '2-digit', minute: '2-digit' }) : '';

  // rows
  const q = $('#search').value.trim().toLowerCase();
  const qDigits = q.replace(/\D/g, '').replace(/^0/, '');
  let list = orders.filter((o) => filter === 'all' || o.status === filter);
  if (q) list = list.filter((o) => [o.id, o.name, o.city, o.district, o.notes, o.staffNotes].join(' ').toLowerCase().includes(q) || (qDigits.length >= 3 && o.phone.includes(qDigits)));
  const sort = $('#sort').value;
  if (sort === 'old') list = [...list].reverse();
  if (sort === 'measure') list = [...list].sort((a, b) => (a.measureDate || '9999').localeCompare(b.measureDate || '9999'));

  const box = $('#orders'); near.disconnect(); box.replaceChildren();
  $('#empty').hidden = list.length > 0;
  $('#empty').textContent = orders.length ? 'لا توجد طلبات مطابقة.' : 'لا توجد طلبات بعد — أول طلب يوصل من الموقع بيظهر هنا.';
  for (const o of list) {
    const st = STATUS[o.status] || STATUS.new;
    const badge = el('span', { className: 'badge', textContent: st.ar }); badge.style.setProperty('--c', st.c);
    const thumb = el('span', { className: 'o-thumb' + (o.designs?.length > 1 ? ' is-proj' : '') }), [what, detail] = wish(o), at = o.measureDate && new Date(o.measureDate), visit = at ? `${short.format(at)}، ${clock.format(at)}` : ''; thumb.dataset.id = o.id; thumb.innerHTML = `<svg class="ic"><use href="/img/icons.svg#i-${{ wardrobe: 'wardrobe', tv: 'tv' }[o.design?.type] || 'kitchen'}"/></svg>`;
    const row = el('button', { className: 'order-row' + (o.status === 'new' ? ' is-new' : ''), type: 'button' },
      thumb,
      el('span', { className: 'o-main' }, el('b', { textContent: o.name }), el('small', { textContent: `${localPhone(o.phone)} • ${o.city}${o.district ? ' - ' + o.district : ''}` })),
      el('span', { className: 'o-design' }, el('b', { textContent: what }), el('small', { textContent: detail })),
      el('span', { className: 'o-meta' }, el('small', { textContent: when(o.createdAt) }), el('small', { className: 'o-id', textContent: o.id }), ...(visit ? [el('small', { className: 'o-visit', textContent: 'القياس: ' + visit })] : [])),
      el('span', { className: 'o-state' }, badge, ...(visit ? [el('small', { textContent: visit })] : [])));
    row.addEventListener('click', () => openOrder(o.id));
    box.append(row);
    if (pics.has(o.id)) picture(thumb); else if (o.hasSnapshot) near.observe(thumb);
  }
}

// ---------- drawer ----------
const dlg = $('#drawer');
for (const [k, v] of Object.entries(STATUS)) $('#dStatus').append(el('option', { value: k, textContent: v.ar }));
$('#dClose').addEventListener('click', () => dlg.close());
dlg.addEventListener('close', () => { current = null; history.replaceState(null, '', location.pathname); });
dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });

async function openOrder(id) {
  const summary = orders.find((o) => o.id === id);
  if (!summary) return;
  current = id;
  history.replaceState(null, '', '#' + id);
  fill(summary);
  $('#dImg').hidden = true;
  if (!dlg.open) dlg.showModal();
  try {
    const { order } = await api('/api/orders/' + encodeURIComponent(id));
    if (current !== id) return;
    pics.set(id, order.snapshot || '');
    if (order.snapshot) { $('#dImg').src = order.snapshot; $('#dImg').hidden = false; $('#dImg').classList.toggle('is-proj', order.designs?.length > 1); }
  } catch {}
}

function fill(o) {
  $('#dId').textContent = o.id;
  $('#dCall').href = 'tel:+' + o.phone;
  const greet = `السلام عليكم ${o.name}، معك ${CONFIG.brandAr} 👋\nبخصوص طلبك رقم ${o.id}، نحب نحدد معك موعد مناسب لزيارة القياس. متى يناسبك؟`;
  $('#dWa').href = `https://wa.me/${o.phone}?text=${encodeURIComponent(greet)}`;
  const info = $('#dInfo'); info.replaceChildren();
  const rows = [['الاسم', o.name], ['الجوال', localPhone(o.phone)], ['المدينة', o.city + (o.district ? ' - ' + o.district : '')],
    [o.designs?.length > 1 ? projectTitle(o.designs) : 'التصميم', describeOrderDesigns(o)], ['المساحة', o.area ? o.area + ' م²' : '—'],
    ['وقت التواصل', o.contactTime || '—'], ['ملاحظات العميل', o.notes || '—'], ['تاريخ الطلب', fmtDate(o.createdAt)], ['آخر تعديل', fmtDate(o.updatedAt)]];
  for (const [k, v] of rows) info.append(el('dt', { textContent: k }), el('dd', { textContent: v }));
  info.children[3].dir = 'ltr'; info.children[3].style.textAlign = 'right';
  $('#dStatus').value = o.status;
  $('#dMeasure').value = o.measureDate || '';
  $('#dNotes').value = o.staffNotes || '';
  $('#dSaved').hidden = true;
}

$('#dForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!current) return;
  const btn = $('#dSave'); btn.disabled = true;
  try {
    let status = $('#dStatus').value;
    if ($('#dMeasure').value && status === 'new') status = 'scheduled';
    const { order } = await api('/api/orders/' + encodeURIComponent(current), { method: 'PATCH',
      body: JSON.stringify({ status, measureDate: $('#dMeasure').value, staffNotes: $('#dNotes').value }) });
    const i = orders.findIndex((o) => o.id === order.id);
    if (i >= 0) orders[i] = { ...orders[i], ...order };
    fill(orders[i]); $('#dSaved').hidden = false; render();
  } catch (err) { alert('ما انحفظ: ' + err.message); }
  finally { btn.disabled = false; }
});

$('#dDelete').addEventListener('click', async () => {
  if (!current || !confirm('متأكد تبغى تحذف الطلب ' + current + ' نهائياً؟')) return;
  try {
    await api('/api/orders/' + encodeURIComponent(current), { method: 'DELETE' });
    orders = orders.filter((o) => o.id !== current); dlg.close(); render();
  } catch (err) { alert('ما انحذف: ' + err.message); }
});

// ---------- Excel ----------
$('#excelBtn').addEventListener('click', () => {
  const url = URL.createObjectURL(ordersWorkbook(orders));
  const a = el('a', { href: url, download: `highline-orders-${new Date().toISOString().slice(0, 10)}.xlsx` });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 30_000);
});

// ---------- new-order notifications ----------
const ALERTS = {
  on: ['التنبيهات شغّالة', 'تنبيهات الطلبات شغّالة', ['أي طلب جديد من الموقع يوصلك على هذا الجهاز بتفاصيله، حتى لو اللوحة مسكّرة.']],
  install: ['فعّل التنبيهات', 'خطوة وحدة قبل التنبيهات', ['الآيفون يسمح بالتنبيهات بعد ما تضيف اللوحة للشاشة الرئيسية:', '1. افتح هذي الصفحة في Safari واضغط زر المشاركة.', '2. اختر «إضافة إلى الشاشة الرئيسية».', '3. افتح «طلبات هاي لاين» من الشاشة، وادخل بكلمة المرور، واضغط «فعّل التنبيهات».']],
  blocked: ['فعّل التنبيهات', 'التنبيهات مقفّلة من الجهاز', ['افتح إعدادات الجهاز، وبعدها التنبيهات (أو إعدادات الموقع في المتصفح)، واسمح لـ«طلبات هاي لاين»، وارجع حدّث الصفحة.']],
  failed: ['', 'ما قدرنا نفعّل التنبيهات', ['تأكد من الإنترنت وجرّب مرة ثانية. لو تكررت، افتح اللوحة من متصفح Chrome أو Safari.']],
};
const alertDlg = $('#alertDlg'), explain = (k) => { $('#alertTitle').textContent = ALERTS[k][1]; $('#alertText').replaceChildren(...ALERTS[k][2].map((t) => el('p', { textContent: t }))); $('#alertOff').hidden = k !== 'on'; if (!alertDlg.open) alertDlg.showModal(); };
async function alertButton() {
  const s = await alertsState().catch(() => 'none'), b = $('#alertBtn'); b.hidden = s === 'none'; b.classList.toggle('is-on', s === 'on'); b.lastElementChild.textContent = s === 'on' ? ALERTS.on[0] : 'فعّل التنبيهات'; return s;
}
$('#alertBtn').addEventListener('click', async () => {
  const b = $('#alertBtn'), s = await alertsState().catch(() => 'none'); if (s !== 'off') return ALERTS[s] && explain(s);
  b.disabled = true;
  try { await alertsOn(api); explain('on'); } catch (e) { if (e.message !== 'unauthorized') explain(e.message === 'blocked' ? 'blocked' : 'failed'); } finally { b.disabled = false; alertButton(); }
});
$('#alertOk').addEventListener('click', () => alertDlg.close());
$('#alertOff').addEventListener('click', async () => { await alertsOff(api).catch(() => {}); alertDlg.close(); alertButton(); });
onAlert(async (id) => { if (!token) return; if (alertDlg.open) alertDlg.close(); await load(); openOrder(id); }, () => { if (token && !dlg.open) load(); });

// ---------- boot ----------
if (token) { show('dash'); load(); alertButton(); } else show('login');
setInterval(() => { if (token && !document.hidden && !dlg.open) load(); }, 60_000);
