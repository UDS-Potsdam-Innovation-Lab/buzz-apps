// Folien-Design (wie ein Master): gilt für alle Folien eines Satzes.
// Gespeichert als Y.Map 'theme' im Dokument (live für alle), genutzt von Editor, Präsentieren, PDF, PPTX und MCP.

export const FONTS = {
  sans: { label: 'Serifenlos', css: 'Geist, system-ui, -apple-system, "Segoe UI", sans-serif', pptx: 'Arial' },
  serif: { label: 'Serif', css: 'Georgia, Cambria, "Times New Roman", serif', pptx: 'Georgia' },
  rounded: { label: 'Gerundet', css: 'ui-rounded, "SF Pro Rounded", "Nunito", system-ui, sans-serif', pptx: 'Arial Rounded MT Bold' },
  mono: { label: 'Schreibmaschine', css: '"Geist Mono", ui-monospace, Menlo, monospace', pptx: 'Courier New' }
}
export const LOGO_POS = { tr: 'oben rechts', tl: 'oben links', br: 'unten rechts', bl: 'unten links' }

// Farben: bg/fg normale Folien, accent (Linien, große Zahl, Leiste), title*/section* Titel- und Kapitelfolien
export const COLOR_FIELDS = [
  ['bg', 'Hintergrund'], ['fg', 'Text'], ['accent', 'Akzent'],
  ['titleBg', 'Titelfolie: Hintergrund'], ['titleFg', 'Titelfolie: Text'],
  ['sectionBg', 'Kapitel: Hintergrund'], ['sectionFg', 'Kapitel: Text']
]

export const PRESETS = {
  minze: { label: 'Minze', bg: '#fafafa', fg: '#191919', accent: '#3fb68b', titleBg: '#191919', titleFg: '#fafafa', sectionBg: '#7ddcbc', sectionFg: '#191919', font: 'sans' },
  klassisch: { label: 'Klassisch', bg: '#ffffff', fg: '#1c2433', accent: '#1f4e8c', titleBg: '#1f4e8c', titleFg: '#ffffff', sectionBg: '#e8eef7', sectionFg: '#1f4e8c', font: 'serif' },
  nacht: { label: 'Nacht', bg: '#14161a', fg: '#eceef2', accent: '#8ab4ff', titleBg: '#0b0c0e', titleFg: '#ffffff', sectionBg: '#262a33', sectionFg: '#8ab4ff', font: 'sans' },
  papier: { label: 'Papier', bg: '#f6f1e7', fg: '#2b2622', accent: '#c0532b', titleBg: '#2b2622', titleFg: '#f6f1e7', sectionBg: '#e9dcc4', sectionFg: '#2b2622', font: 'serif' },
  kontrast: { label: 'Kontrast', bg: '#ffffff', fg: '#000000', accent: '#000000', titleBg: '#ffd60a', titleFg: '#000000', sectionBg: '#000000', sectionFg: '#ffd60a', font: 'sans' }
}
export const DEFAULT_PRESET = 'minze'

