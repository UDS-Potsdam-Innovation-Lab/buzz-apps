// Gemeinsame Teile: Verbindung, Präsenz, Kommentare, Versionen, Kopfzeile.
import * as Y from 'yjs'
import { WebsocketProvider } from 'y-websocket'
import { kindArt, whoArt } from '../shared/art.js'
import { DEFAULT_POLICY, READ_TOOLS, WRITE_TOOLS } from '../shared/policy.js'

// localStorage ist in abgeschotteten iframes (MCP App) gesperrt: dann nur im Speicher
const mem = new Map()
export const store = {
  get: k => { try { return localStorage.getItem(k) } catch { return mem.get(k) ?? null } },
  set: (k, v) => { try { localStorage.setItem(k, v) } catch { mem.set(k, v) } }
}
export const $ = (s, el = document) => el.querySelector(s)
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
export const when = t => new Date(t).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })
export const initials = n => String(n || '?').split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase()
export const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild }

export const KINDS = {
  text: { label: 'Text', icon: '¶' },
  sheet: { label: 'Tabelle', icon: '▦' },
  slides: { label: 'Folien', icon: '▭' },
  app: { label: 'App', icon: '⧉' }
}

// cfg: { base, docId, kind, title, me, token?, embed?, isOwner?, share? }
export function connect (cfg) {
  const ydoc = new Y.Doc()
  const wsBase = cfg.base.replace(/^http/, 'ws') + '/ws'
  const provider = new WebsocketProvider(wsBase, cfg.docId, ydoc, { params: cfg.token ? { t: cfg.token } : {} })
  const awareness = provider.awareness
  awareness.setLocalStateField('user', { name: cfg.me.name, color: cfg.me.color, colorLight: cfg.me.color + '33', kind: 'human', id: cfg.me.id })
  return { ydoc, provider, awareness }
}

export function api (cfg, path, opts = {}) {
  const u = new URL(cfg.base + path)
  if (cfg.token) u.searchParams.set('t', cfg.token)
  return fetch(u, { credentials: cfg.token ? 'omit' : 'same-origin', ...opts })
}

// Alle Menschen und Agenten, die gerade da sind (je Person einmal)
export function people (awareness, selfId) {
  const seen = new Map()
  for (const [id, s] of awareness.getStates()) {
    if (!s.user) continue
    const key = s.user.name + (s.user.kind || '')
    if (!seen.has(key)) seen.set(key, { ...s.user, self: id === selfId, focus: s.focus, clientId: id })
    else if (s.focus && !seen.get(key).focus) seen.get(key).focus = s.focus
  }
  return [...seen.values()]
}

export function avatar (u) {
  const agent = u.kind === 'agent'
  const title = `${u.name}${agent ? ` (Agent${u.for ? ' für ' + u.for : ''})` : ''}${u.self ? ' (du)' : ''}`
  return `<span class="av${agent ? ' agent' : ''}${agent && u.active ? ' typing' : ''}" style="--c:${esc(u.color)}" title="${esc(title)}">${agent ? '✦' : esc(initials(u.name))}</span>`
}

