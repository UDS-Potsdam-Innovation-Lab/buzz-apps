import http from 'node:http'
import fs from 'node:fs'
import crypto from 'node:crypto'
import express from 'express'
import cookieParser from 'cookie-parser'
import { WebSocketServer } from 'ws'
import { mcpAuthRouter, getOAuthProtectedResourceMetadataUrl } from '@modelcontextprotocol/sdk/server/auth/router.js'
import { requireBearerAuth } from '@modelcontextprotocol/sdk/server/auth/middleware/bearerAuth.js'
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js'
import { db, save, person, humans, createPerson, personByEmail, flush } from './store.js'
import * as auth from './auth.js'
import * as docs from './docs.js'
import { buildServer } from './mcp.js'
import * as kv from './kv.js'
import * as pages from './pages.js'
import * as audit from './audit.js'
import * as sheetio from './sheetio.js'
import { saveMedia, mediaRoute } from './media.js'
import * as slidesio from './slidesio.js'
import { thumbSvg } from './thumbs.js'
import { handleHuddle } from './huddle.js'
import { APP_BASE } from '../shared/app-guide.js'
import { policyOf, toolBlocked, DEFAULT_POLICY } from '../shared/policy.js'

const PORT = Number(process.env.PORT || 3000)
const URL_ = auth.PUBLIC_URL
const app = express()
app.set('trust proxy', 1)
app.disable('x-powered-by')
app.use(cookieParser())
app.use('/static/fonts', (req, res, next) => { res.set('Access-Control-Allow-Origin', '*'); next() })
app.use('/static', express.static(new URL('../dist', import.meta.url).pathname, { maxAge: '1h' }))
app.get('/healthz', (_, res) => res.json({ ok: true }))
// Seiten dürfen nicht in fremde Rahmen (Clickjacking, z. B. auf der OAuth-Zustimmung).
// Bilder unter /media bleiben einbettbar (MCP App).
app.use((req, res, next) => {
  if (!req.path.startsWith('/media/')) res.set({ 'X-Frame-Options': 'SAMEORIGIN', 'Content-Security-Policy': "frame-ancestors 'self'", 'Referrer-Policy': 'strict-origin-when-cross-origin' })
  next()
})
app.get('/media/:file', mediaRoute)

// Alte Adresse (direkt auf den Ursprung): Seiten im Browser auf die öffentliche Adresse umleiten.
// Sonst fehlen dort Anmeldung und Live-Verbindung (Cookies gelten nur für die öffentliche Adresse).
// Der Weg über die öffentliche Adresse läuft durch den Cloudflare-Worker, erkennbar an „cf-worker“
// (Host und X-Forwarded-Host zeigen hinter Tunnel und Proxy immer den Ursprung).
// Schnittstellen (/mcp, /api, OAuth, WebSockets) bleiben unter beiden Adressen erreichbar.
const OLD_HOST = process.env.OLD_HOST || 'collabhub.uds.university'
app.use((req, res, next) => {
  if (req.get('cf-worker') || req.get('host') !== OLD_HOST) return next()
  if ((req.method === 'GET' || req.method === 'HEAD') && /text\/html/.test(req.get('accept') || '') && !/^\/(mcp|api|oauth|\.well-known|authorize|token|register|healthz)\b/.test(req.path)) {
    return res.redirect(302, URL_.replace(/\/$/, '') + req.originalUrl)
  }
  next()
})

// ---------- OAuth für MCP-Clients ----------
app.use(mcpAuthRouter({
  provider: auth.provider,
  issuerUrl: new URL(URL_),
  resourceServerUrl: new URL(`${URL_}/mcp`),
  scopesSupported: ['werkzeuge'],
  resourceName: 'KI-CollabHub'
}))

