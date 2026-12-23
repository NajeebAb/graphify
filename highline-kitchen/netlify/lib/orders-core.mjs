// Pure order logic shared by the functions. No I/O here.

export const STATUSES = ['new', 'contacted', 'scheduled', 'measured', 'closed', 'cancelled'];
export const LAYOUTS = ['straight', 'l', 'u', 'island', 'grand'];
const ID_CHARS = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const MAX_SNAPSHOT = 400_000;

const toLatinDigits = (s) =>
  s.replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
   .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0));

/** Normalize a Saudi mobile number to 9665XXXXXXXX, or null if invalid. */
export function normalizePhone(input) {
  if (typeof input !== 'string') return null;
  let d = toLatinDigits(input).replace(/[\s\-()+.]/g, '');
  if (!/^\d+$/.test(d)) return null;
  if (d.startsWith('00966')) d = d.slice(5);
  else if (d.startsWith('966')) d = d.slice(3);
  else if (d.startsWith('0')) d = d.slice(1);
  return /^5\d{8}$/.test(d) ? '966' + d : null;
}

const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max + 1) : '');
const slug = (v) => (typeof v === 'string' && /^[a-z0-9-]{1,30}$/.test(v) ? v : '');

/** Wall length in cm, or 0 when missing / out of range. */
const cm = (v, lo, hi) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n >= lo && n <= hi ? n : 0; };

/** Keep only known design fields, each checked. */
function cleanDesign(input) {
  const d = input && typeof input === 'object' ? input : {};
  return {
    style: slug(d.style),
    layout: LAYOUTS.includes(d.layout) ? d.layout : '',
    cabinet: slug(d.cabinet),
    counter: slug(d.counter),
    floor: slug(d.floor),
    wall: slug(d.wall),
    glass: slug(d.glass),
    wa: cm(d.wa, 240, 540),
    wb: cm(d.wb, 190, 480),
    type: d.type === 'wardrobe' || d.type === 'tv' ? d.type : 'kitchen',
    wstyle: slug(d.wstyle), wlayout: slug(d.wlayout), wfront: slug(d.wfront), wframe: slug(d.wframe), island: slug(d.island),
    ww: cm(d.ww, 180, 520), wd: cm(d.wd, 180, 460),
    tvstyle: slug(d.tvstyle), tvwall: slug(d.tvwall), display: slug(d.display), niche: slug(d.niche), tvsize: slug(String(d.tvsize ?? '')),
    tw: cm(d.tw, 240, 520),
  };
}

export function validateOrder(body) {
  const b = body && typeof body === 'object' ? body : {};
  const errors = [];
  if (b.website) errors.push('spam'); // honeypot

  const name = str(b.name, 80);
  if (name.length < 2 || name.length > 80) errors.push('name');
  const phone = normalizePhone(b.phone);
  if (!phone) errors.push('phone');
  const city = str(b.city, 60);
  if (!city || city.length > 60) errors.push('city');
  const district = str(b.district, 60).slice(0, 60);
  const contactTime = str(b.contactTime, 40).slice(0, 40);
  const notes = str(b.notes, 1000);
  if (notes.length > 1000) errors.push('notes');

  let area = null;
  if (b.area !== undefined && b.area !== null && String(b.area).trim() !== '') {
    area = Number(toLatinDigits(String(b.area)));
    if (!Number.isFinite(area) || area < 1 || area > 200) errors.push('area');
  }

  const design = cleanDesign(b.design);
  // a project: up to three designs (kitchen, wardrobe, TV unit), at most one of each
  let designs;
  if (Array.isArray(b.designs)) {
    const seen = new Set();
    designs = b.designs.filter((x) => x && typeof x === 'object').map(cleanDesign)
      .filter((x) => !seen.has(x.type) && seen.add(x.type)).slice(0, 3);
    if (designs.length < 2) designs = undefined;
  }


  let snapshot = '';
  if (typeof b.snapshot === 'string' && b.snapshot.length <= MAX_SNAPSHOT &&
      /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(b.snapshot)) snapshot = b.snapshot;

  if (errors.length) return { ok: false, errors };
  return { ok: true, order: { name, phone, city, district, area, contactTime, notes, design, ...(designs ? { designs } : {}), snapshot } };
}

export function makeOrderId(date = new Date(), rand = Math.random) {
  const p = (n) => String(n).padStart(2, '0');
  const ymd = p(date.getUTCFullYear() % 100) + p(date.getUTCMonth() + 1) + p(date.getUTCDate());
  let tail = '';
  for (let i = 0; i < 4; i++) tail += ID_CHARS[Math.floor(rand() * ID_CHARS.length)];
  return `HK-${ymd}-${tail}`;
}

/** Apply a staff edit. Throws on invalid input. Every change of state is kept with its time, for the owner's monthly report. */
export function applyUpdate(order, patch = {}) {
  const next = { ...order }, at = new Date().toISOString();
  if (patch.status !== undefined) {
    if (!STATUSES.includes(patch.status)) throw new Error('bad status');
    if (patch.status !== order.status) next.history = [...(order.history || []), { status: patch.status, at }].slice(-40);
    next.status = patch.status;
  }
  if (patch.staffNotes !== undefined) {
    if (typeof patch.staffNotes !== 'string' || patch.staffNotes.length > 2000) throw new Error('bad notes');
    next.staffNotes = patch.staffNotes;
  }
  if (patch.measureDate !== undefined) {
    const m = patch.measureDate;
    if (m !== '' && (typeof m !== 'string' || !/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/.test(m) || isNaN(Date.parse(m))))
      throw new Error('bad date');
    next.measureDate = m;
  }
  // the owner was told about this order: not a staff edit, so its times stay as they are
  if (patch.told === true) { next.toldAt = order.toldAt || at; if (Object.keys(patch).length === 1) return next; }
  next.updatedAt = at;
  return next;
}
