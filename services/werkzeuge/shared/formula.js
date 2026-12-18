// Formeln für Tabellen (Server und Browser).
// Rechenkern: Formel-Engine aus Cloudflare OS (Apache-2.0, shared/vendor/cf-formula.js),
// rund 140 Funktionen wie in Excel. Hier nur die Anpassung an unser Zellmodell
// ("A1" -> Rohwert) und an deutsche Eingaben (Dezimalkomma, Semikolon, deutsche Funktionsnamen).
import { makeEngine, isErr as cfIsErr, isMatrix, ERR, CellError, FUNCTIONS, FUNCTION_NAMES as CF_NAMES, functionHelp as cfHelp, serializeAst } from './vendor/cf-formula.js'

export function colName (c) {
  let s = ''
  for (c += 1; c > 0; c = Math.floor((c - 1) / 26)) s = String.fromCharCode(65 + ((c - 1) % 26)) + s
  return s
}
// Liefert [Spalte, Zeile], beide ab 0.
export function parseRef (ref) {
  const m = /^\$?([A-Z]+)\$?(\d+)$/.exec(String(ref).toUpperCase().trim())
  if (!m || m[2] === '0') return null
  let c = 0
  for (const ch of m[1]) c = c * 26 + (ch.charCodeAt(0) - 64)
  return [c - 1, Number(m[2]) - 1]
}
export const ref = (c, r) => colName(c) + (r + 1)
export const isErr = cfIsErr

// ---------- Dynamische Arrays (eigene Ergänzung): XLOOKUP, FILTER, SORT, UNIQUE ----------
// Ergebnisse mit mehreren Werten „laufen über“ in die Zellen rechts und unten (wie Excel 365).
// Während computeAll merkt sich capture das Array je Zelle; die Funktionen selbst sind normale Engine-Funktionen.
let capture = null
const arr = rows => rows.length && rows[0].length ? { matrix: true, rows: rows.length, cols: rows[0].length, get: (i, j) => rows[i][j] } : null
const rowsOf = m => Array.from({ length: m.rows }, (_, i) => Array.from({ length: m.cols }, (_, j) => m.get(i, j)))
const blank = v => v == null || v === ''
const calcErr = () => new CellError('#CALC!')
function keep (c, m) { if (capture && m && isMatrix(m) && (m.rows > 1 || m.cols > 1)) capture.set(`${c.r},${c.c}`, m); return m }
// Excel-Sortierreihenfolge: Zahlen < Text < Wahrheitswerte < Fehler; Leeres immer ans Ende
const rank = v => typeof v === 'number' ? 0 : typeof v === 'string' ? 1 : typeof v === 'boolean' ? 2 : 3
function order (a, b) {
  if (blank(a) || blank(b)) return blank(a) - blank(b)
  if (rank(a) !== rank(b)) return rank(a) - rank(b)
  if (typeof a === 'string') return a.localeCompare(b, 'de', { sensitivity: 'base', numeric: false })
  return a < b ? -1 : a > b ? 1 : 0
}
const sameKey = v => typeof v === 'string' ? 's' + v.toLowerCase() : typeof v + String(v?.value ?? v)
const wild = (pat, v) => new RegExp('^' + String(pat).replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/~\*/g, '\u0001').replace(/~\?/g, '\u0002').replace(/\*/g, '.*').replace(/\?/g, '.').replace(/\u0001/g, '\\*').replace(/\u0002/g, '\\?') + '$', 'i').test(String(v ?? ''))

