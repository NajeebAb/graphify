// Real .xlsx files, written and read in the browser with no library: styles, dates, money formats, frozen header, filters and live totals.
const enc = new TextEncoder(), dec = new TextDecoder();
const xml = (s) => String(s ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const colName = (i) => { let s = ''; for (i++; i; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + ((i - 1) % 26)) + s; return s; };
const serial = (d) => Math.round(Date.parse(d.slice(0, 10) + 'T00:00:00Z') / 864e5) + 25569;
const fromSerial = (n) => new Date((Math.floor(n) - 25569) * 864e5).toISOString().slice(0, 10);

// ---------------- zip ----------------
const CRC = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (b) => { let c = ~0; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return ~c >>> 0; };
const pipe = async (b, t) => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(t)).arrayBuffer());
async function zip(files) {
  const parts = [], dir = []; let at = 0;
  for (const [name, text] of files) {
    const n = enc.encode(name), raw = typeof text === 'string' ? enc.encode(text) : text, z = await pipe(raw, new CompressionStream('deflate-raw'));
    const h = new DataView(new ArrayBuffer(30)); [[0, 0x04034b50, 4], [4, 20, 2], [6, 0x0800, 2], [8, 8, 2], [10, 0, 2], [12, 0x5a21, 2], [14, crc(raw), 4], [18, z.length, 4], [22, raw.length, 4], [26, n.length, 2], [28, 0, 2]].forEach(([o, v, s]) => (s === 4 ? h.setUint32(o, v, true) : h.setUint16(o, v, true)));
    const c = new DataView(new ArrayBuffer(46)); c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); new Uint8Array(c.buffer).set(new Uint8Array(h.buffer, 4, 26), 6); c.setUint32(42, at, true);
    parts.push(new Uint8Array(h.buffer), n, z); dir.push(new Uint8Array(c.buffer), n); at += 30 + n.length + z.length;
  }
  const size = dir.reduce((a, x) => a + x.length, 0), e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, size, true); e.setUint32(16, at, true);
  return new Blob([...parts, ...dir, new Uint8Array(e.buffer)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
async function unzip(buf) {
  const b = new Uint8Array(buf), v = new DataView(b.buffer, b.byteOffset, b.byteLength); let e = b.length - 22; while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) throw new Error('not_xlsx');
  const out = {}; let p = v.getUint32(e + 16, true);
  for (let i = v.getUint16(e + 10, true); i > 0; i--) {
    const m = v.getUint16(p + 10, true), z = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), off = v.getUint32(p + 42, true), name = dec.decode(b.subarray(p + 46, p + 46 + nl));
    const s = off + 30 + v.getUint16(off + 26, true) + v.getUint16(off + 28, true), d = b.subarray(s, s + z);
    out[name] = async () => dec.decode(m === 8 ? await pipe(d, new DecompressionStream('deflate-raw')) : d); p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  return out;
}

// ---------------- write ----------------
// styles: 0 empty, 1 header, 2 money, 3 date, 4 percent, 5 number, 6 title, 7 note, 8 total label, 9 total money, 10 total percent, 11 wrapped text, 12 text, 13 total count
const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const STYLES = `${HEAD}<styleSheet xmlns="${NS}"><numFmts count="3"><numFmt numFmtId="164" formatCode="#,##0.00;[Red]\\-#,##0.00"/><numFmt numFmtId="165" formatCode="yyyy\\-mm\\-dd"/><numFmt numFmtId="166" formatCode="0.0%"/></numFmts>
<fonts count="5"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font><font><b/><sz val="16"/><color rgb="FF0F1011"/><name val="Calibri"/></font><font><sz val="10"/><color rgb="FF6C6761"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>
<fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF17181A"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF3F0EA"/></patternFill></fill></fills>
<borders count="3"><border/><border><left/><right/><top/><bottom style="hair"><color rgb="FFD8D3CB"/></bottom></border><border><left/><right/><top style="thin"><color rgb="FF17181A"/></top><bottom/></border></borders>
<cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="14">${[[0, 0, 0, 0], [0, 1, 2, 0, 'horizontal="center"'], [164, 0, 0, 1], [165, 0, 0, 1, 'horizontal="center"'], [166, 0, 0, 1], [0, 0, 0, 1], [0, 2, 0, 0, 'horizontal="right"'], [0, 3, 0, 0, 'horizontal="right"'], [0, 4, 3, 2, 'horizontal="right"'], [164, 4, 3, 2], [166, 4, 3, 2], [0, 0, 0, 1, 'horizontal="right" wrapText="1"'], [0, 0, 0, 1, 'horizontal="right"'], [3, 4, 3, 2]].map(([n, f, fi, b, al]) => `<xf numFmtId="${n}" fontId="${f}" fillId="${fi}" borderId="${b}" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"${al ? ' ' + al : ''} readingOrder="2"/></xf>`).join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
const STYLE = { money: 2, date: 3, pct: 4, num: 5, wrap: 11 };
const cell = (ref, v, type) => {
  if (v?.type) return cell(ref, v.v, v.type); // one cell that differs from its column
  if (v === '' || v == null || (typeof v === 'number' && !Number.isFinite(v))) return `<c r="${ref}" s="${STYLE[type] || 12}"/>`;
  if (type === 'date') return `<c r="${ref}" s="3"><v>${serial(v)}</v></c>`;
  if (type === 'pct') return `<c r="${ref}" s="4"><v>${v / 100}</v></c>`;
  if (type === 'money' || type === 'num') return `<c r="${ref}" s="${STYLE[type]}"><v>${Number(v)}</v></c>`;
  return `<c r="${ref}" s="${STYLE[type] || 12}" t="inlineStr"><is><t xml:space="preserve">${xml(v)}</t></is></c>`;
};
/** sheet: { name, title, note, cols: [{ label, type, w, total }], rows: [[…]], pairs } → sheet XML. Totals are SUBTOTAL formulas, so they follow the filter. */
function sheetXml(s) {
  const R = [], n = s.cols.length, last = colName(n - 1); let r = 0;
  if (s.title) R.push(`<row r="${++r}" ht="26" customHeight="1"><c r="A${r}" s="6" t="inlineStr"><is><t>${xml(s.title)}</t></is></c></row>`);
  if (s.note) R.push(`<row r="${++r}"><c r="A${r}" s="7" t="inlineStr"><is><t>${xml(s.note)}</t></is></c></row>`);
  if (r) R.push(`<row r="${++r}"/>`);
  const h = ++r; R.push(`<row r="${h}" ht="22" customHeight="1">${s.cols.map((c, i) => `<c r="${colName(i)}${h}" s="1" t="inlineStr"><is><t>${xml(c.label)}</t></is></c>`).join('')}</row>`);
  for (const row of s.rows) { r++; R.push(`<row r="${r}">${row.map((v, i) => cell(colName(i) + r, v, s.cols[i].type)).join('')}</row>`); }
  const end = r;
  if (s.cols.some((c) => c.total) && s.rows.length) {
    r++; R.push(`<row r="${r}" ht="22" customHeight="1">${s.cols.map((c, i) => { const ref = colName(i); if (!c.total) return i ? `<c r="${ref}${r}" s="8"/>` : `<c r="A${r}" s="8" t="inlineStr"><is><t>الإجمالي</t></is></c>`; const sum = s.rows.reduce((a, x) => a + (Number(x[i]) || 0), 0); return `<c r="${ref}${r}" s="${c.type === 'num' ? 13 : 9}"><f>SUBTOTAL(109,${ref}${h + 1}:${ref}${end})</f><v>${Math.round(sum * 100) / 100}</v></c>`; }).join('')}</row>`);
  }
  const width = (c, i) => c.w || Math.min(46, Math.max(10, c.label.length + 4, ...s.rows.slice(0, 300).map((x) => String(x[i]?.v ?? x[i] ?? '').length + 2)));
  return `${HEAD}<worksheet xmlns="${NS}"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView workbookViewId="0" rightToLeft="1" showGridLines="0"><pane ySplit="${h}" topLeftCell="A${h + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${s.cols.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${width(c, i)}" customWidth="1"/>`).join('')}</cols><sheetData>${R.join('')}</sheetData>${s.rows.length ? `<autoFilter ref="A${h}:${last}${end}"/>` : ''}<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape" fitToHeight="0"/></worksheet>`;
}
export async function workbook(sheets, author = 'HighLine Kitchen') {
  const seen = new Set(), S = sheets.map((s) => { let n = s.name.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31); while (seen.has(n)) n = n.slice(0, 28) + ' ' + (seen.size + 1); seen.add(n); return { ...s, name: n }; });
  return zip([
    ['[Content_Types].xml', `${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>${S.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`],
    ['_rels/.rels', `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`],
    ['docProps/core.xml', `${HEAD}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:creator>${xml(author)}</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${new Date().toISOString().slice(0, 19)}Z</dcterms:created></cp:coreProperties>`],
    ['xl/workbook.xml', `${HEAD}<workbook xmlns="${NS}" xmlns:r="${REL}"><bookViews><workbookView/></bookViews><sheets>${S.map((s, i) => `<sheet name="${xml(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets><definedNames>${S.map((s, i) => { const h = (s.title ? 1 : 0) + (s.note ? 1 : 0); return `<definedName name="_xlnm.Print_Titles" localSheetId="${i}">${xml(`'${s.name.replace(/'/g, "''")}'!$${h ? h + 2 : 1}:$${h ? h + 2 : 1}`)}</definedName>`; }).join('')}</definedNames><calcPr calcId="0" fullCalcOnLoad="1"/></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${S.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${REL}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${S.length + 1}" Type="${REL}/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', STYLES], ...S.map((s, i) => [`xl/worksheets/sheet${i + 1}.xml`, sheetXml(s)]),
  ]);
}
export function download(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 30e3); }

