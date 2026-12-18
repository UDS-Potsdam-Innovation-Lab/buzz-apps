// Bilder aus Importen (z. B. PowerPoint): inhaltsadressiert unter DATA_DIR/media.
// Der Dateiname ist ein Hash des Inhalts (nicht erratbar) und dient als Zugriffsschlüssel,
// damit Bilder auch in eingebetteten Ansichten (MCP App) ohne Cookie laden.
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { DATA_DIR } from './store.js'
import { PUBLIC_URL } from './auth.js'

const DIR = path.join(DATA_DIR, 'media')
fs.mkdirSync(DIR, { recursive: true })
const TYPES = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp' }
export const MAX_MEDIA = 8_000_000
const NAME = /^([a-f0-9]{40})\.(png|jpe?g|gif|webp)$/

export function saveMedia (bytes, ext) {
  ext = String(ext || '').toLowerCase()
  if (!TYPES[ext] || !bytes || bytes.length > MAX_MEDIA) return null
  const name = crypto.createHash('sha256').update(bytes).digest('hex').slice(0, 40) + '.' + ext
  const file = path.join(DIR, name)
  if (!fs.existsSync(file)) fs.writeFileSync(file, bytes)
  return `${PUBLIC_URL.replace(/\/$/, '')}/media/${name}`
}
// Für den Export: eigene Medien direkt von der Platte lesen statt über HTTP
export function localMedia (url) {
  const m = /\/media\/([^/?#]+)$/.exec(String(url || ''))
  if (!m || !String(url).startsWith(PUBLIC_URL.replace(/\/$/, '') + '/media/') || !NAME.test(m[1])) return null
  const ext = NAME.exec(m[1])[2]
  try { return { type: TYPES[ext], data: fs.readFileSync(path.join(DIR, m[1])) } } catch { return null }
}
export function mediaRoute (req, res) {
  const m = NAME.exec(req.params.file || '')
  if (!m) return res.status(404).end()
  res.set({ 'Content-Type': TYPES[m[2]], 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'", 'Cross-Origin-Resource-Policy': 'cross-origin' })
  res.sendFile(path.join(DIR, m[0]), err => { if (err && !res.headersSent) res.status(404).end() })
}
