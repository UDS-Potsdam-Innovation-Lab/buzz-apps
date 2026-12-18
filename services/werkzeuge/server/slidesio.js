// Folien als PowerPoint exportieren und importieren.
// Export: PPTX-Renderer aus Cloudflare OS (Apache-2.0, server/vendor/cf-pptx.js), unsere Layouts als Blöcke.
// Import: wie in nod (n8n, Apache-2.0) die pptx entpacken und Texte je Platzhalter lesen.
import { Readable } from 'node:stream'
import { unzipSync, strFromU8 } from 'fflate'
import { deckToPptx } from './vendor/cf-pptx.js'

const W = 1200; const M = 80
const ACCENT = '#3fb68b'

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

function bodyBlocks (md, x, y, w, h) {
  if (!String(md || '').trim()) return []
  // Stichpunkte als Text mit „•“: größer und in unserer Farbe statt der festen Liste des Renderers
  const text = isList(md)
    ? String(md).split('\n').filter(l => l.trim()).map(l => `${'    '.repeat(Math.floor((/^\s*/.exec(l)[0].length) / 2))}•  ${plain(l)}`).join('\n')
    : plain(md)
  return [{ type: 'text', x, y, w, h, props: { text, fontSize: w < 700 ? 24 : 28, lineHeight: 1.5, color: '#1d1d1f' } }]
}

async function slideBlocks (s) {
  const t = s.title || ''
  const bar = { type: 'shape', x: 0, y: 0, w: W, h: 10, props: { kind: 'rect', fill: ACCENT } }
  const title = (y, fontSize, extra = {}) => t ? [{ type: 'title', x: M, y, w: W - 2 * M, props: { text: t, fontSize, weight: 650, color: '#111111', ...extra } }] : []
  switch (s.layout) {
    // wie in der Oberfläche: Titelfolie dunkel, Kapitel in Mint
    case 'title': return [...title(240, 64, { color: '#ffffff' }), ...(s.body ? [{ type: 'subtitle', x: M, y: 400, w: W - 2 * M, props: { text: plain(s.body), fontSize: 26, color: '#e6e6e6' } }] : [])]
    case 'section': return [{ type: 'shape', x: M, y: 250, w: 80, h: 8, props: { kind: 'rect', fill: '#111111' } }, ...title(280, 54)]
    case 'two': return [bar, ...title(56, 40), ...bodyBlocks(s.body, M, 170, 500, 440), ...bodyBlocks(s.body2, 620, 170, 500, 440)]
    case 'quote': return [bar, { type: 'text', x: M + 40, y: 180, w: W - 2 * M - 80, props: { text: `„${plain(s.body)}“`, fontSize: 38, lineHeight: 1.3, color: '#111111' } }, ...(t ? [{ type: 'subtitle', x: M + 40, y: 470, w: W - 2 * M - 80, props: { text: `– ${t}`, fontSize: 22, color: '#555555' } }] : [])]
    case 'number': return [bar, ...title(150, 120, { color: ACCENT }), ...bodyBlocks(s.body, M, 360, W - 2 * M, 220)]
    case 'image': {
      const src = await imageData(s.image)
      return [bar, ...title(40, 36), src ? { type: 'image', x: M, y: 120, w: W - 2 * M, h: 460, props: { src, fit: 'contain', alt: plain(s.body) || t } } : { type: 'box', x: M, y: 120, w: W - 2 * M, h: 460, props: { title: 'Bild', body: s.image || '' } }, ...(s.body ? [{ type: 'subtitle', x: M, y: 600, w: W - 2 * M, props: { text: plain(s.body), fontSize: 18, color: '#555555' } }] : [])]
    }
    default: return [bar, ...title(56, 40), ...bodyBlocks(s.body, M, 170, W - 2 * M, 440)]
  }
}

export async function toPptx (slides) {
  const bg = { title: '#151515', section: '#7ddcbc' }
  const deck = { slides: await Promise.all((slides.length ? slides : [{ layout: 'title', title: '' }]).map(async s => ({ background: { color: bg[s.layout] || '#ffffff', inset: false }, blocks: await slideBlocks(s) }))) }
  return Readable.fromWeb(deckToPptx(deck))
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

export function fromPptx (buf) {
  const files = unzipSync(new Uint8Array(buf), { filter: f => /^ppt\/(presentation\.xml|_rels\/presentation\.xml\.rels|slides\/slide\d+\.xml|slides\/_rels\/slide\d+\.xml\.rels|notesSlides\/notesSlide\d+\.xml)$/.test(f.name) })
  const read = n => files[n] ? strFromU8(files[n]) : ''
  const rels = Object.fromEntries([...read('ppt/_rels/presentation.xml.rels').matchAll(/<Relationship\b[^>]*\bId="([^"]+)"[^>]*\bTarget="([^"]+)"/g)].map(m => [m[1], m[2]]))
  const order = [...read('ppt/presentation.xml').matchAll(/<p:sldId\b[^>]*r:id="([^"]+)"/g)].map(m => 'ppt/' + rels[m[1]].replace(/^\/?ppt\//, '').replace(/^\.\.\//, ''))
  const notes = []
  let images = 0
  const slides = order.map(path => {
    const xml = read(path)
    images += (xml.match(/<p:pic>/g) || []).length
    const relXml = read(path.replace('slides/', 'slides/_rels/') + '.rels')
    const notesPath = (/Target="\.\.\/notesSlides\/(notesSlide\d+\.xml)"/.exec(relXml) || [])[1]
    const noteText = notesPath ? shapes(read('ppt/notesSlides/' + notesPath)).filter(s => s.type === 'body').map(s => s.paras.map(p => p.text).join('\n')).join('\n') : ''
    const sh = shapes(xml)
    const titleSh = sh.find(s => s.type === 'title' || s.type === 'ctrTitle')
    const sub = sh.find(s => s.type === 'subTitle')
    const bodies = sh.filter(s => s !== titleSh && s !== sub && s.type !== 'sldNum' && s.type !== 'dt' && s.type !== 'ftr').sort((a, b) => a.x - b.x || a.y - b.y)
    const title = titleSh ? titleSh.paras.map(p => p.text).join(' ') : ''
    const base = { title, notes: noteText }
    if (titleSh?.type === 'ctrTitle' || (sub && !bodies.length)) return { ...base, layout: 'title', body: sub ? asMd(sub.paras, false) : '' }
    // Zwei Textblöcke nebeneinander (ähnliche Höhe, deutlich versetzt) -> zwei Spalten
    if (bodies.length === 2 && Math.abs(bodies[0].y - bodies[1].y) < 400000 && Math.abs(bodies[0].x - bodies[1].x) > 3000000) return { ...base, layout: 'two', body: asMd(bodies[0].paras, false), body2: asMd(bodies[1].paras, false) }
    // Titel weit unten (z. B. Titelfolie oder Kapitel): Titel-Layout bzw. Kapitel
    if (titleSh && titleSh.y > 1_800_000 && bodies.length <= 1) return bodies.length ? { ...base, layout: 'title', body: asMd(bodies[0].paras, false) } : { ...base, layout: 'section', body: '' }
    if (!bodies.length) return { ...base, layout: 'section', body: '' }
    const all = bodies.flatMap(b => b.paras)
    return { ...base, layout: 'text', body: asMd(all, all.length > 1 && bodies.some(b => b.type)) }
  })
  if (images) notes.push(`${images} Bild(er) wurden nicht übernommen; Bilder bitte als Folie „Bild“ mit https-Adresse einfügen.`)
  return { slides, notes }
}
