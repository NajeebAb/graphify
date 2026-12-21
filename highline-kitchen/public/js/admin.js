import { describeDesign, describeOrderDesigns, projectTitle } from './designs.js';
import { CONFIG } from './config.js';

const $ = (s) => document.querySelector(s);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };

const STATUS = {
  new: { ar: 'جديد', c: '#e67e22' },
  contacted: { ar: 'تم التواصل', c: '#2980b9' },
  scheduled: { ar: 'موعد قياس', c: '#8e44ad' },
  measured: { ar: 'تم القياس', c: '#16a085' },
  closed: { ar: 'مكتمل', c: '#2f8f5b' },
  cancelled: { ar: 'ملغي', c: '#95a5a6' },
};
const TOKEN_KEY = 'hk_admin_token';
let token = localStorage.getItem(TOKEN_KEY) || '';
let orders = [], filter = 'all', current = null, lastSync = null;

const fmt = new Intl.DateTimeFormat('ar', { calendar: 'gregory', numberingSystem: 'latn', dateStyle: 'medium', timeStyle: 'short' });
const fmtDate = (iso) => (iso ? fmt.format(new Date(iso)) : '—');
const localPhone = (p) => (p ? '0' + p.slice(3) : '');

async function api(path, opts = {}) {
  const res = await fetch(path, { ...opts, headers: { 'content-type': 'application/json', authorization: 'Bearer ' + token, ...(opts.headers || {}) } });
  if (res.status === 401) { logout(); throw new Error('unauthorized'); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'error');
  return data;
}

// ---------- auth ----------
function show(view) { $('#loginView').hidden = view !== 'login'; $('#dashView').hidden = view !== 'dash'; }
function logout() { token = ''; localStorage.removeItem(TOKEN_KEY); show('login'); setTimeout(() => $('#pw').focus(), 50); }
$('#logoutBtn').addEventListener('click', logout);
$('#loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = $('#loginBtn'); btn.disabled = true; $('#loginErr').hidden = true;
  try {
    const res = await fetch('/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password: $('#pw').value }) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(res.status === 503 ? 'لم يتم إعداد كلمة المرور على السيرفر (ADMIN_PASSWORD).' : 'كلمة المرور غير صحيحة.');
    token = data.token; localStorage.setItem(TOKEN_KEY, token);
    $('#pw').value = ''; show('dash'); load();
  } catch (err) { $('#loginErr').textContent = err.message; $('#loginErr').hidden = false; }
  finally { btn.disabled = false; }
});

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
  document.title = (counts.new ? `(${counts.new}) ` : '') + 'لوحة الطلبات | هايلاين كتشن';
  $('#syncInfo').textContent = lastSync ? 'آخر تحديث ' + lastSync.toLocaleTimeString('ar', { numberingSystem: 'latn', hour: '2-digit', minute: '2-digit' }) : '';

  // rows
  const q = $('#search').value.trim().toLowerCase();
  const qDigits = q.replace(/\D/g, '').replace(/^0/, '');
  let list = orders.filter((o) => filter === 'all' || o.status === filter);
  if (q) list = list.filter((o) => [o.id, o.name, o.city, o.district, o.notes, o.staffNotes].join(' ').toLowerCase().includes(q) || (qDigits.length >= 3 && o.phone.includes(qDigits)));
  const sort = $('#sort').value;
  if (sort === 'old') list = [...list].reverse();
  if (sort === 'measure') list = [...list].sort((a, b) => (a.measureDate || '9999').localeCompare(b.measureDate || '9999'));

  const box = $('#orders'); box.replaceChildren();
  $('#empty').hidden = list.length > 0;
  $('#empty').textContent = orders.length ? 'لا توجد طلبات مطابقة.' : 'لا توجد طلبات بعد — أول طلب يوصل من الموقع بيظهر هنا.';
  for (const o of list) {
    const st = STATUS[o.status] || STATUS.new;
    const badge = el('span', { className: 'badge', textContent: st.ar }); badge.style.setProperty('--c', st.c);
    const row = el('button', { className: 'order-row' + (o.status === 'new' ? ' is-new' : ''), type: 'button' },
      el('span', { className: 'o-thumb', textContent: o.hasSnapshot ? '🖼️' : '🍳' }),
      el('span', { className: 'o-main' }, el('b', { textContent: o.name }), el('small', { textContent: `${localPhone(o.phone)} • ${o.city}${o.district ? ' - ' + o.district : ''}` })),
      el('span', { className: 'o-meta' }, el('small', { textContent: o.id }), el('small', { textContent: fmtDate(o.createdAt) })),
      el('span', { className: 'o-design', textContent: o.designs?.length > 1 ? projectTitle(o.designs) : o.design?.style ? describeDesign(o.design) : '—' }),
      badge);
    row.addEventListener('click', () => openOrder(o.id));
    box.append(row);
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

// ---------- CSV (opens in Excel with Arabic) ----------
$('#csvBtn').addEventListener('click', () => {
  const cols = [['id', 'رقم الطلب'], ['createdAt', 'التاريخ'], ['name', 'الاسم'], ['phone', 'الجوال'], ['city', 'المدينة'], ['district', 'الحي'],
    ['area', 'المساحة م2'], ['contactTime', 'وقت التواصل'], ['design', 'التصميم'], ['status', 'الحالة'], ['measureDate', 'موعد القياس'], ['notes', 'ملاحظات العميل'], ['staffNotes', 'ملاحظات الموظف']];
  const cell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [cols.map(([, h]) => cell(h)).join(',')];
  for (const o of orders) lines.push(cols.map(([k]) => cell(
    k === 'design' ? describeOrderDesigns(o).replace('—', '') : k === 'status' ? STATUS[o.status]?.ar : k === 'phone' ? localPhone(o.phone) : k === 'createdAt' ? fmtDate(o.createdAt) : o[k])).join(','));
  const blob = new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const a = el('a', { href: URL.createObjectURL(blob), download: `highline-orders-${new Date().toISOString().slice(0, 10)}.csv` });
  document.body.append(a); a.click(); a.remove();
});

// ---------- boot ----------
if (token) { show('dash'); load(); } else show('login');
setInterval(() => { if (token && !document.hidden && !dlg.open) load(); }, 60_000);
