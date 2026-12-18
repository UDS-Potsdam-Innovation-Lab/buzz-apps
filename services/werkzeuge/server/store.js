// Einfacher Speicher: eine JSON-Datei für Personen, Sitzungen, OAuth und Dokument-Metadaten.
// Geheimnisse (Sitzungen, Tokens, Schlüssel, Login-Links) liegen nur als SHA-256-Hash vor.
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'

export const DATA_DIR = process.env.DATA_DIR || '/data'
fs.mkdirSync(path.join(DATA_DIR, 'docs'), { recursive: true })
const FILE = path.join(DATA_DIR, 'state.json')

const empty = () => ({
  people: {},      // id -> { id, name, email, color, kind: 'human'|'agent', principal?, admin?, created }
  sessions: {},    // hash -> { personId, expires }
  loginLinks: {},  // hash -> { personId, expires }
  clients: {},     // client_id -> OAuth-Client (dynamische Registrierung)
  pending: {},     // id -> { clientId, params, expires }
  codes: {},       // hash -> { clientId, personId, agentId, challenge, redirectUri, resource, expires }
  tokens: {},      // hash -> { type: 'access'|'refresh'|'key', agentId, clientId, expires }
  docs: {}         // id -> { id, title, owner, team, editors: [], created, updated }
})

let state = empty()
try { state = { ...empty(), ...JSON.parse(fs.readFileSync(FILE, 'utf8')) } } catch {}

let timer = null
export function save () {
  clearTimeout(timer)
  timer = setTimeout(flush, 200)
}
export function flush () {
  clearTimeout(timer)
  const tmp = FILE + '.tmp'
  fs.writeFileSync(tmp, JSON.stringify(state, null, 1))
  fs.renameSync(tmp, FILE)
}

export const db = () => state
export const hash = s => crypto.createHash('sha256').update(s).digest('hex')
export const secret = (prefix = '') => prefix + crypto.randomBytes(24).toString('base64url')
export const newId = () => crypto.randomBytes(8).toString('hex')
export const now = () => Date.now()

const COLORS = ['#2563eb', '#db2777', '#059669', '#d97706', '#7c3aed', '#0891b2', '#dc2626', '#65a30d']
export const pickColor = seed => COLORS[parseInt(hash(seed).slice(0, 6), 16) % COLORS.length]

export function createPerson ({ name, email = '', kind = 'human', principal = null, admin = false }) {
  const id = newId()
  state.people[id] = { id, name, email: email.toLowerCase(), kind, principal, admin, color: pickColor(id), created: now() }
  save()
  return state.people[id]
}
export const person = id => state.people[id]
export const personByEmail = email => Object.values(state.people).find(p => p.kind === 'human' && p.email && p.email === email.toLowerCase())
export const humans = () => Object.values(state.people).filter(p => p.kind === 'human')

// Menschliche Person hinter einem Akteur (Agenten handeln im Auftrag)
export const principalOf = p => (p && p.kind === 'agent' ? person(p.principal) : p)

export function gc () {
  const t = now()
  for (const key of ['sessions', 'loginLinks', 'pending', 'codes', 'tokens']) {
    for (const [k, v] of Object.entries(state[key])) if (v.expires && v.expires < t) delete state[key][k]
  }
  save()
}
setInterval(gc, 60 * 60 * 1000).unref()