FUNCTIONS.XLOOKUP = (a, c, H) => {
  if (a.length < 3) return ERR.VALUE()
  const target = H.scalar(a[0], c)
  if (isErr(target)) return target
  const look = H.matrixOf(a[1], c); const ret = H.matrixOf(a[2], c)
  const mode = a.length > 4 ? H.toNum(H.scalar(a[4], c)) : 0
  const dir = a.length > 5 ? H.toNum(H.scalar(a[5], c)) : 1
  const vertical = look.cols === 1
  if (!vertical && look.rows !== 1) return ERR.VALUE()
  const n = vertical ? look.rows : look.cols
  if ((vertical ? ret.rows : ret.cols) !== n) return ERR.VALUE()
  const at = i => vertical ? look.get(i, 0) : look.get(0, i)
  let found = -1; let best
  const idx = dir < 0 ? Array.from({ length: n }, (_, i) => n - 1 - i) : Array.from({ length: n }, (_, i) => i)
  for (const i of idx) {
    const v = at(i)
    if (mode === 2 ? typeof target === 'string' && wild(target, v) : H.compare(v, target, '=')) { found = i; break }
    if ((mode === -1 || mode === 1) && !blank(v) && rank(v) === rank(target)) {
      const d = order(v, target)
      if (mode === -1 && d < 0 && (best === undefined || order(v, at(best)) > 0)) best = i
      if (mode === 1 && d > 0 && (best === undefined || order(v, at(best)) < 0)) best = i
    }
  }
  if (found < 0 && best !== undefined) found = best
  if (found < 0) return a.length > 3 ? H.scalar(a[3], c) : ERR.NA()
  if (vertical) return ret.cols === 1 ? ret.get(found, 0) : keep(c, arr([Array.from({ length: ret.cols }, (_, j) => ret.get(found, j))]))
  return ret.rows === 1 ? ret.get(0, found) : keep(c, arr(Array.from({ length: ret.rows }, (_, i) => [ret.get(i, found)])))
}
FUNCTIONS.FILTER = (a, c, H) => {
  if (a.length < 2) return ERR.VALUE()
  const m = H.arrayOf(a[0], c); const inc = H.arrayOf(a[1], c)
  const byRow = inc.cols === 1 && inc.rows === m.rows
  const byCol = inc.rows === 1 && inc.cols === m.cols
  if (!byRow && !byCol) return ERR.VALUE()
  const n = byRow ? m.rows : m.cols
  const take = []
  for (let i = 0; i < n; i++) {
    const v = byRow ? inc.get(i, 0) : inc.get(0, i)
    if (isErr(v)) return v
    if (!blank(v) && H.toBool(v)) take.push(i)
  }
  if (!take.length) return a.length > 2 ? H.scalar(a[2], c) : calcErr()
  const rows = byRow ? take.map(i => Array.from({ length: m.cols }, (_, j) => m.get(i, j))) : Array.from({ length: m.rows }, (_, i) => take.map(j => m.get(i, j)))
  const out = arr(rows)
  return out.rows === 1 && out.cols === 1 ? out.get(0, 0) : keep(c, out)
}
FUNCTIONS.SORT = (a, c, H) => {
  if (!a.length) return ERR.VALUE()
  const m = H.arrayOf(a[0], c)
  const k = a.length > 1 && a[1] ? H.toNum(H.scalar(a[1], c)) : 1
  const dir = a.length > 2 && a[2] ? H.toNum(H.scalar(a[2], c)) : 1
  const byCol = a.length > 3 ? H.toBool(H.scalar(a[3], c)) : false
  let rows = rowsOf(m)
  if (byCol) rows = rows[0].map((_, j) => rows.map(r => r[j]))
  if (k < 1 || k > rows[0].length || (dir !== 1 && dir !== -1)) return ERR.VALUE()
  rows = rows.map((r, i) => [r, i]).sort((x, y) => (blank(x[0][k - 1]) || blank(y[0][k - 1]) ? order(x[0][k - 1], y[0][k - 1]) : dir * order(x[0][k - 1], y[0][k - 1])) || x[1] - y[1]).map(x => x[0])
  if (byCol) rows = rows[0].map((_, j) => rows.map(r => r[j]))
  const out = arr(rows)
  return out.rows === 1 && out.cols === 1 ? out.get(0, 0) : keep(c, out)
}
FUNCTIONS.UNIQUE = (a, c, H) => {
  if (!a.length) return ERR.VALUE()
  const m = H.arrayOf(a[0], c)
  const byCol = a.length > 1 ? H.toBool(H.scalar(a[1], c)) : false
  const once = a.length > 2 ? H.toBool(H.scalar(a[2], c)) : false
  let rows = rowsOf(m)
  if (byCol) rows = rows[0].map((_, j) => rows.map(r => r[j]))
  const seen = new Map()
  for (const r of rows) { const key = r.map(sameKey).join('\u0000'); const e = seen.get(key); if (e) e.n++; else seen.set(key, { r, n: 1 }) }
  rows = [...seen.values()].filter(e => !once || e.n === 1).map(e => e.r)
  if (!rows.length) return calcErr()
  if (byCol) rows = rows[0].map((_, j) => rows.map(r => r[j]))
  const out = arr(rows)
  return out.rows === 1 && out.cols === 1 ? out.get(0, 0) : keep(c, out)
}
const OWN_HELP = {
  XLOOKUP: ['XLOOKUP(Suchwert; Suchbereich; Ergebnisbereich; [wenn_nicht_gefunden]; [Vergleichsmodus]; [Suchmodus])', 'Sucht einen Wert in einer Zeile oder Spalte und gibt den passenden Wert aus dem Ergebnisbereich zurück. Modus 0 genau, -1 nächstkleiner, 1 nächstgrößer, 2 Platzhalter * und ?.'],
  FILTER: ['FILTER(Bereich; Bedingung; [wenn_leer])', 'Gibt die Zeilen zurück, für die die Bedingung zutrifft, z. B. =FILTER(A2:C9; B2:B9>100). Läuft in die Zellen darunter über.'],
  SORT: ['SORT(Bereich; [Spalte]; [1 aufsteigend | -1 absteigend]; [nach_Spalten])', 'Sortiert einen Bereich. Läuft in die Zellen darunter über.'],
  UNIQUE: ['UNIQUE(Bereich; [nach_Spalten]; [genau_einmal])', 'Gibt jeden Wert (bzw. jede Zeile) nur einmal zurück. Läuft in die Zellen darunter über.']
}
export const FUNCTION_NAMES = [...new Set([...CF_NAMES, ...Object.keys(OWN_HELP)])].sort()
export const functionHelp = name => OWN_HELP[name] || cfHelp(name)

