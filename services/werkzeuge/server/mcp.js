// MCP-Werkzeuge. Jeder Aufruf läuft als Agent im Auftrag einer Person und hat höchstens deren Rechte.
import fs from 'node:fs'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import { person, principalOf, personByEmail, humans, save, newId } from './store.js'
import { PUBLIC_URL, createEmbedToken } from './auth.js'
import * as docs from './docs.js'
import * as audit from './audit.js'
import { computeAll, display, parseRef, colName, spills } from '../shared/formula.js'
import * as sheetio from './sheetio.js'
import * as slidesio from './slidesio.js'
import { saveMedia } from './media.js'
import { chartData, pivotTable, pivotText, cleanView, CHART_TYPES, AGGREGATES, MAX_VIEWS } from '../shared/analysis.js'
import { APP_BASE, APP_GUIDE } from '../shared/app-guide.js'
import { normalizeTheme, applyPreset, contrastWarnings, PRESETS, FONTS, LOGO_POS } from '../shared/theme.js'
import { paginate, order, decodeCursor, encodeCursor, DEFAULT_LIMIT, MAX_LIMIT } from '../shared/page.js'

const ok = (data, extra = {}) => ({ content: [{ type: 'text', text: typeof data === 'string' ? data : JSON.stringify(data, null, 2) }], ...extra })
const fail = (msg) => ({ content: [{ type: 'text', text: msg }], isError: true })
const link = id => `${PUBLIC_URL}/d/${id}`
const UI = 'ui://werkzeuge/view.html'
const UI_MIME = 'text/html;profile=mcp-app'
const KIND = z.enum(['text', 'sheet', 'slides', 'app'])
const LAYOUTS = ['title', 'section', 'text', 'two', 'quote', 'number', 'image', 'table', 'chart', 'cards', 'timeline']

const HOW = {
  text: 'Markdown. Ändern mit replace_section, edit, insert oder write.',
  sheet: 'Zellen "A1" -> Wert oder Formel. Rund 140 Funktionen wie in Excel (SUM, AVERAGE, IF, IFERROR, VLOOKUP, INDEX/MATCH, SUMIFS, COUNTIFS, TEXT, DATE, …), englisch mit Komma (=IF(A1>5,"ja","nein")) oder deutsch mit Semikolon (=WENN(A1>5;"ja";"nein"), =SUMME(B2:B9)). & verbindet Text. Ändern mit sheet_set; Diagramme und Pivot-Tabellen mit sheet_view; Export/Import mit export_table/import_table.',
  slides: `Folien mit layout (${LAYOUTS.join(', ')}), title, body (Markdown, bei text: Stichpunkte), body2 (rechte Spalte bei two), image (https-URL), chart (bar | line | pie bei Layout chart), notes (Sprechernotizen). Daten-Layouts: table = Markdown-Tabelle in body, chart = je Zeile „Bezeichnung: Zahl“ oder Markdown-Tabelle in body, cards = Liste „- **Titel** Text“, timeline = Liste „- 2025: Text“; from_sheet holt body aus einer CollabHub-Tabelle. Ändern mit slides_edit. Design für alle Folien (Farben, Schrift, Logo, Fußzeile, Nummern) mit slides_theme.`,
  app: 'Eine HTML-Datei (mit <style> und <script>), läuft abgeschottet wie ein Claude-Artefakt. Gemeinsamer Speicher für alle, die die App offen haben: await collabhub.get(key), await collabhub.set(key, value), collabhub.onChange(fn); pro Person collabhub.mine.get/set; KI collabhub.llm.complete(prompt); Werkzeuge collabhub.tools.call(name, args), vorher in <meta name="collabhub-tools" content="list,read"> erklären. Kein Netzwerkzugriff nach außen. Vor dem Bauen app_guide lesen (Regeln + Grundgerüst hell/dunkel). Ändern mit write oder edit.'
}