const form = express.urlencoded({ extended: false })
const json = express.json({ limit: '2mb' })
const needLogin = (req, res, next) => {
  req.person = auth.currentPerson(req)
  if (req.person && req.person.kind === 'human') return next()
  res.redirect(`/login?next=${encodeURIComponent(req.originalUrl)}`)
}
// SETUP_TOKEN in konstanter Zeit vergleichen
const setupTokenOk = t => {
  const want = process.env.SETUP_TOKEN
  if (!want || typeof t !== 'string' || !t) return false
  const a = crypto.createHash('sha256').update(t).digest()
  const b = crypto.createHash('sha256').update(want).digest()
  return crypto.timingSafeEqual(a, b)
}
const safeNext = n => (typeof n === 'string' && n.startsWith('/') && !n.startsWith('//') ? n : '/')

// Einfacher Schutz gegen fremde Formular-Posts
const sameOrigin = (req, res, next) => {
  const o = req.get('origin')
  if (o && o !== new URL(URL_).origin) return res.status(403).send('Falscher Ursprung')
  next()
}

// ---------- Anmeldung ----------
app.get('/login', (req, res) => {
  if (auth.currentPerson(req)) return res.redirect(safeNext(req.query.next))
  res.send(pages.login({ next: safeNext(req.query.next), ms: auth.msEnabled(), error: req.query.error, needsSetup: humans().length === 0 }))
})
// Login-Link: GET verbraucht nichts (Vorschauen, Link-Scanner), erst der Klick auf „Anmelden“ (POST) löst ihn ein
app.get('/login/link', (req, res) => {
  const t = String(req.query.t || '')
  if (!auth.peekLoginLink(t)) return res.status(400).send(pages.message('Link ungültig', 'Dieser Login-Link ist abgelaufen oder wurde schon benutzt. Bitte um einen neuen.'))
  res.set('Cache-Control', 'no-store').set('X-Robots-Tag', 'noindex').send(pages.confirmLink({ token: t, next: safeNext(req.query.next) }))
})
app.post('/login/link', form, sameOrigin, (req, res) => {
  // Feld akzeptiert den ganzen Link oder nur den Schlüssel
  let t = String(req.body.t || '').trim()
  const m = /[?&]t=([\w-]+)/.exec(t); if (m) t = m[1]
  const p = auth.redeemLoginLink(t)
  if (!p) return res.status(400).send(pages.message('Link ungültig', 'Dieser Login-Link ist abgelaufen oder wurde schon benutzt. Bitte um einen neuen.'))
  auth.startSession(res, p.id)
  res.redirect(303, safeNext(req.body.next))
})
app.get('/login/microsoft', (req, res) => {
  if (!auth.msEnabled()) return res.redirect('/login')
  res.redirect(auth.msStart(safeNext(req.query.next)))
})
app.get('/login/microsoft/callback', async (req, res) => {
  try {
    if (req.query.error) throw new Error(String(req.query.error_description || req.query.error))
    const { who, next } = await auth.msCallback(req.query)
    auth.startSession(res, who.id)
    res.redirect(next || '/')
  } catch (e) {
    res.redirect(`/login?error=${encodeURIComponent(e.message)}`)
  }
})
app.post('/logout', sameOrigin, (req, res) => { auth.endSession(req, res); res.redirect('/login') })

// Ersteinrichtung: erste Person wird Admin (nur mit SETUP_TOKEN, nur solange niemand existiert)
app.get('/setup', (req, res) => {
  if (humans().length) return res.redirect('/login')
  res.send(pages.setup({ token: String(req.query.token || '') }))
})
app.post('/setup', form, sameOrigin, (req, res) => {
  if (humans().length || !setupTokenOk(req.body.token)) return res.status(403).send(pages.message('Nicht erlaubt', 'Einrichtung ist abgeschlossen oder der Schlüssel stimmt nicht.'))
  const p = createPerson({ name: req.body.name, email: req.body.email, admin: true })
  auth.startSession(res, p.id)
  res.redirect('/')
})

// Notzugang: neuer Login-Link für die Admin-Person, nur mit SETUP_TOKEN (wenn ein Link verbraucht oder abgelaufen ist)
app.post('/admin/login-link', (req, res) => {
  const tok = req.get('authorization')?.replace(/^Bearer /, '')
  if (!setupTokenOk(tok)) return res.status(403).json({ error: 'Nicht erlaubt' })
  const p = humans().find(h => h.admin)
  if (!p) return res.status(404).json({ error: 'Keine Admin-Person' })
  res.json({ link: auth.createLoginLink(p.id), name: p.name })
})

