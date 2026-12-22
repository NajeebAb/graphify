// The orders as one tidy Excel sheet: one row per order, newest first, the status in its own colour.
import { describeOrderDesigns, sortByType, TYPE_NAME } from './designs.js';
import { workbook } from './xlsx.js';

/** Order states: dashboard colour, and a light background with dark text for the sheet. */
export const STATUS = {
  new: { ar: 'جديد', c: '#e67e22', fill: '#FCE8D5', ink: '#9A4B06' },
  contacted: { ar: 'تم التواصل', c: '#2980b9', fill: '#DCECF8', ink: '#1B5A85' },
  scheduled: { ar: 'موعد قياس', c: '#8e44ad', fill: '#EEE0F5', ink: '#6A2C86' },
  measured: { ar: 'تم القياس', c: '#16a085', fill: '#D7F1EB', ink: '#0C6453' },
  closed: { ar: 'مكتمل', c: '#2f8f5b', fill: '#DAF0E2', ink: '#1C6A3F' },
  cancelled: { ar: 'ملغي', c: '#95a5a6', fill: '#E8EBEB', ink: '#5B6869' },
};
export const localPhone = (p) => (p ? '0' + p.slice(3) : '');

const riyadh = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Riyadh', year: 'numeric', month: '2-digit', day: '2-digit' });
export const day = (iso) => (iso ? riyadh.format(new Date(iso)) : '');
export const wanted = (o) => { const ds = o.designs?.length ? o.designs : o.design?.style || o.design?.type ? [o.design] : []; return ds.length ? sortByType(ds).map((d) => TYPE_NAME[d.type || 'kitchen']).join(' + ') : ''; };

const COLS = [
  { label: 'رقم الطلب', w: 17, type: 'ltr' }, { label: 'التاريخ', w: 13, type: 'date' }, { label: 'الحالة', w: 13, align: 'center', bold: true },
  { label: 'الاسم', w: 24, bold: true }, { label: 'الجوال', w: 14, type: 'ltr' }, { label: 'المدينة', w: 13 }, { label: 'الحي', w: 16 },
  { label: 'المطلوب', w: 28 }, { label: 'المساحة م²', w: 12, type: 'num' }, { label: 'وقت التواصل', w: 14 }, { label: 'موعد القياس', w: 19, type: 'datetime' },
  { label: 'ملاحظات العميل', w: 34, type: 'wrap' }, { label: 'ملاحظات الموظف', w: 34, type: 'wrap' }, { label: 'تفاصيل التصميم', w: 62, type: 'wrap' },
];
export function ordersWorkbook(orders, now = new Date()) {
  const list = [...orders].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  return workbook({
    name: 'الطلبات', title: 'طلبات هاي لاين للمطابخ', note: `عدد الطلبات: ${list.length}   •   تاريخ الملف: ${day(now.toISOString()).replaceAll('-', '/')}`, cols: COLS,
    rows: list.map((o) => {
      const s = STATUS[o.status] || STATUS.new;
      return [o.id, day(o.createdAt), { v: s.ar, fill: s.fill, color: s.ink }, o.name, localPhone(o.phone), o.city, o.district, wanted(o), o.area, o.contactTime, o.measureDate, o.notes, o.staffNotes, describeOrderDesigns(o).replace(/^—$/, '')];
    }),
  });
}
