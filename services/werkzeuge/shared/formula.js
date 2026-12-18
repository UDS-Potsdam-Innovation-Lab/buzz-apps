// Formeln für Tabellen (Server und Browser).
// Rechenkern: Formel-Engine aus Cloudflare OS (Apache-2.0, shared/vendor/cf-formula.js),
// rund 140 Funktionen wie in Excel. Hier nur die Anpassung an unser Zellmodell
// ("A1" -> Rohwert) und an deutsche Eingaben (Dezimalkomma, Semikolon, deutsche Funktionsnamen).
import { makeEngine, isErr as cfIsErr, FUNCTIONS, FUNCTION_NAMES, functionHelp, serializeAst } from './vendor/cf-formula.js'

export { FUNCTION_NAMES, functionHelp }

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

// Berechnet alle Zellen. cells: Objekt "A1" -> Rohwert. Ergebnis: "A1" -> Wert (Zahl, Text, bool, Fehler).
export function computeAll (cells) {
  const sheet = {}
  for (const [k, v] of Object.entries(cells)) { const K = k.toUpperCase(); sheet[K] = { value: prepare(v) } }
  const engine = makeEngine({ sheetOrder: ['s'], sheets: { s: { name: 'Tabelle1' } }, cells: { s: sheet } }, { work: 0, budget: 5_000_000 })
  const out = {}
  for (const k of Object.keys(cells)) {
    let v
    try { v = engine.computeRef('s', k.toUpperCase()) } catch { v = '#BUDGET!' }
    if (v && typeof v === 'object' && !isErr(v) && 'url' in v) v = v.label ?? v.url
    out[k] = v ?? ''
  }
  return out
}

export function display (v) {
  if (isErr(v)) return String(v.value)
  if (typeof v === 'boolean') return v ? 'WAHR' : 'FALSCH'
  if (typeof v === 'number') return Number.isInteger(v) ? String(v) : String(Math.round(v * 1e10) / 1e10).replace('.', ',')
  return v ?? ''
}

// Formel so, wie Excel sie speichert (englische Namen, Komma als Trennzeichen, ohne "=").
export function excelFormula (raw) {
  const src = normalizeFormula(String(raw).replace(/^=/, ''))
  return src.split(/("(?:[^"]|"")*")/).map((p, i) => i % 2 ? p : p.replace(/([A-Za-zÄÖÜäöü][A-Za-zÄÖÜäöü0-9.]*)\s*\(/g, (m, name) => (DE[name.toUpperCase()] || name.toUpperCase()) + '(')).join('')
}
