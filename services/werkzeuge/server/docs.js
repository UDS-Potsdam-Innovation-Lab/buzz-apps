// Dokumente: Yjs-Räume mit Live-Sync (y-websocket-Protokoll), Rechte, Versionen, Kommentare und Agenten-Präsenz.
import { normalizeTheme } from '../shared/theme.js'
import fs from 'node:fs'
import path from 'node:path'
import * as Y from 'yjs'
import * as syncProtocol from 'y-protocols/sync'
import * as awarenessProtocol from 'y-protocols/awareness'
import * as encoding from 'lib0/encoding'
import * as decoding from 'lib0/decoding'
import { db, save, newId, now, person, principalOf, DATA_DIR } from './store.js'

const DOCS = path.join(DATA_DIR, 'docs')
const MSG_SYNC = 0
const MSG_AWARENESS = 1
const rooms = new Map()

// ---------- Rechte ----------
export function canAccess (actor, meta) {
  const p = principalOf(actor)
  if (!p || !meta) return false
  return meta.team || meta.owner === p.id || (meta.editors || []).includes(p.id)
}
export const isOwner = (actor, meta) => principalOf(actor)?.id === meta.owner
export const listDocs = actor => Object.values(db().docs).filter(m => canAccess(actor, m)).sort((a, b) => b.updated - a.updated)
export const getMeta = id => db().docs[id]

export const KINDS = {
  text: { label: 'Text', plural: 'Texte', icon: '¶' },
  sheet: { label: 'Tabelle', plural: 'Tabellen', icon: '▦' },
  slides: { label: 'Folien', plural: 'Folien', icon: '▭' },
  app: { label: 'App', plural: 'Apps', icon: '⧉' }
}
export const kindOf = meta => (meta && KINDS[meta.kind] ? meta.kind : 'text')

// Inhalt eines Raums als Zeichenkette (für Versionen und zum Lesen)
export function serialize (room) {
  if (room.kind === 'sheet') {
    const cells = room.cells.toJSON()
    if (room.views.length) cells.__views = room.views.toArray()
    return JSON.stringify(cells)
  }
  if (room.kind === 'slides') return JSON.stringify(room.slides.toArray().map(m => m.toJSON()))
  return room.text.toString()
}
// Setzt den Inhalt aus serialize() zurück
export function restoreContent (room, data, origin) {
  room.doc.transact(() => {
    if (room.kind === 'sheet') {
      const cells = JSON.parse(data || '{}')
      const views = Array.isArray(cells.__views) ? cells.__views : []
      delete cells.__views
      if (JSON.stringify(room.views.toArray()) !== JSON.stringify(views)) { room.views.delete(0, room.views.length); room.views.push(views) }
      for (const k of [...room.cells.keys()]) if (!(k in cells)) room.cells.delete(k)
      for (const [k, v] of Object.entries(cells)) if (room.cells.get(k) !== v) room.cells.set(k, v)
    } else if (room.kind === 'slides') {
      room.slides.delete(0, room.slides.length)
      room.slides.push(JSON.parse(data || '[]').map(slideMap))
    } else {
      room.text.delete(0, room.text.length)
      room.text.insert(0, data || '')
    }
  }, origin)
}
export function slideMap (obj) {
  const m = new Y.Map()
  for (const [k, v] of Object.entries({ id: newId(), layout: 'text', title: '', body: '', notes: '', ...obj })) m.set(k, v)
  return m
}

export function createDoc (actor, title, initial = '', kind = 'text') {
  const owner = principalOf(actor)
  const id = newId()
  if (!KINDS[kind]) kind = 'text'
  db().docs[id] = { id, kind, title: title || 'Ohne Titel', owner: owner.id, team: false, editors: [], created: now(), updated: now() }
  save()
  const room = getRoom(id)
  if (initial) restoreContent(room, typeof initial === 'string' ? initial : JSON.stringify(initial), { actor: actor.id })
  addVersion(room, [actor.id], 'Angelegt')
  return db().docs[id]
}

// Kopie als Vorlage (Blaupause): Inhalt ja, App-Daten, Kommentare und Freigaben nein
export function copyDoc (actor, id, title) {
  const src = db().docs[id]
  const room = getRoom(id)
  let data = serialize(room)
  if (room.kind === 'slides') data = JSON.stringify(JSON.parse(data).map(({ id: _, ...s }) => s))
  const meta = createDoc(actor, title, data, kindOf(src))
  if (room.kind === 'slides' && room.theme.size) setTheme(meta.id, actor, room.theme.toJSON())
  meta.copiedFrom = id
  if (src.policy) meta.policy = { ...src.policy }
  save()
  return meta
}

