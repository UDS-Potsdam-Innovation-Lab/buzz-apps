import http from 'node:http'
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
import * as pages from './pages.js'

const PORT = Number(process.env.PORT || 3000)
const URL_ = auth.PUBLIC_URL
const app = express()
app.set('trust proxy', 1)
app.disable('x-powered-by')
app.use(cookieParser())
app.use('/static', express.static(new URL('../dist', import.meta.url).pathname, { maxAge: '1h' }))
app.get('/healthz', (_, res) => res.json({ ok: true }))

// ---------- OAuth für MCP-Clients ----------
app.use(mcpAuthRouter({
  provider: auth.provider,
  issuerUrl: new URL(URL_),
  resourceServerUrl: new URL(`${URL_}/mcp`),
  scopesSupported: ['werkzeuge'],
  resourceName: 'UDS Werkzeuge'
}))

const form = express.urlencoded({ extended: false })
const json = express.json({ limit: '2mb' })
const needLogin = (req, res, next) => {
  req.person = auth.currentPerson(req)
  if (req.person && req.person.kind === 'human') return next()
  res.redirect(`/login?next=${encodeURIComponent(req.originalUrl)}`)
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
app.get('/login/link', (req, res) => {
  const p = auth.redeemLoginLink(req.query.t)
  if (!p) return res.status(400).send(pages.message('Link ungültig', 'Dieser Login-Link ist abgelaufen oder wurde schon benutzt. Bitte um einen neuen.'))
  auth.startSession(res, p.id)
  res.redirect('/')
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
  if (humans().length || !process.env.SETUP_TOKEN || req.body.token !== process.env.SETUP_TOKEN) return res.status(403).send(pages.message('Nicht erlaubt', 'Einrichtung ist abgeschlossen oder der Schlüssel stimmt nicht.'))
  const p = createPerson({ name: req.body.name, email: req.body.email, admin: true })
  auth.startSession(res, p.id)
  res.redirect('/')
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
    people: me.admin ? humans() : null,
    ms: auth.msEnabled(),
    ...extra
  }))
}
app.get('/', needLogin, (req, res) => renderHome(req, res))
app.post('/docs', needLogin, form, sameOrigin, (req, res) => {
  const t = String(req.body.title || '').trim() || 'Ohne Titel'
  const m = docs.createDoc(req.person, t, `# ${t}\n\n`)
  res.redirect(`/d/${m.id}`)
})
app.get('/d/:id', needLogin, (req, res) => {
  const meta = docs.getMeta(req.params.id)
  if (!meta || !docs.canAccess(req.person, meta)) return res.status(404).send(pages.message('Nicht gefunden', 'Dieses Dokument gibt es nicht oder es ist nicht mit dir geteilt.'))
  res.send(pages.editor({
    me: req.person, meta, owner: person(meta.owner), isOwner: docs.isOwner(req.person, meta),
    editors: (meta.editors || []).map(person).filter(Boolean), people: humans(), popout: req.query.popout === '1'
  }))
})
app.post('/d/:id/settings', needLogin, form, sameOrigin, (req, res) => {
  const meta = docs.getMeta(req.params.id)
  if (!meta || !docs.isOwner(req.person, meta)) return res.status(403).send(pages.message('Nicht erlaubt', 'Nur die besitzende Person kann das ändern.'))
  if (req.body.title) meta.title = String(req.body.title).slice(0, 200)
  if (req.body.team) meta.team = req.body.team === '1'
  if (req.body.add) meta.editors = [...new Set([...(meta.editors || []), req.body.add])]
  if (req.body.remove) meta.editors = (meta.editors || []).filter(e => e !== req.body.remove)
  if (req.body.delete === '1') { docs.deleteDoc(meta.id); return res.redirect('/') }
  save()
  res.redirect(`/d/${meta.id}`)
})
app.get('/d/:id/versions', needLogin, (req, res) => {
  const meta = docs.getMeta(req.params.id)
  if (!meta || !docs.canAccess(req.person, meta)) return res.status(404).json([])
  res.json(docs.versions(meta.id).reverse().map(v => ({ v: v.v, at: v.at, by: v.by, note: v.note, text: v.text })))
})
app.post('/d/:id/restore', needLogin, json, sameOrigin, async (req, res) => {
  const meta = docs.getMeta(req.params.id)
  if (!meta || !docs.canAccess(req.person, meta)) return res.status(404).json({})
  const ver = docs.versions(meta.id).find(x => x.v === Number(req.body.v))
  if (!ver) return res.status(404).json({})
  const room = docs.getRoom(meta.id)
  room.doc.transact(() => { room.text.delete(0, room.text.length); room.text.insert(0, ver.text) }, { actor: req.person.id })
  docs.snapshot(meta.id, req.person, `Version ${ver.v} wiederhergestellt`)
  res.json({ ok: true })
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
server.on('upgrade', (req, socket, head) => {
  const m = /^\/ws\/([a-f0-9]+)(?:\?.*)?$/.exec(req.url || '')
  const cookies = Object.fromEntries((req.headers.cookie || '').split(';').map(c => c.trim().split('=').map(decodeURIComponent)).filter(p => p.length === 2))
  const who = auth.sessionPerson(cookies.wk_session)
  const meta = m && docs.getMeta(m[1])
  const origin = req.headers.origin
  if (!who || !meta || !docs.canAccess(who, meta) || (origin && origin !== new URL(URL_).origin)) {
    socket.write('HTTP/1.1 403 Forbidden\r\n\r\n')
    return socket.destroy()
  }
  wss.handleUpgrade(req, socket, head, ws => docs.handleConnection(ws, meta.id, who))
})
server.listen(PORT, () => console.log(`UDS Werkzeuge auf ${URL_} (Port ${PORT})`))
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => { docs.persistAll(); flush(); process.exit(0) })
