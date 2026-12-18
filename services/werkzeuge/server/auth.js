// Anmeldung: Menschen per Login-Link oder Microsoft 365, Agenten per OAuth (MCP-Spezifikation) oder Agenten-Schlüssel.
import crypto from 'node:crypto'
import { db, save, hash, secret, newId, now, person, personByEmail, createPerson } from './store.js'
import { InvalidGrantError, InvalidTokenError, InvalidRequestError } from '@modelcontextprotocol/sdk/server/auth/errors.js'

const DAY = 24 * 3600 * 1000
export const PUBLIC_URL = (process.env.PUBLIC_URL || 'http://localhost:3000').replace(/\/$/, '')
const SECURE = PUBLIC_URL.startsWith('https://')
const COOKIE = 'wk_session'

// ---------- Sitzungen (Browser) ----------
export function startSession (res, personId) {
  const s = secret()
  db().sessions[hash(s)] = { personId, expires: now() + 30 * DAY }
  save()
  res.cookie(COOKIE, s, { httpOnly: true, secure: SECURE, sameSite: 'lax', maxAge: 30 * DAY, path: '/' })
}
export function sessionPerson (cookieValue) {
  if (!cookieValue) return null
  const s = db().sessions[hash(cookieValue)]
  if (!s || s.expires < now()) return null
  return person(s.personId) || null
}
export function currentPerson (req) { return sessionPerson(req.cookies?.[COOKIE]) }
export function endSession (req, res) {
  const c = req.cookies?.[COOKIE]
  if (c) { delete db().sessions[hash(c)]; save() }
  res.clearCookie(COOKIE, { path: '/' })
}

// ---------- Login-Links (einmalig, 7 Tage) ----------
export function createLoginLink (personId) {
  const s = secret('ll_')
  db().loginLinks[hash(s)] = { personId, expires: now() + 7 * DAY }
  save()
  return `${PUBLIC_URL}/login/link?t=${s}`
}
export function peekLoginLink (token) {
  const l = db().loginLinks[hash(token || '')]
  return Boolean(l && l.expires >= now())
}
export function redeemLoginLink (token) {
  const h = hash(token || '')
  const l = db().loginLinks[h]
  if (!l || l.expires < now()) return null
  delete db().loginLinks[h]
  save()
  return person(l.personId)
}

// ---------- Microsoft 365 (optional, per Umgebungsvariablen) ----------
const MS = {
  tenant: process.env.MS_TENANT_ID || 'organizations',
  clientId: process.env.MS_CLIENT_ID,
  clientSecret: process.env.MS_CLIENT_SECRET,
  domains: (process.env.ALLOWED_EMAIL_DOMAINS || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean),
  // Erlaubte Entra-Tenants (IDs). Ohne Angabe: nur der Tenant aus MS_TENANT_ID, falls das eine konkrete ID ist.
  tenants: (process.env.MS_ALLOWED_TENANTS || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean)
}
const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const allowedTenants = () => MS.tenants.length ? MS.tenants : (GUID.test(MS.tenant.toLowerCase()) ? [MS.tenant.toLowerCase()] : [])
export const msEnabled = () => Boolean(MS.clientId && MS.clientSecret)
const msPending = new Map() // state -> { verifier, next, expires }

