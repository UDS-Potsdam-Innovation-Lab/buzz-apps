// Serverseitige Seiten. Alles, was von Nutzer:innen kommt, wird escaped.
import fs from 'node:fs'
import crypto from 'node:crypto'
import { PUBLIC_URL } from './auth.js'
import { CHANGELOG } from './changelog.js'
import { paginate } from '../shared/page.js'
import { heroArt, kindArt, emptyArt, plugArt, whoArt } from '../shared/art.js'

// Versionskennung der gebauten Dateien, damit Cloudflare nach einem Deploy keine alten Stände ausliefert.
// Version im Kopf: Git-Commit des Deploys (Coolify gibt SOURCE_COMMIT mit), sonst Hash der gebauten Dateien
const V = (() => { try { const h = crypto.createHash('sha1'); for (const f of ['app.css', 'editor.js']) h.update(fs.readFileSync(new URL('../dist/' + f, import.meta.url))); return h.digest('hex').slice(0, 10) } catch { return String(Date.now()) } })()
export const VERSION = (/^[0-9a-f]{7,40}$/i.test(process.env.SOURCE_COMMIT || '') ? process.env.SOURCE_COMMIT : V).slice(0, 7)

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const json = o => JSON.stringify(o).replace(/</g, '\\u003c')
const when = t => new Date(t).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Berlin' })
const initials = n => esc(String(n || '?').split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase())
const avatar = (p, extra = '') => `<span class="av${p.kind === 'agent' ? ' agent' : ''}" style="--c:${esc(p.color || '#64748b')}" title="${esc(p.name)}${p.kind === 'agent' ? ' (Agent)' : ''}"${extra}>${p.kind === 'agent' ? '✦' : initials(p.name)}</span>`

export const FEEDBACK_URL = 'https://github.com/UDS-Potsdam-Innovation-Lab/buzz-apps/issues/new'
const footer = () => `<footer class="foot"><span class="muted small">KI-CollabHub · Beta · Version ${VERSION}</span><a class="btn ghost small" href="${FEEDBACK_URL}" target="_blank" rel="noopener">Fehler oder Idee melden ↗</a></footer>`
const layout = (title, body, { bodyClass = '', script = '' } = {}) => `<!doctype html>
<html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} · KI-CollabHub</title><link rel="stylesheet" href="/static/app.css?v=${V}">
<link rel="icon" href="data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#7ddcbc"/><path d="M9 11h14M9 16h14M9 21h9" stroke="#191919" stroke-width="2.5" stroke-linecap="round"/></svg>')}">
</head><body class="${bodyClass}">${body}${bodyClass.includes('full') ? '' : footer()}${script}</body></html>`

const top = (me, extra = '') => `<header class="top">
  <a class="brand" href="/"><span class="logo">K</span> KI-CollabHub <span class="badge hide-narrow" title="Version ${VERSION}">Beta · ${VERSION}</span></a>
  <div class="spacer"></div>${extra}
  <a class="btn ghost small" href="/neu">Neu</a>
  <a class="btn ghost small" href="/hilfe"><span class="hide-narrow">Einbinden &amp; </span>Hilfe</a>
  ${me ? `<span class="me">${avatar(me)} <span class="hide-narrow">${esc(me.name)}</span></span>
  <form method="post" action="/logout"><button class="btn ghost small">Abmelden</button></form>` : ''}
</header>`

export const message = (title, text) => layout(title, `${top(null)}<main class="narrow"><div class="card"><h1>${esc(title)}</h1><p>${esc(text)}</p><p><a class="btn" href="/">Zur Übersicht</a></p></div></main>`)

