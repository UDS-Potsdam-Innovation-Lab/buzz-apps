// Daten-Folien (Browser und Server): Tabelle, Diagramm, Karten, Zeitstrahl.
// Alles steht als Text im Feld body, damit Menschen und Agenten es gleich leicht füllen können:
//   table:    Markdown-Tabelle (erste Zeile = Kopf)
//   chart:    je Zeile „Bezeichnung: Zahl“ oder Markdown-Tabelle (erste Spalte Bezeichnungen, weitere Spalten Reihen);
//             Art im Feld chart (bar | line | pie)
//   cards:    Liste, je Punkt eine Karte: „**Titel** Text“ oder „Titel: Text“
//   timeline: Liste, je Punkt ein Schritt: „2025: Text“ oder „**März** Text“
import { chartSvg, CHART_TYPES } from './analysis.js'

export { CHART_TYPES }
export const MAX_ROWS = 12
export const MAX_COLS = 6
export const MAX_ITEMS = { cards: 8, timeline: 7 }

// Beispiele, wenn eine Folie auf ein Daten-Layout umgestellt wird und noch leer ist
export const EXAMPLES = {
  table: '| Was | Wer | Bis |\n| --- | --- | --- |\n| Entwurf | Team A | März |\n| Abstimmung | Alle | April |\n| Start | Team B | Mai |',
  chart: 'Januar: 12\nFebruar: 18\nMärz: 25\nApril: 31',
  cards: '- **Schnell** In Minuten eingerichtet\n- **Sicher** Daten bleiben bei uns\n- **Gemeinsam** Alle arbeiten live mit',
  timeline: '- 2024: Idee und erste Tests\n- 2025: Pilot mit drei Schulen\n- 2026: Start für alle'
}

const cellsOf = line => {
  let l = line.trim()
  if (l.startsWith('|')) l = l.slice(1)
  if (l.endsWith('|') && !l.endsWith('\\|')) l = l.slice(0, -1)
  return l.split(/(?<!\\)\|/).map(c => c.trim().replace(/\\\|/g, '|'))
}
const isSep = line => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(line)

// Markdown-Tabelle -> Zeilen (erste Zeile = Kopf); null, wenn keine Tabelle drin ist
export function parseTable (md) {
  const lines = String(md || '').replace(/\r/g, '').split('\n').filter(l => l.trim())
  const rows = lines.filter(l => l.includes('|') && !isSep(l)).map(cellsOf)
  if (!rows.length || !lines.some(isSep)) return null
  const cols = Math.min(MAX_COLS, Math.max(...rows.map(r => r.length)))
  return rows.slice(0, MAX_ROWS + 1).map(r => Array.from({ length: cols }, (_, i) => r[i] ?? ''))
}

// Zahl aus Text, auch deutsch geschrieben: „1.234,5“, „12,5 %“, „3 Mio.“ bleibt 3
export function parseNum (v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : NaN
  let s = String(v ?? '').trim()
  if (!s) return NaN
  const neg = /^[-−–]/.test(s)
  s = s.replace(/[^\d.,]/g, '')
  if (!/\d/.test(s)) return NaN
  if (s.includes(',') && s.includes('.')) s = s.lastIndexOf(',') > s.lastIndexOf('.') ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '')
  else if (s.includes(',')) s = /^\d{1,3}(,\d{3})+$/.test(s) && s.split(',').length > 2 ? s.replace(/,/g, '') : s.replace(',', '.')
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '')
  const n = Number(s)
  return Number.isFinite(n) ? (neg ? -n : n) : NaN
}

