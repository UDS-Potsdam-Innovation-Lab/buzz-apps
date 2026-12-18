// Folien als PowerPoint exportieren und importieren.
// Export: PPTX-Renderer aus Cloudflare OS (Apache-2.0, server/vendor/cf-pptx.js), unsere Layouts als Blöcke.
// Import: wie in nod (n8n, Apache-2.0) die pptx entpacken und Texte je Platzhalter lesen.
import { Readable } from 'node:stream'
import { unzipSync, zipSync, strFromU8, strToU8 } from 'fflate'
import { deckToPptx } from './vendor/cf-pptx.js'
import { localMedia } from './media.js'
import { normalizeTheme, themeFromOoxml, FONTS } from '../shared/theme.js'
import { parseTable, parseItems, parseSeries, mix } from '../shared/slidedata.js'
import { withCharts, CHART_MARK } from './pptxchart.js'

const W = 1200; const H = 675; const M = 80

// Markdown grob zu Text: Stichpunkte als Zeilen, Hervorhebungen weg
function plain (md = '') {
  return String(md).replace(/\r/g, '').split('\n').map(l => l
    .replace(/^\s{0,3}#{1,6}\s+/, '')
    .replace(/^\s*[-*+]\s+/, '')
    .replace(/^\s*\d+[.)]\s+/, '')
    .replace(/\*\*(.+?)\*\*|__(.+?)__/g, '$1$2')
    .replace(/(^|[^*])\*(?!\s)(.+?)\*/g, '$1$2')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')).join('\n').trim()
}
const isList = md => String(md || '').split('\n').filter(l => l.trim()).every(l => /^\s*([-*+]|\d+[.)])\s+/.test(l))