// ---------- OAuth-Zustimmung ----------
app.get('/oauth/consent', needLogin, (req, res) => {
  const info = auth.pendingInfo(String(req.query.req))
  if (!info) return res.status(400).send(pages.message('Anfrage abgelaufen', 'Bitte im Programm noch einmal verbinden.'))
  res.send(pages.consent({ me: req.person, reqId: req.query.req, client: info.client }))
})
app.post('/oauth/consent', needLogin, form, sameOrigin, (req, res) => {
  try {
    if (req.body.action !== 'allow') return res.redirect(auth.denyPending(req.body.req) || '/')
    const name = String(req.body.agent || 'Agent').trim().slice(0, 60) || 'Agent'
    res.redirect(auth.approvePending(req.body.req, req.person, name))
  } catch (e) {
    res.status(400).send(pages.message('Fehler', e.message))
  }
})

// ---------- Oberfläche ----------
function renderHome (req, res, extra = {}) {
  const me = req.person
  res.set('Cache-Control', 'no-store').send(pages.home({
    me,
    docs: docs.listDocs(me).map(m => ({ ...m, ownerName: person(m.owner)?.name, here: docs.presence(m.id) })),
    grants: auth.listGrants(me.id),
    activity: audit.recent({ forPerson: me.id, limit: 12 }).map(e => ({ ...e, docTitle: docs.getMeta(e.doc)?.title })),
    people: me.admin ? humans() : null,
    ms: auth.msEnabled(),
    ...extra
  }))
}
app.get('/', needLogin, (req, res) => renderHome(req, res))
// Weitere Kacheln der Übersicht (seitenweise, gefiltert nach own=mine|shared und kind)
app.get('/api/docs', needLogin, (req, res) => {
  const me = req.person
  const list = docs.listDocs(me).map(m => ({ ...m, ownerName: person(m.owner)?.name, here: docs.presence(m.id) }))
  try {
    res.set('Cache-Control', 'no-store').json(pages.tilePage({ me, docs: list, own: String(req.query.own || ''), kind: String(req.query.kind || ''), cursor: req.query.cursor ? String(req.query.cursor) : undefined }))
  } catch (e) { res.status(400).json({ error: e.message }) }
})
app.post('/docs', needLogin, form, sameOrigin, (req, res) => {
  const t = String(req.body.title || '').trim() || 'Ohne Titel'
  const kind = docs.KINDS[req.body.kind] ? req.body.kind : 'text'
  const initial = {
    text: `# ${t}\n\n`,
    sheet: { A1: t },
    slides: JSON.stringify([{ layout: 'title', title: t, body: '' }]),
    app: STARTER_APP(t)
  }[kind]
  const m = docs.createDoc(req.person, t, initial, kind)
  res.redirect(`/d/${m.id}`)
})
const STARTER_APP = t => APP_BASE(t)

// Akteur für API-Aufrufe: Browser-Sitzung oder Einbett-Schlüssel (MCP App, nur für dieses Dokument)
const cors = (req, res, next) => {
  if (req.query.t) { res.set('Access-Control-Allow-Origin', '*'); res.set('Access-Control-Allow-Headers', 'content-type') }
  if (req.method === 'OPTIONS') return res.sendStatus(204)
  next()
}
const textJson = express.text({ type: ['text/plain', 'application/json'], limit: '1mb' })
function actorFor (req, docId) {
  if (req.query.t) return auth.embedPerson(String(req.query.t), docId)
  const p = auth.currentPerson(req)
  if (!p) return null
  const o = req.get('origin')
  if (req.method !== 'GET' && o && o !== new URL(URL_).origin) return null
  return p
}
const body = req => { try { return typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {}) } catch { return {} } }
function docAccess (req, res, id) {
  const meta = docs.getMeta(id)
  const who = actorFor(req, id)
  if (!who || !meta || !docs.canAccess(who, meta)) { res.status(404).json({ error: 'Nicht gefunden oder kein Zugriff' }); return null }
  return { meta, who }
}