// Design eines Foliensatzes setzen (geprüft); Rückgabe: vollständiges Design
export function setTheme (id, actor, theme) {
  const room = getRoom(id)
  const n = normalizeTheme(theme)
  room.doc.transact(() => { for (const [k, v] of Object.entries(n)) room.theme.set(k, v) }, { actor: actor.id })
  return n
}
export const themeOf = id => normalizeTheme(getRoom(id).theme.toJSON())

export function deleteDoc (id) {
  const room = rooms.get(id)
  if (room) { for (const c of room.conns.keys()) c.close(4404, 'gelöscht'); rooms.delete(id) }
  for (const f of [`${id}.bin`, `${id}.versions.json`]) fs.rmSync(path.join(DOCS, f), { force: true })
  delete db().docs[id]
  save()
}

// ---------- Räume ----------
export function getRoom (id) {
  let room = rooms.get(id)
  if (room) return room
  const doc = new Y.Doc({ gc: true })
  try { Y.applyUpdate(doc, fs.readFileSync(path.join(DOCS, `${id}.bin`))) } catch {}
  const awareness = new awarenessProtocol.Awareness(doc)
  awareness.setLocalState(null)
  room = {
    id, kind: kindOf(db().docs[id]), doc, awareness,
    text: doc.getText('md'), // Text: Markdown; App: HTML-Code
    cells: doc.getMap('cells'), // Tabelle: "A1" -> Rohwert
    slides: doc.getArray('slides'), // Folien: Y.Map je Folie
    theme: doc.getMap('theme'), // Folien: Design (shared/theme.js)
    views: doc.getArray('views'), // Tabelle: Diagramme und Pivots (shared/analysis.js)
    data: doc.getMap('data'), // App: gemeinsamer Speicher
    comments: doc.getArray('comments'),
    conns: new Map(), agents: new Map(), editors: new Set(), lastVersion: 0, saveTimer: null
  }
  rooms.set(id, room)

  doc.on('update', (update, origin) => {
    const msg = encoding.createEncoder()
    encoding.writeVarUint(msg, MSG_SYNC)
    syncProtocol.writeUpdate(msg, update)
    broadcast(room, encoding.toUint8Array(msg))
    const who = origin?.actor || room.conns.get(origin)?.id
    if (who) room.editors.add(who)
    const meta = db().docs[id]
    if (meta) { meta.updated = now(); save() }
    clearTimeout(room.saveTimer)
    room.saveTimer = setTimeout(() => persist(room), 1500)
  })
  awareness.on('update', ({ added, updated, removed }, origin) => {
    const changed = added.concat(updated, removed)
    const conn = room.conns.get(origin)
    if (conn) for (const c of added.concat(updated)) conn.clientIds.add(c)
    const msg = encoding.createEncoder()
    encoding.writeVarUint(msg, MSG_AWARENESS)
    encoding.writeVarUint8Array(msg, awarenessProtocol.encodeAwarenessUpdate(awareness, changed))
    broadcast(room, encoding.toUint8Array(msg))
  })
  return room
}

function persist (room) {
  fs.writeFileSync(path.join(DOCS, `${room.id}.bin`), Y.encodeStateAsUpdate(room.doc))
  // Menschliche Änderungen: höchstens alle 5 Minuten eine Version
  if (room.editors.size && now() - room.lastVersion > 5 * 60 * 1000) addVersion(room, [...room.editors])
}

export function persistAll () { for (const r of rooms.values()) { clearTimeout(r.saveTimer); persist(r) } }

function broadcast (room, data) {
  for (const ws of room.conns.keys()) if (ws.readyState === 1) ws.send(data, { binary: true })
}

// ---------- Versionen ----------
const versionsFile = id => path.join(DOCS, `${id}.versions.json`)
export function versions (id) {
  try { return JSON.parse(fs.readFileSync(versionsFile(id), 'utf8')) } catch { return [] }
}
export function addVersion (room, actorIds, note = '') {
  const list = versions(room.id)
  const text = serialize(room)
  if (list.length && list[list.length - 1].text === text) { room.editors.clear(); return }
  const by = actorIds.map(a => person(a)).filter(Boolean).map(p => ({ id: p.id, name: p.name, kind: p.kind }))
  list.push({ v: (list.at(-1)?.v || 0) + 1, at: now(), by, note, text })
  while (list.length > 100) list.shift()
  fs.writeFileSync(versionsFile(room.id), JSON.stringify(list))
  room.editors.clear()
  room.lastVersion = now()
}
export function snapshot (id, actor, note) { addVersion(getRoom(id), [actor.id], note) }