export const login = ({ next, ms, error, needsSetup }) => layout('Anmelden', `${top(null)}
<main class="narrow"><div class="hero">${heroArt()}<span class="badge">Menschen + Agenten</span><h1>Gemeinsam arbeiten</h1><p class="muted">Texte, Tabellen, Folien und Apps, an denen Menschen und Agenten zusammen schreiben.</p></div>
<div class="card center">
  ${error ? `<p class="error">${esc(error)}</p>` : ''}
  ${ms ? `<p><a class="btn primary big" href="/login/microsoft?next=${encodeURIComponent(next)}">Mit Microsoft 365 anmelden</a></p>` : ''}
  <p class="muted small">${ms ? 'Oder' : 'Zum Anmelden'} mit deinem persönlichen Login-Link (bekommst du von einer Admin-Person). Einfach hier einfügen:</p>
  <form class="inline wide-form" method="post" action="/login/link"><input name="t" placeholder="Login-Link einfügen" required aria-label="Login-Link"><input type="hidden" name="next" value="${esc(next)}"><button class="btn primary">Anmelden</button></form>
  ${next && next.startsWith('/oauth/consent') ? '<p class="muted small">Danach geht es direkt weiter zur Freigabe für dein Programm.</p>' : ''}
  ${needsSetup ? '<p class="muted small">Noch niemand eingerichtet: Einrichtung über /setup mit dem Einrichtungsschlüssel.</p>' : ''}
</div></main>`)