const stripMd = s => String(s || '').replace(/\*\*(.+?)\*\*|__(.+?)__/g, '$1$2').replace(/(^|[^*])\*(?!\s)(.+?)\*/g, '$1$2').replace(/`([^`]+)`/g, '$1').trim()
const listLines = md => String(md || '').replace(/\r/g, '').split('\n').map(l => l.replace(/^\s*(?:[-*+]|\d+[.)])\s+/, '').trim()).filter(Boolean)

// Diagrammdaten im Format von chartData (shared/analysis.js): { labels, series: [{ name, values }] }
export function parseSeries (md) {
  const t = parseTable(md)
  if (t && t.length > 1 && t[0].length > 1) {
    const head = t[0]
    const rows = t.slice(1)
    const series = head.slice(1).map((name, i) => ({ name: stripMd(name) || `Reihe ${i + 1}`, values: rows.map(r => { const n = parseNum(r[i + 1]); return Number.isFinite(n) ? n : null }) }))
      .filter(s => s.values.some(v => v != null))
    if (series.length) return { labels: rows.map(r => stripMd(r[0])), series: series.slice(0, 8) }
  }
  const labels = []; const values = []
  for (const l of listLines(md).slice(0, 24)) {
    const m = /^(.*?)\s*(?::|=|–|—|\s-\s|\t)\s*([-−–]?[\d.,\s]+[\d](?:[.,]\d+)?\s*%?\s*\S{0,6})$/.exec(l)
    if (!m) continue
    const n = parseNum(m[2])
    if (!Number.isFinite(n)) continue
    labels.push(stripMd(m[1]) || String(labels.length + 1)); values.push(n)
  }
  if (!labels.length) return { error: 'Keine Zahlen gefunden. Je Zeile „Bezeichnung: Zahl“ schreiben.' }
  return { labels, series: [{ name: 'Werte', values }] }
}

// Karten und Zeitstrahl: je Listenpunkt { title, text }
export function parseItems (md, kind = 'cards') {
  const out = []
  for (const l of listLines(md)) {
    let m = /^\*\*(.+?)\*\*[:\s–-]*(.*)$/.exec(l) || /^__(.+?)__[:\s–-]*(.*)$/.exec(l)
    if (!m) m = /^([^:]{1,40}):\s+(.*)$/.exec(l)
    if (!m && kind === 'timeline') m = /^(\S+)\s+[–—-]\s+(.*)$/.exec(l)
    out.push(m ? { title: m[1].trim(), text: m[2].trim() } : { title: kind === 'timeline' ? '' : l, text: kind === 'timeline' ? l : '' })
    if (out.length >= MAX_ITEMS[kind]) break
  }
  return out
}

// Farben der Reihen: erste Farbe = Akzent des Designs, danach feste, gut unterscheidbare Farben
const PALETTE = ['#4f7cff', '#f08c3a', '#b5179e', '#8a8a8a', '#d4a72c', '#17a2b8', '#e5484d']
export const seriesColors = accent => [accent, ...PALETTE.filter(c => c.toLowerCase() !== String(accent).toLowerCase())]

// Mischfarbe (für Kartenflächen, Gitterlinien): a mit Anteil p über b
export function mix (a, b, p) {
  const h = c => { const m = /^#([0-9a-f]{6})$/i.exec(c || ''); return m ? [0, 2, 4].map(i => parseInt(m[1].slice(i, i + 2), 16)) : [128, 128, 128] }
  const x = h(a); const y = h(b)
  return '#' + x.map((v, i) => Math.round(v * p + y[i] * (1 - p)).toString(16).padStart(2, '0')).join('')
}

// Diagramm als eigenständiges SVG (Farben als Attribute, keine CSS-Klassen nötig): gleich im Editor und in PowerPoint
export function slideChartSvg (body, type, theme, W = 680, H = 290) {
  const data = parseSeries(body)
  const kind = CHART_TYPES[type] ? type : 'bar'
  const cols = seriesColors(theme.accent)
  const grid = mix(theme.fg, theme.bg, 0.18); const zero = mix(theme.fg, theme.bg, 0.4); const muted = mix(theme.fg, theme.bg, 0.7)
  let svg = chartSvg(data, kind, W, H)
  svg = svg.replace(/<(rect|circle|path|line|text)\b([^>]*?)class="([^"]*)"/g, (all, tag, rest, cls) => {
    const c = cls.split(/\s+/)
    const si = c.find(k => /^s\d$/.test(k)); const col = si ? cols[Number(si.slice(1)) % cols.length] : null
    let a = ''
    if (c.includes('line') && col) a = `fill="none" stroke="${col}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"`
    else if (c.includes('slice') && col) a = `fill="${col}" stroke="${theme.bg}" stroke-width="2"`
    else if (col) a = `fill="${col}"`
    else if (c.includes('grid')) a = `stroke="${c.includes('zero') ? zero : grid}" stroke-width="1"`
    else if (c.includes('tick')) a = `fill="${muted}" font-size="11"`
    else if (c.includes('lg')) a = `fill="${theme.fg}" font-size="11.5"`
    else if (c.includes('muted')) a = `fill="${muted}" font-size="13"`
    return `<${tag}${rest}${a}`
  })
  // eigene Klasse statt .chart: die Regeln der Tabellen-Diagramme (Farben über CSS) sollen hier nicht greifen
  return svg.replace(' class="chart"', ' class="slide-chart"').replace('<svg ', `<svg xmlns="http://www.w3.org/2000/svg" font-family="${String(theme.fontCss || 'sans-serif').replace(/"/g, "'")}" fill="${theme.fg}" `)
}
