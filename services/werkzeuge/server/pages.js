// Serverseitige Seiten. Alles, was von Nutzer:innen kommt, wird escaped.
import { PUBLIC_URL } from './auth.js'

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const json = o => JSON.stringify(o).replace(/</g, '\\u003c')
const when = t => new Date(t).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Berlin' })
const initials = n => esc(String(n || '?').split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase())
const avatar = (p, extra = '') => `<span class="av${p.kind === 'agent' ? ' agent' : ''}" style="--c:${esc(p.color || '#64748b')}" title="${esc(p.name)}${p.kind === 'agent' ? ' (Agent)' : ''}"${extra}>${p.kind === 'agent' ? '✦' : initials(p.name)}</span>`

const layout = (title, body, { bodyClass = '', script = '' } = {}) => `<!doctype html>
<html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} · UDS Werkzeuge</title><link rel="stylesheet" href="/static/app.css">
<link rel="icon" href="data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#2563eb"/><path d="M9 11h14M9 16h14M9 21h9" stroke="#fff" stroke-width="2.5" stroke-linecap="round"/></svg>')}">
</head><body class="${bodyClass}">${body}${script}</body></html>`

const top = (me, extra = '') => `<header class="top">
  <a class="brand" href="/"><span class="logo">W</span> UDS Werkzeuge</a>
  <div class="spacer"></div>${extra}
  ${me ? `<span class="me">${avatar(me)} <span class="hide-narrow">${esc(me.name)}</span></span>
  <form method="post" action="/logout"><button class="btn ghost small">Abmelden</button></form>` : ''}
</header>`

export const message = (title, text) => layout(title, `${top(null)}<main class="narrow"><div class="card"><h1>${esc(title)}</h1><p>${esc(text)}</p><p><a class="btn" href="/">Zur Übersicht</a></p></div></main>`)

export const login = ({ next, ms, error, needsSetup }) => layout('Anmelden', `${top(null)}
<main class="narrow"><div class="card center">
  <h1>Anmelden</h1>
  <p class="muted">Gemeinsame Werkzeuge für Menschen und Agenten.</p>
  ${error ? `<p class="error">${esc(error)}</p>` : ''}
  ${ms ? `<p><a class="btn primary wide" href="/login/microsoft?next=${encodeURIComponent(next)}">Mit Microsoft 365 anmelden</a></p>` : ''}
  <p class="muted small">${ms ? 'Oder' : 'Zum Anmelden'} über einen persönlichen Login-Link, den du von einer Admin-Person bekommst.</p>
  ${needsSetup ? '<p class="muted small">Noch niemand eingerichtet: Einrichtung über /setup mit dem Einrichtungsschlüssel.</p>' : ''}
</div></main>`)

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
  const tiles = docs.map(d => `<a class="tile" href="/d/${esc(d.id)}">
      <div class="tile-title">${esc(d.title)}</div>
      <div class="muted small">${esc(d.ownerName)} · ${when(d.updated)}${d.team ? ' · für alle' : ''}</div>
      <div class="avs">${d.here.map(u => avatar(u)).join('')}</div></a>`).join('')
  const mcpUrl = `${PUBLIC_URL}/mcp`
  return layout('Übersicht', `${top(me)}
<main>
  <section>
    <div class="section-head"><h2>Dokumente</h2>
      <form class="inline" method="post" action="/docs"><input name="title" placeholder="Titel des neuen Dokuments" aria-label="Titel" required><button class="btn primary">Neu</button></form>
    </div>
    <div class="tiles">${tiles || '<p class="muted">Noch keine Dokumente. Lege eins an oder lass einen Agenten eins anlegen.</p>'}</div>
  </section>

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

export function editor ({ me, meta, owner, isOwner, editors, people, popout }) {
  const cfg = { docId: meta.id, me: { id: me.id, name: me.name, color: me.color }, title: meta.title }
  const shareOpts = people.filter(p => p.id !== owner?.id && !editors.some(e => e.id === p.id))
  return layout(meta.title, `
<div class="app" id="app">
  <header class="top doc">
    ${popout ? '' : '<a class="btn ghost small" href="/" title="Zur Übersicht">←</a>'}
    ${isOwner ? `<form class="title-form" method="post" action="/d/${esc(meta.id)}/settings"><input class="title" name="title" value="${esc(meta.title)}" aria-label="Titel"></form>` : `<span class="title">${esc(meta.title)}</span>`}
    <div class="spacer"></div>
    <div class="avs" id="presence"></div>
    <span class="status" id="status" title="Verbindung">●</span>
    <div class="seg" role="group" aria-label="Ansicht">
      <button class="btn small" data-view="edit">Schreiben</button><button class="btn small" data-view="split">Beides</button><button class="btn small" data-view="preview">Vorschau</button>
    </div>
    <button class="btn small" data-panel="comments">Kommentare <span id="ccount"></span></button>
    <button class="btn small" data-panel="versions">Versionen</button>
    <button class="btn small" data-panel="share">Teilen</button>
    <button class="btn ghost small" id="fullscreen" title="Vollbild">⤢</button>
    ${popout ? '' : '<button class="btn ghost small" id="popout" title="In eigenem Fenster lösen">⧉</button>'}
  </header>
  <div class="work view-split" id="work">
    <div class="pane editor-pane" id="editor"></div>
    <div class="pane preview-pane md" id="preview"></div>
    <aside class="side" id="side" hidden>
      <section data-p="comments" hidden>
        <h3>Kommentare</h3>
        <form id="cform" class="stack"><div class="quote small muted" id="cquote" hidden></div>
          <textarea id="ctext" rows="3" placeholder="Kommentar schreiben. Markiere vorher Text, um dich darauf zu beziehen."></textarea>
          <button class="btn primary small">Kommentieren</button></form>
        <div id="clist" class="stack"></div>
      </section>
      <section data-p="versions" hidden><h3>Versionen</h3><div id="vlist" class="stack"></div></section>
      <section data-p="share" hidden>
        <h3>Teilen</h3>
        <p class="small">Besitzer:in: ${esc(owner?.name)}</p>
        ${isOwner ? `
        <form method="post" action="/d/${esc(meta.id)}/settings" class="stack">
          <label class="check"><input type="checkbox" ${meta.team ? 'checked' : ''} onchange="this.form.team.value=this.checked?'1':'0';this.form.submit()"> Für alle im Team</label>
          <input type="hidden" name="team" value="${meta.team ? '1' : '0'}"></form>
        <div class="stack">${editors.map(e => `<form method="post" action="/d/${esc(meta.id)}/settings" class="row">${avatar(e)} ${esc(e.name)}<span class="spacer"></span><input type="hidden" name="remove" value="${esc(e.id)}"><button class="btn ghost small">Entfernen</button></form>`).join('')}</div>
        ${shareOpts.length ? `<form method="post" action="/d/${esc(meta.id)}/settings" class="row"><select name="add">${shareOpts.map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}</select><button class="btn small">Hinzufügen</button></form>` : ''}
        <p class="muted small">Agenten arbeiten im Auftrag einer Person und haben deren Rechte.</p>
        <form method="post" action="/d/${esc(meta.id)}/settings" id="delform"><input type="hidden" name="delete" value="1"><button class="btn danger small" type="button" id="delbtn">Dokument löschen</button></form>
        ` : `<p class="muted small">${meta.team ? 'Für alle im Team sichtbar.' : 'Mit dir geteilt.'}</p>`}
      </section>
    </aside>
  </div>
</div>`, { bodyClass: 'full', script: `<script>window.WK=${json(cfg)}</script><script type="module" src="/static/editor.js"></script>` })
}
