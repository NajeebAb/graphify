// The company's arithmetic: quotations, instalments, commissions, margins and the period report. Pure functions.
import { STAGE, STAGES, STEPS, SOURCES, isWon, isOpenLead } from './model.js';

export const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const sum = (a, f) => r2(a.reduce((t, x) => t + (Number(f(x)) || 0), 0));
export const pct = (a, b) => (b > 0 ? (a / b) * 100 : null);
/** Today in Riyadh as YYYY-MM-DD. */
export const today = (now = Date.now()) => new Date(now + 3 * 3600e3).toISOString().slice(0, 10);
export const dayOf = (iso) => (iso ? (iso.length > 10 && iso.endsWith('Z') ? today(Date.parse(iso)) : iso.slice(0, 10)) : '');
export const addDays = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
export const daysBetween = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5);
export const inRange = (d, from, to) => !!d && (!from || d >= from) && (!to || d <= to);

export function quoteTotals(q) {
  const sub = sum(q.lines || [], (l) => r2(l.qty * l.price));
  const disc = Math.min(sub, r2(q.discPct ? (sub * q.disc) / 100 : q.disc || 0)), net = r2(sub - disc), vat = r2((net * (q.vat || 0)) / 100);
  return { sub, disc, net, vat, total: r2(net + vat) };
}

/** Everything about one project's money on a given day. Receipts settle instalments oldest first. */
export function finance(p, on = today()) {
  const value = r2(p.value), k = 1 + (p.vat || 0) / 100, net = r2(value / k);
  const paid = sum((p.receipts || []).filter((x) => !x.void), (x) => x.amount), left = r2(value - paid);
  let pool = paid;
  const plan = (p.plan || []).map((i) => {
    const got = r2(Math.min(pool, i.amount)); pool = r2(pool - got);
    const rest = r2(i.amount - got), late = rest > 0 && i.due && i.due < on;
    return { ...i, got, rest, status: rest <= 0 ? 'paid' : late ? 'late' : got > 0 ? 'part' : 'due', days: late ? daysBetween(i.due, on) : 0 };
  });
  const late = plan.filter((i) => i.status === 'late'), next = plan.find((i) => i.rest > 0 && i.status !== 'late');
  const cost = sum(p.costs || [], (c) => c.amount), profit = r2(net - cost);
  return { value, net, vat: r2(value - net), paid, paidNet: r2(paid / k), left, paidPct: value > 0 ? Math.min(100, (paid / value) * 100) : null, plan,
    late: sum(late, (i) => i.rest), lateDays: Math.max(0, ...late.map((i) => i.days)), nextDue: next?.due || '', nextAmount: next?.rest || 0, cost, profit, margin: net > 0 ? (profit / net) * 100 : null };
}

/** Instalments from the company's template; the last one absorbs rounding so the plan always equals the contract. */
export function makePlan(value, template, start) {
  let used = 0;
  return template.map((t, i) => {
    const amount = i === template.length - 1 ? r2(value - used) : r2((value * t.pct) / 100); used = r2(used + amount);
    return { id: 'i' + (i + 1), label: t.label, pct: t.pct, amount, due: addDays(start, t.after || 0) };
  });
}

/** Commission of the project's salesperson. The rate is fixed on the contract day, so later raises never rewrite history. */
export function commission(p, on = 'collected') {
  if (!isWon(p) || !p.commPct) return 0;
  const f = finance(p); return r2(((on === 'contract' ? f.net : f.paidNet) * p.commPct) / 100);
}

export const progress = (p) => { const t = STEPS.reduce((a, s) => a + s.w, 0); return p.stage === 'delivered' ? 100 : Math.round((STEPS.reduce((a, s) => a + (p.steps?.[s.id] ? s.w : 0), 0) / t) * 100); };
export const isLate = (p, on = today()) => isWon(p) && p.stage !== 'delivered' && !!p.promiseAt && p.promiseAt < on;
/** An open lead whose follow-up date passed, or a new one nobody touched for a day. */
export const needsFollowUp = (p, on = today(), now = Date.now()) => isOpenLead(p) && ((!!p.nextAt && p.nextAt < on) || (p.stage === 'new' && !p.nextAt && now - Date.parse(p.createdAt) > 864e5));

export const monthKey = (d) => d.slice(0, 7);
export function months(to, n) {
  const [y, m] = to.split('-').map(Number);
  return Array.from({ length: n }, (_, i) => { const d = new Date(Date.UTC(y, m - 1 - (n - 1 - i), 1)); return d.toISOString().slice(0, 7); });
}
const monthsIn = (from, to) => { const [a, b] = [from, to].map((d) => { const [y, m] = d.split('-').map(Number); return y * 12 + m; }); return b - a + 1; };

