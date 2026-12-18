// MCP App: läuft in Claude o. Ä. in einem abgeschotteten iframe.
// Ablauf nach MCP-Apps-Spezifikation: ui/initialize -> ui/notifications/initialized -> ui/notifications/tool-result.
// Das Werkzeug-Ergebnis bringt in _meta einen kurzlebigen Schlüssel für genau dieses Dokument mit.
import { start } from './main.js'

const root = document.getElementById('root')
let n = 0
const waiting = new Map()
const send = msg => window.parent.postMessage({ jsonrpc: '2.0', ...msg }, '*')
const request = (method, params) => new Promise((resolve, reject) => { const id = ++n; waiting.set(id, { resolve, reject }); send({ id, method, params }) })
const host = {
  openLink: url => request('ui/open-link', { url }).catch(() => window.open(url, '_blank')),
  fullscreen: () => request('ui/request-display-mode', { mode: 'fullscreen' }).catch(() => {})
}
let started = false

function applyTheme (ctx) {
  const t = ctx?.theme
  if (t) document.documentElement.style.colorScheme = t
  document.documentElement.dataset.theme = t || ''
}

async function begin (result) {
  if (started) return
  const e = result?._meta?.['werkzeuge/embed']
  if (!e) { root.innerHTML = `<p class="muted" style="padding:16px">${(result?.content || []).map(c => c.text || '').join(' ') || 'Kein Werkzeug geöffnet.'}</p>`; return }
  started = true
  try {
    const u = new URL(`${e.base}/api/embed/${e.id}`); u.searchParams.set('t', e.token)
    const info = await (await fetch(u)).json()
    if (info.error) throw new Error(info.error)
    start(root, { ...info, base: e.base, token: e.token, embed: true, host })
  } catch (err) {
    root.innerHTML = `<p class="error" style="padding:16px">Werkzeug konnte nicht geladen werden: ${String(err.message).replace(/</g, '&lt;')}. <a href="${e.base}/d/${e.id}" target="_blank">Im Browser öffnen</a></p>`
  }
}

window.addEventListener('message', ev => {
  if (ev.source !== window.parent) return
  const m = ev.data
  if (!m || m.jsonrpc !== '2.0') return
  if (m.id != null && waiting.has(m.id)) { const w = waiting.get(m.id); waiting.delete(m.id); m.error ? w.reject(new Error(m.error.message)) : w.resolve(m.result); return }
  if (m.method === 'ui/notifications/tool-result') begin(m.params)
  if (m.method === 'ui/notifications/host-context-changed') applyTheme(m.params)
  if (m.method === 'ui/resource-teardown' && m.id != null) send({ id: m.id, result: {} })
})

request('ui/initialize', { appInfo: { name: 'uds-werkzeuge', version: '0.2.0' }, appCapabilities: { availableDisplayModes: ['inline', 'fullscreen'] }, protocolVersion: '2026-01-26' })
  .then(r => { applyTheme(r?.hostContext); send({ method: 'ui/notifications/initialized', params: {} }) })
  .catch(() => {})

// Größe an den Host melden
new ResizeObserver(() => send({ method: 'ui/notifications/size-changed', params: { height: Math.max(560, document.documentElement.scrollHeight) } })).observe(document.body)
