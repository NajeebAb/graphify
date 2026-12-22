// The company system's shell: signing in, the side menu, addresses, search, and keeping the open screen up to date.
import { S, use, remote, refresh, poll, onChange, project, op } from './api.js';
import { ROLES, STAGE, can, isWon } from './model.js';
import { $, $$, esc, ic, avatar, dialog, errText, ERR, toast, menu, num, tel, ago } from './ui.js';
import { A } from './act.js';
import * as V from './views.js';
import { openProject, closeProject, refreshProject, drawerOpen, products, stageChip } from './projects.js';
import { norm } from './grid.js';

const NAV = [['dash', 'الرئيسية', 'home'], ['projects', 'العملاء والمشاريع', 'users'], ['calendar', 'التقويم', 'cal'], ['work', 'التنفيذ', 'tool'], ['service', 'الصيانة', 'wrench'], ['finance', 'المالية', 'cash', (u) => can(u, 'money')], ['reports', 'التقارير', 'chart', (u) => can(u, 'reports')], ['people', 'الفريق', 'user', (u) => can(u, 'reports')], ['log', 'سجل النشاط', 'clock', (u) => can(u, 'assign')], ['settings', 'الإعدادات', 'gear', (u) => can(u, 'settings')]];
const allowed = () => NAV.filter(([, , , f]) => !f || f(S.me)).map((n) => (n[0] === 'finance' && !can(S.me, 'cost') ? ['finance', 'عمولتي', 'cash'] : n));
const root = $('#app'); let demo = null, view = '';
const route = () => { const [v, p] = location.hash.slice(2).split('!'), [id, tab] = (p || '').split('/'); return { v: allowed().some(([k]) => k === v) ? v : 'dash', id, tab }; };

// ---------------- signing in ----------------
function gate(setup, msg = '') {
  document.title = `دخول الموظفين | ${S.settings?.company.name || 'هاي لاين للمطابخ'}`;
  root.innerHTML = `<main class="gate"><section class="gate-f"><img src="/img/site/logo-full.png" alt="هاي لاين للمطابخ" class="gate-l"><form novalidate><h1>${setup ? 'إعداد النظام' : 'دخول الموظفين'}</h1><p>${setup ? 'أنشئ حساب المدير العام. يُطلب هذا مرة واحدة فقط.' : 'نظام إدارة العملاء والمشاريع والمالية'}</p>${msg ? `<p class="note">${esc(msg)}</p>` : ''}
  ${setup ? '<label>كلمة مرور لوحة الطلبات الحالية<input type="password" name="admin" autocomplete="off" required dir="ltr"></label><label>اسمك<input name="name" required autocomplete="name" maxlength="60"></label>' : ''}<label>اسم المستخدم<input name="username" required autocomplete="username" dir="ltr" autocapitalize="none" spellcheck="false"></label><label>${setup ? 'كلمة مرور جديدة لحسابك' : 'كلمة المرور'}<input type="password" name="password" required autocomplete="${setup ? 'new-password' : 'current-password'}" dir="ltr">${setup ? '<small>8 خانات أو أكثر، ولا تشاركها مع أحد</small>' : ''}</label>
  <p class="dlg-e" role="alert" hidden></p><button class="btn red lg">${setup ? 'إنشاء الحساب والدخول' : 'دخول'}</button></form><a class="link" href="/team?demo=1">جولة في النظام ببيانات تجريبية</a></section><aside class="gate-i" aria-hidden="true"></aside></main>`;
  const f = $('form', root), e = $('.dlg-e', f); f.addEventListener('submit', async (ev) => { ev.preventDefault(); const b = $('.btn', f), v = Object.fromEntries(new FormData(f)); if (Object.values(v).some((x) => !x)) { e.textContent = 'أكمل كل الخانات.'; e.hidden = false; return; } b.disabled = true; b.classList.add('wait'); e.hidden = true; try { await (setup ? remote.setup(v) : remote.login(v)); await start(); } catch (x) { e.textContent = x.code === 'wrong_password' && setup ? 'كلمة مرور لوحة الطلبات غير صحيحة.' : errText(x); e.hidden = false; b.disabled = false; b.classList.remove('wait'); } }); $('input', f).focus();
}