// Deutsche Funktionsnamen (Excel DE) -> englische Namen der Engine.
const DE = {
  SUMME: 'SUM', MITTELWERT: 'AVERAGE', ANZAHL: 'COUNT', ANZAHL2: 'COUNTA', ANZAHLLEEREZELLEN: 'COUNTBLANK',
  RUNDEN: 'ROUND', AUFRUNDEN: 'ROUNDUP', ABRUNDEN: 'ROUNDDOWN', WENN: 'IF', WENNFEHLER: 'IFERROR', WENNS: 'IFS',
  UND: 'AND', ODER: 'OR', NICHT: 'NOT', VERKETTEN: 'CONCATENATE', TEXTKETTE: 'CONCAT', LÄNGE: 'LEN',
  GROSS: 'UPPER', KLEIN: 'LOWER', GLÄTTEN: 'TRIM', LINKS: 'LEFT', RECHTS: 'RIGHT', TEIL: 'MID', FINDEN: 'FIND', SUCHEN: 'SEARCH',
  ERSETZEN: 'REPLACE', WECHSELN: 'SUBSTITUTE', SUMMEWENN: 'SUMIF', SUMMEWENNS: 'SUMIFS', ZÄHLENWENN: 'COUNTIF', ZÄHLENWENNS: 'COUNTIFS',
  MITTELWERTWENN: 'AVERAGEIF', SVERWEIS: 'VLOOKUP', WVERWEIS: 'HLOOKUP', XVERWEIS: 'XLOOKUP', VERGLEICH: 'MATCH', INDEX: 'INDEX',
  HEUTE: 'TODAY', JETZT: 'NOW', DATUM: 'DATE', JAHR: 'YEAR', MONAT: 'MONTH', TAG: 'DAY', WOCHENTAG: 'WEEKDAY',
  ABS: 'ABS', WURZEL: 'SQRT', POTENZ: 'POWER', REST: 'MOD', GANZZAHL: 'INT', PRODUKT: 'PRODUCT', ZUFALLSZAHL: 'RAND',
  ZUFALLSBEREICH: 'RANDBETWEEN', MEDIAN: 'MEDIAN', STABW: 'STDEV', KGRÖSSTE: 'LARGE', KKLEINSTE: 'SMALL', RANG: 'RANK',
  ISTLEER: 'ISBLANK', ISTZAHL: 'ISNUMBER', ISTTEXT: 'ISTEXT', ISTFEHLER: 'ISERROR', EINDEUTIG: 'UNIQUE', SORTIEREN: 'SORT', FILTER: 'FILTER',
  TEXT: 'TEXT', WERT: 'VALUE', WAHR: 'TRUE', FALSCH: 'FALSE'
}
for (const [de, en] of Object.entries(DE)) if (FUNCTIONS[en] && !FUNCTIONS[de]) FUNCTIONS[de] = FUNCTIONS[en]

