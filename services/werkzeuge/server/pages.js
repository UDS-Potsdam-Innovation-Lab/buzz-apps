// Serverseitige Seiten. Alles, was von Nutzer:innen kommt, wird escaped.
import fs from 'node:fs'
import crypto from 'node:crypto'
import { PUBLIC_URL } from './auth.js'

// Versionskennung der gebauten Dateien, damit Cloudflare nach einem Deploy keine alten Stände ausliefert.
const V = (() => { try { const h = crypto.createHash('sha1'); for (const f of ['app.css', 'editor.js']) h.update(fs.readFileSync(new URL('../dist/' + f, import.meta.url))); return h.digest('hex').slice(0, 10) } catch { return String(Date.now()) } })()

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const json = o => JSON.stringify(o).replace(/</g, '\\u003c')
const when = t => new Date(t).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Berlin' })
const initials = n => esc(String(n || '?').split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase())
const avatar = (p, extra = '') => `<span class="av${p.kind === 'agent' ? ' agent' : ''}" style="--c:${esc(p.color || '#64748b')}" title="${esc(p.name)}${p.kind === 'agent' ? ' (Agent)' : ''}"${extra}>${p.kind === 'agent' ? '✦' : initials(p.name)}</span>`

const layout = (title, body, { bodyClass = '', script = '' } = {}) => `<!doctype html>
<html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} · UDS Werkzeuge</title><link rel="stylesheet" href="/static/app.css?v=${V}">
<link rel="icon" href="data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#7ddcbc"/><path d="M9 11h14M9 16h14M9 21h9" stroke="#191919" stroke-width="2.5" stroke-linecap="round"/></svg>')}">
</head><body class="${bodyClass}">${body}${script}</body></html>`

const top = (me, extra = '') => `<header class="top">
  <a class="brand" href="/"><span class="logo">W</span> UDS Werkzeuge <span class="badge hide-narrow">Prototyp</span></a>
  <div class="spacer"></div>${extra}
  ${me ? `<span class="me">${avatar(me)} <span class="hide-narrow">${esc(me.name)}</span></span>
  <form method="post" action="/logout"><button class="btn ghost small">Abmelden</button></form>` : ''}
</header>`

export const message = (title, text) => layout(title, `${top(null)}<main class="narrow"><div class="card"><h1>${esc(title)}</h1><p>${esc(text)}</p><p><a class="btn" href="/">Zur Übersicht</a></p></div></main>`)

export const login = ({ next, ms, error, needsSetup }) => layout('Anmelden', `${top(null)}
<main class="narrow"><div class="hero"><span class="badge">Menschen + Agenten</span><h1>Gemeinsam arbeiten</h1><p class="muted">Texte, Tabellen, Folien und Apps, an denen Menschen und Agenten zusammen schreiben.</p></div>
<div class="card center">
  ${error ? `<p class="error">${esc(error)}</p>` : ''}
  ${ms ? `<p><a class="btn primary big" href="/login/microsoft?next=${encodeURIComponent(next)}">Mit Microsoft 365 anmelden</a></p>` : ''}
  <p class="muted small">${ms ? 'Oder' : 'Zum Anmelden'} über einen persönlichen Login-Link, den du von einer Admin-Person bekommst.</p>
  ${needsSetup ? '<p class="muted small">Noch niemand eingerichtet: Einrichtung über /setup mit dem Einrichtungsschlüssel.</p>' : ''}
</div></main>`)

export const confirmLink = ({ token }) => layout('Anmelden', `${top(null)}
<main class="narrow"><div class="hero"><span class="badge">Login-Link</span><h1>Willkommen</h1><p class="muted">Ein Klick, und du bist angemeldet. Der Link gilt nur einmal.</p></div>
<form class="plain" method="post" action="/login/link">
  <input type="hidden" name="t" value="${esc(token)}">
  <button class="btn primary big">Jetzt anmelden</button>
</form></main>`)

export const setup = ({ token }) => layout('Einrichtung', `${top(null)}
<main class="narrow"><form class="card" method="post" action="/setup">
  <h1>Einrichtung</h1><p class="muted">Die erste Person wird Admin.</p>
  <input type="hidden" name="token" value="${esc(token)}">
  <label>Name<input name="name" required autocomplete="name"></label>
  <label>E-Mail (für die spätere Microsoft-Anmeldung)<input name="email" type="email" required></label>
  <button class="btn primary">Einrichten</button>
</form></main>`)

export const consent = ({ me, reqId, client }) => layout('Zugriff erlauben', `${top(me)}
<main class="narrow"><form class="card" method="post" action="/oauth/consent">
  <h1>Zugriff erlauben?</h1>
  <p><b>${esc(client?.client_name || 'Ein Programm')}</b> möchte in deinem Namen mit den Werkzeugen arbeiten.
  Der Agent sieht und ändert, was du siehst und ändern darfst. Menschen sehen ihn in Dokumenten unter dem Namen unten, mit dem Zusatz „für ${esc(me.name)}“.</p>
  <input type="hidden" name="req" value="${esc(reqId)}">
  <label>Name des Agenten<input name="agent" value="${esc(client?.client_name || 'Agent')}" maxlength="60" required></label>
  <div class="row"><button class="btn primary" name="action" value="allow">Erlauben</button>
  <button class="btn ghost" name="action" value="deny">Ablehnen</button></div>
  <p class="muted small">Du kannst den Zugriff jederzeit in der Übersicht unter „Agenten verbinden“ entziehen.</p>
</form></main>`)