// ---------- WebSocket (Browser) ----------
export function handleConnection (ws, docId, actor) {
  const room = getRoom(docId)
  room.conns.set(ws, { id: actor.id, clientIds: new Set() })
  ws.binaryType = 'arraybuffer'
  ws.on('message', data => {
    try {
      const dec = decoding.createDecoder(new Uint8Array(data))
      const type = decoding.readVarUint(dec)
      if (type === MSG_SYNC) {
        const enc = encoding.createEncoder()
        encoding.writeVarUint(enc, MSG_SYNC)
        syncProtocol.readSyncMessage(dec, enc, room.doc, ws)
        if (encoding.length(enc) > 1) ws.send(encoding.toUint8Array(enc), { binary: true })
      } else if (type === MSG_AWARENESS) {
        awarenessProtocol.applyAwarenessUpdate(room.awareness, decoding.readVarUint8Array(dec), ws)
      }
    } catch (e) { console.error('ws', e.message) }
  })
  ws.on('close', () => {
    const c = room.conns.get(ws)
    room.conns.delete(ws)
    if (c) awarenessProtocol.removeAwarenessStates(room.awareness, [...c.clientIds], null)
    if (room.editors.size) addVersion(room, [...room.editors])
  })
  // Sync Schritt 1 und aktuelle Präsenz senden
  const enc = encoding.createEncoder()
  encoding.writeVarUint(enc, MSG_SYNC)
  syncProtocol.writeSyncStep1(enc, room.doc)
  ws.send(encoding.toUint8Array(enc), { binary: true })
  const states = [...room.awareness.getStates().keys()]
  if (states.length) {
    const a = encoding.createEncoder()
    encoding.writeVarUint(a, MSG_AWARENESS)
    encoding.writeVarUint8Array(a, awarenessProtocol.encodeAwarenessUpdate(room.awareness, states))
    ws.send(encoding.toUint8Array(a), { binary: true })
  }
}

// ---------- Agenten: Präsenz und sichtbares Schreiben ----------
// Fokus für Tabellen und Folien: z. B. { cells: ["B2","B3"] } oder { slide: "<id>" }
export function agentFocus (docId, actor, focus) { setAgentState(getRoom(docId), actor, { focus }) }

function agentPresence (room, actor, index, length = 0) {
  const pos = i => JSON.parse(JSON.stringify(Y.createRelativePositionFromTypeIndex(room.text, Math.max(0, Math.min(i, room.text.length)))))
  setAgentState(room, actor, { cursor: { anchor: pos(index), head: pos(index + length) } })
}

function setAgentState (room, actor, extra) {
  let a = room.agents.get(actor.id)
  if (!a) {
    const aw = new awarenessProtocol.Awareness(new Y.Doc())
    clearInterval(aw._checkInterval)
    a = { aw, timer: null }
    room.agents.set(actor.id, a)
  }
  const owner = principalOf(actor)
  a.aw.setLocalState({
    user: { name: actor.name, color: actor.color, colorLight: actor.color + '33', kind: 'agent', for: owner?.name },
    ...extra
  })
  awarenessProtocol.applyAwarenessUpdate(room.awareness, awarenessProtocol.encodeAwarenessUpdate(a.aw, [a.aw.clientID]), 'agent')
  clearTimeout(a.timer)
  a.timer = setTimeout(() => {
    a.aw.setLocalState(null)
    awarenessProtocol.applyAwarenessUpdate(room.awareness, awarenessProtocol.encodeAwarenessUpdate(a.aw, [a.aw.clientID]), 'agent')
    a.aw.destroy()
    room.agents.delete(actor.id)
  }, 12000)
}

const sleep = ms => new Promise(r => setTimeout(r, ms))

// Ersetzt [from, to) durch text. Wenn jemand zuschaut, schreibt der Agent sichtbar in Stücken.
export async function agentWrite (docId, actor, from, to, text) {
  const room = getRoom(docId)
  const origin = { actor: actor.id }
  const watchers = room.conns.size > 0
  agentPresence(room, actor, from, to - from)
  if (watchers && to > from) await sleep(500)
  room.doc.transact(() => { if (to > from) room.text.delete(from, to - from) }, origin)
  // Position relativ halten (links gebunden), falls Menschen währenddessen tippen
  const startRel = Y.createRelativePositionFromTypeIndex(room.text, from, -1)
  if (!watchers || text.length === 0) {
    room.doc.transact(() => room.text.insert(from, text), origin)
    agentPresence(room, actor, from + text.length)
  } else {
    const chunk = Math.max(12, Math.ceil(text.length / 60))
    for (let i = 0; i < text.length; i += chunk) {
      const at = Y.createAbsolutePositionFromRelativePosition(startRel, room.doc)?.index ?? from
      room.doc.transact(() => room.text.insert(at + i, text.slice(i, i + chunk)), origin)
      agentPresence(room, actor, at + Math.min(i + chunk, text.length))
      await sleep(25)
    }
  }
  addVersion(room, [actor.id])
  return room.text.toString()
}