export function msStart (next) {
  const state = secret()
  const verifier = secret()
  const challenge = crypto.createHash('sha256').update(verifier).digest('base64url')
  for (const [k, v] of msPending) if (v.expires < now()) msPending.delete(k)
  if (msPending.size > 10000) throw new Error('Zu viele Anmeldungen gleichzeitig, bitte gleich noch einmal.')
  msPending.set(state, { verifier, next, expires: now() + 10 * 60 * 1000 })
  const u = new URL(`https://login.microsoftonline.com/${MS.tenant}/oauth2/v2.0/authorize`)
  u.search = new URLSearchParams({
    client_id: MS.clientId, response_type: 'code', redirect_uri: `${PUBLIC_URL}/login/microsoft/callback`,
    response_mode: 'query', scope: 'openid profile email', state, code_challenge: challenge, code_challenge_method: 'S256'
  })
  return u.toString()
}
export async function msCallback ({ code, state }) {
  const p = msPending.get(state)
  msPending.delete(state)
  if (!p || p.expires < now()) throw new Error('Anmeldung abgelaufen, bitte noch einmal.')
  const r = await fetch(`https://login.microsoftonline.com/${MS.tenant}/oauth2/v2.0/token`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: MS.clientId, client_secret: MS.clientSecret, grant_type: 'authorization_code', code,
      redirect_uri: `${PUBLIC_URL}/login/microsoft/callback`, code_verifier: p.verifier
    })
  })
  const t = await r.json()
  if (!t.id_token) throw new Error('Microsoft hat die Anmeldung abgelehnt.')
  // id_token kommt direkt vom Token-Endpunkt über TLS; für den Prototyp genügt das Auslesen.
  let claims
  try { claims = JSON.parse(Buffer.from(String(t.id_token).split('.')[1] || '', 'base64url').toString()) } catch { throw new Error('Microsoft-Antwort unlesbar.') }
  // Nur Konten aus freigegebenen Tenants: E-Mail und preferred_username kann man in einem fremden
  // Tenant frei setzen („nOAuth“). Deshalb Tenant prüfen und das Konto an die feste Objekt-ID (tid/oid) binden.
  const tid = String(claims.tid || '').toLowerCase()
  const oid = String(claims.oid || '')
  if (claims.aud !== MS.clientId || !tid || !oid) throw new Error('Microsoft-Antwort passt nicht zu dieser Anwendung.')
  if (!allowedTenants().includes(tid)) throw new Error('Diese Organisation ist hier nicht freigeschaltet.')
  const msId = `${tid}:${oid}`
  const email = (claims.email || claims.preferred_username || '').toLowerCase()
  let who = Object.values(db().people).find(x => x.kind === 'human' && x.msId === msId)
  if (!who) {
    who = email && personByEmail(email)
    if (who?.msId) throw new Error('Dieses Konto ist schon mit einer anderen Microsoft-Anmeldung verknüpft.')
    if (!who) {
      const domain = email.split('@')[1]
      if (!email || !MS.domains.includes(domain)) throw new Error(`${email || 'Dieses Konto'} ist hier noch nicht freigeschaltet.`)
      who = createPerson({ name: claims.name || email, email })
    }
    who.msId = msId
    save()
  }
  return { who, next: p.next }
}

// ---------- Einbettung (MCP App): kurzlebiger Schlüssel für genau ein Dokument ----------
// Die Oberfläche in Claude o. Ä. arbeitet als die Person, in deren Auftrag der Agent handelt.
export function createEmbedToken (actor, docId) {
  const t = secret('em_')
  const principal = actor.kind === 'agent' ? actor.principal : actor.id
  db().tokens[hash(t)] = { type: 'embed', agentId: principal, docId, clientId: 'embed', expires: now() + 2 * 3600 * 1000 }
  save()
  return t
}
export function embedPerson (token, docId) {
  const t = token && db().tokens[hash(token)]
  if (!t || t.type !== 'embed' || t.expires < now() || t.docId !== docId) return null
  return person(t.agentId) || null
}

// ---------- Huddle-Zugang für Agenten: kurzlebiger Schlüssel für genau einen Huddle ----------
// Gilt nur zum Verbinden (10 Min.); die Verbindung selbst bleibt danach offen. Der Agent erscheint
// im Huddle unter seinem eigenen Namen (nicht als die Person, für die er arbeitet).
export const HUDDLE_TOKEN_TTL = 10 * 60 * 1000
export function createHuddleToken (actor, docId) {
  const t = secret('hd_')
  const expires = now() + HUDDLE_TOKEN_TTL
  db().tokens[hash(t)] = { type: 'huddle', agentId: actor.id, docId, clientId: 'huddle', expires }
  save()
  return { token: t, expires }
}
export function huddlePerson (token, docId) {
  const t = token && db().tokens[hash(token)]
  if (!t || t.type !== 'huddle' || t.expires < now() || t.docId !== docId) return null
  return person(t.agentId) || null
}

// ---------- Agenten ----------
export function agentFor (principal, name) {
  const existing = Object.values(db().people).find(p => p.kind === 'agent' && p.principal === principal.id && p.name === name)
  return existing || createPerson({ name, kind: 'agent', principal: principal.id })
}
export function createAgentKey (principal, name) {
  const agent = agentFor(principal, name)
  const key = secret('wk_')
  db().tokens[hash(key)] = { type: 'key', agentId: agent.id, clientId: 'agent-key', label: name, created: now(), expires: now() + 365 * DAY }
  save()
  return { agent, key }
}
export function listGrants (principalId) {
  return Object.entries(db().tokens)
    .filter(([, t]) => (t.type === 'key' || t.type === 'refresh') && person(t.agentId)?.principal === principalId)
    .map(([h, t]) => ({ id: h.slice(0, 12), type: t.type, agent: person(t.agentId)?.name, created: t.created, expires: t.expires }))
}
export function revokeGrant (principalId, shortId) {
  const tokens = db().tokens
  for (const [h, t] of Object.entries(tokens)) {
    if (h.startsWith(shortId) && person(t.agentId)?.principal === principalId) {
      // mit dem Refresh-Token auch die Access-Tokens desselben Zugriffs entfernen
      for (const [h2, t2] of Object.entries(tokens)) if (t2.grant && t2.grant === t.grant && t.grant) delete tokens[h2]
      delete tokens[h]
    }
  }
  save()
}

