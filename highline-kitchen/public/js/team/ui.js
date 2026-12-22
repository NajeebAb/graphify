// Shared pieces of the company system's interface: formats, dialogs, forms, menus and messages.
import { today, addDays, daysBetween, r2 } from './calc.js';
export const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const ic = (n) => `<svg class="ic" aria-hidden="true"><use href="/img/team-icons.svg#${n}"/></svg>`;

// ---------------- numbers and dates (Latin digits everywhere, so columns line up and copy cleanly into Excel) ----------------
const N0 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }), N2 = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }), N1 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });
const lrm = (n) => (n < 0 ? '\u200e' : ''); // keeps the minus sign on the left inside Arabic text
export const num = (n) => (n == null || n === '' ? '' : lrm(n) + (Number.isInteger(r2(n)) ? N0.format(n) : N2.format(n)));
export const money2 = (n) => lrm(n) + N2.format(r2(n));
export const sar = (n) => (n == null ? '—' : `<bdi class="n">${num(r2(n))}</bdi> <small class="cur">ر.س</small>`);
export const short = (n) => { const a = Math.abs(n || 0); return lrm(n) + (a >= 1e6 ? `${N1.format(n / 1e6)} مليون` : a >= 1e4 ? `${N1.format(n / 1e3)} ألف` : N0.format(n || 0)); };
export const pc = (n, d = 0) => (n == null || !Number.isFinite(n) ? '—' : `<bdi class="n">${n.toFixed(d).replace(/\.0+$/, '')}%</bdi>`);
const F = (o) => new Intl.DateTimeFormat('ar-SA-u-ca-gregory-nu-latn', { timeZone: 'UTC', ...o }), DM = F({ day: 'numeric', month: 'long' }), DMY = F({ day: 'numeric', month: 'long', year: 'numeric' }), WD = F({ weekday: 'long' }), WDM = F({ weekday: 'long', day: 'numeric', month: 'long' }), MY = F({ month: 'long', year: 'numeric' }), M = F({ month: 'long' }), T = new Intl.DateTimeFormat('ar-SA-u-ca-gregory-nu-latn', { timeZone: 'Asia/Riyadh', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' });
const at = (d) => new Date((d || '').slice(0, 10) + 'T00:00:00Z');
export const dm = (d) => (!d ? '' : d.slice(0, 4) === today().slice(0, 4) ? DM.format(at(d)) : DMY.format(at(d)));
export const dmy = (d) => (d ? DMY.format(at(d)) : ''), wd = (d) => WD.format(at(d)), wdm = (d) => WDM.format(at(d)), my = (m) => MY.format(at(m + '-01')), mon = (m) => M.format(at(m + '-01')), stampAr = (iso) => T.format(new Date(iso));
export const clock = (hm) => { const [h, m] = hm.split(':').map(Number); return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'ص' : 'م'}`; };
const count = (n, one, two, few, many) => (n === 1 ? one : n === 2 ? two : n % 100 >= 3 && n % 100 <= 10 ? `${n} ${few}` : `${n} ${many}`);
export const nDays = (n) => count(n, 'يوم', 'يومين', 'أيام', 'يوماً'), nLeads = (n) => (n ? count(n, 'عميل جديد', 'عميلان جديدان', 'عملاء جدد', 'عميلاً جديداً') : 'لا عملاء جدد'), nContracts = (n) => (n ? count(n, 'عقد واحد', 'عقدان', 'عقود', 'عقداً') : 'لا عقود'), nProjects = (n) => (n ? count(n, 'مشروع واحد', 'مشروعان', 'مشاريع', 'مشروعاً') : 'لا مشاريع');
/** اليوم / غداً / بعد 5 أيام / متأخر 3 أيام */
/** The distance in days, for use beside a written date (rel gives the date itself when it is far off). */
export const gap = (d) => { const n = d ? daysBetween(today(), d) : 0; return n > 30 ? `بعد ${nDays(n)}` : rel(d); };
export const rel = (d, late = 'متأخر') => { if (!d) return ''; const n = daysBetween(today(), d); return n === 0 ? 'اليوم' : n === 1 ? 'غداً' : n === -1 ? (late ? `${late} يوم` : 'أمس') : n > 0 ? (n < 31 ? `بعد ${nDays(n)}` : dm(d)) : late ? `${late} ${nDays(-n)}` : dm(d); };
export const ago = (iso) => { const s = (Date.now() - Date.parse(iso)) / 1e3; return s < 60 ? 'الآن' : s < 3600 ? `قبل ${count(Math.floor(s / 60), 'دقيقة', 'دقيقتين', 'دقائق', 'دقيقة')}` : s < 86400 ? `قبل ${count(Math.floor(s / 3600), 'ساعة', 'ساعتين', 'ساعات', 'ساعة')}` : s < 7 * 86400 ? `قبل ${nDays(Math.floor(s / 86400))}` : stampAr(iso); };
export const tel = (p) => (p ? (p.startsWith('966') ? '0' + p.slice(3) : p) : '');
export const wa = (p, text = '') => `https://wa.me/${p}${text ? '?text=' + encodeURIComponent(text) : ''}`;
export const initials = (n) => (String(n || '').replace(/[^\p{L}\p{N}\s]/gu, ' ').trim() || '؟').split(/\s+/).slice(0, 2).map((x) => x.replace(/^ال/, '')[0]).join(' ');
const HUES = ['#7a4b2a', '#2f5d62', '#5b4b8a', '#8a4b5f', '#3f6b3a', '#8a6a1f', '#34567e', '#6b3f3f'];
export const avatar = (u, cls = '') => (u ? `<span class="av ${cls}" style="--h:${HUES[[...u.id].reduce((a, c) => a + c.charCodeAt(0), 0) % HUES.length]}" title="${esc(u.name)}">${esc(initials(u.name))}</span>` : `<span class="av none ${cls}" title="غير مسند">${ic('user')}</span>`);
export const chip = (label, color = '#6b7280', cls = '') => `<span class="chip ${cls}" style="--c:${color}"><i></i>${esc(label)}</span>`;
export const bar = (v, cls = '') => `<span class="bar ${cls}" role="img" aria-label="${Math.round(v || 0)}%"><i style="inline-size:${Math.max(0, Math.min(100, v || 0))}%"></i></span>`;
export const empty = (icon, title, text = '', action = '') => `<div class="empty">${ic(icon)}<b>${esc(title)}</b>${text ? `<p>${esc(text)}</p>` : ''}${action}</div>`;
export const options = (map, v, blank) => `${blank != null ? `<option value="">${esc(blank)}</option>` : ''}${Object.entries(map).map(([k, x]) => `<option value="${esc(k)}"${String(v ?? '') === k ? ' selected' : ''}>${esc(x.ar || x)}</option>`).join('')}`;

// ---------------- messages ----------------
export const ERR = {
  forbidden: 'لا تملك صلاحية هذا الإجراء.', not_found: 'لم يعد هذا السجل متاحاً لك.', changed: 'عدّل زميل هذه الخانة قبلك.', needs_contract: 'هذه الخطوة تحتاج عقداً موقّعاً: اعتمد عرض سعر أولاً ثم حوّله إلى عقد.', needs_reason: 'حدّد سبب عدم الاكتمال أولاً.',
  has_receipts: 'لا يمكن ذلك لوجود دفعات مسجلة على المشروع. ألغِ السندات أولاً إن كانت خطأ.', over_paid: 'المبلغ أكبر من المتبقي على العميل.', below_paid: 'قيمة العقد لا يمكن أن تقل عن المبلغ المدفوع.', plan_total: 'مجموع الدفعات لا يساوي قيمة العقد.', plan_pct: 'مجموع نسب الدفعات يجب أن يساوي 100%.',
  bad_vat: 'الرقم الضريبي يتكون من 15 رقماً، يبدأ بـ 3 وينتهي بـ 3.', bad_phone: 'رقم الجوال غير صحيح. مثال: 0501234567', bad_date: 'التاريخ غير صحيح.', bad_number: 'الرقم غير صحيح.', bad_choice: 'القيمة ليست من القائمة.', bad_field: 'خانة غير معروفة.', bad_link: 'الرابط يجب أن يبدأ بـ https://', bad_person: 'اختر موظفاً مناسباً لهذه المهمة.',
  required: 'هذه الخانة مطلوبة.', too_long: 'النص أطول من المسموح.', locked: 'العرض المعتمد لا يُعدَّل. استخدم ملحق العقد.', already_signed: 'المشروع عليه عقد موقّع.', taken: 'استلم زميل هذا العميل قبلك.', username_taken: 'اسم المستخدم مستعمل.', bad_username: 'اسم المستخدم بالإنجليزية: 3 أحرف أو أكثر، دون مسافات.',
  weak_password: 'كلمة المرور قصيرة أو سهلة. استخدم 8 خانات أو أكثر.', wrong_password: 'كلمة المرور غير صحيحة.', wrong_login: 'اسم المستخدم أو كلمة المرور غير صحيحة.', self_lock: 'لا يمكنك إيقاف حسابك أو تغيير دورك بنفسك.', busy: 'النظام مشغول، حاول بعد لحظات.', empty_quote: 'أضف بنداً واحداً على الأقل بسعر.', already_set: 'تم إنشاء حساب المدير مسبقاً. سجّل الدخول.', offline: 'لا يوجد اتصال بالإنترنت. لم يُحفظ التغيير.', server: 'تعذّر الحفظ بسبب خطأ في الخادم. حاول مرة أخرى.', login: 'انتهت الجلسة. سجّل الدخول من جديد.',
  old_xls: 'صيغة ‎.xls‎ القديمة غير مدعومة. افتح الملف في Excel واحفظه بصيغة ‎.xlsx', not_xlsx: 'الملف ليس ملف Excel سليماً.',
};
export const errText = (e) => (e.code === 'locked' && e.wait ? `محاولات كثيرة. حاول بعد ${count(e.wait, 'دقيقة', 'دقيقتين', 'دقائق', 'دقيقة')}.` : e.code === 'over_paid' && e.info?.left != null ? `المتبقي على العميل ${num(e.info.left)} ر.س فقط.` : e.code === 'below_paid' && e.info?.paid != null ? `العميل دفع ${num(e.info.paid)} ر.س، ولا يمكن أن تقل قيمة العقد عنها.` : ERR[e.code] || ERR.server);
let toastBox;
export function toast(text, { bad = false, undo = null, ms = bad ? 7000 : 3800 } = {}) {
  toastBox ||= document.body.appendChild(Object.assign(document.createElement('div'), { className: 'toasts', role: 'status', ariaLive: 'polite' }));
  if (toastBox.showPopover) { toastBox.popover = 'manual'; try { toastBox.hidePopover(); } catch { /* closed */ } toastBox.showPopover(); } // stays above open dialogs
  const t = document.createElement('div'); t.className = 'toast' + (bad ? ' bad' : ''); t.innerHTML = `${ic(bad ? 'alert' : 'check')}<span>${esc(text)}</span>`;
  const close = () => { t.classList.add('out'); setTimeout(() => t.remove(), 250); };
  if (undo) { const b = Object.assign(document.createElement('button'), { type: 'button', textContent: 'تراجع', onclick: () => { close(); undo(); } }); t.append(b); }
  while (toastBox.children.length > 2) toastBox.firstChild.remove(); toastBox.append(t); setTimeout(close, ms);
}

// ---------------- forms ----------------
/** fields: { k, label, type: text|money|num|date|time|select|area|check|multi|password|html, v, opts, blank, half, req, hint, ph, dir, list, max } */
export function fields(list) {
  return list.filter(Boolean).map((f) => {
    if (f.type === 'html') return `<div class="f full">${f.html}</div>`;
    const id = 'f-' + f.k, a = `id="${id}" name="${f.k}"${f.req ? ' required' : ''}${f.ph ? ` placeholder="${esc(f.ph)}"` : ''}${f.max ? ` maxlength="${f.max}"` : ''}${f.dis ? ' disabled' : ''} aria-describedby="${id}-m"`, v = esc(f.v ?? '');
    const box = f.type === 'select' ? `<select ${a}>${options(f.opts, f.v, f.blank)}</select>`
      : f.type === 'area' ? `<textarea ${a} rows="${f.rows || 3}">${v}</textarea>`
      : f.type === 'check' ? `<label class="tick"><input type="checkbox" id="${id}" name="${f.k}"${f.v ? ' checked' : ''}><i></i><span>${esc(f.text || f.label)}</span></label>`
      : f.type === 'multi' ? `<div class="picks" role="group" aria-label="${esc(f.label)}">${Object.entries(f.opts).map(([k, x]) => `<label><input type="checkbox" name="${f.k}" value="${k}"${(f.v || []).includes(k) ? ' checked' : ''}><span>${esc(x.ar || x)}</span></label>`).join('')}</div>`
      : f.type === 'money' || f.type === 'num' ? `<div class="with"><input type="text" inputmode="decimal" dir="ltr" autocomplete="off" ${a} value="${f.v ? num(f.v) : v === '0' ? '' : v}"><span>${esc(f.unit || (f.type === 'money' ? 'ر.س' : ''))}</span></div>`
      : `<input type="${f.type || 'text'}" ${a} value="${v}"${f.dir ? ` dir="${f.dir}"` : ''}${f.list ? ` list="${id}-l"` : ''}${f.min ? ` min="${f.min}"` : ''}${f.maxd ? ` max="${f.maxd}"` : ''}${f.auto ? ` autocomplete="${f.auto}"` : ' autocomplete="off"'}>${f.list ? `<datalist id="${id}-l">${f.list.map((x) => `<option value="${esc(x)}">`).join('')}</datalist>` : ''}`;
    return `<div class="f${f.half ? '' : ' full'}" data-f="${f.k}">${f.type === 'check' ? '' : `<label for="${id}">${esc(f.label)}${f.req ? ' <b aria-hidden="true">*</b>' : ''}</label>`}${box}<small id="${id}-m">${esc(f.hint || '')}</small></div>`;
  }).join('');
}
export function values(form, list) {
  const o = {}; for (const f of list.filter(Boolean)) { if (f.type === 'html' || f.dis) continue; const el = form.elements[f.k]; if (!el) continue; o[f.k] = f.type === 'check' ? el.checked : f.type === 'multi' ? $$(`input[name="${f.k}"]:checked`, form).map((x) => x.value) : el.value.trim(); } return o;
}
export function fieldError(form, k, text) { const f = k && $(`[data-f="${CSS.escape(k)}"]`, form); if (!f) return false; f.classList.add('bad'); $('small', f).textContent = text; const i = $('input,select,textarea', f); i?.focus(); i?.addEventListener('input', () => { f.classList.remove('bad'); $('small', f).textContent = ''; }, { once: true }); return true; }

/** A modal form. onSubmit gets the values; throw an error with `code` (and info.field) to show it in place. Resolves with onSubmit's result, or null when dismissed. */
export function dialog({ title, sub = '', list = [], html = '', ok = 'حفظ', cancel = 'إلغاء', wide = false, danger = false, onSubmit, onOpen, extra = '' }) {
  return new Promise((done) => {
    const d = document.createElement('dialog'); d.className = 'dlg' + (wide ? ' wide' : '');
    d.innerHTML = `<form novalidate><header><div><h2>${esc(title)}</h2>${sub ? `<p>${esc(sub)}</p>` : ''}</div><button type="button" class="x" aria-label="إغلاق">${ic('x')}</button></header><div class="dlg-b">${html}<div class="fields">${fields(list)}</div></div><p class="dlg-e" role="alert" hidden></p><footer>${extra}<span class="sp"></span>${cancel ? `<button type="button" class="btn ghost" data-no>${esc(cancel)}</button>` : ''}${ok ? `<button class="btn ${danger ? 'danger' : 'red'}">${esc(ok)}</button>` : ''}</footer></form>`;
    document.body.append(d); const form = $('form', d), err = $('.dlg-e', d); let out = null, start = '';
    const close = () => { d.close(); }, dirty = () => JSON.stringify(values(form, list)) !== start;
    d.addEventListener('close', () => { d.remove(); done(out); });
    d.addEventListener('cancel', (e) => { if (dirty() && !confirm('إغلاق دون حفظ؟')) e.preventDefault(); });
    $('.x', d).onclick = close; $('[data-no]', d)?.addEventListener('click', close);
    let down = null; d.addEventListener('pointerdown', (e) => (down = e.target)); d.addEventListener('click', (e) => { if (e.target === d && down === d && !dirty()) close(); });
    form.addEventListener('submit', async (e) => {
      e.preventDefault(); err.hidden = true; $$('.f.bad', form).forEach((f) => { f.classList.remove('bad'); $('small', f).textContent = ''; });
      const miss = list.filter(Boolean).find((f) => f.req && !(f.type === 'multi' ? values(form, [f])[f.k].length : form.elements[f.k]?.value.trim())); if (miss) return void fieldError(form, miss.k, ERR.required);
      const b = $('footer .btn:last-child', d); b.disabled = true; b.classList.add('wait');
      try { out = (await onSubmit?.(values(form, list), form, d)) ?? true; close(); } catch (x) { if (!x.code) console.error(x); if (!fieldError(form, x.info?.field, errText(x))) { err.textContent = errText(x); err.hidden = false; } } finally { b.disabled = false; b.classList.remove('wait'); }
    });
    onOpen?.(form, d, close); d.showModal(); start = JSON.stringify(values(form, list)); const f = $('[data-first]', d) || $('.fields input:not([type=checkbox]):not([type=date]),.fields select,.fields textarea', d); if (f && matchMedia('(hover: hover)').matches) f.focus();
  });
}
export const ask = (title, text, ok = 'نعم', danger = false) => dialog({ title, html: text ? `<p class="lead">${esc(text)}</p>` : '', ok, danger, onSubmit: () => true });

/** A small menu under a button. items: [{ t, i, on, bad, sep, href }] */
export function menu(anchor, items) {
  $('.menu')?.remove(); const m = document.createElement('div'); m.className = 'menu'; m.setAttribute('role', 'menu');
  for (const it of items.filter(Boolean)) { if (it.sep) { m.append(document.createElement('hr')); continue; } const b = document.createElement(it.href ? 'a' : 'button'); if (it.href) { b.href = it.href; b.target = '_blank'; b.rel = 'noopener'; } else b.type = 'button'; b.setAttribute('role', 'menuitem'); b.className = it.bad ? 'bad' : ''; b.innerHTML = `${it.i ? ic(it.i) : ''}<span>${esc(it.t)}</span>${it.on2 ? ic('check') : ''}`; b.addEventListener('click', () => { m.remove(); it.on?.(); }); m.append(b); }
  (anchor.closest('dialog') || document.body).append(m); const r = anchor.getBoundingClientRect(), w = m.offsetWidth, h = m.offsetHeight;
  m.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.right - w)) + 'px'; m.style.top = (r.bottom + h + 8 > innerHeight ? Math.max(8, r.top - h - 6) : r.bottom + 6) + 'px';
  const off = (e) => { if (!m.contains(e.target)) { m.remove(); removeEventListener('pointerdown', off, true); } }; setTimeout(() => addEventListener('pointerdown', off, true)); m.addEventListener('keydown', (e) => { const b = $$('button,a', m), i = b.indexOf(document.activeElement); if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); b[(i + (e.key === 'ArrowDown' ? 1 : -1) + b.length) % b.length].focus(); } if (e.key === 'Escape') { e.stopPropagation(); m.remove(); anchor.focus(); } }); $('button,a', m)?.focus({ preventScroll: true });
}

