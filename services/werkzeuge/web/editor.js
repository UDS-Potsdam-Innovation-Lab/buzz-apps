import * as Y from 'yjs'
import { WebsocketProvider } from 'y-websocket'
import { EditorView, basicSetup } from 'codemirror'
import { markdown } from '@codemirror/lang-markdown'
import { EditorState } from '@codemirror/state'
import { yCollab } from 'y-codemirror.next'
import { marked } from 'marked'
import DOMPurify from 'dompurify'

const WK = window.WK
const $ = s => document.querySelector(s)
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const when = t => new Date(t).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })

const ydoc = new Y.Doc()
const wsUrl = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`
const provider = new WebsocketProvider(wsUrl, WK.docId, ydoc)
const ytext = ydoc.getText('md')
const ycomments = ydoc.getArray('comments')
const awareness = provider.awareness
awareness.setLocalStateField('user', { name: WK.me.name, color: WK.me.color, colorLight: WK.me.color + '33', kind: 'human' })

const theme = EditorView.theme({
  '&': { height: '100%', fontSize: '15px', backgroundColor: 'transparent', color: 'var(--text)' },
  '.cm-scroller': { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', lineHeight: '1.6' },
  '.cm-content': { padding: '24px 0', caretColor: 'var(--text)', maxWidth: '820px', margin: '0 auto' },
  '.cm-gutters': { display: 'none' },
  '.cm-activeLine': { backgroundColor: 'transparent' },
  '&.cm-focused': { outline: 'none' },
  '.cm-ySelectionInfo': { fontFamily: 'system-ui, sans-serif', fontSize: '11px', opacity: '1', padding: '1px 4px', borderRadius: '4px', top: '-1.3em' }
})

const view = new EditorView({
  parent: $('#editor'),
  state: EditorState.create({
    doc: ytext.toString(),
    extensions: [basicSetup, markdown(), EditorView.lineWrapping, theme, yCollab(ytext, awareness)]
  })
})

// ---------- Vorschau ----------
const preview = $('#preview')
let pv = 0
function renderPreview () {
  cancelAnimationFrame(pv)
  pv = requestAnimationFrame(() => { preview.innerHTML = DOMPurify.sanitize(marked.parse(ytext.toString())) })
}
ytext.observe(renderPreview)

// ---------- Ansicht (Schreiben / Beides / Vorschau), schmal automatisch einspaltig ----------
const work = $('#work')
const narrow = matchMedia('(max-width: 760px)')
let viewMode = localStorage.getItem('wk.view') || 'split'
function setView (v) {
  viewMode = v
  localStorage.setItem('wk.view', v)
  const eff = v === 'split' && narrow.matches ? 'edit' : v
  work.className = `work view-${eff}`
  for (const b of document.querySelectorAll('[data-view]')) b.classList.toggle('on', b.dataset.view === v)
  if (eff !== 'edit') renderPreview()
}
for (const b of document.querySelectorAll('[data-view]')) b.onclick = () => setView(b.dataset.view)
narrow.addEventListener('change', () => setView(viewMode))
setView(viewMode)

// ---------- Seitenleiste ----------
const side = $('#side')
let panel = null
function openPanel (p) {
  panel = panel === p ? null : p
  side.hidden = !panel
  for (const s of side.querySelectorAll('[data-p]')) s.hidden = s.dataset.p !== panel
  for (const b of document.querySelectorAll('[data-panel]')) b.classList.toggle('on', b.dataset.panel === panel)
  if (panel === 'versions') loadVersions()
  if (panel === 'comments') { renderComments(); updateQuote() }
}
for (const b of document.querySelectorAll('[data-panel]')) b.onclick = () => openPanel(b.dataset.panel)

// ---------- Präsenz ----------
const presenceEl = $('#presence')
function renderPresence () {
  const seen = new Map()
  for (const [id, s] of awareness.getStates()) {
    if (!s.user) continue
    const key = s.user.name + (s.user.kind || '')
    if (!seen.has(key)) seen.set(key, { ...s.user, self: id === ydoc.clientID })
  }
  presenceEl.innerHTML = [...seen.values()].map(u =>
    `<span class="av${u.kind === 'agent' ? ' agent typing' : ''}" style="--c:${esc(u.color)}" title="${esc(u.name)}${u.kind === 'agent' ? ` (Agent${u.for ? ' für ' + esc(u.for) : ''}) schreibt` : ''}${u.self ? ' (du)' : ''}">${u.kind === 'agent' ? '✦' : esc(u.name.split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase())}</span>`
  ).join('') + [...seen.values()].filter(u => u.kind === 'agent').map(u => `<span class="typing-label" style="--c:${esc(u.color)}">${esc(u.name)} schreibt…</span>`).join('')
}
awareness.on('change', renderPresence)
renderPresence()

const status = $('#status')
provider.on('status', ({ status: s }) => { status.dataset.s = s; status.title = s === 'connected' ? 'Verbunden' : 'Verbindung wird aufgebaut…' })

// ---------- Kommentare ----------
const clist = $('#clist')
function renderComments () {
  const all = ycomments.toArray().map((m, i) => ({ ...m.toJSON(), i }))
  const open = all.filter(c => !c.resolved)
  $('#ccount').textContent = open.length ? `(${open.length})` : ''
  if (panel !== 'comments') return
  clist.innerHTML = all.reverse().map(c => `<div class="comment${c.resolved ? ' resolved' : ''}">
    <div class="row small"><span class="av${c.kind === 'agent' ? ' agent' : ''}" style="--c:${esc(c.color)}">${c.kind === 'agent' ? '✦' : esc((c.name || '?')[0])}</span><b>${esc(c.name)}</b><span class="muted">${when(c.at)}</span></div>
    ${c.quote ? `<button class="quote small" data-find="${esc(c.quote)}">„${esc(c.quote.slice(0, 140))}“</button>` : ''}
    <div class="ctext">${esc(c.text)}</div>
    ${c.resolved ? '<div class="muted small">erledigt</div>' : `<button class="btn ghost small" data-resolve="${c.i}">Erledigt</button>`}
  </div>`).join('') || '<p class="muted small">Noch keine Kommentare.</p>'
}
ycomments.observeDeep(renderComments)
clist.addEventListener('click', e => {
  const r = e.target.closest('[data-resolve]')
  if (r) { ycomments.get(Number(r.dataset.resolve)).set('resolved', true); return }
  const q = e.target.closest('[data-find]')
  if (q) {
    const i = ytext.toString().indexOf(q.dataset.find)
    if (i >= 0) { view.dispatch({ selection: { anchor: i, head: i + q.dataset.find.length }, scrollIntoView: true }); view.focus() }
  }
})
let quote = ''
function updateQuote () {
  const sel = view.state.selection.main
  quote = sel.empty ? '' : view.state.sliceDoc(sel.from, sel.to).slice(0, 500)
  const el = $('#cquote')
  el.hidden = !quote
  el.textContent = quote ? `Zu: „${quote.slice(0, 140)}“` : ''
}
view.dom.addEventListener('mouseup', () => panel === 'comments' && updateQuote())
view.dom.addEventListener('keyup', () => panel === 'comments' && updateQuote())
$('#cform').onsubmit = e => {
  e.preventDefault()
  const text = $('#ctext').value.trim()
  if (!text) return
  const m = new Y.Map()
  const entry = { id: Math.random().toString(16).slice(2), author: WK.me.id, name: WK.me.name, kind: 'human', color: WK.me.color, quote, text, at: Date.now(), resolved: false }
  ydoc.transact(() => { for (const [k, v] of Object.entries(entry)) m.set(k, v); ycomments.push([m]) })
  $('#ctext').value = ''
  quote = ''
  updateQuote()
}

// ---------- Versionen ----------
async function loadVersions () {
  const list = await (await fetch(`/d/${WK.docId}/versions`)).json()
  $('#vlist').innerHTML = list.map(v => `<div class="version">
    <div class="row small"><b>v${v.v}</b><span class="muted">${when(v.at)}</span></div>
    <div class="small">${v.by.map(b => `${b.kind === 'agent' ? '✦ ' : ''}${esc(b.name)}`).join(', ')}${v.note ? ` · ${esc(v.note)}` : ''}</div>
    <details><summary class="small">Ansehen</summary><pre class="vtext">${esc(v.text)}</pre></details>
    <button class="btn ghost small" data-restore="${v.v}">Wiederherstellen</button>
  </div>`).join('') || '<p class="muted small">Noch keine Versionen.</p>'
}
$('#vlist').addEventListener('click', async e => {
  const b = e.target.closest('[data-restore]')
  if (!b) return
  if (b.dataset.armed !== '1') { b.dataset.armed = '1'; b.textContent = 'Wirklich wiederherstellen?'; return }
  await fetch(`/d/${WK.docId}/restore`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ v: Number(b.dataset.restore) }) })
  loadVersions()
})

// ---------- Vollbild und eigenes Fenster ----------
$('#fullscreen').onclick = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.()
const pop = $('#popout')
if (pop) pop.onclick = () => window.open(`/d/${WK.docId}?popout=1`, `wk-${WK.docId}`, 'popup,width=1100,height=800')

// Löschen mit zweitem Klick bestätigen (kein confirm())
const del = $('#delbtn')
if (del) del.onclick = () => { if (del.dataset.armed === '1') $('#delform').submit(); else { del.dataset.armed = '1'; del.textContent = 'Wirklich löschen? Nochmal klicken' } }