// ---------------- the frame ----------------
function shell() {
  const n = allowed(), main = n.slice(0, 4); document.body.dataset.role = S.me.role;
  root.innerHTML = `${S.demo ? `<div class="demo"><b>بيانات تجريبية</b><span>كل الأسماء والأرقام هنا مخترعة، ولا يُحفظ أي تغيير.</span><label>شاهد النظام بحساب <select data-ch="demoAs">${demo.users.filter((u) => !/2$|3$/.test(u.id)).map((u) => `<option value="${u.id}"${u.id === S.me.id ? ' selected' : ''}>${ROLES[u.role].ar}</option>`).join('')}</select></label><a href="/team">خروج</a></div>` : ''}
  <div class="frame"><aside class="side"><a class="brand" href="#/dash"><img src="/img/site/logo-mark.png" alt=""><span><b>هاي لاين</b><small>إدارة الشركة</small></span></a><button type="button" class="find" data-act="find">${ic('search')}<span>بحث سريع</span><kbd>Ctrl K</kbd></button><nav>${n.map(([k, t, i]) => `<a href="#/${k}" data-n="${k}">${ic(i)}<span>${t}</span></a>`).join('')}</nav><div class="side-f"><p class="net" hidden>${ic('alert')}لا يوجد اتصال</p><button type="button" class="meb" data-act="account">${avatar(S.me)}<span><b>${esc(S.me.name)}</b><small>${esc(S.me.title || ROLES[S.me.role].ar)}</small></span>${ic('dots')}</button></div></aside>
  <header class="mtop"><a class="brand" href="#/dash"><img src="/img/site/logo-mark.png" alt="الرئيسية"></a><b class="mt"></b><button type="button" class="icb" data-act="find" aria-label="بحث">${ic('search')}</button><button type="button" class="icb" data-act="account" aria-label="حسابي">${avatar(S.me, 's')}</button></header><main id="view" tabindex="-1"></main>
  <nav class="mnav">${main.map(([k, t, i]) => `<a href="#/${k}" data-n="${k}">${ic(i)}<span>${t.split(' ')[0]}</span></a>`).join('')}<button type="button" data-act="moreNav">${ic('menu')}<span>المزيد</span></button></nav></div>`;
}
function draw(keep = false) {
  const { v, id, tab } = route(), el = $('#view'), changed = v !== view; if (!el) return; if (changed && V[view]?.grid) { V[view].grid.destroy(); V[view].grid = null; }
  view = v; const s = V[v], y = el.scrollTop; $$('[data-n]').forEach((a) => a.toggleAttribute('aria-current', a.dataset.n === v)); el.className = s.full ? 'full' : ''; if (changed) el.innerHTML = '';
  const t = allowed().find(([k]) => k === v)[1]; $('.mt').textContent = t; document.title = `${t} | هاي لاين`; badges(); s.draw(el, keep && !changed); if (changed) el.scrollTop = 0; else el.scrollTop = y;
  if (id) openProject(id, tab); else if (drawerOpen()) closeProject();
}
function badges() { const n = V.attention().length; for (const a of $$('[data-n=dash]')) a.dataset.b = n > 99 ? '99+' : n || ''; }
let hold = false; const busyTyping = () => { const a = document.activeElement; return a?.closest?.('#view') && /INPUT|TEXTAREA|SELECT/.test(a.tagName) && !a.closest('.srch'); };
onChange((why) => { const n = $('.net'); if (n) n.hidden = S.online; if (why === 'net' || !$('#view')) return; if (busyTyping() || document.body.classList.contains('dragging')) { hold = true; return; } draw(true); refreshProject(); }); document.addEventListener('focusout', () => setTimeout(() => { if (hold && !busyTyping()) { hold = false; draw(true); } }, 50));
document.addEventListener('dragstart', () => document.body.classList.add('dragging')); document.addEventListener('dragend', () => { document.body.classList.remove('dragging'); if (hold) { hold = false; draw(true); } });
V.setRedraw(() => draw()); addEventListener('hashchange', () => S.me && draw()); let rz, wide = innerWidth >= 760; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if (S.me && wide !== innerWidth >= 760) { wide = innerWidth >= 760; draw(); } }, 150); });

A.go = ({ to }) => (location.hash = '#/' + to); A.open = ({ id, tab }) => { location.hash = `#/${view}!${id}${tab ? '/' + tab : ''}`; }; A.closeProject = () => { location.hash = '#/' + view; };
A.moreNav = (_, el) => menu(el, allowed().slice(4).map(([k, t, i]) => ({ t, i, on: () => A.go({ to: k }) })));
A.account = (_, el) => menu(el, [{ t: 'تغيير كلمة المرور', i: 'key', on: () => A.password() }, { t: 'لوحة الطلبات القديمة', i: 'doc', on: () => open('/admin', '_blank') }, { t: 'الموقع', i: 'globe', on: () => open('/', '_blank') }, { sep: 1 }, { t: 'تسجيل الخروج', i: 'out', bad: 1, on: async () => { await (S.demo ? demo.logout() : remote.logout()); location.href = '/team'; } }].filter((x) => x.i !== 'doc' || can(S.me, 'all')));
A.demoAs = async (id) => { demo.as(id); S.tag = ''; view = ''; location.hash = '#/dash'; await refresh(true); shell(); draw(); };