// ---------- Hilfen ----------
function headings (md) {
  const out = []
  let pos = 0
  let fence = false
  for (const line of md.split('\n')) {
    if (/^\s*(```|~~~)/.test(line)) fence = !fence
    const m = !fence && /^(#{1,6})\s+(.*)$/.exec(line)
    if (m) out.push({ level: m[1].length, text: m[2].trim(), start: pos, end: pos + line.length })
    pos += line.length + 1
  }
  return out
}
function findSection (md, heading) {
  const hs = headings(md)
  const want = heading.replace(/^#+\s*/, '').trim().toLowerCase()
  const i = hs.findIndex(h => h.text.toLowerCase() === want)
  if (i < 0) return null
  const h = hs[i]
  const next = hs.slice(i + 1).find(n => n.level <= h.level)
  return { heading: h, bodyStart: Math.min(h.end + 1, md.length), end: next ? next.start : md.length }
}
// Auswertungen (Diagramme, Pivots) mit ihrem aktuellen Ergebnis, für Agenten lesbar
export function viewsView (cells, views, vals = computeAll(cells)) {
  return views.map(v => v.kind === 'pivot'
    ? { ...v, ergebnis: pivotText(pivotTable(vals, v)) }
    : { ...v, daten: (d => d.error || d.series.map(s => `${s.name}: ${s.values.map((x, i) => `${d.labels[i]}=${x ?? '–'}`).join(', ')}`).join('\n'))(chartData(vals, v)) })
}
// Tabelle als Text für Agenten. Grenzen aus den berechneten Werten, damit übergelaufene
// Ergebnisse (FILTER, SORTIEREN …) mit drin sind. range (z. B. "A1:F200") liest nur einen Ausschnitt;
// ohne range höchstens MAX_ROWS Zeilen, der Rest wird mit Hinweis weggelassen.
const MAX_ROWS = 500
export function parseRange (range) {
  const [a, b] = String(range || '').split(':')
  const p = parseRef(a); const q = parseRef(b || a)
  if (!p || !q) return null
  return { c0: Math.min(p[0], q[0]), r0: Math.min(p[1], q[1]), c1: Math.max(p[0], q[0]), r1: Math.max(p[1], q[1]) }
}
export function sheetView (cells, views = [], { range } = {}) {
  const vals = computeAll(cells)
  let maxC = -1; let maxR = -1
  for (const k of [...Object.keys(cells), ...Object.keys(vals)]) { const r = parseRef(k); if (r) { maxC = Math.max(maxC, r[0]); maxR = Math.max(maxR, r[1]) } }
  const want = range ? parseRange(range) : null
  if (range && !want) throw new Error(`Ungültiger Bereich „${range}“. Beispiel: A1:F200`)
  const c0 = want ? want.c0 : 0; const r0 = want ? want.r0 : 0
  const c1 = want ? Math.min(want.c1, maxC) : maxC
  let r1 = want ? Math.min(want.r1, maxR) : maxR
  let rest = 0
  if (!want && r1 + 1 > MAX_ROWS) { rest = r1 + 1 - MAX_ROWS; r1 = MAX_ROWS - 1 }
  const inside = k => { const r = parseRef(k); return r && r[0] >= c0 && r[0] <= c1 && r[1] >= r0 && r[1] <= r1 }
  const rows = []
  if (c1 >= c0 && r1 >= r0) {
    rows.push(['', ...Array.from({ length: c1 - c0 + 1 }, (_, i) => colName(c0 + i))].join(' | '))
    for (let r = r0; r <= r1; r++) rows.push([String(r + 1), ...Array.from({ length: c1 - c0 + 1 }, (_, i) => display(vals[colName(c0 + i) + (r + 1)] ?? ''))].join(' | '))
  }
  const own = Object.fromEntries(Object.entries(cells).filter(([k]) => inside(k)))
  const formulas = Object.fromEntries(Object.entries(own).filter(([, v]) => String(v).startsWith('=')))
  const out = { tabelle: rows.join('\n'), formeln: formulas, zellen: own }
  const sp = spills(vals)
  if (Object.keys(sp).length) out.ueberlauf = { hinweis: 'Diese Bereiche füllt eine Formel automatisch (Überlauf). Nicht hineinschreiben, sonst entsteht #SPILL!.', bereiche: sp }
  if (want || rest) out.bereich = `${colName(c0)}${r0 + 1}:${colName(Math.max(c1, c0))}${Math.max(r1, r0) + 1}`
  if (maxR >= 0) out.groesse = `${colName(Math.max(maxC, 0))}${maxR + 1}`
  if (rest) out.weitere_zeilen = `${rest} weitere Zeilen nicht gezeigt. Mit read und range (z. B. "A${MAX_ROWS + 1}:${colName(Math.max(maxC, 0))}${Math.min(maxR + 1, MAX_ROWS * 2)}") weiterlesen.`
  if (views.length) out.auswertungen = viewsView(cells, views, vals)
  return out
}
function content (room, opts = {}) {
  if (room.kind === 'sheet') return sheetView(room.cells.toJSON(), room.views.toArray(), opts)
  if (room.kind === 'slides') return { design: normalizeTheme(room.theme.toJSON()), folien: room.slides.toArray().map((m, i) => ({ nr: i + 1, ...m.toJSON() })) }
  if (room.kind === 'app') return { code: room.text.toString(), daten: room.data.toJSON() }
  const md = room.text.toString()
  return { gliederung: headings(md).map(h => `${'#'.repeat(h.level)} ${h.text}`), markdown: md }
}

// Oberfläche für MCP Apps: dieselbe Bündel-Datei wie im Browser, eingebettet
let viewHtml = null
function view () {
  if (viewHtml && process.env.NODE_ENV === 'production') return viewHtml
  const dist = new URL('../dist/', import.meta.url)
  const css = fs.readFileSync(new URL('app.css', dist), 'utf8').replace(/url\(fonts\//g, `url(${PUBLIC_URL}/static/fonts/`)
  const js = fs.readFileSync(new URL('view.js', dist), 'utf8')
  viewHtml = `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style></head>` +
    `<body class="embed"><div id="root"><p class="muted" style="padding:16px">Werkzeug wird geladen…</p></div><script type="module">${js.replace(/<\/script/gi, '<\\/script')}</script></body></html>`
  return viewHtml
}

// Nur lesende Werkzeuge: Clients dürfen sie ohne Rückfrage erlauben, sie landen nicht im Protokoll
const READ = new Set(['whoami', 'list', 'read', 'open', 'history', 'search', 'activity', 'export_table', 'export_slides', 'app_guide'])
const DESTRUCTIVE = new Set(['write', 'restore'])

export function buildServer (actor, { via = 'mcp' } = {}) {
  const server = new McpServer({ name: 'collabhub', title: 'KI-CollabHub', version: '0.2.0' }, {
    instructions: 'KI-CollabHub: gemeinsame Werkzeuge für Menschen und Agenten: Texte, Tabellen, Folien und Apps (wie Claude-Artefakte). ' +
      'Alles ist live geteilt: Menschen sehen im Browser deinen Namen und was du gerade änderst. Lies vor dem Ändern (read), ändere gezielt ' +
      'statt alles zu ersetzen, und nutze comment für Rückfragen. Mit open zeigst du ein Werkzeug direkt im Chat an (wo der Client das kann); ' +
      'nenne Menschen sonst den Link.'
  })
  const principal = principalOf(actor)
  const need = (id, kinds) => {
    const meta = docs.getMeta(id)
    if (!meta || !docs.canAccess(actor, meta)) throw new Error(`Dokument ${id} nicht gefunden oder kein Zugriff`)
    if (kinds && !kinds.includes(docs.kindOf(meta))) throw new Error(`Dieses Werkzeug passt nicht zu „${docs.KINDS[docs.kindOf(meta)].label}“. ${HOW[docs.kindOf(meta)]}`)
    return meta
  }
  // handlers: dieselben Werkzeuge für Apps (/api/tool), mit Prüfung der Eingaben
  const handlers = {}
  server.handlers = handlers
  const tool = (name, description, schema, fn, extra = {}) => {
    const run = async (args) => {
      let r
      try { r = await fn(args) } catch (e) { r = fail(e.message) }
      const writes = !READ.has(name) && !(name === 'app_data' && !args?.set)
      if (writes) {
        const doc = args?.id || r?._meta?.['werkzeuge/embed']?.id
        // gemeinsam: ein Agent ändert, während ein Mensch im Dokument ist, oder ein Mensch arbeitet über die App im Agenten-Chat
        const humanHere = doc && docs.presence(doc).some(u => u.kind !== 'agent')
        const who = via === 'embed' ? 'both' : actor.kind === 'agent' ? (humanHere ? 'both' : 'agent') : 'human'
        audit.log(actor, { tool: name, doc, via, who, ok: !r?.isError, note: r?.isError ? r.content?.[0]?.text : undefined })
      }
      return r
    }
    const obj = z.object(schema)
    handlers[name] = async (args) => { const p = obj.safeParse(args); return p.success ? run(p.data) : fail(`Ungültige Eingabe: ${p.error.issues.map(i => `${i.path.join('.')} ${i.message}`).join('; ')}`) }
    const annotations = { readOnlyHint: READ.has(name), destructiveHint: DESTRUCTIVE.has(name), openWorldHint: false }
    return server.registerTool(name, { description, inputSchema: schema, annotations, ...extra }, run)
  }
  const opened = (meta, text) => ok(text, {
    structuredContent: { id: meta.id, kind: docs.kindOf(meta), title: meta.title, link: link(meta.id) },
    _meta: { 'werkzeuge/embed': { base: PUBLIC_URL, id: meta.id, kind: docs.kindOf(meta), token: createEmbedToken(actor, meta.id) } }
  })
  const withUi = { _meta: { ui: { resourceUri: UI }, 'ui/resourceUri': UI } }

  server.registerResource('werkzeuge-view', UI, { mimeType: UI_MIME, description: 'Live-Ansicht eines Werkzeugs (Text, Tabelle, Folien, App)' }, async () => ({
    contents: [{
      uri: UI,
      mimeType: UI_MIME,
      text: view(),
      _meta: { ui: { prefersBorder: true, csp: { connectDomains: [PUBLIC_URL, PUBLIC_URL.replace(/^http/, 'ws')], resourceDomains: ['https:'] } } }
    }]
  }))

  tool('whoami', 'Zeigt, als wer du hier arbeitest und für wen.', {}, async () =>
    ok({ du: actor.name, art: actor.kind, im_auftrag_von: principal?.name, oberflaeche: PUBLIC_URL }))

  const PAGE = {
    limit: z.number().int().min(1).max(MAX_LIMIT).optional().describe(`Höchstens so viele (Standard ${DEFAULT_LIMIT}, max. ${MAX_LIMIT})`),
    cursor: z.string().max(200).optional().describe('Für die nächste Seite: next aus der vorigen Antwort')
  }
  tool('list', 'Listet Texte, Tabellen, Folien und Apps, auf die du Zugriff hast, zuletzt geänderte zuerst. Seitenweise: gibt next zurück, wenn es mehr gibt (dann mit cursor weiterlesen).', { kind: KIND.optional(), ...PAGE }, async ({ kind, limit, cursor }) => {
    const page = paginate(docs.listDocs(actor).filter(m => !kind || docs.kindOf(m) === kind), { limit, cursor })
    return ok({
      eintraege: page.items.map(m => ({
        id: m.id, art: docs.kindOf(m), titel: m.title, besitzer: person(m.owner)?.name, fuer_alle: m.team,
        geaendert: new Date(m.updated).toISOString(), gerade_da: docs.presence(m.id).map(u => u.name), link: link(m.id)
      })),
      gesamt: page.total,
      next: page.next
    })
  })

  tool('create', 'Legt ein Werkzeug an und zeigt es an. Arten: text (Markdown), sheet (Tabelle mit Formeln), slides (Folien), app (HTML-App wie ein Claude-Artefakt). Besitzer ist die Person, für die du arbeitest.', {
    kind: KIND,
    title: z.string(),
    markdown: z.string().optional().describe('text: Anfangsinhalt'),
    cells: z.record(z.string(), z.union([z.string(), z.number()])).optional().describe('sheet: {"A1":"Name","B1":"=SUMME(B2:B9)"}'),
    slides: z.array(z.object({ layout: z.enum(LAYOUTS).optional(), title: z.string().optional(), body: z.string().optional(), body2: z.string().optional(), image: z.string().optional(), notes: z.string().optional(), chart: z.enum(['bar', 'line', 'pie']).optional() })).optional().describe('slides: Folien'),
    html: z.string().optional().describe('app: vollständige HTML-Datei'),
    fuer_alle: z.boolean().optional().describe('Für alle im Team sichtbar (Standard: nein)')
  }, async ({ kind, title, markdown, cells, slides, html, fuer_alle }) => {
    let initial = ''
    if (kind === 'text') initial = markdown || `# ${title}\n\n`
    if (kind === 'sheet') initial = Object.fromEntries(Object.entries(cells || {}).map(([k, v]) => [k.toUpperCase(), String(v)]))
    if (kind === 'slides') initial = (slides?.length ? slides : [{ layout: 'title', title }]).map(s => ({ ...s, id: undefined }))
    if (kind === 'app') initial = html || APP_BASE(title)
    if (kind === 'slides') initial = JSON.stringify(initial.map(({ id, ...s }) => s))
    const meta = docs.createDoc(actor, title, initial, kind)
    if (fuer_alle) { meta.team = true; save() }
    return opened(meta, JSON.stringify({ id: meta.id, art: kind, link: link(meta.id), hinweis: HOW[kind] }, null, 2))
  }, withUi)

  tool('open', 'Zeigt ein Werkzeug live im Chat an (MCP App), damit Menschen zusehen und mitarbeiten können. Gibt auch den Link zurück.', { id: z.string() }, async ({ id }) => {
    const meta = need(id)
    return opened(meta, `„${meta.title}“ ist geöffnet: ${link(id)}`)
  }, withUi)

  tool('read', 'Liest ein Werkzeug: Inhalt (Text, Tabelle mit berechneten Werten, Folien oder App-Code), offene Kommentare und wer gerade darin ist. Große Tabellen: mit range (z. B. "A1:F200") einen Ausschnitt lesen.', {
    id: z.string(), range: z.string().max(40).optional().describe('Nur Tabellen: Bereich wie "A1:F200"')
  }, async ({ id, range }) => {
    const meta = need(id)
    if (range && docs.kindOf(meta) !== 'sheet') return fail('range gibt es nur für Tabellen.')
    const room = docs.getRoom(id)
    return ok({
      id, art: docs.kindOf(meta), titel: meta.title, link: link(id), so_aendern: HOW[docs.kindOf(meta)],
      gerade_da: docs.presence(id), offene_kommentare: docs.comments(id).filter(c => !c.resolved),
      ...content(room, { range })
    })
  })

  // ---------- Text und App-Code ----------
  tool('write', 'Ersetzt den ganzen Inhalt eines Textes (Markdown) oder einer App (HTML). Für kleine Änderungen lieber edit.', {
    id: z.string(), content: z.string()
  }, async ({ id, content: c }) => {
    need(id, ['text', 'app'])
    const room = docs.getRoom(id)
    await docs.agentWrite(id, actor, 0, room.text.length, c)
    return ok('Ersetzt.')
  })

  tool('edit', 'Ersetzt in einem Text oder App-Code eine Stelle, die genau einmal vorkommt.', {
    id: z.string(), find: z.string().min(1), replace: z.string()
  }, async ({ id, find, replace }) => {
    need(id, ['text', 'app'])
    const md = docs.getRoom(id).text.toString()
    const i = md.indexOf(find)
    if (i < 0) return fail('Stelle nicht gefunden. Erst read aufrufen.')
    if (md.indexOf(find, i + 1) >= 0) return fail('Stelle kommt mehrfach vor. Mehr Kontext angeben.')
    await docs.agentWrite(id, actor, i, i + find.length, replace)
    return ok('Geändert.')
  })

  tool('replace_section', 'Text: ersetzt den Inhalt unter einer Überschrift (bis zur nächsten gleicher oder höherer Ebene). Die Überschrift bleibt.', {
    id: z.string(), heading: z.string().describe('Text der Überschrift, ohne #'), markdown: z.string()
  }, async ({ id, heading, markdown }) => {
    need(id, ['text'])
    const md = docs.getRoom(id).text.toString()
    const s = findSection(md, heading)
    if (!s) return fail(`Überschrift „${heading}“ nicht gefunden. Vorhanden: ${headings(md).map(h => h.text).join(' | ')}`)
    const body = '\n' + markdown.trim() + '\n' + (s.end < md.length ? '\n' : '')
    await docs.agentWrite(id, actor, s.bodyStart, s.end, body)
    return ok(`Abschnitt „${s.heading.text}“ ersetzt.`)
  })

  tool('insert', 'Text: fügt Markdown ein, am Ende, am Anfang oder am Ende eines Abschnitts.', {
    id: z.string(), markdown: z.string(),
    where: z.enum(['end', 'start', 'section_end']).optional().describe('Standard: end'),
    heading: z.string().optional().describe('Bei section_end: Überschrift des Abschnitts')
  }, async ({ id, markdown, where = 'end', heading }) => {
    need(id, ['text'])
    const md = docs.getRoom(id).text.toString()
    let at = md.length
    if (where === 'start') at = 0
    if (where === 'section_end') {
      const s = heading && findSection(md, heading)
      if (!s) return fail('Abschnitt nicht gefunden.')
      at = s.end
    }
    let text = markdown
    if (at > 0 && md[at - 1] !== '\n') text = '\n' + text
    if (!text.endsWith('\n')) text += '\n'
    if (at < md.length) text += '\n'
    await docs.agentWrite(id, actor, at, at, text)
    return ok('Eingefügt.')
  })

  // ---------- Tabellen ----------
  tool('sheet_set', 'Tabelle: setzt Zellen auf Werte oder Formeln. Leerer Wert löscht die Zelle. Gibt die berechnete Tabelle zurück.', {
    id: z.string(),
    cells: z.record(z.string(), z.union([z.string(), z.number(), z.null()])).describe('{"A1":"Posten","B2":120,"B5":"=SUMME(B2:B4)"}')
  }, async ({ id, cells }) => {
    need(id, ['sheet'])
    const clean = {}
    for (const [k, v] of Object.entries(cells)) {
      if (!parseRef(k)) return fail(`Ungültige Zelle ${k}`)
      clean[k.toUpperCase().replace(/\$/g, '')] = v == null ? '' : String(v)
    }
    await docs.agentSetCells(id, actor, clean)
    return ok(sheetView(docs.getRoom(id).cells.toJSON()).tabelle)
  })

  tool('sheet_view', 'Tabelle: Diagramm oder Pivot-Auswertung anlegen, ändern oder entfernen. Beide rechnen live aus einem Bereich mit Kopfzeile und erscheinen neben der Tabelle. Diagramm: erste Spalte = Beschriftungen, weitere Spalten = Zahlenreihen. Pivot: gruppiert nach rows (und optional columns) und fasst values zusammen (ohne values: Anzahl). Felder sind die Überschriften der Kopfzeile. Gibt alle Auswertungen mit Ergebnis zurück.', {
    id: z.string(),
    view_id: z.string().optional().describe('ändern/entfernen: ID einer bestehenden Auswertung'),
    remove: z.boolean().optional(),
    kind: z.enum(['chart', 'pivot']).optional().describe('beim Anlegen nötig'),
    range: z.string().optional().describe('z. B. A1:C13, mit Kopfzeile'),
    title: z.string().optional(),
    type: z.enum(Object.keys(CHART_TYPES)).optional().describe('Diagramm: bar (Balken), line (Linie), pie (Torte, nutzt die erste Reihe)'),
    rows: z.string().optional().describe('Pivot: Überschrift der Spalte, nach der gruppiert wird'),
    columns: z.string().optional().describe('Pivot: optionale zweite Gruppierung als Spalten'),
    values: z.string().optional().describe('Pivot: Überschrift der Spalte mit den Zahlen'),
    aggregate: z.enum(Object.keys(AGGREGATES)).optional().describe('Pivot: sum, count, average, min, max')
  }, async ({ id, view_id, remove, ...rest }) => {
    need(id, ['sheet'])
    const room = docs.getRoom(id)
    const list = room.views.toArray()
    const i = view_id ? list.findIndex(v => v.id === view_id) : -1
    if (view_id && i < 0) return fail(`Keine Auswertung ${view_id}. Vorhanden: ${list.map(v => v.id).join(', ') || 'keine'}`)
    const origin = { actor: actor.id }
    if (remove) {
      if (i < 0) return fail('remove braucht view_id')
      room.doc.transact(() => room.views.delete(i, 1), origin)
    } else {
      const given = Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== undefined))
      const merged = i >= 0 ? { ...list[i], ...given } : { id: newId().slice(0, 8), ...given }
      if (!merged.kind) return fail('kind fehlt (chart oder pivot)')
      if (i < 0 && list.length >= MAX_VIEWS) return fail(`Höchstens ${MAX_VIEWS} Auswertungen je Tabelle`)
      const r = cleanView(merged)
      if (r.error) return fail(r.error)
      if (r.view.kind === 'pivot') { const t = pivotTable(computeAll(room.cells.toJSON()), r.view); if (t.error && /^Feld|Zeilenfeld|Kopfzeile/.test(t.error)) return fail(t.error) }
      room.doc.transact(() => { if (i >= 0) room.views.delete(i, 1); room.views.insert(i >= 0 ? i : room.views.length, [r.view]) }, origin)
    }
    docs.addVersion(room, [actor.id])
    return ok(viewsView(room.cells.toJSON(), room.views.toArray()))
  })

  tool('export_table', 'Tabelle exportieren: gibt CSV (berechnete Werte) zurück und Download-Links für xlsx (mit Formeln) und csv, die Menschen öffnen können.', {
    id: z.string()
  }, async ({ id }) => {
    const meta = need(id, ['sheet'])
    const cells = docs.getRoom(id).cells.toJSON()
    return ok({ titel: meta.title, xlsx: `${PUBLIC_URL}/d/${id}/export.xlsx`, csv_link: `${PUBLIC_URL}/d/${id}/export.csv`, csv: sheetio.toCsv(cells).replace(/^\uFEFF/, '') })
  })

  tool('import_table', 'Tabelle aus einer Datei anlegen: CSV als Text oder xlsx/xls/ods als Base64. Formeln bleiben erhalten (erstes Blatt oder sheet). Besitzer ist die Person, für die du arbeitest.', {
    title: z.string(),
    csv: z.string().max(5_000_000).optional().describe('CSV-Text; Trennzeichen , ; oder Tab wird erkannt'),
    base64: z.string().max(14_000_000).optional().describe('xlsx/xls/ods-Datei als Base64'),
    filename: z.string().optional().describe('Dateiname mit Endung, z. B. budget.xlsx (bei base64)'),
    sheet: z.string().optional().describe('Blattname, Standard: erstes Blatt')
  }, async ({ title, csv, base64, filename, sheet }) => {
    if (!csv && !base64) return fail('csv oder base64 angeben.')
    const r = csv != null ? sheetio.fromFile(Buffer.from(csv, 'utf8'), 'import.csv') : sheetio.fromFile(Buffer.from(base64, 'base64'), filename || 'import.xlsx', sheet)
    const meta = docs.createDoc(actor, title, r.cells, 'sheet')
    return opened(meta, JSON.stringify({ id: meta.id, art: 'sheet', link: link(meta.id), zellen: Object.keys(r.cells).length, blaetter: r.sheets, hinweise: r.notes }, null, 2))
  }, withUi)

  tool('export_slides', 'Folien als PowerPoint: gibt den Download-Link (pptx) zurück, den Menschen öffnen können.', { id: z.string() }, async ({ id }) => {
    const meta = need(id, ['slides'])
    return ok({ titel: meta.title, pptx: `${PUBLIC_URL}/d/${id}/export.pptx`, hinweis: 'Mit Design (Farben, Schrift, Logo, Fußzeile) und Sprechernotizen.' })
  })

  tool('import_slides', 'Folien aus einer PowerPoint-Datei (pptx, Base64) anlegen: Titel, Texte, Stichpunkte, Sprechernotizen und Bilder (eins je Folie, als Folie „Bild“) werden übernommen.', {
    title: z.string(), base64: z.string().max(40_000_000)
  }, async ({ title, base64 }) => {
    const d = slidesio.fromPptx(Buffer.from(base64, 'base64'), { saveImage: saveMedia })
    if (!d.slides.length) return fail('Keine Folien gefunden.')
    const meta = docs.createDoc(actor, title, JSON.stringify(d.slides), 'slides')
    if (d.theme) docs.setTheme(meta.id, actor, d.theme)
    return opened(meta, JSON.stringify({ id: meta.id, art: 'slides', link: link(meta.id), folien: d.slides.length, hinweise: d.notes }, null, 2))
  }, withUi)

  tool('app_guide', 'Leitfaden für Apps (Art app): was die abgeschottete Umgebung erlaubt, die Schnittstelle collabhub.*, Gestaltungsregeln und ein Grundgerüst (HTML, hell/dunkel) zum Weiterbauen. Vor dem Bauen einer App lesen.', {}, async () =>
    ok(`${APP_GUIDE}\n## Grundgerüst\n\n\`\`\`html\n${APP_BASE('Titel')}\`\`\`\n`))

  // ---------- Folien ----------
  const slide = z.object({
    layout: z.enum(LAYOUTS).optional(), title: z.string().optional(), body: z.string().optional(),
    body2: z.string().optional(), image: z.string().optional(), notes: z.string().optional(),
    chart: z.enum(['bar', 'line', 'pie']).optional().describe('Diagrammart bei layout chart: bar = Säulen, line = Linie, pie = Torte'),
    from_sheet: z.object({ doc: z.string(), range: z.string() }).optional().describe('Bei table/chart: body aus einem Bereich einer CollabHub-Tabelle füllen, z. B. {"doc":"<id>","range":"A1:C6"} (erste Zeile = Kopf/Reihennamen)')
  })
  // from_sheet: Werte jetzt lesen und als Markdown-Tabelle in body schreiben (Quelle bleibt in source)
  const resolveSheet = sl => {
    if (!sl?.from_sheet) return sl
    const { from_sheet: fs, ...rest } = sl
    need(fs.doc, ['sheet'])
    return { ...rest, body: sheetio.rangeMarkdown(docs.getRoom(fs.doc).cells.toJSON(), fs.range), source: `${fs.doc}!${String(fs.range).toUpperCase()}` }
  }
  const HEXC = z.string().regex(/^#[0-9a-fA-F]{6}$/).optional()
  tool('slides_theme', `Folien: Design für alle Folien eines Satzes (wie eine Masterfolie), gilt auch im PowerPoint- und PDF-Export. Vorlagen: ${Object.entries(PRESETS).map(([k, p]) => `${k} (${p.label})`).join(', ')}. Mit preset werden Farben und Schrift der Vorlage gesetzt, einzelne Angaben überschreiben sie. Nur angegebene Felder ändern sich. Achte auf Kontrast (Text mindestens 4,5:1).`, {
    id: z.string(),
    preset: z.enum(Object.keys(PRESETS)).optional(),
    bg: HEXC, fg: HEXC, accent: HEXC, titleBg: HEXC, titleFg: HEXC, sectionBg: HEXC, sectionFg: HEXC,
    font: z.enum(Object.keys(FONTS)).optional().describe(Object.entries(FONTS).map(([k, f]) => `${k} = ${f.label}`).join(', ')),
    logo: z.string().max(500).optional().describe('https-URL eines Bildes oder "" zum Entfernen'),
    logoPos: z.enum(Object.keys(LOGO_POS)).optional(),
    footer: z.string().max(80).optional(),
    numbers: z.boolean().optional().describe('Foliennummern zeigen')
  }, async ({ id, preset, ...fields }) => {
    need(id, ['slides'])
    let t = docs.themeOf(id)
    if (preset) t = applyPreset(t, preset)
    for (const [k, v] of Object.entries(fields)) if (v !== undefined) t[k] = v
    if (['bg', 'fg', 'accent', 'titleBg', 'titleFg', 'sectionBg', 'sectionFg', 'font'].some(k => fields[k] !== undefined)) t.preset = 'eigen'
    const n = docs.setTheme(id, actor, t)
    const warn = contrastWarnings(n)
    return ok({ design: n, ...(warn.length ? { warnungen: warn } : {}) })
  })

  tool('slides_edit', `Folien: Änderungen als Liste von Operationen. Layouts: title (Titelfolie, body = Untertitel), section (Kapitel), text (Titel + Markdown-Stichpunkte), two (zwei Spalten body/body2), quote (body = Zitat, title = Quelle), number (title = große Zahl, body = Erklärung), image (image-URL, body = Bildunterschrift), table (body = Markdown-Tabelle, erste Zeile Kopf, höchstens 12 Zeilen × 6 Spalten), chart (body = je Zeile „Bezeichnung: Zahl“ oder Markdown-Tabelle mit Reihen als Spalten; chart = bar | line | pie; oder from_sheet), cards (body = Liste „- **Titel** Text“, 2–8 Karten), timeline (body = Liste „- 2025: Text“, bis 7 Schritte). Im PowerPoint-Export werden Diagramme echte, bearbeitbare Diagramme. Eine Aussage pro Folie, höchstens 5 Stichpunkte.`, {
    id: z.string(),
    ops: z.array(z.discriminatedUnion('op', [
      z.object({ op: z.literal('add'), slide, after: z.string().optional().describe('ID der Folie davor'), index: z.number().int().optional() }),
      z.object({ op: z.literal('update'), id: z.string(), slide }),
      z.object({ op: z.literal('delete'), id: z.string() }),
      z.object({ op: z.literal('move'), id: z.string(), index: z.number().int() })
    ]))
  }, async ({ id, ops }) => {
    need(id, ['slides'])
    ops = ops.map(o => o.slide ? { ...o, slide: resolveSheet(o.slide) } : o)
    const done = await docs.agentSlides(id, actor, ops)
    return ok({ erledigt: done, folien: docs.getRoom(id).slides.toArray().map((m, i) => `${i + 1}. [${m.get('id')}] ${m.get('layout')}: ${m.get('title')}`) })
  })

  tool('app_data', 'App: liest oder setzt den gemeinsamen Speicher einer App (dieselben Schlüssel wie collabhub.get/set in der App). Ohne set nur lesen.', {
    id: z.string(), set: z.record(z.string(), z.any()).optional().describe('{"schluessel": Wert}; Wert null löscht')
  }, async ({ id, set }) => {
    need(id, ['app'])
    const room = docs.getRoom(id)
    if (set) room.doc.transact(() => { for (const [k, v] of Object.entries(set)) { if (v === null) room.data.delete(k); else room.data.set(k, v) } }, { actor: actor.id })
    return ok(room.data.toJSON())
  })

  // ---------- Allgemein ----------
  tool('comment', 'Schreibt einen Kommentar, optional zu einer Stelle (quote: Textstelle, Zelle wie B4 oder Folientitel). Gut für Fragen und Vorschläge an Menschen.', {
    id: z.string(), text: z.string(), quote: z.string().optional()
  }, async ({ id, text, quote }) => {
    need(id)
    const c = docs.addComment(id, actor, quote, text)
    return ok({ kommentar: c.id })
  })

  tool('history', 'Listet die Versionen (wer, wann).', { id: z.string() }, async ({ id }) => {
    need(id)
    return ok(docs.versions(id).map(v => ({ v: v.v, wann: new Date(v.at).toISOString(), wer: v.by.map(b => b.name), notiz: v.note })))
  })

  tool('restore', 'Stellt eine frühere Version wieder her (als neue Änderung, nichts geht verloren).', { id: z.string(), v: z.number().int() }, async ({ id, v }) => {
    need(id)
    const ver = docs.versions(id).find(x => x.v === v)
    if (!ver) return fail('Version nicht gefunden.')
    docs.restoreContent(docs.getRoom(id), ver.text, { actor: actor.id })
    docs.snapshot(id, actor, `Version ${v} wiederhergestellt`)
    return ok(`Version ${v} wiederhergestellt.`)
  })

  tool('search', 'Sucht in allen Werkzeugen, auf die du Zugriff hast (Titel und Inhalt, ohne Groß-/Kleinschreibung), zuletzt geänderte zuerst. Gibt Treffer mit Ausschnitt zurück; next, wenn weiter gesucht werden kann (dann mit cursor).', {
    query: z.string().min(2), kind: KIND.optional(), ...PAGE
  }, async ({ query, kind, limit, cursor }) => {
    const q = query.toLowerCase()
    const n = Math.max(1, Math.min(MAX_LIMIT, limit || 25))
    const after = decodeCursor(cursor)
    const all = docs.listDocs(actor).filter(m => !kind || docs.kindOf(m) === kind).sort(order)
    const hits = []
    let next = null
    for (const m of all) {
      if (after && order(m, after) <= 0) continue
      if (hits.length >= n) { next = encodeCursor(hits.at(-1)._m); break }
      const inTitle = m.title.toLowerCase().includes(q)
      let text = ''
      try {
        const room = docs.getRoom(m.id)
        if (room.kind === 'sheet') text = Object.entries(room.cells.toJSON()).map(([k, v]) => `${k}: ${v}`).join(' · ')
        else if (room.kind === 'slides') text = room.slides.toArray().map((sl, i) => `Folie ${i + 1}: ${[sl.get('title'), sl.get('body'), sl.get('body2'), sl.get('notes')].filter(Boolean).join(' – ')}`).join(' · ')
        else text = room.text.toString()
      } catch {}
      const i = text.toLowerCase().indexOf(q)
      if (!inTitle && i < 0) continue
      const snip = i < 0 ? '' : (i > 60 ? '…' : '') + text.slice(Math.max(0, i - 60), i + q.length + 80).replace(/\s+/g, ' ') + '…'
      hits.push({ id: m.id, art: docs.kindOf(m), titel: m.title, ausschnitt: snip, link: link(m.id), _m: m })
    }
    if (!hits.length) return ok(`Nichts ${cursor ? 'mehr ' : ''}gefunden für „${query}“.`)
    return ok({ treffer: hits.map(({ _m, ...h }) => h), next })
  })

  tool('copy', 'Kopiert ein Werkzeug als Vorlage (Blaupause): neuer Besitzer ist die Person, für die du arbeitest. Bei Apps wird nur der Code kopiert, nicht die gespeicherten Daten.', {
    id: z.string(), title: z.string().optional()
  }, async ({ id, title }) => {
    const src = need(id)
    const meta = docs.copyDoc(actor, id, title || `${src.title} (Kopie)`)
    return opened(meta, JSON.stringify({ id: meta.id, art: docs.kindOf(meta), link: link(meta.id), kopie_von: id }, null, 2))
  }, withUi)

  tool('activity', 'Protokoll: welche Agenten und Apps zuletzt etwas geändert haben (wer, für wen, welches Werkzeug, wann). Optional nur für ein Dokument.', {
    id: z.string().optional(), limit: z.number().int().min(1).max(200).optional()
  }, async ({ id, limit }) => {
    if (id) need(id)
    const rows = audit.recent({ doc: id, forPerson: id ? undefined : principal?.id, limit: limit || 30 })
    return ok(rows.map(e => ({ wann: new Date(e.at).toISOString(), wer: e.actorName, fuer: e.forName, werkzeug: e.tool, dokument: e.doc, ueber: e.via, ok: e.ok, ...(e.note ? { fehler: e.note } : {}) })))
  })

  tool('rename', 'Benennt ein Werkzeug um (Titel in Übersicht und Kopfzeile).', { id: z.string(), title: z.string().min(1).max(200) }, async ({ id, title }) => {
    const meta = need(id)
    meta.title = title.trim()
    save()
    return ok(`Heißt jetzt „${meta.title}“.`)
  })

  tool('share', 'Teilt ein Werkzeug (nur wenn die Person, für die du arbeitest, es besitzt): für alle im Team oder mit einer Person per E-Mail.', {
    id: z.string(), fuer_alle: z.boolean().optional(), email: z.string().optional()
  }, async ({ id, fuer_alle, email }) => {
    const meta = need(id)
    if (!docs.isOwner(actor, meta)) return fail('Nur die besitzende Person kann teilen.')
    if (typeof fuer_alle === 'boolean') meta.team = fuer_alle
    if (email) {
      const p = personByEmail(email)
      if (!p) return fail(`Keine Person mit ${email}. Bekannt: ${humans().map(h => h.name).join(', ')}`)
      meta.editors = [...new Set([...(meta.editors || []), p.id])]
    }
    save()
    return ok({ fuer_alle: meta.team, personen: (meta.editors || []).map(e => person(e)?.name) })
  })

  return server
}