// App-Rechte festlegen (nur Besitzer:in)
app.post('/d/:id/policy', needLogin, form, sameOrigin, (req, res) => {
  const meta = docs.getMeta(req.params.id)
  if (!meta || !docs.isOwner(req.person, meta)) return res.status(403).send(pages.message('Nicht erlaubt', 'Nur die besitzende Person kann die Rechte der App ändern.'))
  const b = req.body
  meta.policy = {
    tools: ['none', 'read', 'write'].includes(b.tools) ? b.tools : DEFAULT_POLICY.tools,
    deny: String(b.deny || '').split(/[\s,]+/).filter(Boolean).slice(0, 50),
    llm: b.llm === '1', mine: b.mine === '1', shared: b.shared === 'ro' ? 'ro' : 'rw'
  }
  save()
  audit.log(req.person, { tool: 'app_rechte', doc: meta.id, via: 'web' })
  res.redirect(303, `/d/${meta.id}?panel=share`)
})

// Als Vorlage kopieren (Blaupause)
app.post('/d/:id/copy', needLogin, form, sameOrigin, (req, res) => {
  const meta = docs.getMeta(req.params.id)
  if (!meta || !docs.canAccess(req.person, meta)) return res.status(404).send(pages.message('Nicht gefunden', 'Das gibt es nicht oder es ist nicht mit dir geteilt.'))
  const m = docs.copyDoc(req.person, meta.id, `${meta.title} (Kopie)`)
  audit.log(req.person, { tool: 'copy', doc: meta.id, via: 'web' })
  res.redirect(303, `/d/${m.id}`)
})

// Tabellen: Export als xlsx/csv, Import aus xlsx/xls/ods/csv
app.get('/d/:id/export.:fmt', needLogin, async (req, res) => {
  const meta = docs.getMeta(req.params.id)
  if (!meta || !docs.canAccess(req.person, meta)) return res.status(404).send(pages.message('Nicht gefunden', 'Das gibt es nicht oder es ist nicht mit dir geteilt.'))
  const kind = docs.kindOf(meta)
  const fmtOk = { sheet: ['xlsx', 'csv'], slides: ['pptx'] }[kind] || []
  if (!fmtOk.includes(req.params.fmt)) return res.status(404).send(pages.message('Nicht möglich', 'Dieses Format gibt es für diese Art nicht.'))
  const name = (meta.title || 'Tabelle').replace(/[^\p{L}\p{N} ._-]+/gu, '').trim() || 'Tabelle'
  const fmt = req.params.fmt
  audit.log(req.person, { tool: 'export', doc: meta.id, via: 'web', note: fmt })
  res.set('Content-Disposition', `attachment; filename="${kind === 'slides' ? 'folien' : 'tabelle'}.${fmt}"; filename*=UTF-8''${encodeURIComponent(name)}.${fmt}`)
  if (fmt === 'pptx') {
    res.type('application/vnd.openxmlformats-officedocument.presentationml.presentation')
    try { (await slidesio.toPptx(docs.getRoom(meta.id).slides.toArray().map(m => m.toJSON()), docs.themeOf(meta.id))).pipe(res) } catch (e) { res.status(500).type('text/plain').send('Export fehlgeschlagen: ' + e.message) }
    return
  }
  const cells = docs.getRoom(meta.id).cells.toJSON()
  if (fmt === 'csv') return res.type('text/csv; charset=utf-8').send(sheetio.toCsv(cells))
  res.type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet').send(sheetio.toXlsx(cells, meta.title, docs.getRoom(meta.id).views.toArray()))
})
// Tabellen, die man sehen darf (für „Aus einer Tabelle übernehmen“ in Folien)
app.get('/api/sheets', needLogin, (req, res) => {
  res.set('Cache-Control', 'no-store').json(docs.listDocs(req.person).filter(m => docs.kindOf(m) === 'sheet').slice(0, 200).map(m => ({ id: m.id, title: m.title || 'Ohne Titel' })))
})
// Werte eines Tabellenbereichs als Markdown-Tabelle
app.get('/d/:id/range.md', needLogin, (req, res) => {
  const meta = docs.getMeta(req.params.id)
  if (!meta || !docs.canAccess(req.person, meta) || docs.kindOf(meta) !== 'sheet') return res.status(404).json({ error: 'Tabelle nicht gefunden.' })
  try {
    res.set('Cache-Control', 'no-store').json({ markdown: sheetio.rangeMarkdown(docs.getRoom(meta.id).cells.toJSON(), String(req.query.range || '')) })
  } catch (e) { res.status(400).json({ error: e.message }) }
})
app.post('/import', needLogin, sameOrigin, express.raw({ type: () => true, limit: '10mb' }), (req, res) => {
  const filename = decodeURIComponent(String(req.get('x-filename') || 'Import.xlsx'))
  if (!/\.(xlsx|xlsm|xls|ods|csv|tsv|pptx)$/i.test(filename)) return res.status(400).json({ error: 'Bitte eine Datei .xlsx, .xls, .ods, .csv oder .pptx wählen.' })
  if (/\.pptx$/i.test(filename)) {
    let d
    try { d = slidesio.fromPptx(req.body, { saveImage: saveMedia }) } catch { return res.status(400).json({ error: 'Die PowerPoint-Datei ließ sich nicht lesen.' }) }
    if (!d.slides.length) return res.status(400).json({ error: 'Keine Folien gefunden.' })
    const m = docs.createDoc(req.person, filename.replace(/\.[^.]+$/, '') || 'Import', JSON.stringify(d.slides), 'slides')
    if (d.theme) docs.setTheme(m.id, req.person, d.theme)
    audit.log(req.person, { tool: 'import', doc: m.id, via: 'web', note: filename })
    return res.json({ id: m.id, url: `/d/${m.id}`, notes: d.notes })
  }
  let r
  try { r = sheetio.fromFile(req.body, filename) } catch (e) { return res.status(400).json({ error: 'Die Datei ließ sich nicht lesen.' }) }
  const title = filename.replace(/\.[^.]+$/, '') || 'Import'
  const m = docs.createDoc(req.person, title, r.cells, 'sheet')
  audit.log(req.person, { tool: 'import', doc: m.id, via: 'web', note: filename })
  res.json({ id: m.id, url: `/d/${m.id}`, notes: r.notes })
})

