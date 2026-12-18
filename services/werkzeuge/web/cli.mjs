#!/usr/bin/env node
// KI-CollabHub auf der Kommandozeile. Ohne Abhängigkeiten, braucht Node 18+.
// Schlüssel: Umgebungsvariable COLLABHUB_KEY oder Datei ~/.config/collabhub/key (auf der Startseite unter „Agenten verbinden“ erzeugen).
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const BASE = (process.env.COLLABHUB_URL || '__PUBLIC_URL__').replace(/\/$/, '')
const KEYFILE = path.join(os.homedir(), '.config', 'collabhub', 'key')
const key = () => process.env.COLLABHUB_KEY || (fs.existsSync(KEYFILE) ? fs.readFileSync(KEYFILE, 'utf8').trim() : '')

const HELP = `KI-CollabHub (${BASE})

  collabhub login <schlüssel>      Schlüssel speichern (~/.config/collabhub/key, nur für dich lesbar)
  collabhub whoami                 als wer du arbeitest
  collabhub list [art]             Werkzeuge auflisten (text, sheet, slides, app)
  collabhub read <id>              Inhalt lesen
  collabhub new <art> <titel>      anlegen; Inhalt aus stdin (Markdown, HTML oder JSON)
  collabhub write <id>             Text/App-Code ersetzen, Inhalt aus stdin
  collabhub comment <id> <text>    Kommentar schreiben
  collabhub search <suchwort>      in allen Werkzeugen suchen
  collabhub tools                  alle Werkzeuge des Servers mit Beschreibung
  collabhub call <tool> [json]     beliebiges Werkzeug aufrufen, z. B. call sheet_set '{"id":"…","cells":{"A1":"1"}}'
  collabhub mcp-config             Konfiguration für MCP-Programme ausgeben

Beispiel: cat notizen.md | collabhub new text "Meine Notizen"`

let n = 0
async function rpc (method, params) {
  const k = key()
  if (!k) { console.error('Kein Schlüssel. Erst: collabhub login <schlüssel> (Startseite → Agenten verbinden)'); process.exit(2) }
  const r = await fetch(BASE + '/mcp', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + k, 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
    body: JSON.stringify({ jsonrpc: '2.0', id: ++n, method, params })
  })
  if (r.status === 401) { console.error('Schlüssel ungültig oder entzogen.'); process.exit(2) }
  const j = await r.json()
  if (j.error) { console.error(j.error.message || JSON.stringify(j.error)); process.exit(1) }
  return j.result
}
async function call (name, args = {}) {
  const res = await rpc('tools/call', { name, arguments: args })
  const text = (res.content || []).map(c => c.text || '').join('\n')
  if (res.isError) { console.error(text); process.exit(1) }
  return text
}
const stdin = async () => { if (process.stdin.isTTY) return ''; let s = ''; for await (const c of process.stdin) s += c; return s }

const [cmd, ...a] = process.argv.slice(2)
switch (cmd) {
  case 'login': {
    if (!a[0]) { console.error('collabhub login <schlüssel>'); process.exit(2) }
    fs.mkdirSync(path.dirname(KEYFILE), { recursive: true, mode: 0o700 })
    fs.writeFileSync(KEYFILE, a[0].trim() + '\n', { mode: 0o600 })
    process.env.COLLABHUB_KEY = a[0].trim()
    console.log(await call('whoami'))
    break
  }
  case 'whoami': console.log(await call('whoami')); break
  case 'list': console.log(await call('list', a[0] ? { kind: a[0] } : {})); break
  case 'read': console.log(await call('read', { id: a[0] })); break
  case 'search': console.log(await call('search', { query: a.join(' ') })); break
  case 'comment': console.log(await call('comment', { id: a[0], text: a.slice(1).join(' ') })); break
  case 'new': {
    const [kind, ...t] = a; const body = await stdin(); const args = { kind, title: t.join(' ') || 'Ohne Titel' }
    if (body.trim()) {
      if (kind === 'app') args.html = body
      else if (kind === 'sheet') args.cells = JSON.parse(body)
      else if (kind === 'slides') args.slides = JSON.parse(body)
      else args.markdown = body
    }
    console.log(await call('create', args)); break
  }
  case 'write': console.log(await call('write', { id: a[0], content: await stdin() })); break
  case 'tools': {
    const { tools } = await rpc('tools/list', {})
    for (const t of tools) console.log(`${t.name}\n  ${t.description}\n`)
    break
  }
  case 'call': console.log(await call(a[0], a[1] ? JSON.parse(a[1]) : {})); break
  case 'mcp-config':
    console.log(JSON.stringify({ mcpServers: { collabhub: { type: 'http', url: BASE + '/mcp', headers: { Authorization: 'Bearer ${COLLABHUB_KEY}' } } } }, null, 2)); break
  default: console.log(HELP)
}