/** The management report for a period. `state` = { projects, users, expenses, payouts, settings }. */
export function report(state, from, to, on = today()) {
  const P = state.projects, S = state.settings, fin = new Map(P.map((p) => [p.id, finance(p, on)]));
  const leads = P.filter((p) => inRange(dayOf(p.createdAt), from, to));
  const signed = P.filter((p) => isWon(p) && inRange(p.contractAt, from, to));
  const lost = P.filter((p) => p.stage === 'lost' && inRange(dayOf(p.stageAt?.lost), from, to));
  const receipts = P.flatMap((p) => (p.receipts || []).filter((x) => !x.void && inRange(x.at, from, to)).map((x) => ({ ...x, p })));
  const sales = sum(signed, (p) => fin.get(p.id).net), collected = sum(receipts, (x) => x.amount);
  const costs = sum(P.flatMap((p) => (p.costs || []).filter((c) => inRange(c.at, from, to))), (c) => c.amount), overhead = sum((state.expenses || []).filter((e) => inRange(e.at, from, to)), (e) => e.amount);
  const cycle = signed.map((p) => daysBetween(dayOf(p.createdAt), p.contractAt)).filter((d) => d >= 0).sort((a, b) => a - b);
  const target = (S.monthTarget || 0) * monthsIn(from, to);
  const funnel = STAGES.filter((s) => s.id !== 'lost').map((s) => ({ id: s.id, ar: s.short, n: leads.filter((p) => reached(p, s.id)).length }));
  const bySource = Object.entries(SOURCES).map(([id, ar]) => { const l = leads.filter((p) => p.source === id), w = l.filter(isWon); return { id, ar, leads: l.length, won: w.length, rate: pct(w.length, l.length), value: sum(w, (p) => fin.get(p.id).net) }; }).filter((x) => x.leads).sort((a, b) => b.leads - a.leads);
  const people = state.users.filter((u) => ['sales', 'manager', 'owner'].includes(u.role)).map((u) => {
    const l = leads.filter((p) => p.owner === u.id), w = signed.filter((p) => p.owner === u.id), value = sum(w, (p) => fin.get(p.id).net);
    const earnedAll = sum(P.filter((p) => p.owner === u.id), (p) => commission(p, S.commOn)), paidOut = sum((state.payouts || []).filter((x) => x.userId === u.id), (x) => x.amount);
    const earned = S.commOn === 'contract' ? sum(w, (p) => (fin.get(p.id).net * (p.commPct || 0)) / 100) : sum(receipts.filter((x) => x.p.owner === u.id && isWon(x.p)), (x) => (x.amount / (1 + (x.p.vat || 0) / 100)) * (x.p.commPct || 0) / 100);
    const tgt = (u.target || 0) * monthsIn(from, to);
    return { id: u.id, name: u.name, active: u.active !== false, leads: l.length, contracts: w.length, rate: pct(l.filter(isWon).length, l.length), value, target: tgt, reach: pct(value, tgt), collected: sum(receipts.filter((x) => x.p.owner === u.id), (x) => x.amount), earned, balance: r2(earnedAll - paidOut) };
  }).filter((x) => x.active || x.value || x.leads).sort((a, b) => b.value - a.value);
  const won = P.filter(isWon), aging = [['0', 'لم يحن موعدها', 0], ['30', 'متأخرة حتى 30 يوماً', 0], ['60', 'من 31 إلى 60 يوماً', 0], ['90', 'أكثر من 60 يوماً', 0]];
  for (const p of won) for (const i of fin.get(p.id).plan) if (i.rest > 0) aging[i.status !== 'late' ? 0 : i.days <= 30 ? 1 : i.days <= 60 ? 2 : 3][2] += i.rest;
  const open = P.filter(isOpenLead), pipe = open.map((p) => [p, latestQuote(p)?.total || p.budget || 0]);
  const wonIn = leads.filter(isWon).length;
  return {
    from, to, leads: leads.length, contracts: signed.length, sales, target, reach: pct(sales, target), avg: signed.length ? r2(sales / signed.length) : 0,
    conv: pct(wonIn, leads.length), winRate: pct(signed.length, signed.length + lost.length), lost: lost.length, cycle: cycle.length ? cycle[Math.floor(cycle.length / 2)] : null,
    collected, contractsTotal: sum(won, (p) => p.value), paidTotal: sum(won, (p) => fin.get(p.id).paid), outstanding: sum(won, (p) => Math.max(0, fin.get(p.id).left)), late: sum(won, (p) => fin.get(p.id).late), lateCount: won.filter((p) => fin.get(p.id).late > 0).length,
    costs, overhead, margin: (() => { const c = signed.filter((p) => (p.costs || []).length), n = sum(c, (p) => fin.get(p.id).net); return n ? (sum(c, (p) => fin.get(p.id).profit) / n) * 100 : null; })(),
    net: r2(receipts.reduce((t, x) => t + x.amount / (1 + (x.p.vat || 0) / 100), 0) - costs - overhead),
    pipeline: sum(pipe, ([, v]) => v), forecast: sum(pipe, ([p, v]) => v * STAGE[p.stage].p), funnel, bySource, people, aging: aging.map(([id, ar, v]) => ({ id, ar, v: r2(v) })),
    lostBy: Object.entries(lost.reduce((m, p) => ({ ...m, [p.lostWhy || 'other']: (m[p.lostWhy || 'other'] || 0) + 1 }), {})).sort((a, b) => b[1] - a[1]),
  };
}
/** Did a lead get at least as far as this stage? A lost lead counts up to the last stage it passed through. */
export function reached(p, id) {
  if (p.stage !== 'lost') return STAGE[p.stage].i >= STAGE[id].i;
  return Math.max(0, ...Object.keys(p.stageAt || {}).filter((s) => s !== 'lost').map((s) => STAGE[s]?.i ?? 0)) >= STAGE[id].i;
}
export const latestQuote = (p) => { const q = (p.quotes || []).filter((x) => x.status !== 'rejected').at(-1); return q ? { ...q, ...quoteTotals(q) } : null; };
/** Month by month: contracts signed and cash collected. */
export function trend(state, to, n = 12) {
  return months(to, n).map((m) => ({ m, sales: sum(state.projects.filter((p) => isWon(p) && p.contractAt?.startsWith(m)), (p) => finance(p).net), collected: sum(state.projects.flatMap((p) => p.receipts || []).filter((x) => !x.void && x.at.startsWith(m)), (x) => x.amount) }));
}

