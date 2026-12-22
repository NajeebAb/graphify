// Writes one well-laid-out .xlsx sheet in the browser, with no library: right to left, frozen header, filter arrows, real dates.
const enc = new TextEncoder();
const xml = (s) => String(s ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const colName = (i) => { let s = ''; for (i++; i; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + ((i - 1) % 26)) + s; return s; };
/** 'YYYY-MM-DD' or 'YYYY-MM-DDTHH:mm' (wall-clock time) → Excel's day number. */
const serial = (d) => { const ms = Date.parse(d.slice(0, 10) + 'T' + (d.slice(11, 16) || '00:00') + ':00Z'); return Number.isFinite(ms) ? +(ms / 864e5 + 25569).toFixed(6) : null; };

// ---------------- zip (stored: the sheet is small, and every browser can write it) ----------------
const CRC = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (b) => { let c = ~0; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return ~c >>> 0; };
function zip(files) {
  const parts = [], dir = []; let at = 0;
  for (const [name, text] of files) {
    const n = enc.encode(name), data = enc.encode(text);
    const h = new DataView(new ArrayBuffer(30));
    for (const [o, v, size] of [[0, 0x04034b50, 4], [4, 20, 2], [6, 0x0800, 2], [12, 0x5a21, 2], [14, crc(data), 4], [18, data.length, 4], [22, data.length, 4], [26, n.length, 2]]) size === 4 ? h.setUint32(o, v, true) : h.setUint16(o, v, true);
    const c = new DataView(new ArrayBuffer(46)); c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true);
    new Uint8Array(c.buffer).set(new Uint8Array(h.buffer, 4, 26), 6); c.setUint32(42, at, true);
    parts.push(new Uint8Array(h.buffer), n, data); dir.push(new Uint8Array(c.buffer), n); at += 30 + n.length + data.length;
  }
  const size = dir.reduce((a, x) => a + x.length, 0), e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, size, true); e.setUint32(16, at, true);
  return new Blob([...parts, ...dir, new Uint8Array(e.buffer)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

// ---------------- sheet ----------------
const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', DOC = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', PKG = 'http://schemas.openxmlformats.org/package/2006';
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const argb = (hex) => 'FF' + hex.replace('#', '').toUpperCase();
/** Style numbers are handed out as cells ask for them, so the file only carries what it uses. */
function styleBook() {
  const fills = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>'];
  const fonts = ['<font><sz val="11"/><name val="Calibri"/></font>'], xfs = ['<xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>'], seen = new Map();
  const add = (list, x) => { let i = list.indexOf(x); if (i < 0) i = list.push(x) - 1; return i; };
  const FMT = { date: 164, datetime: 165, num: 0, money: 3 }; // 3: #,##0
  return {
    id({ fill, color, bold, size = 11, type, align = 'right', wrap, border = true }) {
      const key = [fill, color, bold, size, type, align, wrap, border].join();
      if (!seen.has(key)) {
        const f = fill ? add(fills, `<fill><patternFill patternType="solid"><fgColor rgb="${argb(fill)}"/></patternFill></fill>`) : 0;
        const t = add(fonts, `<font>${bold ? '<b/>' : ''}<sz val="${size}"/>${color ? `<color rgb="${argb(color)}"/>` : ''}<name val="Calibri"/></font>`);
        seen.set(key, xfs.push(`<xf numFmtId="${FMT[type] || 0}" fontId="${t}" fillId="${f}" borderId="${border ? 1 : 0}" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="${align}" vertical="center"${align === 'right' && border ? ' indent="1"' : ''}${wrap ? ' wrapText="1"' : ''} readingOrder="${type === 'ltr' ? 1 : 2}"/></xf>`) - 1);
      }
      return seen.get(key);
    },
    xml: () => `${HEAD}<styleSheet xmlns="${NS}"><numFmts count="2"><numFmt numFmtId="164" formatCode="yyyy/mm/dd"/><numFmt numFmtId="165" formatCode="yyyy/mm/dd\\ \\ hh:mm"/></numFmts><fonts count="${fonts.length}">${fonts.join('')}</fonts><fills count="${fills.length}">${fills.join('')}</fills><borders count="2"><border/><border>${['left', 'right', 'top', 'bottom'].map((s) => `<${s} style="thin"><color rgb="FFDDD7CD"/></${s}>`).join('')}</border></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="${xfs.length}">${xfs.join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
  };
}
/**
 * sheet: { name, title, note, cols: [{ label, w, type: 'text'|'ltr'|'date'|'datetime'|'num'|'money'|'wrap', align }], rows: [[value | { v, fill, color }]] }
 * → an .xlsx Blob.
 */
export function workbook({ name, title, note, cols, rows }) {
  const st = styleBook(), last = colName(cols.length - 1), H = 4, end = H + rows.length;
  const text = (ref, s, v) => `<c r="${ref}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${xml(v)}</t></is></c>`;
  const cell = (ref, raw, col, band) => {
    const { v, fill = band, color, bold = col.bold } = raw && typeof raw === 'object' ? raw : { v: raw };
    const s = st.id({ fill, color, bold, type: col.type, align: col.align || (['date', 'datetime', 'num', 'money', 'ltr'].includes(col.type) ? 'center' : 'right'), wrap: col.type === 'wrap' });
    if (v == null || v === '') return `<c r="${ref}" s="${s}"/>`;
    const n = col.type === 'date' || col.type === 'datetime' ? serial(String(v)) : (col.type === 'num' || col.type === 'money') && Number.isFinite(+v) ? +v : null;
    return n === null ? text(ref, s, v) : `<c r="${ref}" s="${s}"><v>${n}</v></c>`;
  };
  // Row height from the longest wrapped cell, so nothing is cut off when the file opens
  const lines = (row) => Math.max(1, ...row.map((c, i) => (cols[i].type !== 'wrap' ? 1 : String(c?.v ?? c ?? '').split('\n').reduce((a, l) => a + Math.max(1, Math.ceil(l.length / (cols[i].w * 1.2))), 0))));
  const head = st.id({ fill: '#17181A', color: '#FFFFFF', bold: true, align: 'center' });
  const R = [
    `<row r="1" ht="32" customHeight="1">${text('A1', st.id({ bold: true, size: 18, color: '#E31E25', border: false }), title)}</row>`,
    `<row r="2" ht="20" customHeight="1">${text('A2', st.id({ color: '#6C6761', border: false }), note)}</row>`,
    '<row r="3" ht="8" customHeight="1"/>',
    `<row r="${H}" ht="28" customHeight="1">${cols.map((c, i) => text(colName(i) + H, head, c.label)).join('')}</row>`,
    ...rows.map((row, k) => { const r = H + 1 + k; return `<row r="${r}" ht="${Math.min(400, Math.max(24, lines(row) * 15.5 + 8))}" customHeight="1">${row.map((v, i) => cell(colName(i) + r, v, cols[i], k % 2 ? '#F8F5F0' : undefined)).join('')}</row>`; }),
  ];
  const phone = cols.map((c, i) => (c.type === 'ltr' ? `${colName(i)}${H + 1}:${colName(i)}${Math.max(end, H + 1)}` : '')).filter(Boolean).join(' ');
  const sheet = `${HEAD}<worksheet xmlns="${NS}"><sheetPr><tabColor rgb="FFE31E25"/><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView workbookViewId="0" rightToLeft="1" showGridLines="0"><pane ySplit="${H}" topLeftCell="A${H + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${cols.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c.w}" customWidth="1"/>`).join('')}</cols><sheetData>${R.join('')}</sheetData><autoFilter ref="A${H}:${last}${Math.max(end, H)}"/><mergeCells count="2"><mergeCell ref="A1:${last}1"/><mergeCell ref="A2:${last}2"/></mergeCells><pageMargins left="0.3" right="0.3" top="0.4" bottom="0.5" header="0.2" footer="0.2"/><pageSetup paperSize="9" orientation="landscape" fitToHeight="0"/><headerFooter><oddFooter>&amp;C&amp;P / &amp;N</oddFooter></headerFooter>${phone ? `<ignoredErrors><ignoredError sqref="${phone}" numberStoredAsText="1"/></ignoredErrors>` : ''}</worksheet>`;
  const tab = xml(name), quoted = xml(`'${name.replace(/'/g, "''")}'`);
  return zip([
    ['[Content_Types].xml', `${HEAD}<Types xmlns="${PKG}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`],
    ['_rels/.rels', `${HEAD}<Relationships xmlns="${PKG}/relationships"><Relationship Id="rId1" Type="${DOC}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${HEAD}<workbook xmlns="${NS}" xmlns:r="${DOC}"><bookViews><workbookView/></bookViews><sheets><sheet name="${tab}" sheetId="1" r:id="rId1"/></sheets><definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">${quoted}!$A$${H}:$${last}$${Math.max(end, H)}</definedName><definedName name="_xlnm.Print_Titles" localSheetId="0">${quoted}!$${H}:$${H}</definedName></definedNames></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${HEAD}<Relationships xmlns="${PKG}/relationships"><Relationship Id="rId1" Type="${DOC}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${DOC}/styles" Target="styles.xml"/></Relationships>`],
    ['xl/worksheets/sheet1.xml', sheet], ['xl/styles.xml', st.xml()],
  ]);
}