/** Ctrl K: jump to any customer, screen or action. */
A.find = () => {
  if ($('.dlg.find-d')) return; const d = document.createElement('dialog'); d.className = 'dlg find-d'; d.innerHTML = `<label>${ic('search')}<input type="search" placeholder="اسم عميل، جوال، رقم عقد أو سند…" autocomplete="off" aria-label="بحث"></label><div class="find-l" role="listbox"></div>`; document.body.append(d); const i = $('input', d), L = $('.find-l', d); let hi = 0, items = [];
  const hay = new Map(S.projects.filter((p) => !p.gone).map((p) => [p, norm([p.name, p.no, p.phone, tel(p.phone), p.contractNo, p.district, products(p), ...(p.quotes || []).map((q) => q.no), ...(p.receipts || []).map((r) => r.no)].join(' '))])), acts = [can(S.me, 'quote') && ['عميل جديد', 'plus', () => A.newProject()], ['موعد جديد', 'cal', () => A.event({})], ['طلب صيانة', 'wrench', () => A.ticket({})], ...allowed().map(([k, t, ic_]) => [t, ic_, () => A.go({ to: k })])].filter(Boolean);
  const paint = () => { const q = norm(i.value).split(/\s+/).filter(Boolean), P = [...hay].filter(([, h]) => q.every((x) => h.includes(x))).slice(0, q.length ? 9 : 5).map(([p]) => ({ h: `${avatar({ id: p.id, name: p.name }, 's')}<span><b>${esc(p.name)}</b><small>${esc(products(p) || p.no)}${p.phone ? ` · <bdi dir="ltr">${esc(tel(p.phone))}</bdi>` : ''}</small></span>${stageChip(p.stage)}`, go: () => A.open({ id: p.id }) })), C = acts.filter(([t]) => q.every((x) => norm(t).includes(x))).slice(0, q.length ? 5 : 4).map(([t, x, go]) => ({ h: `<i class="fi">${ic(x)}</i><span>${t}</span>`, go })); items = q.length ? [...P, ...C] : [...C.slice(0, 3), ...P]; hi = Math.min(hi, Math.max(0, items.length - 1)); L.innerHTML = items.map((x, k) => `<button type="button" role="option" data-k="${k}" aria-selected="${k === hi}">${x.h}</button>`).join('') || '<p class="mute">لا نتائج</p>'; $('[aria-selected=true]', L)?.scrollIntoView({ block: 'nearest' }); };
  const go = (k) => { d.close(); items[k]?.go(); }; i.oninput = () => { hi = 0; paint(); }; d.addEventListener('keydown', (e) => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); hi = Math.max(0, Math.min(items.length - 1, hi + (e.key === 'ArrowDown' ? 1 : -1))); paint(); } else if (e.key === 'Enter') { e.preventDefault(); go(hi); } }); d.addEventListener('click', (e) => { const b = e.target.closest('[data-k]'); if (b) go(+b.dataset.k); else if (e.target === d) d.close(); }); d.addEventListener('close', () => d.remove()); d.showModal(); paint(); i.focus();
};

// ---------------- one listener for every button ----------------
document.addEventListener('click', (e) => { const el = e.target.closest('[data-act]'); if (!el || el.disabled) return; const f = A[el.dataset.act]; if (f) f(el.dataset, el, e); });
document.addEventListener('change', (e) => { const k = e.target.dataset?.ch; if (k) { e.target.blur(); A[k](e.target.value); } });
document.addEventListener('keydown', (e) => { if (!S.me) return; if ((e.ctrlKey || e.metaKey) && e.code === 'KeyK') { e.preventDefault(); A.find(); } else if (e.key === 'Escape' && drawerOpen() && !$('dialog[open]') && !$('.menu')) A.closeProject(); else if (e.key === 'Enter' && e.target.classList?.contains('kc')) e.target.click(); });
const tip = Object.assign(document.createElement('div'), { className: 'tip', hidden: true }); document.body.append(tip);
const showTip = (e) => { const t = e.target.closest?.('[data-tip]'); if (!t) { tip.hidden = true; return; } if (tip.dataset.for !== t.dataset.tip) { tip.innerHTML = t.dataset.tip; tip.dataset.for = t.dataset.tip; } tip.hidden = false; const r = t.getBoundingClientRect(), x = e.clientX || r.left + r.width / 2, y = e.clientY || r.top; tip.style.left = Math.max(8, Math.min(innerWidth - tip.offsetWidth - 8, x - tip.offsetWidth / 2)) + 'px'; tip.style.top = Math.max(8, y - tip.offsetHeight - 14) + 'px'; };
document.addEventListener('pointermove', showTip); document.addEventListener('focusin', showTip); document.addEventListener('scroll', () => (tip.hidden = true), true);

// ---------------- start ----------------
let polling = false;
async function start() {
  try { await refresh(true); } catch (e) { if (e.code === 'login') return gate(!!e.setup); root.innerHTML = `<main class="gate one"><section class="gate-f"><h1>تعذّر فتح النظام</h1><p>${esc(errText(e))}</p><button type="button" class="btn red" onclick="location.reload()">إعادة المحاولة</button></section></main>`; return; }
  shell(); draw(); if (!polling) { polling = true; poll(() => gate(false, ERR.login)); }
  if (S.me.mustChange && !S.demo) { toast('غيّر كلمة المرور الأولى إلى كلمة خاصة بك.'); A.password(); }
}
if (new URLSearchParams(location.search).get('demo') === '1') import('./demo.js').then((m) => { demo = m.createDemo(); use(demo, true); start(); }); else { use(remote); start(); }
if (location.hostname === 'localhost') window.team = { S, A, op, project, views: V }; // for the tests on a developer's machine