// Hilfe und Kommandozeile (öffentlich)
app.get('/neu', (req, res) => res.send(pages.changelog({ me: auth.currentPerson(req), seite: req.query.seite })))
app.get('/hilfe', (req, res) => res.send(pages.help({ me: auth.currentPerson(req) })))
const CLI = fs.readFileSync(new URL('../dist/cli.mjs', import.meta.url), 'utf8').replace('__PUBLIC_URL__', URL_)
app.get('/cli.mjs', (req, res) => res.type('text/javascript; charset=utf-8').set('Cache-Control', 'no-cache').send(CLI))

// Vorschaubild für die Kachel (SVG, ohne Skripte; Version im Query, daher lange cachebar)
app.get('/d/:id/thumb.svg', needLogin, (req, res) => {
  const meta = docs.getMeta(req.params.id)
  if (!meta || !docs.canAccess(req.person, meta)) return res.status(404).end()
  res.set('Cache-Control', 'private, max-age=86400').set('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'").type('image/svg+xml').send(thumbSvg(meta, docs.kindOf(meta)))
})
app.get('/d/:id', needLogin, (req, res) => {
  const meta = docs.getMeta(req.params.id)
  if (!meta || !docs.canAccess(req.person, meta)) return res.status(404).send(pages.message('Nicht gefunden', 'Das gibt es nicht oder es ist nicht mit dir geteilt.'))
  const owner = person(meta.owner)
  const editors = (meta.editors || []).map(person).filter(Boolean)
  res.send(pages.editor({
    title: meta.title,
    cfg: {
      docId: meta.id, kind: docs.kindOf(meta), title: meta.title, popout: req.query.popout === '1',
      me: { id: req.person.id, name: req.person.name, color: req.person.color },
      isOwner: docs.isOwner(req.person, meta),
      policy: policyOf(meta),
      share: {
        owner: owner?.name, team: meta.team,
        editors: editors.map(e => ({ id: e.id, name: e.name, color: e.color, kind: e.kind })),
        candidates: humans().filter(p => p.id !== owner?.id && !editors.some(e => e.id === p.id)).map(p => ({ id: p.id, name: p.name }))
      }
    }
  }))
})
app.post('/d/:id/settings', needLogin, form, sameOrigin, (req, res) => {
  const meta = docs.getMeta(req.params.id)
  if (!meta || !docs.isOwner(req.person, meta)) return res.status(403).send(pages.message('Nicht erlaubt', 'Nur die besitzende Person kann das ändern.'))
  if (req.body.title) meta.title = String(req.body.title).slice(0, 200)
  audit.log(req.person, { tool: req.body.delete ? 'delete' : req.body.title ? 'rename' : 'share', doc: meta.id, via: 'web' })
  if (req.body.team) meta.team = req.body.team === '1'
  if (req.body.add) meta.editors = [...new Set([...(meta.editors || []), req.body.add])]
  if (req.body.remove) meta.editors = (meta.editors || []).filter(e => e !== req.body.remove)
  if (req.body.delete === '1') { docs.deleteDoc(meta.id); return res.redirect('/') }
  save()
  res.redirect(`/d/${meta.id}`)
})
app.options(/^\/(d|api)\//, cors)
app.get('/d/:id/versions', cors, (req, res) => {
  const a = docAccess(req, res, req.params.id); if (!a) return
  res.json(docs.versions(a.meta.id).reverse().map(v => ({ v: v.v, at: v.at, by: v.by, note: v.note, text: v.text })))
})
app.get('/d/:id/activity', cors, (req, res) => {
  const a = docAccess(req, res, req.params.id); if (!a) return
  res.json(audit.recent({ doc: a.meta.id, limit: 40 }).map(e => ({ at: e.at, by: e.who, who: e.actorName, kind: e.kind, for: e.forName, tool: e.tool, via: e.via, ok: e.ok })))
})
app.post('/d/:id/restore', cors, textJson, (req, res) => {
  const a = docAccess(req, res, req.params.id); if (!a) return
  const ver = docs.versions(a.meta.id).find(x => x.v === Number(body(req).v))
  if (!ver) return res.status(404).json({ error: 'Version nicht gefunden' })
  docs.restoreContent(docs.getRoom(a.meta.id), ver.text, { actor: a.who.id })
  audit.log(a.who, { tool: 'restore', doc: a.meta.id, via: req.query.t ? 'embed' : 'web', who: req.query.t ? 'both' : 'human' })
  docs.snapshot(a.meta.id, a.who, `Version ${ver.v} wiederhergestellt`)
  res.json({ ok: true })
})

// Bilder für Folien hochladen (Browser oder MCP App). Typ wird am Inhalt erkannt, nicht am Kopf.
const imageExt = b => {
  if (!Buffer.isBuffer(b) || b.length < 12) return null
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'png'
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg'
  if (b.toString('ascii', 0, 4) === 'GIF8') return 'gif'
  if (b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') return 'webp'
  return null
}
app.post('/d/:id/media', cors, express.raw({ type: () => true, limit: '8mb' }), (req, res) => {
  const a = docAccess(req, res, req.params.id); if (!a) return
  const ext = imageExt(req.body)
  if (!ext) return res.status(400).json({ error: 'Bitte ein Bild als PNG, JPEG, GIF oder WebP wählen.' })
  const url = saveMedia(req.body, ext)
  if (!url) return res.status(400).json({ error: 'Das Bild ist zu groß (höchstens 8 MB).' })
  audit.log(a.who, { tool: 'bild_hochladen', doc: a.meta.id, via: req.query.t ? 'embed' : 'web', who: req.query.t ? 'both' : 'human' })
  res.json({ url })
})

// Einbettung (MCP App): wer bin ich, was ist das
app.get('/api/embed/:id', cors, (req, res) => {
  const a = docAccess(req, res, req.params.id); if (!a) return
  res.json({ docId: a.meta.id, kind: docs.kindOf(a.meta), title: a.meta.title, me: { id: a.who.id, name: a.who.name, color: a.who.color }, isOwner: docs.isOwner(a.who, a.meta), policy: policyOf(a.meta) })
})

// App-Schnittstelle: Speicher pro Person
app.get('/api/kv/:id', cors, (req, res) => {
  const a = docAccess(req, res, req.params.id); if (!a) return
  if (!policyOf(a.meta).mine) return res.status(403).json({ error: 'Diese App darf keinen persönlichen Speicher nutzen.' })
  res.json({ value: kv.get(a.meta.id, a.who.id, String(req.query.k || '')) })
})
app.post('/api/kv/:id', cors, textJson, (req, res) => {
  const a = docAccess(req, res, req.params.id); if (!a) return
  const { k, v } = body(req)
  if (!policyOf(a.meta).mine) return res.status(403).json({ error: 'Diese App darf keinen persönlichen Speicher nutzen.' })
  try { kv.set(a.meta.id, a.who.id, String(k || ''), v); res.json({ ok: true }) } catch (e) { res.status(400).json({ error: e.message }) }
})

// App-Schnittstelle: KI-Aufruf über das Gateway (nur mit ANTHROPIC_API_KEY)
const llmUse = new Map()
app.post('/api/llm', cors, textJson, async (req, res) => {
  const b = body(req)
  const a = docAccess(req, res, String(b.doc || '')); if (!a) return
  if (!policyOf(a.meta).llm) return res.status(403).json({ error: 'Diese App darf keine KI nutzen.' })
  if (!process.env.ANTHROPIC_API_KEY) return res.status(501).json({ error: 'KI ist auf diesem Server noch nicht eingerichtet.' })
  const hour = Math.floor(Date.now() / 3600e3)
  const key = `${a.who.id}:${hour}`
  const used = (llmUse.get(key) || 0) + 1
  if (used > Number(process.env.LLM_PER_HOUR || 30)) return res.status(429).json({ error: 'Zu viele KI-Aufrufe in dieser Stunde.' })
  llmUse.set(key, used)
  for (const k of llmUse.keys()) if (!k.endsWith(`:${hour}`)) llmUse.delete(k)
  audit.log(a.who, { tool: 'llm', doc: a.meta.id, via: 'app', who: req.query.t ? 'both' : 'human' })
  const messages = Array.isArray(b.messages) ? b.messages.slice(-20) : [{ role: 'user', content: String(b.prompt || '').slice(0, 20000) }]
  try {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: process.env.LLM_MODEL || 'claude-sonnet-5-5', max_tokens: Math.min(Number(b.max_tokens) || 1024, 4096), system: b.system ? String(b.system).slice(0, 8000) : undefined, messages })
    })
    const j = await r.json()
    if (!r.ok) return res.status(502).json({ error: j.error?.message || 'KI-Fehler' })
    res.json({ text: (j.content || []).filter(c => c.type === 'text').map(c => c.text).join('') })
  } catch (e) { res.status(502).json({ error: e.message }) }
})

