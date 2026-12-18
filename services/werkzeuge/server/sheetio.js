// Tabellen als xlsx/csv exportieren und importieren.
// Bibliothek: @e965/xlsx (SheetJS Community Edition, Apache-2.0), wie in nod (n8n).
import * as XLSX from '@e965/xlsx'
import { computeAll, excelFormula, parseRef, colName, isErr, spills, display } from '../shared/formula.js'
import { parseRange as parseSheetRange } from '../shared/analysis.js'
import { pivotTable } from '../shared/analysis.js'

export const MAX_IMPORT_CELLS = 50000

function bounds (cells) {
  let mc = 0; let mr = 0
  for (const k of Object.keys(cells)) { const r = parseRef(k); if (r) { mc = Math.max(mc, r[0]); mr = Math.max(mr, r[1]) } }
  return { mc, mr }
}

function worksheet (cells) {
  const vals = computeAll(cells)
  const ws = {}
  const sp = spills(vals)
  // Übergelaufene Werte als Teil einer Array-Formel (Excel zeigt sie als {=…})
  for (const k of Object.keys(vals)) {
    if (k in cells || !parseRef(k)) continue
    const v = vals[k]
    ws[k] = isErr(v) ? { t: 'e', w: String(v.value) } : typeof v === 'number' ? { t: 'n', v } : typeof v === 'boolean' ? { t: 'b', v } : { t: 's', v: String(v ?? '') }
  }
  for (const [k, raw] of Object.entries(cells)) {
    if (!parseRef(k)) continue
    const v = vals[k]
    const cell = {}
    if (isErr(v)) { cell.t = 'e'; cell.w = String(v.value) } else if (typeof v === 'number') { cell.t = 'n'; cell.v = v } else if (typeof v === 'boolean') { cell.t = 'b'; cell.v = v } else { cell.t = 's'; cell.v = String(v ?? '') }
    if (String(raw).startsWith('=')) cell.f = excelFormula(raw)
    if (sp[k.toUpperCase()]) cell.F = sp[k.toUpperCase()]
    ws[k.toUpperCase()] = cell
  }
  const { mc, mr } = bounds(vals)
  ws['!ref'] = `A1:${colName(mc)}${mr + 1}`
  return ws
}

// Pivots kommen als eigene Blätter mit Werten dazu (Diagramme kann SheetJS CE nicht schreiben).
export function toXlsx (cells, title = 'Tabelle', views = []) {
  const wb = XLSX.utils.book_new()
  const main = safeSheetName(title)
  XLSX.utils.book_append_sheet(wb, worksheet(cells), main)
  const vals = views.some(v => v.kind === 'pivot') ? computeAll(cells) : null
  const used = new Set([main])
  views.filter(v => v.kind === 'pivot').forEach((v, i) => {
    const p = pivotTable(vals, v)
    if (p.error) return
    let name = safeSheetName(v.title || `Pivot ${i + 1}`)
    for (let n = 2; used.has(name); n++) name = safeSheetName(`${v.title || 'Pivot'} ${n}`)
    used.add(name)
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([p.header, ...p.rows]), name)
  })
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx', compression: true })
}

export function toCsv (cells) {
  const vals = computeAll(cells)
  const { mc, mr } = bounds(vals)
  const q = s => /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  const lines = []
  for (let r = 0; r <= mr; r++) {
    const row = []
    for (let c = 0; c <= mc; c++) { const v = vals[colName(c) + (r + 1)]; row.push(q(v == null ? '' : isErr(v) ? String(v.value) : String(v))) }
    lines.push(row.join(','))
  }
  return '\uFEFF' + lines.join('\r\n') + '\r\n'
}

const safeSheetName = t => (String(t).replace(/[\\/?*[\]:]/g, ' ').trim() || 'Tabelle').slice(0, 31)