// ---------- OAuth-Server für MCP-Clients (Claude Code, Claude Desktop, …) ----------
export const clientsStore = {
  getClient: id => db().clients[id],
  registerClient (client) {
    const full = { ...client, client_id: newId() + newId(), client_id_issued_at: Math.floor(now() / 1000) }
    db().clients[full.client_id] = full
    save()
    return full
  }
}

function issueTokens (agentId, clientId, grant = newId()) {
  const access = secret('at_')
  const refresh = secret('rt_')
  db().tokens[hash(access)] = { type: 'access', agentId, clientId, grant, expires: now() + 7 * DAY }
  db().tokens[hash(refresh)] = { type: 'refresh', agentId, clientId, grant, created: now(), expires: now() + 90 * DAY }
  save()
  return { access_token: access, token_type: 'bearer', expires_in: 7 * 24 * 3600, refresh_token: refresh }
}

export const provider = {
  clientsStore,
  async authorize (client, params, res) {
    const id = newId()
    db().pending[id] = { clientId: client.client_id, params: { ...params, resource: params.resource?.href }, expires: now() + 15 * 60 * 1000 }
    save()
    res.redirect(`${PUBLIC_URL}/oauth/consent?req=${id}`)
  },
  async challengeForAuthorizationCode (client, code) {
    const c = db().codes[hash(code)]
    if (!c || c.clientId !== client.client_id) throw new InvalidGrantError('Unbekannter Code')
    return c.challenge
  },
  async exchangeAuthorizationCode (client, code, _verifier, redirectUri) {
    const h = hash(code)
    const c = db().codes[h]
    if (!c || c.clientId !== client.client_id || c.expires < now()) throw new InvalidGrantError('Code ungültig oder abgelaufen')
    if (redirectUri && redirectUri !== c.redirectUri) throw new InvalidGrantError('redirect_uri passt nicht')
    delete db().codes[h]
    return issueTokens(c.agentId, client.client_id)
  },
  async exchangeRefreshToken (client, refreshToken) {
    const h = hash(refreshToken)
    const t = db().tokens[h]
    if (!t || t.type !== 'refresh' || t.clientId !== client.client_id || t.expires < now()) throw new InvalidGrantError('Refresh-Token ungültig')
    delete db().tokens[h]
    for (const [h2, t2] of Object.entries(db().tokens)) if (t2.grant === t.grant && t2.type === 'access') delete db().tokens[h2]
    return issueTokens(t.agentId, client.client_id, t.grant)
  },
  async verifyAccessToken (token) {
    const t = db().tokens[hash(token)]
    if (!t || (t.type !== 'access' && t.type !== 'key') || t.expires < now()) throw new InvalidTokenError('Token ungültig oder abgelaufen')
    const agent = person(t.agentId)
    if (!agent || !person(agent.principal)) throw new InvalidTokenError('Agent nicht mehr vorhanden')
    return { token, clientId: t.clientId, scopes: ['werkzeuge'], expiresAt: Math.floor(t.expires / 1000), extra: { agentId: agent.id } }
  },
  async revokeToken (client, { token }) {
    const h = hash(token)
    if (db().tokens[h]?.clientId === client.client_id) { delete db().tokens[h]; save() }
  }
}

// Nach Zustimmung im Browser: Code ausstellen und zum Client zurückleiten
export function approvePending (reqId, principal, agentName) {
  const p = db().pending[reqId]
  if (!p || p.expires < now()) throw new InvalidRequestError('Anfrage abgelaufen, bitte im Client neu verbinden.')
  delete db().pending[reqId]
  const agent = agentFor(principal, agentName)
  const code = secret('ac_')
  db().codes[hash(code)] = {
    clientId: p.clientId, agentId: agent.id, challenge: p.params.codeChallenge,
    redirectUri: p.params.redirectUri, expires: now() + 5 * 60 * 1000
  }
  // Zugriff in der Übersicht sichtbar machen
  save()
  const u = new URL(p.params.redirectUri)
  u.searchParams.set('code', code)
  if (p.params.state) u.searchParams.set('state', p.params.state)
  return u.toString()
}
export function denyPending (reqId) {
  const p = db().pending[reqId]
  if (!p) return null
  delete db().pending[reqId]
  save()
  const u = new URL(p.params.redirectUri)
  u.searchParams.set('error', 'access_denied')
  if (p.params.state) u.searchParams.set('state', p.params.state)
  return u.toString()
}
export const pendingInfo = reqId => {
  const p = db().pending[reqId]
  if (!p || p.expires < now()) return null
  return { client: db().clients[p.clientId] }
}