// ---------------- periods ----------------
export const PERIODS = { month: 'هذا الشهر', last: 'الشهر الماضي', quarter: 'آخر 3 أشهر', year: 'هذه السنة', all: 'منذ البداية', custom: 'فترة محددة' };
export function period(id, from, to) {
  const t = today(), [y, m] = t.split('-').map(Number), first = (yy, mm) => new Date(Date.UTC(yy, mm - 1, 1)).toISOString().slice(0, 10), before = (d) => addDays(d, -1);
  if (id === 'custom' && from && to) { const [a, b] = from <= to ? [from, to] : [to, from], n = daysBetween(a, b) + 1; return { id, from: a, to: b, prev: [addDays(a, -n), before(a)], ar: `${dmy(a)} – ${dmy(b)}` }; }
  if (id === 'last') return { id, from: first(y, m - 1), to: before(first(y, m)), prev: [first(y, m - 2), before(first(y, m - 1))], ar: my(first(y, m - 1).slice(0, 7)) };
  if (id === 'quarter') return { id, from: first(y, m - 2), to: before(first(y, m + 1)), prev: [first(y, m - 5), before(first(y, m - 2))], ar: `${mon(first(y, m - 2).slice(0, 7))} – ${my(t.slice(0, 7))}` };
  if (id === 'year') return { id, from: first(y, 1), to: `${y}-12-31`, prev: [first(y - 1, 1), `${y - 1}-12-31`], ar: `سنة ${y}` };
  if (id === 'all') return { id, from: '2000-01-01', to: '2100-01-01', prev: null, ar: 'منذ البداية' };
  return { id: 'month', from: first(y, m), to: before(first(y, m + 1)), prev: [first(y, m - 1), before(first(y, m))], ar: my(t.slice(0, 7)) };
}
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const store = (k, v) => { try { if (v === undefined) return JSON.parse(localStorage.getItem('hl-team:' + k)); localStorage.setItem('hl-team:' + k, JSON.stringify(v)); } catch { return null; } };