// ---------------- read ----------------
const unxml = (s) => s.replace(/<[^>]+>/g, '').replace(/&#(x?)([0-9a-f]+);/gi, (_, x, n) => String.fromCodePoint(parseInt(n, x ? 16 : 10))).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
const runs = (s) => [...s.replace(/<(?:\w+:)?rPh[\s\S]*?<\/(?:\w+:)?rPh>/g, '').matchAll(/<(?:\w+:)?t(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?t>/g)].map((m) => unxml(m[1])).join('');
export function parseCsv(text) {
  const t = text.replace(/^\ufeff/, ''), first = t.split('\n', 1)[0], sep = ['\t', ';', ','].map((s) => [s, first.split(s).length]).sort((a, b) => b[1] - a[1])[0][0], rows = [[]]; let q = false, v = '';
  for (let i = 0; i < t.length; i++) { const c = t[i]; if (q) { if (c === '"') { if (t[i + 1] === '"') { v += '"'; i++; } else q = false; } else v += c; } else if (c === '"' && !v) q = true; else if (c === sep) { rows.at(-1).push(v); v = ''; } else if (c === '\n') { rows.at(-1).push(v.replace(/\r$/, '')); v = ''; rows.push([]); } else v += c; }
  rows.at(-1).push(v); return rows.filter((r) => r.some((x) => x !== ''));
}
/** First sheet of an .xlsx (or a .csv) as rows of values. Date cells come back as YYYY-MM-DD. */
export async function readTable(file) {
  const buf = await file.arrayBuffer(), sig = new Uint8Array(buf.slice(0, 2)); if (sig[0] !== 0x50 || sig[1] !== 0x4b) { if (/\.xls$/i.test(file.name || '')) throw new Error('old_xls'); let t; try { t = new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch { t = new TextDecoder('windows-1256').decode(buf); } return parseCsv(t); }
  const z = await unzip(buf), wb = await z['xl/workbook.xml'](), rel = await z['xl/_rels/workbook.xml.rels'](), first = /<(?:\w+:)?sheet\s[^>]*?r:id="([^"]+)"/.exec(wb)?.[1];
  const target = [...rel.matchAll(/<Relationship\s[^>]*>/g)].map((m) => m[0]).find((m) => m.includes(`Id="${first}"`)), path = (/Target="([^"]+)"/.exec(target || '')?.[1] || 'worksheets/sheet1.xml').replace(/^\//, ''), sheet = await z[path.startsWith('xl/') ? path : 'xl/' + path]();
  const shared = z['xl/sharedStrings.xml'] ? [...(await z['xl/sharedStrings.xml']()).matchAll(/<(?:\w+:)?si(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?si>/g)].map((m) => runs(m[1])) : [];
  const st = z['xl/styles.xml'] ? await z['xl/styles.xml']() : '', custom = Object.fromEntries([...st.matchAll(/<(?:\w+:)?numFmt\s[^>]*?>/g)].map((m) => [/numFmtId="(\d+)"/.exec(m[0])?.[1], /formatCode="([^"]*)"/.exec(m[0])?.[1] || '']));
  const xfs = [...(/<(?:\w+:)?cellXfs[\s\S]*?<\/(?:\w+:)?cellXfs>/.exec(st)?.[0] || '').matchAll(/<(?:\w+:)?xf\s[^>]*?>/g)].map((m) => /numFmtId="(\d+)"/.exec(m[0])?.[1]), isDate = (s) => { const n = xfs[s]; return (n >= 14 && n <= 22) || /[ymd]/i.test((custom[n] || '').replace(/"[^"]*"|\[[^\]]*\]|\\./g, '')); };
  const base = /date1904="(1|true)"/.test(wb) ? 1462 : 0, out = [];
  for (const m of sheet.matchAll(/<(?:\w+:)?row(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?row>/g)) {
    const row = [];
    for (const c of m[1].matchAll(/<(?:\w+:)?c\s([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g)) {
      const ref = /r="([A-Z]+)\d+"/.exec(c[1])?.[1], i = ref ? [...ref].reduce((a, x) => a * 26 + x.charCodeAt(0) - 64, 0) - 1 : row.length, t = /t="(\w+)"/.exec(c[1])?.[1], raw = /<(?:\w+:)?v(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?v>/.exec(c[2] || '')?.[1];
      row[i] = t === 'inlineStr' ? runs(c[2] || '') : raw == null ? '' : t === 's' ? shared[raw] ?? '' : t === 'str' || t === 'e' ? unxml(raw) : t === 'b' ? raw === '1' : isDate(/s="(\d+)"/.exec(c[1])?.[1] || 0) && Number(raw) > 1 ? fromSerial(Number(raw) + base) : Number(raw);
    }
    out.push(Array.from(row, (x) => x ?? ''));
  }
  return out.filter((r) => r.some((x) => x !== ''));
}