async function imageData (url) {
  const own = localMedia(url)
  if (own) return /^image\/(png|jpeg)$/.test(own.type) ? `data:${own.type};base64,${own.data.toString('base64')}` : null
  if (!/^https:\/\//i.test(url || '')) return null
  try {
    const ctl = AbortSignal.timeout(6000)
    const r = await fetch(url, { signal: ctl, redirect: 'follow' })
    const type = (r.headers.get('content-type') || '').split(';')[0]
    if (!r.ok || !/^image\/(png|jpeg)$/.test(type)) return null
    const buf = Buffer.from(await r.arrayBuffer())
    if (buf.length > 8_000_000) return null
    return `data:${type};base64,${buf.toString('base64')}`
  } catch { return null }
}

function bodyBlocks (md, x, y, w, h, th) {
  if (!String(md || '').trim()) return []
  // Stichpunkte als Text mit „•“: größer und in unserer Farbe statt der festen Liste des Renderers
  const text = isList(md)
    ? String(md).split('\n').filter(l => l.trim()).map(l => `${'    '.repeat(Math.floor((/^\s*/.exec(l)[0].length) / 2))}•  ${plain(l)}`).join('\n')
    : plain(md)
  return [{ type: 'text', x, y, w, h, props: { text, fontSize: w < 700 ? 24 : 28, lineHeight: 1.5, color: th.fg, fontFamily: th.ff } }]
}

// th: geprüftes Design (shared/theme.js) plus ff = Schriftname für PowerPoint
async function slideBlocks (s, th) {
  const t = s.title || ''
  const ff = th.ff
  const bar = { type: 'shape', x: 0, y: 0, w: W, h: 10, props: { kind: 'rect', fill: th.accent } }
  const title = (y, fontSize, extra = {}) => t ? [{ type: 'title', x: M, y, w: W - 2 * M, props: { text: t, fontSize, weight: 650, color: th.fg, fontFamily: ff, ...extra } }] : []
  const body = (md, x, y, w, h) => bodyBlocks(md, x, y, w, h, th)
  switch (s.layout) {
    // wie in der Oberfläche: Titelfolie und Kapitel in den Farben des Designs
    case 'title': return [...title(240, 64, { color: th.titleFg }), ...(s.body ? [{ type: 'subtitle', x: M, y: 400, w: W - 2 * M, props: { text: plain(s.body), fontSize: 26, color: th.titleFg, fontFamily: ff } }] : [])]
    case 'section': return [{ type: 'shape', x: M, y: 250, w: 80, h: 8, props: { kind: 'rect', fill: th.sectionFg } }, ...title(280, 54, { color: th.sectionFg })]
    case 'two': return [bar, ...title(56, 40), ...body(s.body, M, 170, 500, 440), ...body(s.body2, 620, 170, 500, 440)]
    case 'quote': return [bar, { type: 'text', x: M + 40, y: 180, w: W - 2 * M - 80, props: { text: `„${plain(s.body)}“`, fontSize: 38, lineHeight: 1.3, color: th.fg, fontFamily: ff } }, ...(t ? [{ type: 'subtitle', x: M + 40, y: 470, w: W - 2 * M - 80, props: { text: `– ${t}`, fontSize: 22, color: th.fg, fontFamily: ff } }] : [])]
    case 'number': return [bar, ...title(150, 120, { color: th.accent }), ...body(s.body, M, 360, W - 2 * M, 220)]
    case 'image': {
      const src = await imageData(s.image)
      return [bar, ...title(40, 36), src ? { type: 'image', x: M, y: 120, w: W - 2 * M, h: 460, props: { src, fit: 'contain', alt: plain(s.body) || t } } : { type: 'box', x: M, y: 120, w: W - 2 * M, h: 460, props: { title: 'Bild', body: s.image || '' } }, ...(s.body ? [{ type: 'subtitle', x: M, y: 600, w: W - 2 * M, props: { text: plain(s.body), fontSize: 18, color: th.fg, fontFamily: ff } }] : [])]
    }
    case 'table': return [bar, ...title(56, 40), ...tableBlocks(s.body, th)]
    // Platzhalter, den withCharts durch ein echtes PowerPoint-Diagramm ersetzt
    case 'chart': {
      const data = parseSeries(s.body)
      return [bar, ...title(56, 40), data.error ? { type: 'box', x: M, y: 150, w: W - 2 * M, h: 450, props: { title: 'Diagramm', body: data.error } } : { type: 'shape', x: M, y: 150, w: W - 2 * M, h: 460, props: { kind: 'rect', fill: CHART_MARK } }]
    }
    case 'cards': return [bar, ...title(56, 40), ...cardBlocks(s.body, th)]
    case 'timeline': return [bar, ...title(56, 40), ...timelineBlocks(s.body, th)]
    default: return [bar, ...title(56, 40), ...body(s.body, M, 170, W - 2 * M, 440)]
  }
}

const txt = (x, y, w, h, text, th, extra = {}) => ({ type: 'text', x, y, w, h, props: { text, fontSize: 18, lineHeight: 1.3, color: th.fg, fontFamily: th.ff, ...extra } })

// Tabelle: Kopfzeile in Akzent-Tönung, dünne Linien zwischen den Zeilen
function tableBlocks (md, th) {
  const rows = parseTable(md)
  if (!rows) return bodyBlocks(md, M, 170, W - 2 * M, 440, th)
  const top = 160; const avail = 470
  const rh = Math.min(64, Math.floor(avail / rows.length)); const cw = (W - 2 * M) / rows[0].length
  const fs = Math.max(11, Math.min(22, Math.round(rh * 0.36)))
  const out = [{ type: 'shape', x: M, y: top, w: W - 2 * M, h: rh, props: { kind: 'rect', fill: mix(th.accent, th.bg, 0.22) } },
    { type: 'shape', x: M, y: top + rh - 3, w: W - 2 * M, h: 3, props: { kind: 'rect', fill: th.accent } }]
  rows.forEach((r, i) => {
    const y = top + i * rh
    if (i > 1) out.push({ type: 'shape', x: M, y, w: W - 2 * M, h: 1, props: { kind: 'rect', fill: mix(th.fg, th.bg, 0.15) } })
    r.forEach((c, j) => out.push(txt(M + j * cw + 12, y + Math.max(4, (rh - fs * 1.4) / 2), cw - 24, rh - 8, plain(c), th, { fontSize: fs, ...(i === 0 ? { weight: 650 } : {}) })))
  })
  return out
}

// Karten im Raster (wie im Editor: 1–3 nebeneinander, 4 als 2×2, 7–8 als 4×2)
function cardBlocks (md, th) {
  const items = parseItems(md, 'cards')
  if (!items.length) return []
  const n = items.length
  const cols = n === 1 ? 1 : n === 2 || n === 4 ? 2 : n >= 7 ? 4 : 3
  const rowsN = Math.ceil(n / cols); const gap = 24
  const top = 160; const avail = 450
  const cw = (W - 2 * M - gap * (cols - 1)) / cols; const ch = Math.min(210, (avail - gap * (rowsN - 1)) / rowsN)
  const y0 = top + (avail - (ch * rowsN + gap * (rowsN - 1))) / 2
  const small = cols >= 4
  return items.flatMap((it, i) => {
    const x = M + (i % cols) * (cw + gap); const y = y0 + Math.floor(i / cols) * (ch + gap)
    return [
      { type: 'shape', x, y, w: cw, h: ch, props: { kind: 'rect', fill: mix(th.accent, th.bg, 0.14), radius: 14 } },
      { type: 'shape', x, y, w: cw, h: 6, props: { kind: 'rect', fill: th.accent } },
      txt(x + 22, y + 24, cw - 44, 40, plain(it.title), th, { fontSize: small ? 18 : 26, weight: 650 }),
      ...(it.text ? [txt(x + 22, y + (small ? 60 : 72), cw - 44, ch - (small ? 76 : 90), plain(it.text), th, { fontSize: small ? 14 : 20, lineHeight: 1.4 })] : [])
    ]
  })
}

// Zeitstrahl: Linie in Akzentfarbe, Punkte, darüber das Datum, darunter der Text
function timelineBlocks (md, th) {
  const items = parseItems(md, 'timeline')
  if (!items.length) return []
  const mid = 390; const n = items.length; const cw = (W - 2 * M) / n
  const out = [{ type: 'shape', x: M, y: mid - 3, w: W - 2 * M, h: 6, props: { kind: 'rect', fill: th.accent, radius: 3 } }]
  items.forEach((it, i) => {
    const x = M + i * cw
    out.push({ type: 'shape', x, y: mid - 13, w: 26, h: 26, props: { kind: 'ellipse', fill: th.bg, stroke: th.accent, strokeWidth: 6 } })
    if (it.title) out.push(txt(x, mid - 70, cw - 16, 44, plain(it.title), th, { fontSize: n > 5 ? 20 : 26, weight: 650 }))
    if (it.text) out.push(txt(x, mid + 30, cw - 16, 170, plain(it.text), th, { fontSize: n > 5 ? 14 : 18, lineHeight: 1.35 }))
  })
  return out
}

// Wiederkehrende Teile wie auf einer Masterfolie: Logo, Fußzeile, Foliennummer
function masterBlocks (th, logoSrc, layout, nr, total) {
  const fg = layout === 'title' ? th.titleFg : layout === 'section' ? th.sectionFg : th.fg
  const out = []
  if (logoSrc) {
    const lw = 200; const lh = 70
    const x = th.logoPos.endsWith('l') ? 40 : W - 40 - lw
    const y = th.logoPos.startsWith('t') ? 26 : H - 26 - lh
    out.push({ type: 'image', x, y, w: lw, h: lh, props: { src: logoSrc, fit: 'contain', alt: 'Logo' } })
  }
  const left = logoSrc && th.logoPos === 'bl' ? 260 : M
  const right = logoSrc && th.logoPos === 'br' ? W - 260 : W - M
  if (th.footer) out.push({ type: 'text', x: left, y: H - 50, w: Math.max(200, right - left - 140), h: 30, props: { text: th.footer.toUpperCase(), fontSize: 14, color: fg, fontFamily: th.ff } })
  if (th.numbers) out.push({ type: 'text', x: right - 120, y: H - 50, w: 120, h: 30, props: { text: `${nr} / ${total}`, fontSize: 14, color: fg, align: 'right', fontFamily: th.ff } })
  return out
}

export async function toPptx (slides, theme = {}) {
  const th = { ...normalizeTheme(theme) }
  th.ff = FONTS[th.font].pptx
  const list = slides.length ? slides : [{ layout: 'title', title: '' }]
  const logoSrc = th.logo ? await imageData(th.logo) : null
  const bg = { title: th.titleBg, section: th.sectionBg }
  const deck = { slides: await Promise.all(list.map(async (s, i) => ({ background: { color: bg[s.layout] || th.bg, inset: false }, blocks: [...await slideBlocks(s, th), ...masterBlocks(th, logoSrc, s.layout, i + 1, list.length)] }))) }
  let buf = Buffer.from(await new Response(deckToPptx(deck)).arrayBuffer())
  const charts = list.map((s, i) => s.layout === 'chart' ? { slide: i, data: parseSeries(s.body), type: ['bar', 'line', 'pie'].includes(s.chart) ? s.chart : 'bar' } : null).filter(c => c && !c.data.error)
  buf = withCharts(buf, charts, th)
  buf = withTheme(buf, th)
  if (list.some(s => String(s.notes || '').trim())) buf = withNotes(buf, list.map(s => plain(s.notes || '')))
  return Readable.from([buf])
}

// Design in den Master der pptx schreiben (ppt/theme/theme1.xml): Farben und Schriften.
// So passen neue Folien, die man in PowerPoint anlegt, zum Satz.
export function withTheme (buf, th) {
  const files = unzipSync(new Uint8Array(buf))
  const name = 'ppt/theme/theme1.xml'
  if (!files[name]) return buf
  const c = h => h.replace('#', '').toUpperCase()
  const set = (xml, tag, hex) => xml.replace(new RegExp(`<a:${tag}>[\\s\\S]*?</a:${tag}>`), `<a:${tag}><a:srgbClr val="${c(hex)}"/></a:${tag}>`)
  let x = strFromU8(files[name])
  x = set(x, 'dk1', th.fg); x = set(x, 'lt1', th.bg); x = set(x, 'dk2', th.titleBg); x = set(x, 'lt2', th.sectionBg); x = set(x, 'accent1', th.accent)
  x = x.replace(/(<a:(?:major|minor)Font><a:latin typeface=")[^"]*"/g, `$1${th.ff}"`)
  x = x.replace(/<a:clrScheme name="[^"]*"/, '<a:clrScheme name="CollabHub"').replace(/<a:fontScheme name="[^"]*"/, `<a:fontScheme name="${th.ff}"`)
  files[name] = strToU8(x)
  const ordered = { '[Content_Types].xml': files['[Content_Types].xml'] }
  for (const [k, v] of Object.entries(files)) if (k !== '[Content_Types].xml') ordered[k] = v
  return Buffer.from(zipSync(ordered))
}

// ---------- Sprechernotizen ----------
// Der Renderer aus Cloudflare OS schreibt keine Notizen. Wir ergänzen sie im Zip nach OOXML:
// Notizenmaster (mit eigenem Theme), je Folie eine notesSlide, Verweise in presentation.xml und den Folien.
const NS = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"'
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const CT = 'application/vnd.openxmlformats-officedocument.presentationml'
const xesc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const rels = items => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${items.map(([id, type, target]) => `<Relationship Id="${id}" Type="${REL}/${type}" Target="${target}"/>`).join('')}</Relationships>`
const sp = (id, name, type, idx, x, y, cx, cy, body = '') => `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${name}"/><p:cNvSpPr><a:spLocks noGrp="1"${type === 'sldImg' ? ' noRot="1" noChangeAspect="1"' : ''}/></p:cNvSpPr><p:nvPr><p:ph type="${type}"${idx != null ? ` idx="${idx}"` : ''}/></p:nvPr></p:nvSpPr><p:spPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom>${type === 'sldImg' ? '<a:noFill/><a:ln w="12700"><a:solidFill><a:prstClr val="black"/></a:solidFill></a:ln>' : ''}</p:spPr>${type === 'sldImg' ? '' : `<p:txBody><a:bodyPr/><a:lstStyle/>${body || '<a:p><a:endParaRPr lang="de-DE"/></a:p>'}</p:txBody>`}</p:sp>`
const tree = shapes => `<p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>${shapes}</p:spTree></p:cSld>`
const NOTES_MASTER = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:notesMaster ${NS}>${tree(sp(2, 'Folienbild', 'sldImg', 2, 381000, 685800, 6096000, 3429000) + sp(3, 'Notizen', 'body', 3, 685800, 4343400, 5486400, 4114800))}<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/></p:notesMaster>`
const notesSlide = text => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:notes ${NS}>${tree(sp(2, 'Folienbild', 'sldImg', 2, 381000, 685800, 6096000, 3429000) + sp(3, 'Notizen', 'body', 3, 685800, 4343400, 5486400, 4114800, text.split('\n').map(l => `<a:p><a:r><a:rPr lang="de-DE" dirty="0"/><a:t>${xesc(l)}</a:t></a:r></a:p>`).join('')))}<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:notes>`

export function withNotes (buf, notes) {
  const files = unzipSync(new Uint8Array(buf))
  const str = n => strFromU8(files[n])
  const put = (n, t) => { files[n] = strToU8(t) }
  // Folien in der Reihenfolge von presentation.xml
  const presRels = str('ppt/_rels/presentation.xml.rels')
  const relMap = Object.fromEntries([...presRels.matchAll(/<Relationship [^>]*Id="([^"]+)"[^>]*Target="([^"]+)"/g)].map(m => [m[1], m[2]]))
  const order = [...str('ppt/presentation.xml').matchAll(/<p:sldId [^>]*r:id="([^"]+)"/g)].map(m => relMap[m[1]])
  const ids = Object.keys(relMap).map(k => Number(k.replace(/\D/g, '')) || 0)
  const nmId = `rId${Math.max(0, ...ids) + 1}`
  files['ppt/theme/theme2.xml'] = files['ppt/theme/theme1.xml']
  put('ppt/notesMasters/notesMaster1.xml', NOTES_MASTER)
  put('ppt/notesMasters/_rels/notesMaster1.xml.rels', rels([['rId1', 'theme', '../theme/theme2.xml']]))
  put('ppt/_rels/presentation.xml.rels', presRels.replace('</Relationships>', `<Relationship Id="${nmId}" Type="${REL}/notesMaster" Target="notesMasters/notesMaster1.xml"/></Relationships>`))
  put('ppt/presentation.xml', str('ppt/presentation.xml').replace('</p:sldMasterIdLst>', `</p:sldMasterIdLst><p:notesMasterIdLst><p:notesMasterId r:id="${nmId}"/></p:notesMasterIdLst>`))
  let types = str('[Content_Types].xml').replace('</Types>', `<Override PartName="/ppt/notesMasters/notesMaster1.xml" ContentType="${CT}.notesMaster+xml"/><Override PartName="/ppt/theme/theme2.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/></Types>`)
  order.forEach((target, i) => {
    const text = String(notes[i] || '').trim()
    if (!text) return
    const slideFile = target.replace(/^.*\//, '')
    const n = i + 1
    put(`ppt/notesSlides/notesSlide${n}.xml`, notesSlide(text))
    put(`ppt/notesSlides/_rels/notesSlide${n}.xml.rels`, rels([['rId1', 'notesMaster', '../notesMasters/notesMaster1.xml'], ['rId2', 'slide', `../slides/${slideFile}`]]))
    const relPath = `ppt/slides/_rels/${slideFile}.rels`
    const sr = str(relPath)
    const next = Math.max(0, ...[...sr.matchAll(/Id="rId(\d+)"/g)].map(m => +m[1])) + 1
    put(relPath, sr.replace('</Relationships>', `<Relationship Id="rId${next}" Type="${REL}/notesSlide" Target="../notesSlides/notesSlide${n}.xml"/></Relationships>`))
    types = types.replace('</Types>', `<Override PartName="/ppt/notesSlides/notesSlide${n}.xml" ContentType="${CT}.notesSlide+xml"/></Types>`)
  })
  put('[Content_Types].xml', types)
  // [Content_Types].xml muss vorn stehen
  const ordered = { '[Content_Types].xml': files['[Content_Types].xml'], ...files }
  return Buffer.from(zipSync(ordered, { level: 6 }))
}

// ---------- Import ----------
const unxml = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&amp;/g, '&')
function paragraphs (xml) {
  const out = []
  for (const p of xml.match(/<a:p>[\s\S]*?<\/a:p>|<a:p [\s\S]*?<\/a:p>/g) || []) {
    const lvl = Number((/<a:pPr[^>]*\blvl="(\d+)"/.exec(p) || [])[1] || 0)
    const noBullet = /<a:buNone\/>/.test(p)
    const text = (p.match(/<a:t(?:\s[^>]*)?>[\s\S]*?<\/a:t>|<a:br\b/g) || []).map(t => t.startsWith('<a:br') ? '\n' : unxml(t.replace(/<a:t(?:\s[^>]*)?>|<\/a:t>/g, ''))).join('')
    // Zeilenumbrüche innerhalb eines Absatzes: jede Zeile als eigener Absatz; „•“ am Anfang = Stichpunkt
    for (const line of text.split('\n')) {
      const m = /^(\s*)[•▪◦‣-]\s+(.*)$/.exec(line)
      if (m) out.push({ text: m[2].trim(), lvl: lvl + Math.floor(m[1].length / 4), noBullet: false, marked: true })
      else if (line.trim()) out.push({ text: line.trim(), lvl, noBullet })
    }
  }
  return out
}
function shapes (xml) {
  return (xml.match(/<p:sp>[\s\S]*?<\/p:sp>|<p:sp [\s\S]*?<\/p:sp>/g) || []).map(sp => {
    const ph = /<p:ph\b([^>]*)\/?>/.exec(sp)
    const type = ph ? ((/type="(\w+)"/.exec(ph[1]) || [])[1] || 'body') : null
    const y = Number((/<a:off x="-?\d+" y="(-?\d+)"/.exec(sp) || [])[1] || 0)
    const x = Number((/<a:off x="(-?\d+)"/.exec(sp) || [])[1] || 0)
    return { type, x, y, paras: paragraphs(sp) }
  }).filter(s => s.paras.length)
}
const asMd = (paras, bullets) => paras.map(p => (bullets && !p.noBullet) || p.marked ? `${'  '.repeat(p.lvl)}- ${p.text}` : p.text).join('\n')

// saveImage(bytes, ext) -> URL (optional): übernimmt das erste Bild einer Folie als Folie „Bild“.
export function fromPptx (buf, { saveImage } = {}) {
  const files = unzipSync(new Uint8Array(buf), { filter: f => /^ppt\/(theme\/theme1\.xml|presentation\.xml|_rels\/presentation\.xml\.rels|slides\/slide\d+\.xml|slides\/_rels\/slide\d+\.xml\.rels|notesSlides\/notesSlide\d+\.xml)$/.test(f.name) || (!!saveImage && /^ppt\/media\/[^/]+\.(png|jpe?g|gif)$/i.test(f.name) && f.originalSize < 8_000_000) })
  const read = n => files[n] ? strFromU8(files[n]) : ''
  const rels = Object.fromEntries([...read('ppt/_rels/presentation.xml.rels').matchAll(/<Relationship\b[^>]*\bId="([^"]+)"[^>]*\bTarget="([^"]+)"/g)].map(m => [m[1], m[2]]))
  const order = [...read('ppt/presentation.xml').matchAll(/<p:sldId\b[^>]*r:id="([^"]+)"/g)].map(m => 'ppt/' + rels[m[1]].replace(/^\/?ppt\//, '').replace(/^\.\.\//, ''))
  const notes = []
  const slideH = Number((/<p:sldSz\b[^>]*cy="(\d+)"/.exec(read('ppt/presentation.xml')) || [])[1]) || 6858000
  let images = 0; let taken = 0
  const slides = order.map(path => {
    const xml = read(path)
    const relXml = read(path.replace('slides/', 'slides/_rels/') + '.rels')
    // Logos aus unserem Export (descr="Logo") sind Teil des Designs, kein Folienbild
    const pics = (xml.match(/<p:pic>[\s\S]*?<\/p:pic>/g) || []).filter(p => !/descr="Logo"/.test(p))
    images += pics.length
    // Erstes Bild der Folie (r:embed -> ../media/imageN.ext)
    let picUrl = null
    if (saveImage && pics.length) {
      const rid = (/r:embed="([^"]+)"/.exec(pics[0]) || [])[1]
      const target = rid && (new RegExp(`Id="${rid}"[^>]*Target="([^"]+)"|Target="([^"]+)"[^>]*Id="${rid}"`).exec(relXml) || [])
      const t = target && (target[1] || target[2])
      const name = t && 'ppt/media/' + t.replace(/^.*\/media\//, '')
      if (name && files[name]) picUrl = saveImage(Buffer.from(files[name]), name.split('.').pop())
    }
    const notesPath = (/Target="\.\.\/notesSlides\/(notesSlide\d+\.xml)"/.exec(relXml) || [])[1]
    const noteText = notesPath ? shapes(read('ppt/notesSlides/' + notesPath)).filter(s => s.type === 'body').map(s => s.paras.map(p => p.text).join('\n')).join('\n') : ''
    // Fußzeile und Foliennummer aus unserem Export (unterster Rand, kurz) nicht als Inhalt übernehmen
    const sh = shapes(xml).filter(x => !(x.type == null && x.y > slideH * 0.91 && x.paras.map(p => p.text).join(' ').length <= 90))
    const titleSh = sh.find(s => s.type === 'title' || s.type === 'ctrTitle')
    const sub = sh.find(s => s.type === 'subTitle')
    const bodies = sh.filter(s => s !== titleSh && s !== sub && s.type !== 'sldNum' && s.type !== 'dt' && s.type !== 'ftr').sort((a, b) => a.x - b.x || a.y - b.y)
    const title = titleSh ? titleSh.paras.map(p => p.text).join(' ') : ''
    const base = { title, notes: noteText }
    // Folie mit Bild und wenig Text -> Layout „Bild“, Text wird Bildunterschrift
    if (picUrl && titleSh?.type !== 'ctrTitle') {
      const caption = [sub, ...bodies].filter(Boolean).flatMap(b => b.paras.map(p => p.text)).join(' ')
      if (caption.length <= 240) { taken++; return { ...base, layout: 'image', image: picUrl, body: caption } }
    }
    if (titleSh?.type === 'ctrTitle' || (sub && !bodies.length)) return { ...base, layout: 'title', body: sub ? asMd(sub.paras, false) : '' }
    // Zwei Textblöcke nebeneinander (ähnliche Höhe, deutlich versetzt) -> zwei Spalten
    if (bodies.length === 2 && Math.abs(bodies[0].y - bodies[1].y) < 400000 && Math.abs(bodies[0].x - bodies[1].x) > 3000000) return { ...base, layout: 'two', body: asMd(bodies[0].paras, false), body2: asMd(bodies[1].paras, false) }
    // Titel weit unten (z. B. Titelfolie oder Kapitel): Titel-Layout bzw. Kapitel
    if (titleSh && titleSh.y > 1_800_000 && bodies.length <= 1) return bodies.length ? { ...base, layout: 'title', body: asMd(bodies[0].paras, false) } : { ...base, layout: 'section', body: '' }
    if (!bodies.length) return { ...base, layout: 'section', body: '' }
    const all = bodies.flatMap(b => b.paras)
    return { ...base, layout: 'text', body: asMd(all, all.length > 1 && bodies.some(b => b.type)) }
  })
  if (taken) notes.push(`${taken} Bild(er) als Folie „Bild“ übernommen.`)
  if (images > taken) notes.push(`${images - taken} Bild(er) wurden nicht übernommen (nur ein Bild je Folie, und nur auf Folien mit wenig Text).`)
  // Design aus dem Master übernehmen (Farben, Schriftart)
  const th = themeFromOoxml(read('ppt/theme/theme1.xml'))
  if (th) notes.push(`Design aus der Vorlage übernommen (Farben${th.fontName ? `, Schrift ähnlich „${th.fontName}“` : ''}).`)
  return { slides, notes, theme: th?.theme || null }
}
