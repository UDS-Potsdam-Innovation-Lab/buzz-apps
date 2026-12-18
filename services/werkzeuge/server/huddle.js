// Audio-Huddles je Dokument: der Server vermittelt nur die WebRTC-Verabredung (Signalisierung),
// der Ton läuft direkt zwischen den Browsern.
import crypto from 'node:crypto'
import { person } from './store.js'

export const MAX_JOINED = 6     // Mesh: mehr Teilnehmende verkraften die Browser nicht
const MAX_CONNS = 40     // offene Verbindungen je Dokument (auch Zuschauende)
const rooms = new Map() // docId -> Map(peerId -> { ws, person, joined, muted })

// Agenten sind im Roster gekennzeichnet (agent: true, fuer: Person, in deren Auftrag sie mithören),
// damit Menschen immer sehen, wer zuhört.
const pub = (id, p) => ({
  id, name: p.person.name, color: p.person.color, joined: p.joined, muted: p.muted,
  ...(p.person.kind === 'agent' ? { agent: true, fuer: person(p.person.principal)?.name || null } : {})
})
function send (ws, msg) { if (ws.readyState === 1) ws.send(JSON.stringify(msg)) }
function broadcast (room, msg, except) { for (const [id, p] of room) if (id !== except) send(p.ws, msg) }
const roster = room => [...room].map(([id, p]) => pub(id, p))

export function handleHuddle (ws, docId, person) {
  if (!rooms.has(docId)) rooms.set(docId, new Map())
  const room = rooms.get(docId)
  if (room.size >= MAX_CONNS) { send(ws, { type: 'full' }); return ws.close(1013, 'voll') }
  const id = crypto.randomBytes(6).toString('hex')
  const me = { ws, person, joined: false, muted: false }
  room.set(id, me)
  send(ws, { type: 'welcome', id, peers: roster(room), ice: iceServers() })
  broadcast(room, { type: 'roster', peers: roster(room) }, id)
  ws.on('message', raw => {
    let m
    try { m = JSON.parse(String(raw)) } catch { return }
    if (!m || typeof m !== 'object') return
    if (m.type === 'join' && !me.joined && [...room.values()].filter(p => p.joined).length >= MAX_JOINED) {
      send(ws, { type: 'full' })
    } else if (m.type === 'join' || m.type === 'leave') {
      me.joined = m.type === 'join'
      if (me.joined) me.muted = false
      broadcast(room, { type: m.type, from: id }, id)
      broadcast(room, { type: 'roster', peers: roster(room) })
    } else if (m.type === 'mute') {
      me.muted = !!m.muted
      broadcast(room, { type: 'roster', peers: roster(room) })
    } else if (m.type === 'signal' && typeof m.to === 'string' && room.has(m.to) && me.joined) {
      const data = JSON.stringify(m.data ?? null)
      if (data.length < 64000) send(room.get(m.to).ws, { type: 'signal', from: id, data: m.data })
    } else if (m.type === 'speaking') {
      broadcast(room, { type: 'speaking', from: id, on: !!m.on }, id)
    }
  })
  ws.on('close', () => {
    room.delete(id)
    if (me.joined) broadcast(room, { type: 'leave', from: id })
    broadcast(room, { type: 'roster', peers: roster(room) })
    if (!room.size) rooms.delete(docId)
  })
}

export const huddleSize = docId => [...(rooms.get(docId)?.values() || [])].filter(p => p.joined).length

// ICE-Server für Browser und Agenten; TURN (Cloudflare Realtime) kommt hier dazu, sobald ein Schlüssel da ist.
export const iceServers = () => [{ urls: 'stun:stun.cloudflare.com:3478' }]
export const huddleRoster = docId => rooms.has(docId) ? roster(rooms.get(docId)) : []