// App-Schnittstelle: Werkzeuge des Gateways als die Person, die die App benutzt
app.post('/api/tool', cors, textJson, async (req, res) => {
  const b = body(req)
  const a = docAccess(req, res, String(b.doc || '')); if (!a) return
  const t = buildServer(a.who, { via: req.query.t ? 'embed' : 'app' }).handlers[String(b.name)]
  if (!t || ['share', 'open', 'whoami'].includes(b.name)) return res.status(404).json({ error: `Unbekanntes Tool ${b.name}` })
  const blocked = toolBlocked(policyOf(a.meta), String(b.name), b.args)
  if (blocked) { audit.log(a.who, { tool: String(b.name), doc: a.meta.id, via: req.query.t ? 'embed' : 'app', ok: false, note: blocked }); return res.status(403).json({ error: blocked }) }
  const r = await t(b.args || {})
  res.json({ text: r.content?.[0]?.text ?? '', isError: !!r.isError })
})

// Agenten-Schlüssel und Zugriffe
app.post('/keys', needLogin, form, sameOrigin, (req, res) => {
  const name = String(req.body.name || '').trim().slice(0, 60) || 'Agent'
  const { key } = auth.createAgentKey(req.person, name)
  renderHome(req, res, { newKey: { key, name } })
})
app.post('/keys/revoke', needLogin, form, sameOrigin, (req, res) => {
  auth.revokeGrant(req.person.id, String(req.body.id || 'x'))
  res.redirect('/#verbinden')
})