export function home ({ me, docs, grants, people, ms, newKey, newLink }) {
  const KIND = { text: ['¶', 'Text'], sheet: ['▦', 'Tabelle'], slides: ['▭', 'Folien'], app: ['⧉', 'App'] }
  const tiles = docs.map(d => { const k = KIND[d.kind] || KIND.text; return `<a class="tile" href="/d/${esc(d.id)}" data-kind="${esc(d.kind || 'text')}">
      <div class="tile-top"><span class="kind-badge k-${esc(d.kind || 'text')}" title="${k[1]}">${k[0]}</span><span class="muted small">${k[1]}</span></div>
      <div class="tile-title">${esc(d.title)}</div>
      <div class="muted small">${esc(d.ownerName)} · ${when(d.updated)}${d.team ? ' · für alle' : ''}</div>
      <div class="avs">${d.here.map(u => avatar(u)).join('')}</div></a>` }).join('')
  const mcpUrl = `${PUBLIC_URL}/mcp`
  return layout('Übersicht', `${top(me)}
<main>
  <div class="hero"><span class="badge">Menschen + Agenten</span><h1>Hallo ${esc(String(me.name || '').split(/\s+/)[0])}</h1><p class="muted">Woran arbeiten wir heute?</p></div>
  <section>
    <div class="section-head"><h2>Werkzeuge</h2>
      <form class="inline" method="post" action="/docs"><select name="kind" aria-label="Art"><option value="text">¶ Text</option><option value="sheet">▦ Tabelle</option><option value="slides">▭ Folien</option><option value="app">⧉ App</option></select><input name="title" placeholder="Titel" aria-label="Titel" required><button class="btn primary">Neu</button></form>
    </div>
    <div class="chips" id="chips"><button class="chip on" data-k="">Alle</button><button class="chip" data-k="text">Texte</button><button class="chip" data-k="sheet">Tabellen</button><button class="chip" data-k="slides">Folien</button><button class="chip" data-k="app">Apps</button></div>
    <div class="tiles" id="tiles">${tiles || '<p class="muted">Noch nichts da. Lege etwas an oder lass einen Agenten etwas anlegen.</p>'}</div>
  </section>
  <script>document.getElementById('chips').onclick=e=>{const b=e.target.closest('.chip');if(!b)return;for(const c of document.querySelectorAll('.chip'))c.classList.toggle('on',c===b);for(const t of document.querySelectorAll('#tiles .tile'))t.hidden=!!b.dataset.k&&t.dataset.kind!==b.dataset.k}</script>

  <section id="verbinden">
    <h2>Agenten verbinden</h2>
    <div class="cols">
      <div class="card">
        <h3>Claude Code, Claude Desktop und andere MCP-Programme</h3>
        <p class="muted small">Anmeldung läuft über dieses Fenster; du erlaubst den Zugriff einmal.</p>
        <pre><code>claude mcp add --transport http werkzeuge ${esc(mcpUrl)}</code></pre>
        <p class="muted small">Danach in Claude Code <code>/mcp</code> → „werkzeuge“ → Anmelden.</p>
      </div>
      <div class="card">
        <h3>Agenten-Schlüssel (für Buzz-Agenten und Skripte)</h3>
        ${newKey ? `<div class="notice"><b>Schlüssel für ${esc(newKey.name)}</b>, wird nur jetzt angezeigt:
          <pre><code>claude mcp add --transport http werkzeuge ${esc(mcpUrl)} --header "Authorization: Bearer ${esc(newKey.key)}"</code></pre></div>` : ''}
        <form class="inline" method="post" action="/keys"><input name="name" placeholder="Name, z. B. Infra" required maxlength="60"><button class="btn">Schlüssel erzeugen</button></form>
      </div>
    </div>
    <div class="card">
      <h3>Zugriffe in deinem Namen</h3>
      ${grants.length ? `<table><tbody>${grants.map(g => `<tr><td>${esc(g.agent)}</td><td class="muted small">${g.type === 'key' ? 'Schlüssel' : 'Anmeldung (OAuth)'}</td><td class="muted small">${g.created ? when(g.created) : ''}</td>
        <td><form method="post" action="/keys/revoke"><input type="hidden" name="id" value="${esc(g.id)}"><button class="btn ghost small">Entziehen</button></form></td></tr>`).join('')}</tbody></table>` : '<p class="muted small">Noch keine.</p>'}
    </div>
  </section>

  ${people ? `<section id="personen"><h2>Personen</h2><div class="card">
    ${newLink ? `<div class="notice">Einmaliger Login-Link für <b>${esc(newLink.name)}</b> (7 Tage gültig):<pre><code>${esc(newLink.link)}</code></pre></div>` : ''}
    <table><tbody>${people.map(p => `<tr><td>${avatar(p)} ${esc(p.name)}</td><td class="muted small">${esc(p.email)}</td><td class="muted small">${p.admin ? 'Admin' : ''}</td></tr>`).join('')}</tbody></table>
    <form class="inline" method="post" action="/people"><input name="name" placeholder="Name" required><input name="email" type="email" placeholder="E-Mail" required><button class="btn">Login-Link erzeugen</button></form>
    <p class="muted small">${ms ? 'Microsoft-Anmeldung ist aktiv.' : 'Microsoft-Anmeldung ist noch nicht eingerichtet (Entra-App fehlt). Bis dahin: Login-Links.'}</p>
  </div></section>` : ''}
</main>`)
}

export function editor ({ title, cfg }) {
  return layout(title, '<div id="root" class="root"></div>', { bodyClass: 'full', script: `<script>window.WK=${json(cfg)}</script><script type="module" src="/static/editor.js?v=${V}"></script>` })
}