// Formeltext für die Engine vorbereiten: ";" als Trennzeichen, Dezimalkomma in Zahlen, WAHR/FALSCH.
// Text in Anführungszeichen bleibt unberührt.
function normalizeFormula (src) {
  // Enthält die Formel ";" außerhalb von Text, ist sie deutsch geschrieben: dann ist "," ein Dezimalkomma.
  const parts = src.split(/("(?:[^"]|"")*")/)
  const german = parts.some((p, i) => i % 2 === 0 && p.includes(';'))
  return parts.map((p, i) => {
    if (i % 2) return p
    if (german) p = p.replace(/(^|[^A-Za-z0-9_.$])(\d+),(\d+)/g, '$1$2.$3').replace(/;/g, ',')
    return p.replace(/\bWAHR\b/gi, 'TRUE').replace(/\bFALSCH\b/gi, 'FALSE')
  }).join('')
}
// Literale: Dezimalkomma ("1,5", "12,5 %") wie bisher als Zahl lesen.
function normalizeLiteral (raw) {
  const s = String(raw).trim()
  const m = /^(-?\d+),(\d+)\s*(%?)$/.exec(s)
  if (m) return `${m[1]}.${m[2]}${m[3]}`
  if (/^-?\d+(\.\d+)?\s+%$/.test(s)) return s.replace(/\s+/, '')
  return raw
}
function prepare (raw) {
  if (raw == null) return null
  const s = String(raw)
  if (s.startsWith('=')) return '=' + normalizeFormula(s.slice(1))
  return normalizeLiteral(s)
}

// Ist die ganze Formel ein einziger Aufruf einer Array-Funktion? (=FILTER(…), nicht =SUMME(FILTER(…)))
const ARRAY_FNS = /^=\s*(XLOOKUP|XVERWEIS|FILTER|SORT|SORTIEREN|UNIQUE|EINDEUTIG)\s*\(/i
function topLevelArray (f) {
  if (!ARRAY_FNS.test(f || '')) return false
  const body = f.replace(/"(?:[^"]|"")*"/g, '""')
  let depth = 0
  for (let i = body.indexOf('('); i < body.length; i++) {
    if (body[i] === '(') depth++
    else if (body[i] === ')' && --depth === 0) return body.slice(i + 1).trim() === ''
  }
  return false
}
// Wert so speichern, dass die Engine ihn als genau diesen Wert liest (für übergelaufene Zellen)
const asLiteral = v => typeof v === 'number' ? String(v) : typeof v === 'boolean' ? (v ? 'TRUE' : 'FALSE') : isErr(v) ? String(v.value) : "'" + String(v ?? '')

function evaluate (sheet, keys) {
  const engine = makeEngine({ sheetOrder: ['s'], sheets: { s: { name: 'Tabelle1' } }, cells: { s: sheet } }, { work: 0, budget: 5_000_000 })
  const out = {}
  for (const k of keys) {
    let v
    try { v = engine.computeRef('s', k) } catch { v = '#BUDGET!' }
    if (v && typeof v === 'object' && !isErr(v) && 'url' in v) v = v.label ?? v.url
    out[k] = v ?? ''
  }
  return out
}

