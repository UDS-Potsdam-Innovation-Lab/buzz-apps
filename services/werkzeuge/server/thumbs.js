// Vorschaubilder für die Kacheln der Übersicht: kleines SVG aus dem Inhalt (erste Folie, Tabellenausschnitt,
// Textanfang, App-Fenster). Zwischengespeichert je Dokument und Änderungszeit.
import { peek } from './docs.js'
import { normalizeTheme, FONTS } from '../shared/theme.js'
import { computeAll, display, colName, isErr } from '../shared/formula.js'

const W = 320; const H = 180
const x = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
const cut = (s, n) => { s = String(s ?? '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s }
const plain = s => {
  const t = String(s || '').replace(/[*_`#>|]/g, '').replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
  const item = /^\s*(?:[-+]\s*)+(\[[ xX]\]\s+)?/.test(t)
  const rest = t.replace(/^\s*(?:[-+]\s*)+(\[[ xX]\]\s+)?/, '').replace(/^\s*\d+[.)]\s+/, '').trim()
  return rest ? (item ? '• ' + rest : rest) : ''
}
const svg = (body, bg) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="system-ui, -apple-system, 'Segoe UI', sans-serif"><rect width="${W}" height="${H}" fill="${bg}"/>${body}</svg>`
// helle Fläche wie Papier; Farben fest, damit das Bild in hell und dunkel gleich lesbar ist
const PAPER = '#ffffff'; const INK = '#1f2328'; const SOFT = '#8b949e'; const LINE = '#e6e8eb'; const MINT = '#7ddcbc'

function textThumb (md) {
  const lines = String(md || '').split('\n').filter(l => plain(l) && !/^\s*(```|---|\|?\s*:?-{3})/.test(l)).slice(0, 8)
  if (!lines.length) return svg(`<text x="24" y="40" font-size="14" fill="${SOFT}">Leer</text>`, PAPER)
  let y = 22; let out = ''
  for (const l of lines) {
    const h = /^\s{0,3}(#{1,3})\s/.exec(l)
    const size = h ? [0, 20, 16, 14][h[1].length] : 11.5
    y += size + (h ? 10 : 7)
    if (y > H - 8) break
    out += `<text x="24" y="${y}" font-size="${size}" font-weight="${h ? 600 : 400}" fill="${h ? INK : '#57606a'}">${x(cut(plain(l), h ? 30 : 48))}</text>`
  }
  return svg(out, PAPER)
}

function sheetThumb (cells) {
  let vals = {}
  try { vals = computeAll(cells) } catch {}
  const cols = 4; const rows = 6; const cw = (W - 28) / cols; const rh = (H - 20) / rows
  let out = `<rect x="14" y="10" width="${W - 28}" height="${rh}" fill="#eef7f3"/>`
  for (let r = 0; r <= rows; r++) out += `<line x1="14" x2="${W - 14}" y1="${10 + r * rh}" y2="${10 + r * rh}" stroke="${LINE}"/>`
  for (let c = 0; c <= cols; c++) out += `<line y1="10" y2="${H - 10}" x1="${14 + c * cw}" x2="${14 + c * cw}" stroke="${LINE}"/>`
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const v = vals[colName(c) + (r + 1)]
      if (v == null || v === '') continue
      const num = typeof v === 'number'
      const t = cut(isErr(v) ? String(v.value) : display(v), Math.floor(cw / 7))
      out += `<text x="${num ? 14 + (c + 1) * cw - 6 : 14 + c * cw + 6}" y="${10 + r * rh + rh * 0.66}" font-size="11" text-anchor="${num ? 'end' : 'start'}" font-weight="${r === 0 ? 600 : 400}" fill="${INK}">${x(t)}</text>`
    }
  }
  return svg(out, PAPER)
}

function slideThumb (slides, themeRaw) {
  const th = normalizeTheme(themeRaw)
  const s = slides[0] || { layout: 'title', title: '' }
  const dark = s.layout === 'title'; const sec = s.layout === 'section'
  const bg = dark ? th.titleBg : sec ? th.sectionBg : th.bg
  const fg = dark ? th.titleFg : sec ? th.sectionFg : th.fg
  const ff = x(FONTS[th.font]?.css || 'sans-serif').replace(/&quot;/g, "'")
  let out = dark || sec ? '' : `<rect width="${W}" height="5" fill="${th.accent}"/>`
  const title = cut(s.title || '', 34)
  const centered = dark || sec || s.layout === 'number' || s.layout === 'quote'
  out += `<text x="24" y="${centered ? 92 : 42}" font-size="${dark || sec ? 22 : 17}" font-weight="600" fill="${fg}" font-family="${ff}">${x(title)}</text>`
  if (dark && s.body) out += `<text x="24" y="118" font-size="12" fill="${fg}" opacity=".8" font-family="${ff}">${x(cut(plain(s.body), 44))}</text>`
  if (!centered) {
    const lines = String(s.body || '').split('\n').map(plain).filter(Boolean).slice(0, 4)
    lines.forEach((l, i) => { out += `<text x="24" y="${70 + i * 20}" font-size="11.5" fill="${fg}" opacity=".85" font-family="${ff}">${x(cut(l, 46))}</text>` })
  }
  if (slides.length > 1) out += `<rect x="${W - 46}" y="${H - 26}" width="36" height="18" rx="9" fill="${fg}" opacity=".12"/><text x="${W - 28}" y="${H - 13}" font-size="10.5" text-anchor="middle" fill="${fg}">${slides.length}</text>`
  return svg(out, bg)
}

function appThumb (html) {
  const t = (/<title>([^<]*)<\/title>/i.exec(html || '') || [])[1] || (/<h1[^>]*>([^<]*)</i.exec(html || '') || [])[1] || 'App'
  const out = `<rect x="14" y="14" width="${W - 28}" height="${H - 28}" rx="10" fill="#ffffff" stroke="${LINE}"/>` +
    `<rect x="14" y="14" width="${W - 28}" height="24" rx="10" fill="#f3f4f6"/><rect x="14" y="30" width="${W - 28}" height="8" fill="#f3f4f6"/>` +
    [0, 1, 2].map(i => `<circle cx="${30 + i * 13}" cy="26" r="4" fill="${['#ff5f57', '#febc2e', '#28c840'][i]}"/>`).join('') +
    `<text x="32" y="72" font-size="16" font-weight="600" fill="${INK}">${x(cut(t, 28))}</text>` +
    `<rect x="32" y="88" width="150" height="8" rx="4" fill="${LINE}"/><rect x="32" y="104" width="110" height="8" rx="4" fill="${LINE}"/><rect x="32" y="128" width="70" height="22" rx="11" fill="${MINT}"/>`
  return svg(out, '#f6f8fa')
}

const cache = new Map()
export function thumbSvg (meta, kind) {
  const key = `${meta.id}:${meta.updated || 0}`
  if (cache.has(key)) return cache.get(key)
  const c = peek(meta.id)
  let out
  try {
    out = kind === 'sheet' ? sheetThumb(c.cells) : kind === 'slides' ? slideThumb(c.slides, c.theme) : kind === 'app' ? appThumb(c.text) : textThumb(c.text)
  } catch { out = svg('', PAPER) }
  for (const k of cache.keys()) if (k.startsWith(meta.id + ':')) cache.delete(k)
  if (cache.size > 2000) cache.delete(cache.keys().next().value)
  cache.set(key, out)
  return out
}