export const confirmLink = ({ token, next = '/' }) => layout('Anmelden', `${top(null)}
<main class="narrow"><div class="hero"><span class="badge">Login-Link</span><h1>Willkommen</h1><p class="muted">Ein Klick, und du bist angemeldet. Der Link gilt nur einmal.</p></div>
<form class="plain" method="post" action="/login/link">
  <input type="hidden" name="t" value="${esc(token)}"><input type="hidden" name="next" value="${esc(next)}">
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

const PAGE = 24
const HOME_KIND = { text: ['¶', 'Text'], sheet: ['▦', 'Tabelle'], slides: ['▭', 'Folien'], app: ['⧉', 'App'] }
const tile = (d, me) => { const k = HOME_KIND[d.kind] || HOME_KIND.text; return `<a class="tile" href="/d/${esc(d.id)}" data-kind="${esc(d.kind || 'text')}" data-own="${d.owner === me.id ? 'mine' : 'shared'}">
      <div class="tile-thumb"><img src="/d/${esc(d.id)}/thumb.svg?u=${esc(d.updated || 0)}" alt="" loading="lazy" decoding="async"></div>
      <div class="tile-top"><span class="tile-art" title="${k[1]}">${kindArt(d.kind || 'text', 28)}</span><span class="badge">${k[1]}</span></div>
      <div class="tile-title">${esc(d.title)}</div>
      <div class="muted small">${esc(d.ownerName)} · ${when(d.updated)}${d.team ? ' · für alle' : ''}</div>
      <div class="avs">${(d.here || []).map(u => avatar(u)).join('')}</div></a>` }

// Eine Seite Kacheln, gefiltert nach own (mine|shared) und kind. Für die Übersicht und GET /api/docs.
export function tilePage ({ me, docs, own = '', kind = '', cursor, limit = PAGE }) {
  const list = docs.filter(d => (!own || (own === 'mine') === (d.owner === me.id)) && (!kind || (d.kind || 'text') === kind))
  const page = paginate(list, { limit, cursor })
  return { html: page.items.map(d => tile(d, me)).join(''), next: page.next, total: page.total }
}

export function home ({ me, docs, grants, people, ms, newKey, newLink, activity = [] }) {
  const mine = docs.filter(d => d.owner === me.id).length
  const first = docs.length ? tilePage({ me, docs, limit: PAGE }) : null
  const tiles = first ? first.html : ''
  const mcpUrl = `${PUBLIC_URL}/mcp`
  return layout('Übersicht', `${top(me)}
<main>
  <div class="hero">${heroArt()}<span class="badge">Menschen + Agenten</span><h1>Hallo ${esc(String(me.name || '').split(/\s+/)[0])}</h1><p class="muted">Woran arbeiten wir heute?</p></div>
  <section>
    <div class="section-head"><h2>Werkzeuge</h2>
      <form class="inline" method="post" action="/docs"><select name="kind" aria-label="Art"><option value="text">¶ Text</option><option value="sheet">▦ Tabelle</option><option value="slides">▭ Folien</option><option value="app">⧉ App</option></select><input name="title" placeholder="Titel" aria-label="Titel" required><button class="btn primary">Neu</button></form><label class="btn" title="Excel-, ODS- oder CSV-Datei als Tabelle, PowerPoint als Folien übernehmen">↑ Importieren<input type="file" id="importfile" accept=".xlsx,.xlsm,.xls,.ods,.csv,.tsv,.pptx" hidden></label><span class="muted small" id="importstatus" role="status"></span>
    </div>
    <div class="filters"><div class="chips" id="ownchips" role="group" aria-label="Wem gehört es"><button class="chip on" data-o="" aria-pressed="true">Alle <span class="n">${docs.length}</span></button><button class="chip" data-o="mine" aria-pressed="false">Meine <span class="n">${mine}</span></button><button class="chip" data-o="shared" aria-pressed="false">Mit mir geteilt <span class="n">${docs.length - mine}</span></button></div>
    <div class="chips" id="chips" role="group" aria-label="Art"><button class="chip on" data-k="" aria-pressed="true">Alle Arten</button><button class="chip" data-k="text">Texte</button><button class="chip" data-k="sheet">Tabellen</button><button class="chip" data-k="slides">Folien</button><button class="chip" data-k="app">Apps</button></div></div>
    <div class="tiles" id="tiles">${tiles || `<div class="empty">${emptyArt()}<p class="muted">Noch nichts da. Lege etwas an oder lass einen Agenten etwas anlegen.</p></div>`}</div>
    <p class="muted small" id="nofilter" hidden>Nichts passt zu diesem Filter.</p>
    <div class="more"><button class="btn" id="more" data-next="${esc(first?.next || '')}" ${first?.next ? '' : 'hidden'}>Mehr laden</button> <span class="muted small" id="morestatus" role="status"></span></div>
  </section>
  <script>document.getElementById('importfile').onchange=async e=>{const f=e.target.files[0];if(!f)return;const st=document.getElementById('importstatus');st.textContent='Wird gelesen …';try{const r=await fetch('/import',{method:'POST',headers:{'x-filename':encodeURIComponent(f.name)},body:f});const j=await r.json();if(!r.ok)throw new Error(j.error||r.status);st.textContent=j.notes&&j.notes.length?j.notes.join(' '):'Übernommen.';setTimeout(()=>location.href=j.url,j.notes&&j.notes.length?2500:200)}catch(err){st.textContent='Import fehlgeschlagen: '+err.message;st.classList.add('error')}e.target.value=''}</script>
  <script>(()=>{const f={o:'',k:''};try{f.o=localStorage.getItem('hub-own')||''}catch{}
const tiles=document.getElementById('tiles'),more=document.getElementById('more'),st=document.getElementById('morestatus');let partial=!!more.dataset.next
const mark=()=>{for(const[id,key,attr]of[['ownchips','o','data-o'],['chips','k','data-k']])for(const c of document.querySelectorAll('#'+id+' .chip')){const on=c.getAttribute(attr)===f[key];c.classList.toggle('on',on);c.setAttribute('aria-pressed',on)}}
const shown=()=>{let n=0;for(const t of tiles.querySelectorAll('.tile')){t.hidden=(!!f.k&&t.dataset.kind!==f.k)||(!!f.o&&t.dataset.own!==f.o);if(!t.hidden)n++}document.getElementById('nofilter').hidden=n>0||!!tiles.querySelector('.empty')}
const load=async(append)=>{st.textContent='Lädt …';more.disabled=true;try{const q=new URLSearchParams({own:f.o,kind:f.k});if(append)q.set('cursor',more.dataset.next);const r=await fetch('/api/docs?'+q);if(!r.ok)throw new Error(r.status);const j=await r.json();if(append)tiles.insertAdjacentHTML('beforeend',j.html);else tiles.innerHTML=j.html;more.dataset.next=j.next||'';more.hidden=!j.next;st.textContent=''}catch(e){st.textContent='Konnte nicht laden ('+e.message+').'}more.disabled=false;shown()}
// Solange alles auf der Seite ist, filtert der Browser; bei mehr Dokumenten fragt er den Server.
const apply=()=>{mark();if(partial&&(f.o||f.k||tiles.dataset.filtered)){tiles.dataset.filtered='1';load(false)}else shown()}
more.onclick=()=>load(true)
document.getElementById('ownchips').onclick=e=>{const b=e.target.closest('.chip');if(!b)return;f.o=b.dataset.o;try{localStorage.setItem('hub-own',f.o)}catch{}apply()}
document.getElementById('chips').onclick=e=>{const b=e.target.closest('.chip');if(!b)return;f.k=b.dataset.k;apply()};apply()})()</script>

  <section id="verbinden">
    <h2>Agenten verbinden</h2>
    <div class="cols">
      <div class="card">
        <div class="card-art">${plugArt()}</div><h3>Claude, Nod und andere MCP-Programme</h3>
        <p class="muted small">Adresse für jedes MCP-Programm. Die Anmeldung läuft über dieses Fenster, du erlaubst den Zugriff einmal.</p>
        <pre><code>${esc(mcpUrl)}</code></pre>
        <p><a class="btn small" href="/hilfe">Anleitungen für Claude, Nod und Kommandozeile</a></p>
      </div>
      <div class="card">
        <h3>Agenten-Schlüssel (für Buzz-Agenten und Skripte)</h3>
        ${newKey ? `<div class="notice"><b>Schlüssel für ${esc(newKey.name)}</b>, wird nur jetzt angezeigt:
          <pre><code>${esc(newKey.key)}</code></pre>
          <p class="small">Claude Code: <code>claude mcp add --transport http collabhub ${esc(mcpUrl)} --header "Authorization: Bearer ${esc(newKey.key)}"</code></p>
          <p class="small">Kommandozeile: <code>collabhub login ${esc(newKey.key)}</code></p></div>` : ''}
        <form class="inline" method="post" action="/keys"><input name="name" placeholder="Name, z. B. Infra" required maxlength="60"><button class="btn">Schlüssel erzeugen</button></form>
      </div>
    </div>
    <div class="card">
      <h3>Zugriffe in deinem Namen</h3>
      ${grants.length ? `<table><tbody>${grants.map(g => `<tr><td>${esc(g.agent)}</td><td class="muted small">${g.type === 'key' ? 'Schlüssel' : 'Anmeldung (OAuth)'}</td><td class="muted small">${g.created ? when(g.created) : ''}</td>
        <td><form method="post" action="/keys/revoke"><input type="hidden" name="id" value="${esc(g.id)}"><button class="btn ghost small">Entziehen</button></form></td></tr>`).join('')}</tbody></table>` : '<p class="muted small">Noch keine.</p>'}
    </div>
  </section>

  <section id="aktivitaet">
    <h2>Protokoll</h2>
    <div class="card">
      <p class="muted small">Wer was geändert hat: ${whoArt('human', 22)} Mensch · ${whoArt('agent', 22)} Agent · ${whoArt('both', 22)} gemeinsam (Agent arbeitet, während ein Mensch im Dokument ist, oder ein Mensch über die App im Agenten-Chat). Lesen wird nicht protokolliert.</p>
      ${activity.length ? `<table><tbody>${activity.map(e => `<tr><td class="who-cell">${whoArt(e.who, 30)}</td><td class="muted small">${when(e.at)}</td><td>${esc(e.actorName)}${e.kind === 'agent' && e.forName ? ` <span class="muted small">für ${esc(e.forName)}</span>` : ''}${e.via === 'app' || e.via === 'embed' ? ' <span class="badge">App</span>' : ''}</td><td><code>${esc(e.tool)}</code>${e.ok ? '' : ' <span class="error small">fehlgeschlagen</span>'}</td><td class="small">${e.doc && e.docTitle ? `<a href="/d/${esc(e.doc)}">${esc(e.docTitle)}</a>` : ''}</td></tr>`).join('')}</tbody></table>` : '<p class="muted small">Noch nichts.</p>'}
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

// ---------- Hilfe: Einbinden in Claude, Nod, Kommandozeile ----------
const TOOLS = [
  ['whoami', 'als wer der Agent arbeitet und für wen', 'liest'],
  ['list', 'Werkzeuge auflisten, optional nach Art', 'liest'],
  ['search', 'Volltextsuche über alles, worauf du Zugriff hast', 'liest'],
  ['read', 'Inhalt, offene Kommentare, wer gerade da ist', 'liest'],
  ['open', 'Werkzeug live im Chat anzeigen (MCP App)', 'liest'],
  ['create', 'Text, Tabelle, Folien oder App anlegen', 'ändert'],
  ['copy', 'als Vorlage kopieren (Blaupause)', 'ändert'],
  ['write / edit', 'Text oder App-Code ersetzen bzw. gezielt ändern', 'ändert'],
  ['replace_section / insert', 'Abschnitt unter einer Überschrift ersetzen, Markdown einfügen', 'ändert'],
  ['sheet_set', 'Zellen und Formeln setzen, rund 140 Excel-Funktionen (deutsch oder englisch)', 'ändert'],
  ['sheet_view', 'Diagramm (Balken, Linie, Torte) oder Pivot-Tabelle aus einem Bereich, rechnet live mit', 'ändert'],
  ['slides_edit', 'Folien anlegen, ändern, verschieben, löschen', 'ändert'],
  ['app_data', 'gemeinsamen Speicher einer App lesen oder setzen', 'liest/ändert'],
  ['comment', 'Kommentar an eine Stelle hängen', 'ändert'],
  ['history / restore', 'Versionen ansehen und wiederherstellen', 'liest/ändert'],
  ['activity', 'Protokoll: welche Agenten was geändert haben', 'liest'],
  ['rename', 'Titel ändern', 'ändert'],
  ['export_table', 'Tabelle als CSV, Links für xlsx/csv', 'liest'],
  ['import_table', 'Tabelle aus CSV oder xlsx anlegen', 'ändert'],
  ['export_slides / import_slides', 'Folien als PowerPoint exportieren bzw. aus pptx anlegen', 'liest/ändert'],
  ['app_guide', 'Leitfaden und Grundgerüst für Apps', 'liest'],
  ['share', 'für das Team oder eine Person freigeben', 'ändert']
]
export function help ({ me }) {
  const mcp = `${PUBLIC_URL}/mcp`
  const step = (n, t) => `<li><span class="nr">${n}</span><div>${t}</div></li>`
  return layout('Einbinden & Hilfe', `${top(me)}
<main class="help">
  <div class="hero">${heroArt()}<span class="badge">Einbinden</span><h1>KI-CollabHub mit deinem Agenten</h1>
    <p class="muted">Ein MCP-Server für alle Agenten: Claude, Nod, eigene Skripte. Jeder Agent arbeitet im Namen einer Person, mit genau ihren Rechten, und ist in den Dokumenten mit Namen sichtbar.</p>
    <div class="row" style="justify-content:center"><code class="pill-code">${esc(mcp)}</code></div>
  </div>

  <nav class="chips toc"><a class="chip" href="#claude">Claude (App &amp; Web)</a><a class="chip" href="#code">Claude Code</a><a class="chip" href="#nod">Nod</a><a class="chip" href="#buzz">Buzz</a><a class="chip" href="#cli">Kommandozeile</a><a class="chip" href="#andere">Andere Programme</a><a class="chip" href="#werkzeuge">Werkzeuge</a><a class="chip" href="#sicherheit">Sicherheit</a><a class="chip" href="#feedback">Feedback</a></nav>

  <section id="claude"><h2>Claude Desktop und claude.ai</h2><div class="card"><ol class="steps">
    ${step(1, 'In Claude <b>Einstellungen → Konnektoren</b> öffnen und <b>Benutzerdefinierten Konnektor hinzufügen</b> wählen. In Team- und Enterprise-Organisationen macht das eine Person mit Admin-Rechten einmal für alle (<b>Organisationseinstellungen → Konnektoren</b>).')}
    ${step(2, `Name <b>KI-CollabHub</b>, URL <code>${esc(mcp)}</code>. Client-ID und Secret leer lassen.`)}
    ${step(3, '<b>Verbinden</b> klicken. Es öffnet sich dieses Fenster: anmelden, Agentennamen prüfen, <b>Erlauben</b>.')}
    ${step(4, 'Im Chat über das Werkzeug-Symbol „KI-CollabHub“ einschalten. Probier: <i>„Leg im CollabHub eine Tabelle mit unserem Budget an und öffne sie.“</i> Claude zeigt das Werkzeug dann direkt im Chat (MCP App), du kannst mittippen.')}
  </ol><p class="muted small">Lesende Werkzeuge sind als „nur lesen“ markiert. Du kannst sie in Claude auf „Immer erlauben“ stellen und Änderungen weiter einzeln bestätigen.</p></div></section>

  <section id="code"><h2>Claude Code</h2><div class="card">
    <pre><code>claude mcp add --transport http collabhub ${esc(mcp)}</code></pre>
    <p class="small">Danach in Claude Code <code>/mcp</code> → <b>collabhub</b> → <b>Authenticate</b>. Für Server, CI oder Buzz-Agenten ohne Browser einen Agenten-Schlüssel nutzen (Startseite → Agenten verbinden):</p>
    <pre><code>claude mcp add --transport http collabhub ${esc(mcp)} \\
  --header "Authorization: Bearer $COLLABHUB_KEY"</code></pre>
    <p class="small">Als Projektdatei <code>.mcp.json</code> (der Schlüssel kommt aus der Umgebung, nicht ins Repo):</p>
    <pre><code>{ "mcpServers": { "collabhub": { "type": "http", "url": "${esc(mcp)}",
  "headers": { "Authorization": "Bearer \${COLLABHUB_KEY}" } } } }</code></pre>
  </div></section>

  <section id="nod"><h2>Nod (n8n)</h2><div class="card"><ol class="steps">
    ${step(1, 'In Nod <b>Apps</b> öffnen und <b>Connect MCP</b> wählen.')}
    ${step(2, `Name z. B. <b>KI-CollabHub</b>, Server-URL <code>${esc(mcp)}</code>.`)}
    ${step(3, '<b>Browser sign-in</b> wählen (Client-ID leer lassen, Nod registriert sich selbst) und hier erlauben. Alternativ <b>Access token</b> mit einem Agenten-Schlüssel von der Startseite.')}
    ${step(4, 'Jede ändernde Aktion geht in Nod zusätzlich durch dessen Trust-Check, hier landet sie im Protokoll.')}
  </ol></div></section>

  <section id="buzz"><h2>Buzz-Agenten</h2><div class="card"><ol class="steps">
    ${step(1, 'Auf der Startseite unter <b>Agenten verbinden</b> einen Agenten-Schlüssel mit dem Namen des Agenten erzeugen.')}
    ${step(2, `In Buzz die Einstellungen des Agenten öffnen, <b>MCP-Server</b> → hinzufügen: Transport <b>HTTP</b>, Name <code>collabhub</code>, URL <code>${esc(mcp)}</code>.`)}
    ${step(3, 'Header <code>Authorization</code> mit dem Wert <code>Bearer wk_…</code> eintragen. Der Wert bleibt auf deinem Gerät und wird nicht mit synchronisiert.')}
    ${step(4, 'Agent neu starten. Er sieht dann die Werkzeuge und arbeitet sichtbar unter seinem Namen mit.')}
  </ol><p class="muted small">Buzz zeigt MCP Apps (die Live-Ansicht im Chat) noch nicht an. Der Agent schickt dann den Link, und du arbeitest im Browser mit.</p></div></section>

  <section id="cli"><h2>Kommandozeile</h2><div class="card">
    <p class="small">Ein kleines Programm ohne Abhängigkeiten (Node 18 oder neuer). Gut für Skripte, Cronjobs und Agenten, die lieber Shell als MCP sprechen.</p>
    <pre><code>curl -fsSL ${esc(PUBLIC_URL)}/cli.mjs -o ~/.local/bin/collabhub && chmod +x ~/.local/bin/collabhub
collabhub login wk_…            # Agenten-Schlüssel von der Startseite
collabhub list
collabhub search Budget
cat notizen.md | collabhub new text "Notizen aus dem Termin"
collabhub call sheet_set '{"id":"…","cells":{"B6":"=SUMME(B2:B5)"}}'
collabhub tools                 # alle Werkzeuge mit Beschreibung</code></pre>
    <p class="small">Ohne Programm, direkt per HTTP (JSON-RPC):</p>
    <pre><code>curl -s ${esc(mcp)} -H "Authorization: Bearer $COLLABHUB_KEY" \\
  -H 'content-type: application/json' -H 'accept: application/json, text/event-stream' \\
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"list","arguments":{}}}'</code></pre>
  </div></section>

  <section id="andere"><h2>Andere Programme</h2><div class="card">
    <p class="small">Alles, was MCP über HTTP („Streamable HTTP“) spricht, funktioniert: Cursor, VS Code, ChatGPT-Konnektoren, n8n (MCP Client Tool), eigene Agenten mit dem MCP-SDK. Anmeldung per OAuth 2.1 mit dynamischer Registrierung und PKCE, oder per <code>Authorization: Bearer</code> mit Agenten-Schlüssel.</p>
    <p class="small">Zum Ausprobieren: <code>npx @modelcontextprotocol/inspector</code>, Transport „Streamable HTTP“, URL wie oben.</p>
  </div></section>

  <section id="werkzeuge"><h2>Werkzeuge</h2><div class="card"><table><tbody>
    ${TOOLS.map(([n, d, k]) => `<tr><td><code>${n}</code></td><td class="small">${d}</td><td><span class="badge">${k}</span></td></tr>`).join('')}
  </tbody></table>
  <p class="muted small">Apps (wie Claude-Artefakte) können dieselben Werkzeuge nutzen: <code>collabhub.tools.call(name, args)</code>, mit den Rechten der Person, die die App gerade benutzt. Ändernde Aufrufe bestätigt die Person einzeln.</p></div></section>

  <section id="feedback"><h2>Fehler oder Idee melden</h2><div class="card"><p class="small">Etwas klappt nicht, oder dir fehlt eine Funktion? Schreib es als Issue ins öffentliche Code-Verzeichnis des Projekts. Beschreibe kurz, was du gemacht hast, was passiert ist und was du erwartet hättest; ein Screenshot hilft. Bitte keine vertraulichen Inhalte oder Zugangsdaten hineinschreiben, die Seite ist öffentlich.</p><p><a class="btn primary" href="${FEEDBACK_URL}" target="_blank" rel="noopener">Fehler oder Idee melden ↗</a></p></div></section>

  <section id="sicherheit"><h2>Sicherheit, wie bei Cloudflare OS</h2><div class="card"><ul class="small">
    <li><b>Im Namen einer Person:</b> jeder Agent hat höchstens die Rechte seiner Person und ist in Dokumenten als „Agent für …“ sichtbar.</li>
    <li><b>Geteilte Apps nutzen die Rechte der Betrachtenden</b>, nicht die der Erstellenden. Tool-Zugriff einer App wird einmal erlaubt, jede Änderung einzeln bestätigt.</li>
    <li><b>Keine Geheimnisse beim Agenten:</b> Zugänge liegen beim Server. Apps laufen abgeschottet, ohne Netzwerk nach außen.</li>
    <li><b>Protokoll:</b> jede ändernde Aktion von Agenten und Apps wird festgehalten (Startseite und Versionen-Leiste im Dokument).</li>
    <li><b>Entziehen:</b> Zugriffe und Schlüssel jederzeit auf der Startseite unter „Zugriffe in deinem Namen“.</li>
  </ul></div></section>
</main>`)
}

// ---------- Änderungsprotokoll ----------
const ART = { neu: 'Neu', besser: 'Besser', behoben: 'Behoben' }
const NEU_PAGE = 10
// Seitenweise: ?seite=N zeigt die neuesten N×10 Einträge (geht ohne Skript); mit Skript werden ältere angehängt.
export const changelog = ({ me, seite = 1 }) => { const n = Math.max(1, Math.min(Math.ceil(CHANGELOG.length / NEU_PAGE) || 1, parseInt(seite, 10) || 1)); const shown = CHANGELOG.slice(0, n * NEU_PAGE); const more = CHANGELOG.length > shown.length; return layout('Was ist neu', `${top(me)}
<main class="help">
  <div class="hero"><span class="badge">Änderungen</span><h1>Was ist neu</h1><p class="muted">Was sich am KI-CollabHub geändert hat, neueste zuerst.</p></div>
  <div id="changes">${shown.map((e, i) => `<section class="card changes" id="e${i + 1}">
    <h2>${esc(e.titel)} <span class="muted small">${esc(new Date(e.datum + 'T12:00:00Z').toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' }))}</span></h2>
    <ul>${e.punkte.map(([a, t]) => `<li><span class="badge chg-${esc(a)}">${ART[a] || esc(a)}</span> ${esc(t)}</li>`).join('')}</ul>
    ${(e.medien || []).map(medium).join('')}
  </section>`).join('')}</div>
  ${more ? `<p class="more-neu"><a class="btn" id="older" href="/neu?seite=${n + 1}#e${shown.length + 1}">Ältere laden</a> <span class="muted small">${shown.length} von ${CHANGELOG.length}</span></p>` : ''}
</main>
<script>(()=>{const a=document.getElementById('older');if(!a)return;a.onclick=async ev=>{ev.preventDefault();a.setAttribute('aria-busy','true');try{const r=await fetch(a.href);const d=new DOMParser().parseFromString(await r.text(),'text/html');const box=document.getElementById('changes');const have=box.children.length;const neu=[...d.querySelectorAll('#changes > section')].slice(have);for(const sct of neu)box.appendChild(document.adoptNode(sct));const na=d.getElementById('older');if(na){a.href=na.getAttribute('href');a.nextElementSibling.textContent=na.nextElementSibling.textContent}else a.parentNode.remove();history.replaceState(null,'',new URL(a.href||location.href).pathname+'?seite='+Math.ceil(box.children.length/10));if(neu[0])neu[0].querySelector('h2').focus?.()}catch{location.href=a.href}a.removeAttribute('aria-busy')}})()</script>
<script>if (matchMedia('(prefers-reduced-motion: reduce)').matches) for (const v of document.querySelectorAll('.chg-media video')) { v.pause(); v.controls = true }</script>`) }
// Bild oder kurzer Clip zu einem Eintrag, passend zu hell/dunkel
function medium (m) {
  const src = f => `/static/neu/${encodeURIComponent(f)}?v=${V}`
  if (/\.mp4$/.test(m.hell)) {
    const vid = (f, cls) => `<video class="${cls}" src="${src(f)}" autoplay muted loop playsinline preload="metadata" aria-label="${esc(m.alt)}"></video>`
    return `<figure class="chg-media">${m.dunkel ? vid(m.hell, 'only-light') + vid(m.dunkel, 'only-dark') : vid(m.hell, '')}<figcaption class="muted small">${esc(m.alt)}</figcaption></figure>`
  }
  return `<figure class="chg-media"><picture>${m.dunkel ? `<source srcset="${src(m.dunkel)}" media="(prefers-color-scheme: dark)">` : ''}<img src="${src(m.hell)}" alt="${esc(m.alt)}" loading="lazy"></picture><figcaption class="muted small">${esc(m.alt)}</figcaption></figure>`
}