// ---- amounts in Arabic words, as written on receipts and contracts ----
const ONES = ['', 'واحد', 'اثنان', 'ثلاثة', 'أربعة', 'خمسة', 'ستة', 'سبعة', 'ثمانية', 'تسعة', 'عشرة', 'أحد عشر', 'اثنا عشر', 'ثلاثة عشر', 'أربعة عشر', 'خمسة عشر', 'ستة عشر', 'سبعة عشر', 'ثمانية عشر', 'تسعة عشر'];
const TENS = ['', '', 'عشرون', 'ثلاثون', 'أربعون', 'خمسون', 'ستون', 'سبعون', 'ثمانون', 'تسعون'];
const HUND = ['', 'مائة', 'مائتان', 'ثلاثمائة', 'أربعمائة', 'خمسمائة', 'ستمائة', 'سبعمائة', 'ثمانمائة', 'تسعمائة'];
const under1000 = (n) => { const h = Math.floor(n / 100), r = n % 100, out = []; if (h) out.push(HUND[h]); if (r) out.push(r < 20 ? ONES[r] : (r % 10 ? ONES[r % 10] + ' و' : '') + TENS[Math.floor(r / 10)]); return out.join(' و'); };
// "last" = nothing follows before the word riyal, which changes the endings: ألفا ريال, أحد عشر ألف ريال, ثلاثمائة ألف ريال
const scale = (n, last, one, two, twoOf, few, many) => (n === 1 ? one : n === 2 ? (last ? twoOf : two) : `${under1000(n)} ${n % 100 >= 3 && n % 100 <= 10 ? few : last || n % 100 < 3 ? one : many}`);
const riyal = (n) => { const r = n % 100; return r >= 3 && r <= 10 ? 'ريالات سعودية' : r >= 11 ? 'ريالاً سعودياً' : 'ريال سعودي'; };
/** "ألف وخمسمائة ريال سعودي فقط لا غير" */
export function words(amount) {
  const v = r2(amount), whole = Math.floor(v), h = Math.round((v - whole) * 100), out = [];
  const m = Math.floor(whole / 1e6), t = Math.floor((whole % 1e6) / 1000), u = whole % 1000;
  if (m) out.push(scale(m, !t && !u, 'مليون', 'مليونان', 'مليونا', 'ملايين', 'مليوناً'));
  if (t) out.push(scale(t, !u, 'ألف', 'ألفان', 'ألفا', 'آلاف', 'ألفاً'));
  if (u) out.push(under1000(u));
  const main = whole === 0 ? 'صفر ريال سعودي' : whole === 1 ? 'ريال سعودي واحد' : whole === 2 ? 'ريالان سعوديان' : `${out.join(' و')} ${riyal(whole)}`;
  return `${main}${h ? ` و${under1000(h)} هللة` : ''} فقط لا غير`;
}