// Personen einladen (Admins)
app.post('/people', needLogin, form, sameOrigin, (req, res) => {
  if (!req.person.admin) return res.status(403).send('Nur Admins')
  const email = String(req.body.email || '').trim()
  const p = (email && personByEmail(email)) || createPerson({ name: String(req.body.name || email).trim(), email })
  renderHome(req, res, { newLink: { link: auth.createLoginLink(p.id), name: p.name } })
})

// ---------- MCP ----------
const bearer = requireBearerAuth({
  verifier: auth.provider,
  resourceMetadataUrl: getOAuthProtectedResourceMetadataUrl(new URL(`${URL_}/mcp`))
})
app.post('/mcp', bearer, json, async (req, res) => {
  const actor = person(req.auth.extra.agentId)
  const server = buildServer(actor)
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true })
  res.on('close', () => { transport.close(); server.close() })
  await server.connect(transport)
  await transport.handleRequest(req, res, req.body)
})
const noSession = (_, res) => res.status(405).set('Allow', 'POST').json({ jsonrpc: '2.0', error: { code: -32000, message: 'Nur POST (zustandslos)' }, id: null })
app.get('/mcp', bearer, noSession)
app.delete('/mcp', bearer, noSession)

// ---------- Server + WebSocket ----------
const server = http.createServer(app)
const wss = new WebSocketServer({ noServer: true, maxPayload: 8 * 1024 * 1024 })
const hwss = new WebSocketServer({ noServer: true, maxPayload: 128 * 1024 })
// Cookie-Kopf robust lesen: kaputte Kodierung (z. B. „%E0“) darf den Server nicht abstürzen lassen
const safeDecode = s => { try { return decodeURIComponent(s) } catch { return s } }
const parseCookies = h => Object.fromEntries(String(h || '').split(';').map(c => {
  const i = c.indexOf('=')
  return i < 0 ? [] : [c.slice(0, i).trim(), safeDecode(c.slice(i + 1).trim())]
}).filter(p => p.length === 2))
const reject = socket => { try { socket.write('HTTP/1.1 403 Forbidden\r\n\r\n') } catch {} socket.destroy() }
server.on('upgrade', (req, socket, head) => {
  try { upgrade(req, socket, head) } catch (e) { console.error('upgrade', e.message); reject(socket) }
})
function upgrade (req, socket, head) {
  const m = /^\/(ws|huddle)\/([a-f0-9]+)(?:\?.*)?$/.exec(req.url || '')
  const cookies = parseCookies(req.headers.cookie)
  const meta = m && docs.getMeta(m[2])
  const token = m ? new URL(req.url, URL_).searchParams.get('t') : null
  const origin = req.headers.origin
  // Mit Einbett-Schlüssel (MCP App) von jedem Ursprung, mit Cookie nur vom eigenen
  const who = token ? (meta && auth.embedPerson(token, meta.id)) : (origin && origin !== new URL(URL_).origin ? null : auth.sessionPerson(cookies.wk_session))
  if (!who || !meta || !docs.canAccess(who, meta)) return reject(socket)
  if (m[1] === 'huddle') return hwss.handleUpgrade(req, socket, head, ws => handleHuddle(ws, meta.id, who))
  wss.handleUpgrade(req, socket, head, ws => docs.handleConnection(ws, meta.id, who))
}
server.listen(PORT, () => console.log(`KI-CollabHub auf ${URL_} (Port ${PORT})`))
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => { docs.persistAll(); flush(); process.exit(0) })
// Letzte Rettung: bei einem unerwarteten Fehler erst alles speichern, dann neu starten lassen
process.on('uncaughtException', e => {
  console.error('Unerwarteter Fehler:', e)
  try { docs.persistAll(); flush() } catch {}
  process.exit(1)
})
