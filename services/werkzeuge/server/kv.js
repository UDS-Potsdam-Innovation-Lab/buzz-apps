// Speicher pro Person und App (werkzeuge.mine.get/set). Eine JSON-Datei je App, höchstens 1 MB je Person.
import fs from 'node:fs'
import path from 'node:path'
import { DATA_DIR } from './store.js'

const DIR = path.join(DATA_DIR, 'appdata')
fs.mkdirSync(DIR, { recursive: true })
const file = id => path.join(DIR, `${id.replace(/[^a-f0-9]/g, '')}.json`)
const load = id => { try { return JSON.parse(fs.readFileSync(file(id), 'utf8')) } catch { return {} } }

export function get (docId, personId, key) {
  return load(docId)[personId]?.[key] ?? null
}
export function set (docId, personId, key, value) {
  if (!key || key.length > 200) throw new Error('Ungültiger Schlüssel')
  const all = load(docId)
  const mine = all[personId] || {}
  if (value === null || value === undefined) delete mine[key]; else mine[key] = value
  if (JSON.stringify(mine).length > 1024 * 1024) throw new Error('Speicher voll (max. 1 MB pro Person)')
  all[personId] = mine
  fs.writeFileSync(file(docId), JSON.stringify(all))
}