// Liest xlsx, xls, ods oder csv. Ergebnis: { cells, sheets: [Namen], sheet: genutztes Blatt, notes: [Hinweise] }
export function fromFile (buf, name = '', sheetName) {
  if (/\.(csv|tsv|txt)$/i.test(name)) return fromCsv(buf.toString('utf8'))
  const wb = XLSX.read(buf, { type: 'buffer', cellFormula: true, cellNF: true, cellDates: false })
  const sheet = sheetName && wb.SheetNames.includes(sheetName) ? sheetName : wb.SheetNames[0]
  const ws = wb.Sheets[sheet]
  const notes = []
  if (wb.SheetNames.length > 1) notes.push(`Die Datei hat ${wb.SheetNames.length} Blätter; übernommen wurde „${sheet}“.`)
  const cells = {}
  let n = 0
  for (const [k, c] of Object.entries(ws || {})) {
    if (k[0] === '!') continue
    if (++n > MAX_IMPORT_CELLS) { notes.push(`Nur die ersten ${MAX_IMPORT_CELLS} Zellen übernommen.`); break }
    let raw
    if (c.f) raw = '=' + c.f.replace(/_xl(fn|ws)\./g, '')
    else if (c.t === 'n' && c.z && XLSX.SSF.is_date(c.z)) raw = c.w ?? String(c.v)
    else if (c.t === 'n') raw = String(c.v)
    else if (c.t === 'b') raw = c.v ? 'TRUE' : 'FALSE'
    else if (c.t === 'e') raw = c.w ?? '#N/A'
    else raw = c.v == null ? '' : String(c.v)
    if (raw !== '') cells[k] = raw
  }
  if (ws?.['!merges']?.length) notes.push('Verbundene Zellen wurden aufgelöst.')
  return { cells, sheets: wb.SheetNames, sheet, notes }
}

const stripBom = s => s.replace(/^\uFEFF/, '')
function detectDelimiter (text) {
  const line = stripBom(text).split(/\r?\n/, 1)[0] || ''
  const counts = [';', ',', '\t'].map(d => [d, line.split(d).length])
  counts.sort((a, b) => b[1] - a[1])
  return counts[0][1] > 1 ? counts[0][0] : ','
}

// CSV selbst lesen: Anführungszeichen nach RFC 4180; eine Formel mit offenen Klammern
// (z. B. =WENN(A1>1;"ja";"nein") in einer Datei mit ";") wird über Trennzeichen hinweg zusammengehalten.
export function fromCsv (text) {
  text = stripBom(text)
  const d = detectDelimiter(text)
  const rows = []; let row = []; let cell = ''; let q = false; let depth = 0; let inStr = false
  const endCell = () => { row.push(cell); cell = ''; depth = 0; inStr = false }
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++ } else q = false } else cell += ch; continue }
    if (ch === '"' && cell === '') { q = true; continue }
    if (cell.startsWith('=') || (cell === '' && ch === '=')) {
      if (ch === '"') inStr = !inStr
      else if (!inStr && ch === '(') depth++
      else if (!inStr && ch === ')') depth = Math.max(0, depth - 1)
      if ((depth > 0 || inStr) && ch === d) { cell += ch; continue }
    }
    if (ch === d) { endCell(); continue }
    if (ch === '\r') continue
    if (ch === '\n') { endCell(); rows.push(row); row = []; continue }
    cell += ch
  }
  if (cell !== '' || row.length) { endCell(); rows.push(row) }
  const cells = {}; const notes = []; let n = 0
  rows.forEach((r, ri) => r.forEach((v, ci) => {
    if (v === '') return
    if (++n > MAX_IMPORT_CELLS) return
    cells[colName(ci) + (ri + 1)] = v
  }))
  if (n > MAX_IMPORT_CELLS) notes.push(`Nur die ersten ${MAX_IMPORT_CELLS} Zellen übernommen.`)
  return { cells, sheets: ['CSV'], sheet: 'CSV', notes }
}

// Werte eines Bereichs als Markdown-Tabelle (für Folien: Tabelle oder Diagramm aus einer Tabelle)
export const RANGE_MAX_ROWS = 50
export const RANGE_MAX_COLS = 8
export function rangeMarkdown (cells, range) {
  const r = parseSheetRange(range)
  if (!r) throw new Error(`Ungültiger Bereich „${range}“. Beispiel: A1:C6`)
  const vals = computeAll(cells)
  const c2 = Math.min(r.c2, r.c1 + RANGE_MAX_COLS - 1); const r2 = Math.min(r.r2, r.r1 + RANGE_MAX_ROWS)
  const cell = (c, row) => { const v = vals[colName(c) + (row + 1)]; return v == null ? '' : display(v).replace(/\|/g, '\\|').replace(/\s*\n\s*/g, ' ') }
  const rows = []
  for (let row = r.r1; row <= r2; row++) { const line = []; for (let c = r.c1; c <= c2; c++) line.push(cell(c, row)); rows.push(line) }
  while (rows.length > 1 && rows[rows.length - 1].every(v => v === '')) rows.pop()
  if (!rows.some(l => l.some(v => v !== ''))) throw new Error('Der Bereich ist leer.')
  const fmt = l => `| ${l.join(' | ')} |`
  return [fmt(rows[0]), fmt(rows[0].map(() => '---')), ...rows.slice(1).map(fmt)].join('\n')
}