// Kopfzeile, Arbeitsfläche und Seitenleiste aufbauen
export function shell (root, cfg, conn, { views, narrowView } = {}) {
  const k = KINDS[cfg.kind]
  root.innerHTML = ''
  const app = h(`<div class="app">
    <header class="top doc">
      ${cfg.embed ? '' : '<a class="btn ghost small" href="/" title="Zur Übersicht">←</a>'}
      <span class="kind-art" title="${esc(k.label)}">${kindArt(cfg.kind, 30)}</span>
      ${cfg.isOwner && !cfg.embed ? `<form class="title-form" method="post" action="/d/${esc(cfg.docId)}/settings"><input class="title" name="title" value="${esc(cfg.title)}" aria-label="Titel"></form>` : `<span class="title">${esc(cfg.title)}</span>`}
      <div class="spacer"></div>
      <div class="avs" id="presence"></div>
      ${cfg.embed ? '' : '<button class="btn small huddle-btn" id="huddle-btn" hidden>Huddle</button>'}
      <span class="status" id="status" title="Verbindung">●</span>
      ${views ? `<div class="seg" role="group" aria-label="Ansicht">${views.map(([v, l]) => `<button class="btn small" data-view="${v}">${l}</button>`).join('')}</div>` : ''}
      <span class="tools" id="kind-tools"></span>
      <button class="btn small" data-panel="comments">Kommentare <span id="ccount"></span></button>
      <button class="btn small" data-panel="versions">Versionen</button>
      ${cfg.embed ? '' : '<button class="btn small" data-panel="share">Teilen</button>'}
      <button class="btn ghost small" id="fullscreen" title="Vollbild">⤢</button>
      <button class="btn ghost small" id="popout" title="${cfg.embed ? 'Im Browser öffnen' : 'In eigenem Fenster lösen'}">⧉</button>
    </header>
    ${cfg.embed ? '' : '<div class="huddle-bar" id="huddle-bar" hidden></div>'}
    <div class="work" id="work"></div>
    <aside class="side" id="side" hidden>
      <section data-p="comments" hidden>
        <h3>Kommentare</h3>
        <form id="cform" class="stack"><div class="quote small muted" id="cquote" hidden></div>
          <textarea id="ctext" rows="3" placeholder="Kommentar schreiben"></textarea>
          <button class="btn primary small">Kommentieren</button></form>
        <div id="clist" class="stack"></div>
      </section>
      <section data-p="versions" hidden><h3>Versionen</h3><div id="vlist" class="stack"></div>
        <h3 class="mt">Protokoll</h3><div id="alist" class="stack"></div></section>
      <section data-p="share" hidden></section>
    </aside>
  </div>`)
  root.append(app)
  const work = $('#work', app)
  const side = $('#side', app)

  // Verbindung
  const status = $('#status', app)
  conn.provider.on('status', ({ status: s }) => { status.dataset.s = s; status.title = s === 'connected' ? 'Verbunden' : 'Verbindung wird aufgebaut…' })

  // Präsenz
  const presenceEl = $('#presence', app)
  const presenceListeners = []
  const renderPresence = () => {
    const ps = people(conn.awareness, conn.ydoc.clientID)
    for (const p of ps) p.active = p.kind === 'agent'
    presenceEl.innerHTML = ps.map(avatar).join('') + ps.filter(u => u.kind === 'agent').map(u => `<span class="typing-label" style="--c:${esc(u.color)}">${esc(u.name)} arbeitet…</span>`).join('')
    for (const fn of presenceListeners) fn(ps)
  }
  conn.awareness.on('change', renderPresence)

  // Seitenleiste
  let panel = null
  const ctx = { cfg, conn, app, work, side, quote: '', onPresence: fn => { presenceListeners.push(fn); renderPresence() }, setQuote: q => { ctx.quote = q; updateQuote() } }
  function openPanel (p) {
    panel = panel === p ? null : p
    side.hidden = !panel
    for (const s of side.querySelectorAll('[data-p]')) s.hidden = s.dataset.p !== panel
    for (const b of app.querySelectorAll('[data-panel]')) b.classList.toggle('on', b.dataset.panel === panel)
    if (panel === 'versions') loadVersions()
    if (panel === 'comments') renderComments()
    if (panel === 'share') renderShare()
  }
  for (const b of app.querySelectorAll('[data-panel]')) b.onclick = () => openPanel(b.dataset.panel)
  ctx.openPanel = openPanel

  // Kommentare
  const ycomments = conn.ydoc.getArray('comments')
  const clist = $('#clist', app)
  function renderComments () {
    const all = ycomments.toArray().map((m, i) => ({ ...m.toJSON(), i }))
    $('#ccount', app).textContent = all.filter(c => !c.resolved).length ? `(${all.filter(c => !c.resolved).length})` : ''
    if (panel !== 'comments') return
    clist.innerHTML = all.reverse().map(c => `<div class="comment${c.resolved ? ' resolved' : ''}">
      <div class="row small"><span class="av${c.kind === 'agent' ? ' agent' : ''}" style="--c:${esc(c.color)}">${c.kind === 'agent' ? '✦' : esc(initials(c.name))}</span><b>${esc(c.name)}</b><span class="muted">${when(c.at)}</span></div>
      ${c.quote ? `<button class="quote small" data-find="${esc(c.quote)}">„${esc(c.quote.slice(0, 140))}“</button>` : ''}
      <div class="ctext">${esc(c.text)}</div>
      ${c.resolved ? '<div class="muted small">erledigt</div>' : `<button class="btn ghost small" data-resolve="${c.i}">Erledigt</button>`}
    </div>`).join('') || '<p class="muted small">Noch keine Kommentare.</p>'
  }
  ycomments.observeDeep(renderComments)
  conn.provider.on('sync', renderComments)
  clist.addEventListener('click', e => {
    const r = e.target.closest('[data-resolve]')
    if (r) { ycomments.get(Number(r.dataset.resolve)).set('resolved', true); return }
    const q = e.target.closest('[data-find]')
    if (q) ctx.reveal?.(q.dataset.find)
  })
  function updateQuote () {
    const el = $('#cquote', app)
    el.hidden = !ctx.quote
    el.textContent = ctx.quote ? `Zu: „${ctx.quote.slice(0, 140)}“` : ''
  }
  $('#cform', app).onsubmit = e => {
    e.preventDefault()
    const text = $('#ctext', app).value.trim()
    if (!text) return
    const m = new Y.Map()
    const entry = { id: Math.random().toString(16).slice(2), author: cfg.me.id, name: cfg.me.name, kind: 'human', color: cfg.me.color, quote: ctx.quote, text, at: Date.now(), resolved: false }
    conn.ydoc.transact(() => { for (const [key, v] of Object.entries(entry)) m.set(key, v); ycomments.push([m]) })
    $('#ctext', app).value = ''
    ctx.setQuote('')
  }

  // Versionen
  const vlist = $('#vlist', app)
  async function loadVersions () {
    vlist.innerHTML = '<p class="muted small">Lädt…</p>'
    const list = await (await api(cfg, `/d/${cfg.docId}/versions`)).json()
    vlist.innerHTML = list.map(v => `<div class="version">
      <div class="row small"><b>v${v.v}</b><span class="muted">${when(v.at)}</span></div>
      <div class="small">${v.by.map(b => `${b.kind === 'agent' ? '✦ ' : ''}${esc(b.name)}`).join(', ')}${v.note ? ` · ${esc(v.note)}` : ''}</div>
      <details><summary class="small">Ansehen</summary><pre class="vtext">${esc(ctx.describe ? ctx.describe(v.text) : v.text)}</pre></details>
      <button class="btn ghost small" data-restore="${v.v}">Wiederherstellen</button>
    </div>`).join('') || '<p class="muted small">Noch keine Versionen.</p>'
    try {
      const acts = await (await api(cfg, `/d/${cfg.docId}/activity`)).json()
      $('#alist', app).innerHTML = acts.map(e => `<div class="act small">${whoArt(e.by || (e.kind === 'agent' ? 'agent' : 'human'), 24)} <span class="muted">${when(e.at)}</span> <b>${esc(e.who)}</b>${e.for && e.for !== e.who ? ` <span class="muted">für ${esc(e.for)}</span>` : ''} · <code>${esc(e.tool)}</code>${e.via === 'app' || e.via === 'embed' ? ' <span class="badge">App</span>' : ''}${e.ok ? '' : ' <span class="error">fehlgeschlagen</span>'}</div>`).join('') || '<p class="muted small">Noch keine Aktionen von Agenten oder Apps.</p>'
    } catch {}
  }
  vlist.addEventListener('click', async e => {
    const b = e.target.closest('[data-restore]')
    if (!b) return
    if (b.dataset.armed !== '1') { b.dataset.armed = '1'; b.textContent = 'Wirklich wiederherstellen?'; return }
    await api(cfg, `/d/${cfg.docId}/restore`, { method: 'POST', headers: { 'content-type': 'text/plain' }, body: JSON.stringify({ v: Number(b.dataset.restore) }) })
    loadVersions()
  })

  // App-Rechte: Besitzer:in legt fest, alle sehen sie; die eigene Zustimmung lässt sich zurücksetzen
  function appRights () {
    const p = { ...DEFAULT_POLICY, ...(cfg.policy || {}) }
    const chk = (n, on, label) => `<label class="check"><input type="checkbox" name="${n}" value="1" ${on ? 'checked' : ''} ${cfg.isOwner ? '' : 'disabled'}> ${label}</label>`
    const radio = (v, label) => `<label class="check"><input type="radio" name="tools" value="${v}" ${p.tools === v ? 'checked' : ''} ${cfg.isOwner ? '' : 'disabled'}> ${label}</label>`
    const all = [...READ_TOOLS.filter(t => t !== 'open'), ...WRITE_TOOLS]
    return `<form method="post" action="/d/${esc(cfg.docId)}/policy" class="stack mt rights"><h3>App-Rechte</h3>
      <p class="muted small">${cfg.isOwner ? 'Was diese App für alle darf, die sie benutzen. Der Server erzwingt das.' : 'Festgelegt von der besitzenden Person.'}</p>
      <div class="stack small"><b>Werkzeuge</b>${radio('none', 'keine')}${radio('read', 'nur lesen')}${radio('write', 'lesen und ändern (jede Änderung wird bestätigt)')}</div>
      <details class="small"><summary>Einzelne Werkzeuge sperren${p.deny.length ? ` (${p.deny.length})` : ''}</summary><div class="tool-checks">${all.map(t => `<label class="check"><input type="checkbox" class="deny" value="${t}" ${p.deny.includes(t) ? 'checked' : ''} ${cfg.isOwner ? '' : 'disabled'}> <code>${t}</code></label>`).join('')}</div></details>
      <div class="stack small"><b>Sonstiges</b>${chk('llm', p.llm, 'KI nutzen (collabhub.llm)')}${chk('mine', p.mine, 'Persönlicher Speicher (collabhub.mine)')}
      <label class="check"><input type="checkbox" name="shared" value="ro" ${p.shared === 'ro' ? 'checked' : ''} ${cfg.isOwner ? '' : 'disabled'}> Gemeinsamer Speicher nur lesen</label></div>
      <input type="hidden" name="deny" value="${esc(p.deny.join(','))}">
      ${cfg.isOwner ? '<button class="btn small">Rechte speichern</button>' : ''}
      <button class="btn ghost small" type="button" id="resetconsent">Meine Zustimmung zurücksetzen</button>
    </form>`
  }
  side.addEventListener('change', e => {
    const f = e.target.closest('form.rights'); if (!f || !e.target.classList.contains('deny')) return
    f.querySelector('[name=deny]').value = [...f.querySelectorAll('.deny:checked')].map(i => i.value).join(',')
  })

  // Teilen (nur im Browser)
  function renderShare () {
    const s = side.querySelector('[data-p=share]')
    const sh = cfg.share || {}
    const action = `/d/${esc(cfg.docId)}/settings`
    s.innerHTML = `<h3>Teilen</h3><p class="small">Besitzer:in: ${esc(sh.owner)}</p>` + (cfg.isOwner
      ? `<form method="post" action="${action}" class="stack"><input type="hidden" name="team" value="${sh.team ? '0' : '1'}">
          <label class="check"><input type="checkbox" ${sh.team ? 'checked' : ''} onchange="this.form.submit()"> Für alle im Team</label></form>
        <div class="stack">${(sh.editors || []).map(e => `<form method="post" action="${action}" class="row">${avatar(e)} ${esc(e.name)}<span class="spacer"></span><input type="hidden" name="remove" value="${esc(e.id)}"><button class="btn ghost small">Entfernen</button></form>`).join('')}</div>
        ${(sh.candidates || []).length ? `<form method="post" action="${action}" class="row"><select name="add">${sh.candidates.map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}</select><button class="btn small">Hinzufügen</button></form>` : ''}
        <p class="muted small">Agenten arbeiten im Auftrag einer Person und haben deren Rechte.</p>
        <form method="post" action="${action}" id="delform"><input type="hidden" name="delete" value="1"><button class="btn danger small" type="button" id="delbtn">Löschen</button></form>`
      : `<p class="muted small">${sh.team ? 'Für alle im Team sichtbar.' : 'Mit dir geteilt.'}</p>`) +
      (cfg.kind === 'app' ? appRights() : '') +
      `<form method="post" action="/d/${esc(cfg.docId)}/copy" class="stack mt"><h3>Als Vorlage nutzen</h3><p class="muted small">Legt eine eigene Kopie an, die dir gehört. Bei Apps wird nur der Code kopiert, nicht die gespeicherten Daten.</p><button class="btn small">Als Vorlage kopieren</button></form>`
    const rs = $('#resetconsent', s)
    if (rs) rs.onclick = () => { ctx.resetConsent?.(); rs.textContent = 'Zurückgesetzt'; rs.disabled = true }
    const del = $('#delbtn', s)
    if (del) del.onclick = () => { if (del.dataset.armed === '1') $('#delform', s).submit(); else { del.dataset.armed = '1'; del.textContent = 'Wirklich löschen? Nochmal klicken' } }
  }

  // Vollbild und eigenes Fenster
  $('#fullscreen', app).onclick = () => {
    if (cfg.embed && cfg.host) return cfg.host.fullscreen()
    document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.()
  }
  $('#popout', app).onclick = () => {
    const url = `${cfg.base}/d/${cfg.docId}`
    if (cfg.embed && cfg.host) return cfg.host.openLink(url)
    window.open(`${url}?popout=1`, `wk-${cfg.docId}`, 'popup,width=1200,height=800')
  }
  if (cfg.popout) app.querySelector('a.btn[href="/"]')?.remove()

  // Ansichten (Schreiben/Beides/Vorschau usw.)
  if (views) {
    const narrow = matchMedia('(max-width: 760px)')
    const key = `wk.view.${cfg.kind}`
    let mode = store.get(key) || views[1]?.[0] || views[0][0]
    const set = v => {
      mode = v
      store.set(key, v)
      const eff = narrow.matches && v === 'split' ? (narrowView || views[0][0]) : v
      work.dataset.view = eff
      for (const b of app.querySelectorAll('[data-view]')) b.classList.toggle('on', b.dataset.view === v)
      ctx.onView?.(eff)
    }
    for (const b of app.querySelectorAll('[data-view]')) b.onclick = () => set(b.dataset.view)
    narrow.addEventListener('change', () => set(mode))
    ctx.initView = () => set(mode)
  }
  ctx.tools = $('#kind-tools', app)
  if (!cfg.embed) import('./huddle.js').then(m => m.mountHuddle(ctx)).catch(e => console.warn('huddle', e))
  if (!cfg.embed) { const want = new URLSearchParams(location.search).get('panel'); if (want) setTimeout(() => app.querySelector(`[data-panel="${CSS.escape(want)}"]`)?.click(), 0) }
  return ctx
}