// Tabelle: Zellen setzen, Agent sichtbar Zelle für Zelle
export async function agentSetCells (docId, actor, cells) {
  const room = getRoom(docId)
  const origin = { actor: actor.id }
  const keys = Object.keys(cells)
  const watchers = room.conns.size > 0
  for (let i = 0; i < keys.length; i += watchers ? 4 : keys.length) {
    const part = keys.slice(i, i + (watchers ? 4 : keys.length))
    setAgentState(room, actor, { focus: { cells: part } })
    room.doc.transact(() => {
      for (const k of part) { const v = cells[k]; if (v === '' || v == null) room.cells.delete(k); else room.cells.set(k, String(v)) }
    }, origin)
    if (watchers) await sleep(120)
  }
  addVersion(room, [actor.id])
}

// Folien: Operationen add/update/delete/move
export async function agentSlides (docId, actor, ops) {
  const room = getRoom(docId)
  const origin = { actor: actor.id }
  const watchers = room.conns.size > 0
  const idx = id => room.slides.toArray().findIndex(m => m.get('id') === id)
  const done = []
  for (const op of ops) {
    room.doc.transact(() => {
      if (op.op === 'add') {
        const at = op.after ? idx(op.after) + 1 : (op.index ?? room.slides.length)
        const m = slideMap(op.slide || {})
        room.slides.insert(Math.max(0, Math.min(at, room.slides.length)), [m])
        done.push({ op: 'add', id: m.get('id') })
        setAgentState(room, actor, { focus: { slide: m.get('id') } })
      } else if (op.op === 'update') {
        const i = idx(op.id); if (i < 0) throw new Error(`Folie ${op.id} nicht gefunden`)
        const m = room.slides.get(i)
        for (const [k, v] of Object.entries(op.slide || {})) if (k !== 'id') m.set(k, v)
        done.push({ op: 'update', id: op.id })
        setAgentState(room, actor, { focus: { slide: op.id } })
      } else if (op.op === 'delete') {
        const i = idx(op.id); if (i < 0) throw new Error(`Folie ${op.id} nicht gefunden`)
        room.slides.delete(i, 1); done.push({ op: 'delete', id: op.id })
      } else if (op.op === 'move') {
        const i = idx(op.id); if (i < 0) throw new Error(`Folie ${op.id} nicht gefunden`)
        const obj = room.slides.get(i).toJSON(); room.slides.delete(i, 1)
        room.slides.insert(Math.max(0, Math.min(op.index, room.slides.length)), [slideMap(obj)])
        done.push({ op: 'move', id: op.id })
      } else throw new Error(`Unbekannte Operation ${op.op}`)
    }, origin)
    if (watchers) await sleep(250)
  }
  addVersion(room, [actor.id])
  return done
}

export function addComment (docId, actor, quote, body) {
  const room = getRoom(docId)
  const c = new Y.Map()
  const entry = { id: newId(), author: actor.id, name: actor.name, kind: actor.kind, color: actor.color, quote: quote || '', text: body, at: now(), resolved: false }
  room.doc.transact(() => { for (const [k, v] of Object.entries(entry)) c.set(k, v); room.comments.push([c]) }, { actor: actor.id })
  const i = quote && (room.kind === 'text' || room.kind === 'app') ? room.text.toString().indexOf(quote) : -1
  if (actor.kind === 'agent' && i >= 0) agentPresence(room, actor, i, quote.length)
  return entry
}
export const comments = docId => getRoom(docId).comments.toArray().map(m => m.toJSON())

export function presence (docId) {
  const room = rooms.get(docId)
  if (!room) return []
  return [...room.awareness.getStates().values()].map(s => s.user).filter(Boolean)
}

// Inhalt zum Anschauen (Vorschaubilder), ohne einen Raum dauerhaft zu laden
export function peek (id) {
  const live = rooms.get(id)
  if (live) return { text: live.text.toString(), cells: live.cells.toJSON(), slides: live.slides.toArray().map(m => m.toJSON()), theme: live.theme.toJSON() }
  const doc = new Y.Doc({ gc: true })
  try { Y.applyUpdate(doc, fs.readFileSync(path.join(DOCS, `${id}.bin`))) } catch {}
  const out = { text: doc.getText('md').toString(), cells: doc.getMap('cells').toJSON(), slides: doc.getArray('slides').toArray().map(m => m.toJSON()), theme: doc.getMap('theme').toJSON() }
  doc.destroy()
  return out
}
