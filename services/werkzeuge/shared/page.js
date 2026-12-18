// Seitenweises Blättern mit stabilem Cursor (Keyset statt Offset):
// Liste ist nach updated absteigend, bei Gleichstand nach id sortiert. Der Cursor merkt sich
// das letzte gelieferte Paar; Änderungen zwischen zwei Abrufen verschieben so nichts doppelt.
export const DEFAULT_LIMIT = 50
export const MAX_LIMIT = 200

const b64 = s => (typeof Buffer !== 'undefined' ? Buffer.from(s).toString('base64') : btoa(unescape(encodeURIComponent(s)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const unb64 = s => { s = String(s).replace(/-/g, '+').replace(/_/g, '/'); return typeof Buffer !== 'undefined' ? Buffer.from(s, 'base64').toString() : decodeURIComponent(escape(atob(s))) }

export const order = (a, b) => (b.updated - a.updated) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
export const encodeCursor = item => b64(JSON.stringify([item.updated, item.id]))
export function decodeCursor (c) {
  if (!c) return null
  try { const [u, id] = JSON.parse(unb64(c)); if (typeof u === 'number' && typeof id === 'string') return { updated: u, id } } catch {}
  throw new Error('Ungültiger Cursor')
}

// items: Objekte mit updated (Zahl) und id (String)
export function paginate (items, { limit = DEFAULT_LIMIT, cursor } = {}) {
  const n = Math.max(1, Math.min(MAX_LIMIT, Number(limit) || DEFAULT_LIMIT))
  const after = decodeCursor(cursor)
  const sorted = [...items].sort(order)
  const start = after ? sorted.findIndex(m => order(m, after) > 0) : 0
  const rest = start < 0 ? [] : sorted.slice(start)
  const page = rest.slice(0, n)
  return { items: page, next: rest.length > n ? encodeCursor(page[page.length - 1]) : null, total: items.length }
}
