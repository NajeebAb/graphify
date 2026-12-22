// The rules of the company system: every change goes through applyOp(), every read through viewFor().
// The same code runs in the Netlify function (over Blobs), in the browser's demo mode and in the tests, so what a role
// may see or do is decided in exactly one place. `db` is { get(coll, id), put(coll, id, value, { isNew, tag }), all(coll) }.
import { STAGE, STAGES, WON, ROLES, SOURCES, PRODUCTS, PRIORITY, LOST, COSTS, EXPENSES, METHODS, UNITS, EVENTS, TICKET, STEPS, DEFAULT_SETTINGS, FROM_ORDER, TO_ORDER, can, isWon } from './model.js';
import { r2, quoteTotals, makePlan, finance, today, addDays } from './calc.js';

export class OpError extends Error { constructor(code, info) { super(code); this.code = code; this.info = info; } }
const fail = (code, info) => { throw new OpError(code, info); };
const need = (ok, code = 'forbidden') => { if (!ok) fail(code); };

// ---------------- values ----------------
export const digits = (s) => String(s).replace(/[\u0660-\u0669]/g, (d) => d.charCodeAt(0) - 0x660).replace(/[\u06f0-\u06f9]/g, (d) => d.charCodeAt(0) - 0x6f0).replace(/\u066b/g, '.').replace(/[\u066c,]/g, '');
export function phone(v) {
  let d = digits(v ?? '').replace(/[^\d]/g, '');
  if (!d) return '';
  d = d.replace(/^00/, ''); if (d.startsWith('966')) d = d.slice(3); d = d.replace(/^0/, '');
  if (/^5\d{8}$/.test(d)) return '966' + d;
  if (/^1\d{8}$/.test(d)) return '966' + d; // landline
  fail('bad_phone');
}
const text = (max, min = 0) => (v) => { const s = String(v ?? '').replace(/[\u0000-\u0008\u000b-\u001f]/g, '').trim(); if (s.length > max) fail('too_long', { max }); if (s.length < min) fail('required'); return s; };
const oneOf = (map, empty = true) => (v) => { if ((v === '' || v == null) && empty) return ''; if (!Object.hasOwn(map, v)) fail('bad_choice'); return v; };
const day = (v) => { const s = digits(v ?? '').trim().replace(/\//g, '-'); if (!s) return ''; if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || isNaN(Date.parse(s)) || new Date(s + 'T00:00:00Z').toISOString().slice(0, 10) !== s) fail('bad_date'); return s; };
const stamp = (v) => { if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v || '') || isNaN(Date.parse(v))) fail('bad_date'); return v; };
/** The amount in what someone typed or pasted: «12,500.50 ر.س», «٢٬٥٠٠», «SAR 7 800», «(300)». undefined when there is none. */
export const amount = (v) => { const m = /-?\d[\d\s]*(?:\.\d+)?|-?\.\d+/.exec(digits(v ?? '').replace(/[\u200e\u200f\u061c]/g, '').trim().replace(/^\((.*)\)$/, '-$1')); return m ? Number(m[0].replace(/\s/g, '')) : undefined; };
export const money = (v, { min = 0, max = 1e8 } = {}) => { const n = typeof v === 'number' ? v : v == null || v === '' ? 0 : amount(v); if (!Number.isFinite(n) || n < min || n > max) fail('bad_number'); return r2(n); };
const num = (min, max) => (v) => money(v, { min, max });
const list = (map) => (v) => { const a = [...new Set(Array.isArray(v) ? v : String(v ?? '').split(','))].filter(Boolean); if (a.some((x) => !Object.hasOwn(map, x))) fail('bad_choice'); return a; };
const flag = (v) => !!v;
const link = (v) => { const s = text(400)(v); if (s && !/^https:\/\/[^\s"'<>]+$/.test(s)) fail('bad_link'); return s; };

/** Project fields that can be edited directly. g: which capability group owns the field. */
const FIELDS = {
  name: { f: text(80, 2), g: 'info' }, phone: { f: phone, g: 'info' }, phone2: { f: phone, g: 'info' }, city: { f: text(60), g: 'info' }, district: { f: text(80), g: 'info' }, map: { f: link, g: 'info' },
  source: { f: oneOf(SOURCES), g: 'info' }, products: { f: list(PRODUCTS), g: 'info' }, area: { f: num(0, 5000), g: 'info' }, budget: { f: num(0, 1e8), g: 'info', m: 1 }, priority: { f: oneOf(PRIORITY), g: 'work' },
  notes: { f: text(4000), g: 'work' }, nextAt: { f: day, g: 'work' }, nextNote: { f: text(200), g: 'work' }, promiseAt: { f: day, g: 'work' },
  stage: { f: oneOf(STAGE, false), g: 'work' }, lostWhy: { f: oneOf(LOST), g: 'work' },
  owner: { f: null, g: 'assign' }, designer: { f: null, g: 'assign' }, installer: { f: null, g: 'assign' }, commPct: { f: num(0, 50), g: 'cost', m: 1 },
};
const groupsOf = (u) => new Set([...(can(u, 'work') ? ['work'] : []), ...(can(u, 'quote') ? ['info'] : []), ...(can(u, 'assign') ? ['assign', 'info'] : []), ...(can(u, 'cost') && can(u, 'assign') ? ['cost'] : [])]);
export const editable = (u, field) => !!FIELDS[field] && groupsOf(u).has(FIELDS[field].g);

// ---------------- who sees what ----------------
export function mayView(u, p, ctx = {}) {
  if (p.gone) return can(u, 'del');
  if (can(u, 'all')) return true;
  if (u.role === 'sales') return p.owner === u.id || (!p.owner && p.stage === 'new');
  return p.designer === u.id || p.installer === u.id || !!ctx.assigned?.has(p.id);
}
/** A project as this person may see it; null when they may not see it at all. */
export function viewFor(u, p, ctx) {
  if (!mayView(u, p, ctx)) return null;
  const { os, ...o } = p, h = (o.hist || []).filter((x) => (can(u, 'money') || !x.m) && (can(u, 'cost') || !x.k));
  if (!can(u, 'money')) for (const k of ['value', 'vat', 'budget', 'quotes', 'plan', 'receipts', 'commPct']) delete o[k];
  if (!can(u, 'cost')) { delete o.costs; if (o.owner !== u.id) delete o.commPct; }
  return { ...o, hist: h };
}
export const publicUser = ({ pass, sv, fails, ...u }, viewer) => (can(viewer, 'people') || can(viewer, 'cost') || viewer.id === u.id ? u : { id: u.id, name: u.name, role: u.role, title: u.title, active: u.active, phone: u.phone });

export async function snapshot(db, u) {
  const [projects, users, events, tickets, expenses, payouts, sys] = await Promise.all([...['project', 'user', 'event', 'ticket', 'expense', 'payout'].map((c) => db.all(c)), db.get('sys', 'settings')]);
  const assigned = new Set([...events, ...tickets].filter((e) => !e.gone && e.userId === u.id).map((e) => e.projectId));
  const seen = projects.map((p) => viewFor(u, p, { assigned })).filter(Boolean), ids = new Set(seen.map((p) => p.id)), live = (x) => !x.gone;
  const mine = (x) => can(u, 'all') || x.userId === u.id || (u.role === 'sales' && ids.has(x.projectId));
  return {
    me: publicUser(u, u), projects: seen, users: users.map((x) => publicUser(x, u)), settings: { ...DEFAULT_SETTINGS, ...(sys?.v || {}) },
    events: events.filter((e) => live(e) && mine(e)), tickets: tickets.filter((t) => live(t) && mine(t)),
    expenses: can(u, 'expenses') ? expenses.filter(live) : [], payouts: payouts.filter((x) => live(x) && (can(u, 'cost') || x.userId === u.id)),
  };
}

// ---------------- writing ----------------
const rid = (n = 8) => { const a = new Uint8Array(n); globalThis.crypto.getRandomValues(a); return Array.from(a, (b) => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join(''); };
/** Read, change and write one record, starting over if someone else wrote in between. */
export async function update(db, coll, id, fn) {
  for (let i = 0; i < 8; i++) {
    const cur = await db.get(coll, id);
    const next = await fn(cur ? structuredClone(cur.v) : null);
    if (next === undefined) return cur?.v;
    next.u = new Date().toISOString();
    if (await db.put(coll, id, next, cur ? { tag: cur.tag } : { isNew: true })) return next;
    await new Promise((r) => setTimeout(r, 15 + Math.random() * 60 * (i + 1)));
  }
  fail('busy');
}
/** Yearly running numbers for quotations, contracts and receipts; two people can never get the same one. */
async function number(db, kind) {
  const y = today().slice(0, 4); let n;
  await update(db, 'sys', 'count', (c) => { c ||= {}; const k = kind + y; n = c[k] = (c[k] || 0) + 1; return c; });
  return `${kind}-${y}-${String(n).padStart(4, '0')}`;
}
const log = (p, u, t, c, flags = {}) => { p.hist = [...(p.hist || []), { at: new Date().toISOString(), by: u.id, t, ...(c ? { c } : {}), ...flags }].slice(-400); };
const same = (a, b) => JSON.stringify(a ?? '') === JSON.stringify(b ?? '') || ((a == null || a === '' || a === 0) && (b == null || b === '' || b === 0)) || (Array.isArray(a) && !a.length && !b) || (Array.isArray(b) && !b.length && !a);

function setStage(p, to, u, S) {
  const from = p.stage; if (from === to) return;
  if (!can(u, 'quote') && !['measured', 'production', 'install', 'delivered'].includes(to)) fail('forbidden');
  if (to === 'contract' && !(p.value > 0)) fail('needs_contract');
  if (['production', 'install', 'delivered'].includes(to) && !(p.value > 0) && !p.legacy) fail('needs_contract');
  if (to === 'lost' && !p.lostWhy) fail('needs_reason');
  if (STAGE[to].i < STAGE.contract.i && (p.receipts || []).some((r) => !r.void)) fail('has_receipts');
  p.stage = to; p.stageAt = { ...(p.stageAt || {}), [to]: new Date().toISOString() };
  if (to === 'delivered') { p.deliveredAt = today(); p.steps = Object.fromEntries(STEPS.map((s) => [s.id, p.steps?.[s.id] || today()])); }
  if (from === 'delivered') p.deliveredAt = '';
}
async function patchProject(db, u, p, patch, was, S) {
  const g = groupsOf(u), ch = []; let money_ = 0;
  // the loss reason must be known before the stage moves to "lost"
  for (const k of Object.keys(patch).sort((a, b) => (a === 'stage') - (b === 'stage'))) {
    const F = FIELDS[k]; if (!F) fail('bad_field', { field: k }); need(g.has(F.g));
    if (F.m) need(can(u, 'money'));
    if (was && k in was && !same(p[k], was[k]) && !same(p[k], patch[k])) fail('changed', { field: k, now: p[k], by: (p.hist || []).filter((h) => h.c?.some((c) => c[0] === k)).at(-1)?.by });
    let v;
    try { v = F.f ? F.f(patch[k]) : await person(db, patch[k], k); } catch (e) { if (e instanceof OpError) e.info = { ...(e.info || {}), field: k }; throw e; }
    if (same(p[k], v)) continue;
    ch.push([k, p[k] ?? '', v]); if (F.m) money_ = 1;
    if (k === 'stage') setStage(p, v, u, S); else p[k] = v;
  }
  if (ch.length) log(p, u, 'edit', ch, money_ ? { m: 1 } : {});
  return ch.length > 0;
}
async function person(db, id, field) {
  if (!id) return '';
  const x = (await db.get('user', id))?.v, ok = { owner: ['owner', 'manager', 'sales'], designer: ['owner', 'manager', 'designer', 'sales'], installer: ['owner', 'manager', 'installer', 'designer'] }[field];
  if (!x || x.active === false || (ok && !ok.includes(x.role))) fail('bad_person');
  return id;
}
async function blank(db, u, d) {
  const now = new Date().toISOString();
  return { id: 'p' + rid(9), no: await number(db, 'M'), stage: 'new', stageAt: { new: now }, createdAt: d?.createdAt || now, name: '', phone: '', city: 'جدة', products: [], source: 'other', priority: 'normal', owner: u.role === 'sales' ? u.id : '', value: 0, quotes: [], plan: [], receipts: [], costs: [], steps: {}, hist: [] };
}

const OPS = {
  async 'project.add'(db, u, o) {
    need(can(u, 'quote')); const S = await settings(db), p = await blank(db, u);
    log(p, u, 'add'); if (u.role === 'sales') { delete o.patch?.owner; }
    await patchProject(db, u, p, { name: '', ...(o.patch || {}) }, null, S); if (!p.name) fail('required', { field: 'name' });
    p.hist = [p.hist[0]]; await db.put('project', p.id, { ...p, u: p.createdAt }, { isNew: true }); return p;
  },
  async 'project.set'(db, u, o) {
    const S = await settings(db);
    return update(db, 'project', o.id, async (p) => { await reach(db, u, p); return (await patchProject(db, u, p, o.patch || {}, o.was, S)) ? p : undefined; });
  },
  /** Many cells at once (paste, fill, undo). Each row stands alone: one bad row never blocks the others. */
  async 'project.bulk'(db, u, o) {
    const items = (o.items || []).slice(0, 500), out = [];
    for (let i = 0; i < items.length; i += 10) out.push(...await Promise.all(items.slice(i, i + 10).map(async (it) => { try { return { id: it.id, ok: viewFor(u, await OPS['project.set'](db, u, it), { assigned: new Set([it.id]) }) }; } catch (e) { if (!(e instanceof OpError)) throw e; return { id: it.id, error: e.code, info: e.info }; } })));
    return out;
  },
  async 'project.import'(db, u, o) {
    need(can(u, 'assign')); const S = await settings(db), rows = (o.rows || []).slice(0, 1000), out = [];
    for (const [i, r] of rows.entries()) {
      try {
        const p = await blank(db, u, { createdAt: r.createdAt ? day(r.createdAt) + 'T09:00:00.000Z' : undefined }); log(p, u, 'import');
        const { value, contractAt, paid, createdAt, stage, ...patch } = r;
        await patchProject(db, u, p, patch, null, S); if (!p.name) fail('required', { field: 'name' });
        const v = money(value || 0), st = stage && STAGE[stage] ? stage : v > 0 ? 'contract' : 'new';
        if (v > 0) { p.value = v; p.vat = 0; p.contractAt = day(contractAt) || today(); p.contractNo = await number(db, 'C'); p.plan = makePlan(v, [{ label: 'رصيد مرحّل', pct: 100, after: 0 }], p.contractAt); p.commPct = 0; }
        if (money(paid || 0) > 0) { if (!v) fail('needs_contract'); p.receipts = [{ id: rid(), no: await number(db, 'R'), at: p.contractAt, amount: Math.min(v, money(paid)), method: 'transfer', ref: '', by: u.id, note: 'رصيد مرحّل من سجل سابق' }]; }
        if (st === 'lost' && !p.lostWhy) p.lostWhy = 'other'; if (WON.includes(st) && !v) p.legacy = true;
        setStage(p, st, u, S); p.hist = [p.hist[0]]; await db.put('project', p.id, { ...p, u: new Date().toISOString() }, { isNew: true }); out.push({ i, id: p.id });
      } catch (e) { if (!(e instanceof OpError)) throw e; out.push({ i, error: e.code, info: e.info }); }
    }
    return out;
  },
  async 'project.claim'(db, u, o) { return update(db, 'project', o.id, (p) => { need(p && !p.gone, 'not_found'); need(u.role === 'sales' && can(u, 'quote')); if (p.owner && p.owner !== u.id) fail('taken'); p.owner = u.id; log(p, u, 'claim'); return p; }); },
  async 'project.del'(db, u, o) { need(can(u, 'del')); return update(db, 'project', o.id, (p) => { need(p, 'not_found'); if ((p.receipts || []).some((r) => !r.void)) fail('has_receipts'); p.gone = true; log(p, u, 'del'); return p; }); },
  async 'project.restore'(db, u, o) { need(can(u, 'del')); return update(db, 'project', o.id, (p) => { need(p, 'not_found'); p.gone = false; log(p, u, 'restore'); return p; }); },
  async 'comment.add'(db, u, o) { const t = text(1000, 1)(o.text); return update(db, 'project', o.id, async (p) => { await reach(db, u, p); log(p, u, 'note', null, { text: t }); return p; }); },

  async 'quote.save'(db, u, o) {
    need(can(u, 'quote')); const S = await settings(db), q = o.quote || {}, id = q.id || rid(), no = q.id ? null : await number(db, 'Q');
    const lines = (q.lines || []).slice(0, 60).map((l) => ({ d: text(300, 1)(l.d), unit: oneOf(UNITS, false)(l.unit || 'lm'), qty: num(0, 1e5)(l.qty), price: num(0, 1e7)(l.price) }));
    if (!lines.length) fail('empty_quote');
    const clean = { id, lines, disc: num(0, 1e8)(q.disc || 0), discPct: flag(q.discPct), vat: S.vatOn ? S.vatRate : 0, days: Math.round(num(1, 365)(q.days || S.quoteDays)), note: text(2000)(q.note) };
    if (clean.discPct && clean.disc > 100) fail('bad_number');
    return update(db, 'project', o.id, async (p) => {
      await reach(db, u, p); p.quotes ||= []; const i = p.quotes.findIndex((x) => x.id === id);
      if (i >= 0) { if (p.quotes[i].status === 'accepted') fail('locked'); p.quotes[i] = { ...p.quotes[i], ...clean }; } else { need(no, 'not_found'); p.quotes.push({ ...clean, no, at: today(), by: u.id, status: 'draft' }); }
      log(p, u, 'quote', [['quote', '', quoteTotals(clean).total]], { m: 1, ref: p.quotes.at(i >= 0 ? i : -1).no }); return p;
    });
  },
  async 'quote.status'(db, u, o) {
    need(can(u, 'quote')); const st = oneOf({ draft: 1, sent: 1, rejected: 1 }, false)(o.status), S = await settings(db);
    return update(db, 'project', o.id, async (p) => {
      await reach(db, u, p); const q = p.quotes?.find((x) => x.id === o.quote); need(q, 'not_found'); if (q.status === 'accepted') fail('locked');
      q.status = st; if (st === 'sent') { q.sentAt = today(); if (STAGE[p.stage].i < STAGE.quoted.i) setStage(p, 'quoted', u, S); if (!p.nextAt || p.nextAt < today()) { p.nextAt = addDays(today(), 3); p.nextNote = 'متابعة عرض السعر ' + q.no; } }
      log(p, u, 'quote.' + st, null, { m: 1, ref: q.no }); return p;
    });
  },
  /** Turn an agreed quotation into a contract: value, instalments, promised date and the salesperson's rate are fixed here. */
  async 'contract.sign'(db, u, o) {
    need(can(u, 'quote')); const S = await settings(db), at = day(o.at) || today(), promise = day(o.promiseAt) || addDays(at, S.leadDays), no = await number(db, 'C'); if (at > today()) fail('bad_date', { field: 'at' }); if (promise < at) fail('bad_date', { field: 'promiseAt' });
    return update(db, 'project', o.id, async (p) => {
      await reach(db, u, p); if (isWon(p)) fail('already_signed'); const q = p.quotes?.find((x) => x.id === o.quote); need(q, 'not_found');
      const t = quoteTotals(q); if (!(t.total > 0)) fail('empty_quote');
      const seller = p.owner ? (await db.get('user', p.owner))?.v : null;
      for (const x of p.quotes) if (x !== q && x.status !== 'rejected') x.status = 'rejected';
      Object.assign(q, { status: 'accepted' }); Object.assign(p, { value: t.total, vat: q.vat || 0, contractAt: at, contractNo: no, promiseAt: promise, plan: makePlan(t.total, S.plan, at), commPct: seller?.pct || 0, nextAt: '', nextNote: '' });
      setStage(p, 'contract', u, S); log(p, u, 'contract', [['value', 0, t.total]], { m: 1, ref: no }); return p;
    });
  },
  /** An addendum: the contract grows or shrinks by an agreed amount, which becomes its own instalment. */
  async 'contract.amend'(db, u, o) {
    need(can(u, 'assign') && can(u, 'money')); const why = text(300, 3)(o.why), diff = money(o.diff, { min: -1e8 }), due = day(o.due) || today(); if (!diff) fail('bad_number');
    return update(db, 'project', o.id, async (p) => {
      await reach(db, u, p); if (!isWon(p)) fail('needs_contract'); const f = finance(p), to = r2(p.value + diff); if (to <= 0 || to < f.paid) fail('below_paid', { paid: f.paid });
      if (diff > 0) p.plan = [...p.plan, { id: rid(4), label: 'ملحق: ' + why.slice(0, 60), amount: diff, due }];
      else { let cut = -diff; for (const i of [...f.plan].reverse()) { const t = Math.min(cut, i.rest); cut = r2(cut - t); p.plan = p.plan.map((x) => (x.id === i.id ? { ...x, amount: r2(x.amount - t) } : x)); } p.plan = p.plan.filter((x) => x.amount > 0); }
      log(p, u, 'amend', [['value', p.value, to]], { m: 1, text: why }); p.value = to; return p;
    });
  },
  async 'plan.save'(db, u, o) {
    need(can(u, 'pay')); const plan = (o.plan || []).slice(0, 24).map((i) => ({ id: i.id || rid(4), label: text(80, 1)(i.label), amount: money(i.amount, { min: 0.01 }), due: day(i.due) }));
    return update(db, 'project', o.id, async (p) => { await reach(db, u, p); if (!isWon(p)) fail('needs_contract'); if (Math.abs(plan.reduce((a, i) => a + i.amount, 0) - p.value) > 0.01) fail('plan_total', { value: p.value }); p.plan = plan.sort((a, b) => (a.due || '9').localeCompare(b.due || '9')); log(p, u, 'plan', null, { m: 1 }); return p; });
  },
  async 'receipt.add'(db, u, o) {
    need(can(u, 'pay')); const amount = money(o.amount, { min: 0.01 }), at = day(o.at) || today(), method = oneOf(METHODS, false)(o.method), ref = text(80)(o.ref), note = text(300)(o.note); if (at > today()) fail('bad_date', { field: 'at' });
    const chk = (await db.get('project', o.id))?.v; await reach(db, u, chk); if (!isWon(chk)) fail('needs_contract'); if (amount - finance(chk).left > 0.01) fail('over_paid', { left: finance(chk).left });
    const no = await number(db, 'R');
    return update(db, 'project', o.id, (p) => { const f = finance(p); if (amount - f.left > 0.01) fail('over_paid', { left: f.left }); p.receipts = [...(p.receipts || []), { id: rid(), no, at, amount, method, ref, note, by: u.id }]; log(p, u, 'receipt', [['paid', '', amount]], { m: 1, ref: no }); return p; });
  },
  /** Receipts are never erased: a mistake is voided with a reason and stays on record. */
  async 'receipt.void'(db, u, o) { need(can(u, 'pay')); const why = text(300, 3)(o.why); return update(db, 'project', o.id, async (p) => { await reach(db, u, p); const r = p.receipts?.find((x) => x.id === o.receipt); need(r && !r.void, 'not_found'); r.void = { by: u.id, at: today(), why }; log(p, u, 'receipt.void', [['paid', r.amount, 0]], { m: 1, ref: r.no, text: why }); return p; }); },
  async 'cost.add'(db, u, o) { need(can(u, 'cost')); const c = { id: rid(), at: day(o.at) || today(), cat: oneOf(COSTS, false)(o.cat), desc: text(200)(o.desc), amount: money(o.amount, { min: 0.01 }), by: u.id }; return update(db, 'project', o.id, async (p) => { await reach(db, u, p); p.costs = [...(p.costs || []), c]; log(p, u, 'cost', [['cost', '', c.amount]], { m: 1, k: 1 }); return p; }); },
  async 'cost.del'(db, u, o) { need(can(u, 'cost')); return update(db, 'project', o.id, async (p) => { await reach(db, u, p); const c = p.costs?.find((x) => x.id === o.cost); need(c, 'not_found'); p.costs = p.costs.filter((x) => x !== c); log(p, u, 'cost.del', [['cost', c.amount, 0]], { m: 1, k: 1 }); return p; }); },
  /** Workshop checklist; ticking a step moves the project along by itself. */
  async 'step.set'(db, u, o) {
    need(can(u, 'work')); if (!STEPS.some((s) => s.id === o.step)) fail('bad_choice'); const S = await settings(db);
    return update(db, 'project', o.id, async (p) => {
      await reach(db, u, p); if (!isWon(p)) fail('needs_contract'); p.steps = { ...(p.steps || {}) }; if (o.on) p.steps[o.step] = p.steps[o.step] || today(); else delete p.steps[o.step];
      log(p, u, 'step', [[o.step, o.on ? 0 : 1, o.on ? 1 : 0]]); const s = p.steps;
      const to = s.handover ? 'delivered' : s.shipped || s.installed ? 'install' : s.materials || s.cutting || s.drawings ? 'production' : 'contract'; if (to !== p.stage && (o.on || p.stage === 'delivered')) setStage(p, to, u, S); return p;
    });
  },

  async 'event.save'(db, u, o) {
    const e = o.event || {}, boss = can(u, 'assign'); need(boss || can(u, 'work'));
    const c = { type: oneOf(EVENTS, false)(e.type), projectId: text(40)(e.projectId), userId: boss ? await person(db, e.userId) : u.id, start: stamp(e.start), mins: Math.round(num(15, 1440)(e.mins || 60)), note: text(500)(e.note), status: oneOf({ planned: 1, done: 1, cancelled: 1 }, false)(e.status || 'planned') };
    if (c.projectId) await reach(db, u, (await db.get('project', c.projectId))?.v);
    const id = e.id || 'e' + rid(9);
    const saved = await update(db, 'event', id, (x) => { if (e.id) need(x && !x.gone, 'not_found'); if (x && !boss) { need(x.userId === u.id); } return { ...(x || { id, createdAt: new Date().toISOString(), by: u.id }), ...c }; });
    if (c.projectId) { const S = await settings(db); await update(db, 'project', c.projectId, (p) => { if (c.type === 'visit' && c.status === 'planned' && ['new', 'contacted'].includes(p.stage)) setStage(p, 'visit', u, S); if (c.type === 'visit' && c.status === 'done' && ['new', 'contacted', 'visit'].includes(p.stage)) setStage(p, 'measured', u, S); log(p, u, 'event', null, { text: `${EVENTS[c.type].ar} ${c.start.replace('T', ' ')}`, st: c.status }); return p; }); }
    return saved;
  },
  async 'event.del'(db, u, o) { return update(db, 'event', o.id, (x) => { need(x, 'not_found'); need(can(u, 'assign') || x.userId === u.id); x.gone = true; return x; }); },
  async 'ticket.save'(db, u, o) {
    const t = o.ticket || {}, boss = can(u, 'assign'); need(boss || can(u, 'work')); if (!t.id) await reach(db, u, (await db.get('project', t.projectId))?.v);
    const id = t.id || 't' + rid(9), no = t.id ? null : await number(db, 'S'), title = text(160, 3)(t.title), desc = text(2000)(t.desc), status = oneOf(TICKET, false)(t.status || 'open'), prio = oneOf(PRIORITY)(t.prio) || 'normal', userId = boss ? await person(db, t.userId) : null, fix = text(1000)(t.fix);
    return update(db, 'ticket', id, (x) => { if (t.id) need(x && !x.gone, 'not_found'); if (x && !boss) need(x.userId === u.id || x.by === u.id); return { ...(x || { id, no, projectId: t.projectId, openedAt: today(), by: u.id, userId: '' }), title, desc, status, prio, fix, ...(boss ? { userId } : {}), closedAt: status === 'done' ? x?.closedAt || today() : '' }; });
  },
  async 'expense.save'(db, u, o) { need(can(u, 'expenses')); const e = o.expense || {}, id = e.id || 'x' + rid(9), c = { at: day(e.at) || today(), cat: oneOf(EXPENSES, false)(e.cat), desc: text(200)(e.desc), amount: money(e.amount, { min: 0.01 }) }; return update(db, 'expense', id, (x) => ({ ...(x || { id, by: u.id }), ...c })); },
  async 'expense.del'(db, u, o) { need(can(u, 'expenses')); return update(db, 'expense', o.id, (x) => { need(x, 'not_found'); x.gone = true; return x; }); },
  async 'payout.add'(db, u, o) { need(can(u, 'expenses')); const who = (await db.get('user', o.userId))?.v; need(who, 'bad_person'); const x = { id: 'y' + rid(9), userId: o.userId, at: day(o.at) || today(), amount: money(o.amount, { min: 0.01 }), note: text(200)(o.note), by: u.id }; return update(db, 'payout', x.id, () => x); },
  async 'payout.del'(db, u, o) { need(can(u, 'expenses')); return update(db, 'payout', o.id, (x) => { need(x, 'not_found'); x.gone = true; return x; }); },

  async 'user.save'(db, u, o, env) {
    need(can(u, 'people')); const x = o.user || {}, id = x.id || 'u' + rid(9), username = userName(x.username), role = oneOf(ROLES, false)(x.role), all = await db.all('user');
    if (all.some((y) => y.id !== id && y.username === username)) fail('username_taken');
    if (x.id === u.id && (role !== 'owner' || x.active === false)) fail('self_lock');
    const c = { name: text(60, 2)(x.name), username, role, title: text(60)(x.title), phone: phone(x.phone), pct: num(0, 50)(x.pct || 0), target: money(x.target || 0), active: x.active !== false };
    const pass = x.password ? await hashed(env, x.password) : null; if (!x.id && !pass) fail('weak_password');
    // a new password, another role or a stopped account signs the person out everywhere at once
    return publicUser(await update(db, 'user', id, (y) => { if (x.id) need(y, 'not_found'); const out = !y || pass || y.role !== role || !c.active; return { ...(y || { id, createdAt: today() }), ...c, ...(pass ? { pass, mustChange: true } : {}), sv: (y?.sv || 0) + (out ? 1 : 0) }; }), u);
  },
  async 'me.password'(db, u, o, env) { const y = (await db.get('user', u.id)).v; if (!(await env.verify(o.old, y.pass))) fail('wrong_password'); const pass = await hashed(env, o.password); await update(db, 'user', u.id, (x) => ({ ...x, pass, mustChange: false, sv: (x.sv || 0) + 1 })); return { relogin: true }; },
  async 'settings.save'(db, u, o) {
    need(can(u, 'settings')); const s = o.settings || {}, c = s.company || {}, plan = (s.plan || DEFAULT_SETTINGS.plan).slice(0, 8).map((i) => ({ label: text(80, 1)(i.label), pct: num(0.01, 100)(i.pct), after: Math.round(num(0, 720)(i.after || 0)) }));
    if (Math.abs(plan.reduce((a, i) => a + i.pct, 0) - 100) > 0.01) fail('plan_pct'); const vatOn = flag(s.vatOn), vatNo = text(20)(c.vatNo); if (vatOn && !/^3\d{13}3$/.test(vatNo)) fail('bad_vat');
    return update(db, 'sys', 'settings', (x) => ({ ...(x || {}), company: { name: text(80, 2)(c.name), nameEn: text(80)(c.nameEn), phone: text(30)(c.phone), email: text(80)(c.email), address: text(160)(c.address), cr: text(20)(c.cr), vatNo }, vatOn, vatRate: num(0, 50)(s.vatRate ?? 15), quoteDays: Math.round(num(1, 365)(s.quoteDays)), monthTarget: money(s.monthTarget || 0), commOn: oneOf({ collected: 1, contract: 1 }, false)(s.commOn), leadDays: Math.round(num(1, 720)(s.leadDays)), plan, terms: text(4000)(s.terms) }));
  },
};
const userName = (v) => { const s = digits(v ?? '').trim().toLowerCase(); if (!/^[a-z0-9._-]{3,30}$/.test(s)) fail('bad_username'); return s; };
async function hashed(env, pw) { if (typeof pw !== 'string' || pw.length < 8 || pw.length > 200 || /^(\d)\1+$/.test(pw) || /^(12345678|password|qwertyui)/i.test(pw)) fail('weak_password'); return env.hash(pw); }
async function settings(db) { return { ...DEFAULT_SETTINGS, ...((await db.get('sys', 'settings'))?.v || {}) }; }
/** The project exists and this person may work on it. */
async function reach(db, u, p) {
  if (!p || p.gone) fail('not_found');
  if (can(u, 'all') || mayView(u, p)) return;
  const [ev, tk] = await Promise.all([db.all('event'), db.all('ticket')]);
  if (![...ev, ...tk].some((x) => !x.gone && x.userId === u.id && x.projectId === p.id)) fail('not_found');
}
export async function applyOp(db, user, op, env = {}) {
  const f = Object.hasOwn(OPS, op?.op) ? OPS[op.op] : null; if (!f) fail('bad_op');
  const res = await f(db, user, op, env);
  return res && res.stage ? viewFor(user, res, { assigned: new Set([res.id]) }) : res;
}
export const firstOwner = async (db, d, env) => { if ((await db.all('user')).length) fail('already_set'); const x = { id: 'u' + rid(9), name: text(60, 2)(d.name), username: userName(d.username), role: 'owner', title: '', phone: '', pct: 0, target: 0, active: true, sv: 1, createdAt: today(), pass: await hashed(env, d.password) }; if (!(await db.put('sys', 'owner', { id: x.id }, { isNew: true }))) fail('already_set'); await db.put('user', x.id, x, { isNew: true }); return x; };

/** Bring website orders in as projects, and keep the status of the older orders board and this system in step. */
export async function syncOrders(db, orders) {
  const have = new Map((await db.all('project')).filter((p) => p.orderId).map((p) => [p.orderId, p])); let n = 0;
  for (const o of orders) {
    const p = have.get(o.id);
    if (!p) {
      const st = FROM_ORDER[o.status] || 'new', types = (o.designs?.length ? o.designs : [o.design || {}]).map((d) => ({ wardrobe: 'wardrobe', tv: 'tv' })[d.type] || 'kitchen'), touched = !!(o.design?.style || o.designs?.length);
      const x = { id: 'o' + o.id, orderId: o.id, no: o.id, os: o.status, stage: st, stageAt: { new: o.createdAt, ...(st !== 'new' ? { [st]: o.updatedAt || o.createdAt } : {}) }, createdAt: o.createdAt, name: o.name, phone: o.phone, city: o.city || '', district: o.district || '', area: o.area || 0, source: touched ? 'design3d' : 'site', products: [...new Set(types)], design: o.design, designs: o.designs, hasSnapshot: !!(o.hasSnapshot || o.snapshot), contactTime: o.contactTime || '', notes: [o.notes, o.staffNotes].filter(Boolean).join('\n— ملاحظات الفريق: '), priority: 'normal', owner: '', value: 0, quotes: [], plan: [], receipts: [], costs: [], steps: {}, ...(st === 'delivered' ? { legacy: true, deliveredAt: (o.updatedAt || o.createdAt).slice(0, 10) } : {}), ...(st === 'lost' ? { lostWhy: 'other' } : {}), hist: [{ at: o.createdAt, by: '', t: 'order' }] };
      if (await db.put('project', x.id, { ...x, u: new Date().toISOString() }, { isNew: true })) n++;
    } else if (o.status !== p.os) { // changed on the older board: follow it while the project is still a lead
      await update(db, 'project', p.id, (x) => { const to = FROM_ORDER[o.status]; if (STAGE[x.stage].i < STAGE.contract.i || x.stage === 'lost') { if (to === 'lost') x.lostWhy ||= 'other'; if (to && TO_ORDER[x.stage] !== o.status && to !== 'delivered') { x.stage = to; x.stageAt = { ...x.stageAt, [to]: new Date().toISOString() }; } } x.os = o.status; return x; }); n++;
    }
  }
  return n;
}
/** In-memory database: the demo and the tests. */
export function memoryDb(seed = {}) {
  const m = new Map(); let t = 0; for (const [c, rows] of Object.entries(seed)) for (const [id, v] of Object.entries(rows)) m.set(c + '/' + id, { v, tag: String(++t) });
  return { m, get: async (c, id) => { const x = m.get(c + '/' + id); return x ? { v: structuredClone(x.v), tag: x.tag } : null; }, all: async (c) => [...m].filter(([k]) => k.startsWith(c + '/')).map(([, x]) => structuredClone(x.v)),
    put: async (c, id, v, o = {}) => { const k = c + '/' + id, cur = m.get(k); if (o.isNew && cur) return false; if (o.tag && cur?.tag !== o.tag) return false; m.set(k, { v: structuredClone(v), tag: String(++t) }); return true; } };
}