// Berechnet alle Zellen. cells: Objekt "A1" -> Rohwert. Ergebnis: "A1" -> Wert (Zahl, Text, bool, Fehler).
// Übergelaufene Zellen dynamischer Arrays stehen mit im Ergebnis; spills(out) nennt ihre Bereiche.
export function computeAll (cells) {
  const sheet = {}
  const keys = Object.keys(cells).map(k => k.toUpperCase())
  for (const [k, v] of Object.entries(cells)) sheet[k.toUpperCase()] = { value: prepare(v) }
  capture = new Map()
  let out
  try { out = evaluate(sheet, keys) } finally { var arrays = capture; capture = null }
  if (!arrays.size) return out
  // Überlauf: nur wenn die Formel selbst das Array liefert (nicht z. B. =SUMME(FILTER(…))) und der Platz frei ist
  const spilled = {}; const ranges = {}; const spillErr = new Set()
  for (const [pos, m] of arrays) {
    const [r, c] = pos.split(',').map(Number)
    const anchor = ref(c, r)
    if (!topLevelArray(sheet[anchor]?.value) || isErr(out[anchor])) continue
    const area = []
    let blocked = false
    for (let i = 0; i < m.rows && !blocked; i++) for (let j = 0; j < m.cols; j++) {
      if (!i && !j) continue
      const k = ref(c + j, r + i)
      if ((sheet[k] && String(cells[k] ?? cells[k.toLowerCase()] ?? '') !== '') || k in spilled) { blocked = true; break }
      area.push([k, m.get(i, j)])
    }
    if (blocked) { spillErr.add(anchor); continue }
    out[anchor] = m.get(0, 0) ?? ''
    for (const [k, v] of area) spilled[k] = v ?? ''
    ranges[anchor] = `${anchor}:${ref(c + m.cols - 1, r + m.rows - 1)}`
  }
  const fin = o => { for (const k of spillErr) o[k] = new CellError('#SPILL!'); return Object.defineProperty(o, '__spills', { value: ranges }) }
  if (!Object.keys(spilled).length) return fin(out)
  // Zweiter Durchgang: Formeln, die übergelaufene Zellen lesen, sehen deren Werte
  for (const [k, v] of Object.entries(spilled)) sheet[k] = { value: asLiteral(v) }
  const again = evaluate(sheet, keys)
  for (const k of keys) if (!(k in ranges)) out[k] = again[k]
  Object.assign(out, spilled)
  return fin(out)
}
// Bereiche übergelaufener Arrays: { "D2": "D2:E7" }
export const spills = vals => vals?.__spills || {}

export function display (v) {
  if (isErr(v)) return String(v.value)
  if (typeof v === 'boolean') return v ? 'WAHR' : 'FALSCH'
  if (typeof v === 'number') return Number.isInteger(v) ? String(v) : String(Math.round(v * 1e10) / 1e10).replace('.', ',')
  return v ?? ''
}

// Formel so, wie Excel sie speichert (englische Namen, Komma als Trennzeichen, ohne "=").
export function excelFormula (raw) {
  const src = normalizeFormula(String(raw).replace(/^=/, ''))
  // Neuere Excel-Funktionen speichert Excel mit Präfix, sonst zeigt es #NAME?
  const XL = { XLOOKUP: '_xlfn.XLOOKUP', UNIQUE: '_xlfn.UNIQUE', FILTER: '_xlfn._xlws.FILTER', SORT: '_xlfn._xlws.SORT' }
  return src.split(/("(?:[^"]|"")*")/).map((p, i) => i % 2 ? p : p.replace(/([A-Za-zÄÖÜäöü][A-Za-zÄÖÜäöü0-9.]*)\s*\(/g, (m, name) => { const en = DE[name.toUpperCase()] || name.toUpperCase(); return (XL[en] || en) + '(' })).join('')
}