const HEX = /^#[0-9a-f]{6}$/i
const hex = v => (typeof v === 'string' && HEX.test(v.trim()) ? v.trim().toLowerCase() : null)
// Logo: eigene Medien oder https
const safeLogo = v => (typeof v === 'string' && /^(https:\/\/|http:\/\/localhost(:\d+)?\/media\/)[^\s"'<>]{1,500}$/.test(v) ? v : '')

// Vollständiges, geprüftes Design aus (teilweisen) Angaben
export function normalizeTheme (t = {}) {
  const base = PRESETS[t.preset] || PRESETS[DEFAULT_PRESET]
  // preset: Name der Vorlage oder 'eigen', sobald Farben/Schrift selbst gewählt sind
  const out = { preset: PRESETS[t.preset] || t.preset === 'eigen' ? t.preset : DEFAULT_PRESET }
  for (const [k] of COLOR_FIELDS) out[k] = hex(t[k]) || base[k]
  out.font = FONTS[t.font] ? t.font : base.font
  out.logo = safeLogo(t.logo)
  out.logoPos = LOGO_POS[t.logoPos] ? t.logoPos : 'tr'
  out.footer = String(t.footer ?? '').replace(/[\r\n]+/g, ' ').slice(0, 80)
  out.numbers = t.numbers === true || t.numbers === 'true'
  return out
}

// Vorlage wählen: setzt Farben und Schrift, behält Logo, Fußzeile, Nummern
export const applyPreset = (t, preset) => normalizeTheme({ ...t, ...(PRESETS[preset] || {}), preset })

// Kontrast nach WCAG 2.x
function lum (h) {
  const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
}
export function contrast (a, b) {
  if (!hex(a) || !hex(b)) return 21
  const [x, y] = [lum(hex(a)), lum(hex(b))].sort((p, q) => q - p)
  return (x + 0.05) / (y + 0.05)
}
// Hinweise für schwer lesbare Kombinationen (Text unter 4,5:1, Akzent unter 3:1)
export function contrastWarnings (t) {
  const n = normalizeTheme(t)
  const w = []
  const check = (fg, bg, min, label) => { const c = contrast(n[fg], n[bg]); if (c < min) w.push(`${label}: Kontrast ${c.toFixed(1).replace('.', ',')}:1 (mindestens ${String(min).replace('.', ',')}:1)`) }
  check('fg', 'bg', 4.5, 'Text auf Hintergrund')
  check('titleFg', 'titleBg', 4.5, 'Titelfolie')
  check('sectionFg', 'sectionBg', 4.5, 'Kapitel')
  check('accent', 'bg', 3, 'Akzent auf Hintergrund')
  return w
}

// CSS-Variablen für .slide
export function themeStyle (t) {
  const n = normalizeTheme(t)
  return `--t-bg:${n.bg};--t-fg:${n.fg};--t-accent:${n.accent};--t-title-bg:${n.titleBg};--t-title-fg:${n.titleFg};--t-section-bg:${n.sectionBg};--t-section-fg:${n.sectionFg};--t-font:${FONTS[n.font].css}`
}

// Aus einer PowerPoint-Vorlage (ppt/theme/theme1.xml): Farben und Schrift
export function themeFromOoxml (xml) {
  if (!xml) return null
  const clr = name => {
    const m = new RegExp(`<a:${name}>\\s*<a:(?:srgbClr val="([0-9A-Fa-f]{6})"|sysClr[^>]*lastClr="([0-9A-Fa-f]{6})")`).exec(xml)
    return m ? '#' + (m[1] || m[2]).toLowerCase() : null
  }
  const dk1 = clr('dk1'); const lt1 = clr('lt1'); const dk2 = clr('dk2'); const lt2 = clr('lt2'); const accent = clr('accent1')
  if (!dk1 && !lt1 && !accent) return null
  const major = (/<a:majorFont>\s*<a:latin typeface="([^"]*)"/.exec(xml) || [])[1] || ''
  const font = /mono|courier|consol/i.test(major) ? 'mono' : /rounded|nunito|quicksand/i.test(major) ? 'rounded' : /serif|times|georgia|cambria|garamond|palatino|book/i.test(major) && !/sans/i.test(major) ? 'serif' : 'sans'
  const t = {
    preset: DEFAULT_PRESET, bg: lt1 || '#ffffff', fg: dk1 || '#000000', accent: accent || dk2 || '#3fb68b',
    titleBg: dk2 || dk1 || '#191919', titleFg: lt1 || '#ffffff', sectionBg: lt2 || accent || '#eeeeee', sectionFg: dk2 || dk1 || '#191919', font
  }
  // Kapitel unlesbar? Dann Akzent als Hintergrund mit passendem Text
  if (contrast(t.sectionFg, t.sectionBg) < 4.5) { t.sectionBg = t.accent; t.sectionFg = contrast('#ffffff', t.accent) >= contrast('#000000', t.accent) ? '#ffffff' : '#000000' }
  if (contrast(t.titleFg, t.titleBg) < 4.5) t.titleFg = contrast('#ffffff', t.titleBg) >= contrast('#000000', t.titleBg) ? '#ffffff' : '#000000'
  t.preset = 'eigen'
  return { theme: normalizeTheme(t), fontName: major }
}
