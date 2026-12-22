// A spreadsheet for the browser: keyboard and mouse ranges, copy and paste with Excel, fill, undo, filters, sorting, saved views and live totals.
// It draws only the rows in view, so thousands of records stay quick.
import { $, $$, esc, ic, num, dm, avatar, chip, bar, options, menu, store, dialog } from './ui.js';
import { digits, amount } from './core.js';
const norm = (s) => digits(s ?? '').toLowerCase().replace(/[\u064b-\u0652\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').trim();
export { norm };
const RH = 40, HH = 42;
/** Read a pasted or typed value for a column; undefined when it cannot be understood. */
export function parseValue(col, text) {
  const s = String(text ?? '').trim(); if (s === '') return col.type === 'multi' ? [] : '';
  if (col.type === 'money' || col.type === 'num') return amount(s);
  if (col.type === 'date') { const t = digits(s); let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(t); if (m) return iso(m[1], m[2], m[3]); m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(t); return m ? iso(m[3], m[2], m[1]) : undefined; }
  const find = (x) => { const k = norm(x), e = Object.entries(col.opts()); return (e.find(([id]) => id === x) || e.find(([, v]) => norm(v.ar || v) === k) || e.find(([, v]) => norm(v.short || '') === k))?.[0]; };
  if (col.type === 'select' || col.type === 'person') return find(s);
  if (col.type === 'multi') { const a = s.split(/[،,+]/).map((x) => x.trim()).filter(Boolean).map(find); return a.includes(undefined) ? undefined : a; }
  return s;
}
const iso = (y, m, d) => { const s = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`, t = new Date(s + 'T00:00:00Z'); return !Number.isNaN(+t) && t.toISOString().slice(0, 10) === s ? s : undefined; };

export function createGrid(host, cfg) {
  const { id, columns, open, edit = () => false, save, views = [], empty = '', rowClass } = cfg, all = Object.fromEntries(columns.map((c) => [c.id, c]));
  const kept = store('grid:' + id) || {}; let hidden = new Set(kept.hidden || columns.filter((c) => c.off).map((c) => c.id)), widths = kept.w || {}, filters = {}, sort = cfg.sort || null, query = '', view = '', rows = [], cols = [], sel = { r: 0, c: 0, r2: 0, c2: 0 }, picked = new Set(), editing = null, undo = [], redo = [], drag = null, pend = new Map(), bad = new Map();
  host.classList.add('gx-wrap');
  host.innerHTML = `<div class="gx" tabindex="0" role="grid" aria-label="${esc(cfg.label || '')}"><div class="gx-h" role="row"></div><div class="gx-b"></div></div><div class="gx-f"><div class="gx-ft"></div><div class="gx-s"></div></div>`;
  const G = $('.gx', host), H = $('.gx-h', host), B = $('.gx-b', host), FT = $('.gx-ft', host), ST = $('.gx-s', host);
  const val = (r, c) => { const k = r.id + '|' + c.id; return pend.has(k) ? pend.get(k) : c.get ? c.get(r) : r[c.id]; };
  const label = (c, v) => (v == null || v === '' ? '' : c.type === 'select' || c.type === 'person' ? (c.opts()[v]?.ar || c.opts()[v] || '') : c.type === 'multi' ? (v || []).map((x) => c.opts()[x]?.ar || c.opts()[x] || x).join('، ') : String(v));
  const show = (r, c) => {
    const v = val(r, c); if (c.draw) return c.draw(v, r); if (v == null || v === '' || (Array.isArray(v) && !v.length)) return '';
    if (c.type === 'money') return v ? `<bdi class="n">${num(v)}</bdi>` : '<span class="mute">0</span>'; if (c.type === 'num') return `<bdi class="n">${num(v)}</bdi>`; if (c.type === 'pct') return `${bar(v)}<bdi class="n">${Math.round(v)}%</bdi>`; if (c.type === 'date') return `<span class="n">${dm(v)}</span>`;
    if (c.type === 'person') { const u = c.person(v); return u ? `${avatar(u)}<span>${esc(u.name)}</span>` : ''; } if (c.type === 'select' && c.color) return chip(label(c, v), c.color(v)); return esc(label(c, v));
  };
  const width = (c) => widths[c.id] || c.w || 130, SP = 68;
  const persist = () => store('grid:' + id, { hidden: [...hidden], w: widths });
  const editable = (r, c) => !c.ro && !!save && edit(r, c);

  // ---------- which rows, in which order ----------
  const keep = (r) => {
    for (const [cid, f] of Object.entries(filters)) {
      const c = all[cid]; if (!c) continue; const v = val(r, c);
      if (f.set) { const a = c.type === 'multi' ? (v?.length ? v : ['']) : [v ?? '']; if (!a.some((x) => f.set.includes(String(x)))) return false; }
      if (f.min != null && f.min !== '' && !(v !== '' && v != null && (c.type === 'date' ? v >= f.min : Number(v) >= Number(f.min)))) return false; if (f.max != null && f.max !== '' && !(v !== '' && v != null && (c.type === 'date' ? v <= f.max : Number(v || 0) <= Number(f.max)))) return false;
    }
    const V = views.find((x) => x.id === view); if (V?.test && !V.test(r)) return false;
    if (query) { const hay = norm((cfg.hay ? cfg.hay(r) : '') + ' ' + cols.map((c) => label(c, val(r, c))).join(' ')); if (!query.split(/\s+/).every((q) => hay.includes(q))) return false; }
    return true;
  };
  const cmp = (c) => (a, b) => { const x = c.type === 'person' || c.type === 'multi' ? label(c, val(a, c)) : c.rank ? c.rank(val(a, c)) : val(a, c), y = c.type === 'person' || c.type === 'multi' ? label(c, val(b, c)) : c.rank ? c.rank(val(b, c)) : val(b, c), ex = x == null || x === '', ey = y == null || y === ''; if (ex || ey) return ex - ey; return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'ar', { numeric: true })) * (sort.desc ? -1 : 1); };
  function compute() { cols = columns.filter((c) => !hidden.has(c.id)); rows = cfg.rows().filter(keep); if (sort && all[sort.id]) rows = [...rows].sort(cmp(all[sort.id])); }

  // ---------- drawing ----------
  const offs = () => { let x = SP; return cols.map((c) => { const o = x; x += width(c); return o; }); };
  const total = () => cols.reduce((a, c) => a + width(c), SP);
  const css = (c, i, o) => `inline-size:${width(c)}px;${c.fix ? `inset-inline-start:${o[i]}px;` : ''}`;
  function head() {
    const o = offs(); H.style.inlineSize = B.style.inlineSize = total() + 'px';
    H.innerHTML = `<div class="gc gn" role="columnheader"><button type="button" data-all title="تحديد الكل" aria-label="تحديد كل الصفوف"></button></div>` + cols.map((c, i) => `<div class="gc gh${c.fix ? ' fix' : ''}${filters[c.id] ? ' on' : ''}" role="columnheader" data-c="${i}" style="${css(c, i, o)}" aria-sort="${sort?.id === c.id ? (sort.desc ? 'descending' : 'ascending') : 'none'}"><button type="button" class="gh-t" title="${esc(c.hint || c.label)}">${esc(c.label)}${sort?.id === c.id ? ic(sort.desc ? 'down' : 'up') : ''}</button><button type="button" class="gh-m" aria-label="خيارات عمود ${esc(c.label)}">${ic(filters[c.id] ? 'filter' : 'chev')}</button><i class="gh-r"></i></div>`).join('');
  }
  const inSel = (r, c) => r >= Math.min(sel.r, sel.r2) && r <= Math.max(sel.r, sel.r2) && c >= Math.min(sel.c, sel.c2) && c <= Math.max(sel.c, sel.c2);
  function body() {
    const o = offs(), from = Math.max(0, Math.floor(G.scrollTop / RH) - 6), to = Math.min(rows.length, from + Math.ceil((G.clientHeight || 600) / RH) + 14), er = Math.max(sel.r, sel.r2), ec = Math.max(sel.c, sel.c2); B.style.blockSize = rows.length * RH + 'px';
    let h = ''; for (let i = from; i < to; i++) {
      const r = rows[i]; h += `<div class="gr${picked.has(r.id) ? ' picked' : ''}${rowClass ? ' ' + rowClass(r) : ''}" role="row" aria-rowindex="${i + 2}" data-r="${i}" style="top:${i * RH}px"><div class="gc gn"><span>${i + 1}</span><input type="checkbox" aria-label="تحديد الصف"${picked.has(r.id) ? ' checked' : ''}>${open ? `<button type="button" class="go" title="فتح الملف" aria-label="فتح الملف">${ic('open')}</button>` : ''}</div>`;
      for (let k = 0; k < cols.length; k++) { const c = cols[k], key = r.id + '|' + c.id, s = inSel(i, k); h += `<div role="gridcell" data-c="${k}" class="gc t-${c.type || 'text'}${c.fix ? ' fix' : ''}${s ? ' in' : ''}${i === sel.r && k === sel.c ? ' cur' : ''}${pend.has(key) ? ' pend' : ''}${bad.has(key) ? ' err' : ''}${editable(r, c) ? '' : ' ro'}" style="${css(c, k, o)}"${bad.has(key) ? ` title="${esc(bad.get(key))}"` : ''}><span>${show(r, c)}</span>${save && s && i === er && k === ec ? '<i class="fillh" title="اسحب للتعبئة"></i>' : ''}</div>`; }
      h += '</div>';
    }
    B.innerHTML = h || `<div class="gx-e">${empty}</div>`; foot();
  }
  function foot() {
    const o = offs(); FT.innerHTML = `<div class="ftr" style="inline-size:${total()}px"><div class="gc gn"></div>${cols.map((c, i) => `<div class="gc${c.fix ? ' fix' : ''} t-${c.type || 'text'}" style="${css(c, i, o)}">${i === 0 ? `<b>${rows.length} ${cfg.unit || 'سجل'}</b>` : c.total ? `<b class="n">${num(rows.reduce((a, r) => a + (Number(val(r, c)) || 0), 0))}</b>` : ''}</div>`).join('')}</div>`; FT.scrollLeft = G.scrollLeft;
    const nums = []; let n = 0; for (let i = Math.min(sel.r, sel.r2); i <= Math.max(sel.r, sel.r2) && i < rows.length; i++) for (let k = Math.min(sel.c, sel.c2); k <= Math.max(sel.c, sel.c2); k++) { const c = cols[k], v = c && val(rows[i], c); if (v == null || v === '' || (Array.isArray(v) && !v.length)) continue; n++; if (typeof v === 'number') nums.push(v); }
    const s = nums.reduce((a, b) => a + b, 0); ST.innerHTML = n > 1 ? `<span>العدد <b class="n">${n}</b></span>${nums.length > 1 ? `<span>المجموع <b class="n">${num(Math.round(s * 100) / 100)}</b></span><span>المتوسط <b class="n">${num(Math.round((s / nums.length) * 100) / 100)}</b></span><span>الأعلى <b class="n">${num(Math.max(...nums))}</b></span>` : ''}` : `<span class="keys">${save ? 'اكتب مباشرة للتعديل · <kbd>Ctrl C</kbd> / <kbd>Ctrl V</kbd> مع Excel · <kbd>Ctrl Z</kbd> تراجع' : '<kbd>Ctrl C</kbd> نسخ إلى Excel'}</span>`;
  }
  function draw(full = true) { if (editing) return; if (full) { compute(); head(); } sel.r = Math.min(sel.r, Math.max(0, rows.length - 1)); sel.r2 = Math.min(sel.r2, Math.max(0, rows.length - 1)); sel.c = Math.min(sel.c, cols.length - 1); sel.c2 = Math.min(sel.c2, cols.length - 1); body(); cfg.onState?.(state()); }
  const state = () => ({ rows: rows.length, picked: [...picked].filter((x) => cfg.rows().some((r) => r.id === x)), filters: Object.keys(filters).length, query, view, undo: undo.length, redo: redo.length });

  // ---------- moving around ----------
  function reveal(r, c) {
    const o = offs(), fixed = cols.reduce((a, x) => a + (x.fix ? width(x) : 0), SP), y = r * RH, vh = G.clientHeight - HH; if (y < G.scrollTop) G.scrollTop = y; else if (y + RH > G.scrollTop + vh) G.scrollTop = y + RH - vh;
    if (!cols[c] || cols[c].fix) return; const x = Math.abs(G.scrollLeft), s = o[c], e = s + width(cols[c]); if (s - fixed < x) G.scrollLeft = -(s - fixed); else if (e > x + G.clientWidth) G.scrollLeft = -(e - G.clientWidth);
  }
  function move(dr, dc, extend) {
    const cl = (v, m) => Math.max(0, Math.min(m, v)); if (extend) { sel.r2 = cl(sel.r2 + dr, rows.length - 1); sel.c2 = cl(sel.c2 + dc, cols.length - 1); reveal(sel.r2, sel.c2); } else { const r = cl(sel.r + dr, rows.length - 1), c = cl(sel.c + dc, cols.length - 1); sel = { r, c, r2: r, c2: c }; reveal(r, c); } body();
  }
  const range = () => { const out = []; for (let i = Math.min(sel.r, sel.r2); i <= Math.max(sel.r, sel.r2); i++) { const row = []; for (let k = Math.min(sel.c, sel.c2); k <= Math.max(sel.c, sel.c2); k++) row.push([rows[i], cols[k]]); out.push(row); } return out.filter((r) => r[0]?.[0]); };

  // ---------- changing ----------
  /** changes: [{ row, col, v }] */
  async function apply(changes, how = 'do') {
    let ch = changes.filter(({ row, col, v }) => row && editable(row, col) && JSON.stringify(val(row, col) ?? '') !== JSON.stringify(v ?? '')); if (!ch.length) return;
    if (cfg.before) { ch = await cfg.before(ch); if (!ch) return; }
    const by = new Map(); for (const x of ch) { const k = x.row.id + '|' + x.col.id, was = x.col.get ? x.col.get(x.row) : x.row[x.col.id]; x.was = was ?? ''; if (!by.has(x.row.id)) by.set(x.row.id, { id: x.row.id, patch: { ...(x.also || {}) }, was: {}, ch: [] }); const g = by.get(x.row.id); g.patch[x.col.id] = x.v; g.was[x.col.id] = x.was; g.ch.push(x); pend.set(k, x.v); bad.delete(k); }
    body(); const res = await save([...by.values()].map(({ id, patch, was }) => ({ id, patch, was }))).catch((e) => ({ fail: e })), done = [];
    for (const g of by.values()) { const r = res.fail ? { error: res.fail } : res.find((x) => x.id === g.id), e = r?.error; for (const x of g.ch) { const k = g.id + '|' + x.col.id; pend.delete(k); if (e) { bad.set(k, cfg.error(r)); setTimeout(() => { bad.delete(k); if (!editing) body(); }, 6000); } else done.push(x); } }
    const errs = res.fail ? [{ error: res.fail }] : res.filter((x) => x.error); if (errs.length) cfg.onError?.(errs, by.size); if (done.length) { const back = done.map(({ row, col, v, was }) => ({ id: row.id, col, v, was })); if (how === 'do') { undo.push(back); redo = []; if (undo.length > 100) undo.shift(); } else if (how === 'undo') redo.push(back); else undo.push(back); }
    draw();
  }
  const back = (from, how, side) => { const b = from.pop(); if (!b) return; const by = new Map(cfg.rows().map((r) => [r.id, r])); apply(b.map((x) => ({ row: by.get(x.id), col: x.col, v: side === 'was' ? x.was : x.v })), how); };
  const doUndo = () => back(undo, 'undo', 'was'), doRedo = () => { const b = redo.pop(); if (!b) return; const by = new Map(cfg.rows().map((r) => [r.id, r])); apply(b.map((x) => ({ row: by.get(x.id), col: x.col, v: x.was })), 'redo'); };

  function startEdit(text) {
    const r = rows[sel.r], c = cols[sel.c]; if (!r || !c) return; if (!editable(r, c)) { if (open && text == null) open(r); return; }
    const cellEl = $(`.gr[data-r="${sel.r}"] .gc[data-c="${sel.c}"]`, B); if (!cellEl) return; const v = val(r, c); editing = { r, c };
    const stop = (save_, dr = 0, dc = 0) => { if (!editing) return; const get = editing.get; editing = null; let nv; if (save_) nv = get(); box.remove(); G.focus({ preventScroll: true }); if (save_ && nv !== undefined) apply([{ row: r, col: c, v: nv }]); else if (save_) { cfg.onBad?.(c); } if (dr || dc) move(dr, dc); else body(); };
    const box = document.createElement('div'); box.className = 'ged t-' + (c.type || 'text');
    if (['select', 'person', 'multi'].includes(c.type)) {
      const multi = c.type === 'multi', cur = new Set(multi ? v || [] : [v ?? '']), list = Object.entries(c.opts(r)).map(([k, x]) => [k, x.ar || x]); if (!multi && !c.must) list.unshift(['', '— بدون —']);
      box.classList.add('pop'); box.innerHTML = `<input type="text" placeholder="بحث…" autocomplete="off"><div class="ged-l" role="listbox"></div>${multi ? '<button type="button" class="btn red sm">تم</button>' : ''}`; const q = $('input', box), L = $('.ged-l', box); let hi = Math.max(0, list.findIndex(([k]) => cur.has(k)));
      const shown = () => list.filter(([, t]) => !q.value || norm(t).includes(norm(q.value))), paint = () => { const s = shown(); hi = Math.min(hi, s.length - 1); L.innerHTML = s.map(([k, t], i) => `<button type="button" role="option" data-k="${esc(k)}" class="${i === hi ? 'hi' : ''}" aria-selected="${cur.has(k)}">${c.type === 'person' && k ? avatar(c.person(k)) : c.color && k ? `<i class="dot" style="--c:${c.color(k)}"></i>` : ''}<span>${esc(t)}</span>${cur.has(k) ? ic('check') : ''}</button>`).join('') || '<p>لا نتائج</p>'; $('.hi', L)?.scrollIntoView({ block: 'nearest' }); };
      const choose = (k) => { if (multi) { cur.has(k) ? cur.delete(k) : cur.add(k); paint(); } else { editing.get = () => k; stop(true); } }; editing.get = () => (multi ? list.map(([k]) => k).filter((k) => cur.has(k)) : v);
      q.oninput = () => { hi = 0; paint(); }; L.onpointerdown = (e) => { const b = e.target.closest('[data-k]'); if (b) { e.preventDefault(); choose(b.dataset.k); } }; $('.btn', box)?.addEventListener('pointerdown', (e) => { e.preventDefault(); stop(true); });
      box.addEventListener('keydown', (e) => { e.stopPropagation(); const s = shown(); if (e.key === 'ArrowDown') { hi = Math.min(s.length - 1, hi + 1); paint(); e.preventDefault(); } else if (e.key === 'ArrowUp') { hi = Math.max(0, hi - 1); paint(); e.preventDefault(); } else if (e.key === 'Enter') { e.preventDefault(); if (multi && !q.value) stop(true); else if (s[hi]) choose(s[hi][0]); } else if (e.key === 'Escape') stop(false); else if (e.key === 'Tab') { e.preventDefault(); if (multi) stop(true, 0, e.shiftKey ? -1 : 1); else stop(false, 0, e.shiftKey ? -1 : 1); } });
      if (text) q.value = text; paint(); document.body.append(box); const a = cellEl.getBoundingClientRect(); box.style.minInlineSize = Math.max(200, a.width) + 'px'; const h = box.offsetHeight, w = box.offsetWidth; box.style.left = Math.max(8, Math.min(innerWidth - w - 8, a.right - w)) + 'px'; box.style.top = (a.bottom + h > innerHeight - 8 ? Math.max(8, a.top - h) : a.bottom) + 'px'; q.focus({ preventScroll: true });
      box.addEventListener('focusout', () => setTimeout(() => { if (editing && !box.contains(document.activeElement)) stop(multi); }));
    } else {
      const long = c.long, i = document.createElement(long ? 'textarea' : 'input'); if (!long) i.type = c.type === 'date' ? 'date' : 'text'; if (c.type === 'money' || c.type === 'num') i.inputMode = 'decimal'; if (c.dir) i.dir = c.dir; i.value = text != null && c.type !== 'date' ? text : c.edit ? c.edit(v) : (v ?? ''); box.append(i); if (long) box.classList.add('long'); cellEl.append(box);
      editing.get = () => parseValue(c, i.value); i.addEventListener('blur', () => stop(true)); i.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter' && !(long && e.shiftKey)) { e.preventDefault(); stop(true, 1); } else if (e.key === 'Escape') stop(false); else if (e.key === 'Tab') { e.preventDefault(); stop(true, 0, e.shiftKey ? -1 : 1); } });
      i.focus({ preventScroll: true }); if (text == null) i.select?.(); else i.setSelectionRange?.(i.value.length, i.value.length);
    }
  }
  const raw = (r, c) => { const v = val(r, c); return c.type === 'phone' ? (c.edit ? c.edit(v) : v) || '' : typeof v === 'number' ? String(v) : c.type === 'date' ? v || '' : label(c, v); };
  const tsv = () => range().map((row) => row.map(([r, c]) => { const t = raw(r, c).replace(/\t/g, ' '); return /["\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; }).join('\t')).join('\n');
  function untsv(t) { const out = [[]]; let q = false, v = ''; t = t.replace(/\r\n?/g, '\n').replace(/\n$/, ''); for (let i = 0; i < t.length; i++) { const ch = t[i]; if (q) { if (ch === '"') { if (t[i + 1] === '"') { v += '"'; i++; } else q = false; } else v += ch; } else if (ch === '"' && v === '') q = true; else if (ch === '\t') { out.at(-1).push(v); v = ''; } else if (ch === '\n') { out.at(-1).push(v); v = ''; out.push([]); } else v += ch; } out.at(-1).push(v); return out; }
  function paste(text) {
    const data = untsv(text), r0 = Math.min(sel.r, sel.r2), c0 = Math.min(sel.c, sel.c2), ch = []; let no = 0; const put = (r, c, t) => { const row = rows[r], col = cols[c]; if (!row || !col) return; if (!editable(row, col)) { no++; return; } const v = parseValue(col, t); if (v === undefined) { no++; bad.set(row.id + '|' + col.id, 'قيمة غير مفهومة: ' + t); return; } ch.push({ row, col, v }); };
    if (data.length === 1 && data[0].length === 1) for (const row of range()) for (const [r, c] of row) put(rows.indexOf(r), cols.indexOf(c), data[0][0]); else { data.forEach((line, i) => line.forEach((t, k) => put(r0 + i, c0 + k, t))); sel = { r: r0, c: c0, r2: Math.min(rows.length - 1, r0 + data.length - 1), c2: Math.min(cols.length - 1, c0 + Math.max(...data.map((x) => x.length)) - 1) }; }
    if (no) cfg.onSkip?.(no); apply(ch); if (!ch.length) body();
  }
  /** Copy the first rows of the selection down over the rest of it (Ctrl D, or the corner handle). */
  function fill(src, dst) { const ch = []; for (let k = Math.min(sel.c, sel.c2); k <= Math.max(sel.c, sel.c2); k++) for (let i = dst[0]; i <= dst[1]; i++) { if (i >= src[0] && i <= src[1]) continue; const n = src[1] - src[0] + 1, s = rows[src[0] + ((((i - src[0]) % n) + n) % n)]; ch.push({ row: rows[i], col: cols[k], v: val(s, cols[k]) }); } apply(ch); }

  G.addEventListener('keydown', (e) => {
    if (editing || e.target !== G) return; const k = e.key, mod = e.ctrlKey || e.metaKey, page = Math.max(1, Math.floor((G.clientHeight - HH) / RH) - 1);
    if (mod && !e.altKey) { const L = e.code; if (L === 'KeyZ') { e.preventDefault(); return e.shiftKey ? doRedo() : doUndo(); } if (L === 'KeyY') { e.preventDefault(); return doRedo(); } if (L === 'KeyA') { e.preventDefault(); sel = { r: 0, c: 0, r2: rows.length - 1, c2: cols.length - 1 }; return body(); } if (L === 'KeyD') { e.preventDefault(); const a = Math.min(sel.r, sel.r2), b = Math.max(sel.r, sel.r2); return b > a ? fill([a, a], [a, b]) : a > 0 ? fill([a - 1, a - 1], [a, a]) : null; } if (k === 'Home') { e.preventDefault(); return move(-1e6, -1e6, e.shiftKey); } if (k === 'End') { e.preventDefault(); return move(1e6, 1e6, e.shiftKey); } if (k.startsWith('Arrow')) { e.preventDefault(); return move(k === 'ArrowUp' ? -1e6 : k === 'ArrowDown' ? 1e6 : 0, k === 'ArrowLeft' ? 1e6 : k === 'ArrowRight' ? -1e6 : 0, e.shiftKey); } return; }
    const go = { ArrowDown: [1, 0], ArrowUp: [-1, 0], ArrowLeft: [0, 1], ArrowRight: [0, -1], PageDown: [page, 0], PageUp: [-page, 0], Home: [0, -1e6], End: [0, 1e6] }[k];
    if (go) { e.preventDefault(); return move(go[0], go[1], e.shiftKey); } if (k === 'Tab') { if ((e.shiftKey && !sel.c && !sel.r) || (!e.shiftKey && sel.c === cols.length - 1 && sel.r === rows.length - 1)) return; e.preventDefault(); const c = sel.c + (e.shiftKey ? -1 : 1); return c < 0 ? move(-1, 1e6) : c >= cols.length ? move(1, -1e6) : move(0, e.shiftKey ? -1 : 1); }
    if (k === 'Enter') { e.preventDefault(); return e.altKey || e.shiftKey ? open?.(rows[sel.r]) : startEdit(); } if (k === 'F2') { e.preventDefault(); return startEdit(); } if (k === 'Delete' || k === 'Backspace') { e.preventDefault(); return apply(range().flat().filter(([, c]) => !c.must).map(([row, col]) => ({ row, col, v: col.type === 'multi' ? [] : '' }))); } if (k === 'Escape') { picked.clear(); sel.r2 = sel.r; sel.c2 = sel.c; return draw(false); }
    if (k === ' ' && e.shiftKey) { e.preventDefault(); const r = rows[sel.r]; if (r) { picked.has(r.id) ? picked.delete(r.id) : picked.add(r.id); draw(false); } return; }
    if (k.length === 1 && !e.altKey) { e.preventDefault(); startEdit(k); }
  });
  G.addEventListener('copy', (e) => { if (editing || !rows.length) return; e.preventDefault(); e.clipboardData.setData('text/plain', tsv()); cfg.onCopy?.((Math.abs(sel.r2 - sel.r) + 1) * (Math.abs(sel.c2 - sel.c) + 1)); });
  G.addEventListener('cut', (e) => { if (editing || !save) return; e.preventDefault(); e.clipboardData.setData('text/plain', tsv()); apply(range().flat().filter(([, c]) => !c.must).map(([row, col]) => ({ row, col, v: col.type === 'multi' ? [] : '' }))); });
  G.addEventListener('paste', (e) => { if (editing || !save) return; e.preventDefault(); const t = e.clipboardData.getData('text/plain'); if (t) paste(t); });
  const at = (e) => { const el = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('.gc[data-c]'), r = el?.closest('.gr'); return r && host.contains(r) ? { r: +r.dataset.r, c: +el.dataset.c } : null; };
  let kind = 'mouse', press = {}, twice = false; // the row is redrawn on every press, so the browser never reports a double click: it is counted here
  B.addEventListener('pointerdown', (e) => {
    kind = e.pointerType; if (e.button || editing) return; const n = e.target.closest('.gn'), R = e.target.closest('.gr'); if (!R) return; const i = +R.dataset.r;
    if (e.target.closest('.go')) return; if (n) { e.preventDefault(); const id_ = rows[i].id; if (e.shiftKey && drag?.last != null) { for (let k = Math.min(drag.last, i); k <= Math.max(drag.last, i); k++) picked.add(rows[k].id); } else picked.has(id_) ? picked.delete(id_) : picked.add(id_); drag = { last: i }; G.focus({ preventScroll: true }); return draw(false); }
    const c = e.target.closest('.gc'); if (!c || e.target.closest('a')) return; G.focus({ preventScroll: true });
    if (e.target.closest('.fillh')) { drag = { fill: [Math.min(sel.r, sel.r2), Math.max(sel.r, sel.r2)], to: null }; G.setPointerCapture(e.pointerId); return; }
    if (kind !== 'mouse') return; const p = { r: i, c: +c.dataset.c }; twice = !e.shiftKey && press.k === `${i}|${p.c}` && e.timeStamp - press.t < 420; press = { k: `${i}|${p.c}`, t: e.timeStamp }; if (e.shiftKey) { sel.r2 = p.r; sel.c2 = p.c; } else sel = { ...p, r2: p.r, c2: p.c }; drag = { range: 1 }; G.setPointerCapture(e.pointerId); body();
  });
  G.addEventListener('pointermove', (e) => { if (!drag || (!drag.range && !drag.fill)) return; const b = G.getBoundingClientRect(); if (e.clientY > b.bottom - 24) G.scrollTop += 14; else if (e.clientY < b.top + HH + 10) G.scrollTop -= 14; const p = at(e); if (!p) return; if (drag.fill) { sel.r = Math.min(drag.fill[0], p.r); sel.r2 = Math.max(drag.fill[1], p.r); drag.to = [sel.r, sel.r2]; } else { if (sel.r2 === p.r && sel.c2 === p.c) return; sel.r2 = p.r; sel.c2 = p.c; } body(); });
  const up = () => { if (drag?.fill && drag.to) fill(drag.fill, drag.to); if (drag?.range || drag?.fill) drag = null; if (twice) { twice = false; if (!editing) startEdit(); } }; G.addEventListener('pointerup', up); G.addEventListener('pointercancel', up);
  B.addEventListener('click', (e) => { const g = e.target.closest('.go'); if (g) return open(rows[+g.closest('.gr').dataset.r]); if (kind === 'mouse' || editing || e.target.closest('a')) return; const p = at(e); if (!p) return; const same = p.r === sel.r && p.c === sel.c; sel = { ...p, r2: p.r, c2: p.c }; body(); if (same) startEdit(); }); // touch: tap to choose, tap again to edit
  let last = 0; G.addEventListener('scroll', () => { FT.scrollLeft = G.scrollLeft; const n = Math.floor(G.scrollTop / RH); if (n !== last && !editing) { last = n; body(); } }, { passive: true });

  // ---------- headers: sort, resize, filter ----------
  H.addEventListener('pointerdown', (e) => { const g = e.target.closest('.gh-r'); if (!g) return; e.preventDefault(); const c = cols[+g.parentNode.dataset.c], x = e.clientX, w = width(c), mv = (m) => { widths[c.id] = Math.max(70, Math.min(620, w + (x - m.clientX))); head(); body(); }, end = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', end); persist(); }; addEventListener('pointermove', mv); addEventListener('pointerup', end); });
  H.addEventListener('click', (e) => {
    if (e.target.closest('[data-all]')) { const every = rows.every((r) => picked.has(r.id)); every ? picked.clear() : rows.forEach((r) => picked.add(r.id)); return draw(false); }
    const h = e.target.closest('.gh'); if (!h) return; const c = cols[+h.dataset.c];
    if (e.target.closest('.gh-t')) { sort = sort?.id !== c.id ? { id: c.id } : sort.desc ? null : { id: c.id, desc: true }; return draw(); }
    if (e.target.closest('.gh-m')) menu(e.target.closest('.gh-m'), [{ t: c.type === 'date' ? 'الأقدم أولاً' : ['money', 'num', 'pct'].includes(c.type) ? 'الأصغر أولاً' : 'ترتيب أ ← ي', i: 'up', on: () => { sort = { id: c.id }; draw(); } }, { t: c.type === 'date' ? 'الأحدث أولاً' : ['money', 'num', 'pct'].includes(c.type) ? 'الأكبر أولاً' : 'ترتيب ي ← أ', i: 'down', on: () => { sort = { id: c.id, desc: true }; draw(); } }, { sep: 1 }, { t: filters[c.id] ? 'تعديل التصفية' : 'تصفية…', i: 'filter', on: () => filterBox(c) }, filters[c.id] && { t: 'إلغاء التصفية', i: 'x', on: () => { delete filters[c.id]; draw(); } }, !c.fix && { sep: 1 }, !c.fix && { t: 'إخفاء العمود', i: 'eyeoff', on: () => { hidden.add(c.id); persist(); draw(); } }]);
  });
  async function filterBox(c) {
    const f = filters[c.id] || {}, rng = ['money', 'num', 'pct', 'date'].includes(c.type);
    if (rng) { await dialog({ title: `تصفية: ${c.label}`, ok: 'تطبيق', list: [{ k: 'min', label: c.type === 'date' ? 'من تاريخ' : 'من', type: c.type === 'date' ? 'date' : 'num', v: f.min, half: 1 }, { k: 'max', label: c.type === 'date' ? 'إلى تاريخ' : 'إلى', type: c.type === 'date' ? 'date' : 'num', v: f.max, half: 1 }], onSubmit: (v) => { const p = (x) => (x === '' ? '' : c.type === 'date' ? x : Number(digits(x))); filters[c.id] = { min: p(v.min), max: p(v.max) }; if (v.min === '' && v.max === '') delete filters[c.id]; draw(); } }); return; }
    const seen = new Map(); for (const r of cfg.rows()) { const v = val(r, c), a = c.type === 'multi' ? (v?.length ? v : ['']) : [v ?? '']; for (const x of a) seen.set(String(x), (seen.get(String(x)) || 0) + 1); }
    const list = [...seen].map(([k, n]) => [k, k === '' ? '(فارغ)' : c.opts ? label(c, c.type === 'multi' ? [k] : k) || k : k, n]).sort((a, b) => b[2] - a[2]).slice(0, 300);
    await dialog({ title: `تصفية: ${c.label}`, ok: 'تطبيق', html: `<input type="search" class="flt-q" placeholder="بحث في القيم…" autocomplete="off"><div class="flt">${list.map(([k, t, n]) => `<label class="tick"><input type="checkbox" name="v" value="${esc(k)}"${!f.set || f.set.includes(k) ? ' checked' : ''}><i></i><span>${esc(t)}</span><b class="n">${n}</b></label>`).join('')}</div><div class="flt-a"><button type="button" class="link" data-x="1">تحديد الكل</button><button type="button" class="link" data-x="0">إلغاء التحديد</button></div>`,
      onOpen: (form) => { $('.flt-q', form).oninput = (e) => $$('.flt label', form).forEach((l) => (l.hidden = !norm(l.textContent).includes(norm(e.target.value)))); form.addEventListener('click', (e) => { const b = e.target.closest('[data-x]'); if (b) $$('.flt label:not([hidden]) input', form).forEach((i) => (i.checked = b.dataset.x === '1')); }); },
      onSubmit: (_, form) => { const s = $$('.flt input:checked', form).map((i) => i.value); if (s.length === list.length) delete filters[c.id]; else filters[c.id] = { set: s }; draw(); } });
  }
  const ro = new ResizeObserver(() => { if (!editing) body(); }); ro.observe(G); draw();
  return {
    draw, state, undo: doUndo, redo: doRedo, focus: () => G.focus({ preventScroll: true }), clearPicked: () => { picked.clear(); draw(false); },
    search: (q) => { query = norm(q); G.scrollTop = 0; draw(); }, setView: (v) => { view = v; G.scrollTop = 0; draw(); }, clear: () => { filters = {}; query = ''; draw(); }, get filters() { return filters; },
    /** Filters, order and visible columns, for a saved view */
    get layout() { return { filters: structuredClone(filters), sort, hidden: [...hidden], view }; }, set layout(l) { filters = structuredClone(l.filters || {}); sort = l.sort || null; hidden = new Set(l.hidden || []); view = l.view || ''; persist(); draw(); },
    async chooseColumns() { await dialog({ title: 'الأعمدة الظاهرة', ok: 'تطبيق', html: `<div class="flt cols2">${columns.map((c) => `<label class="tick"><input type="checkbox" name="v" value="${c.id}"${hidden.has(c.id) ? '' : ' checked'}${c.fix ? ' disabled' : ''}><i></i><span>${esc(c.label)}</span></label>`).join('')}</div>`, onSubmit: (_, form) => { hidden = new Set($$('.flt input:not(:checked)', form).map((i) => i.value)); persist(); draw(); } }); },
    /** What is on screen (or the ticked rows), as a sheet for Excel */
    sheet: (only) => { const R = only?.length ? rows.filter((r) => only.includes(r.id)) : rows; return { cols: cols.map((c) => ({ label: c.label, type: ['money', 'num', 'date', 'pct'].includes(c.type) ? c.type : 'text', total: !!c.total })), rows: R.map((r) => cols.map((c) => { const v = val(r, c); return ['money', 'num', 'pct'].includes(c.type) ? (v === '' ? null : v) : raw(r, c); })) }; },
    destroy: () => ro.disconnect(),
  };
}
