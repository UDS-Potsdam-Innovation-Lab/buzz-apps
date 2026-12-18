// Folien: Y.Array 'slides' mit Y.Map je Folie {id, layout, title, body, body2, image, notes}.
import * as Y from 'yjs'
import { marked } from 'marked'
import DOMPurify from 'dompurify'
import { esc } from '../core.js'

export const LAYOUTS = [
  ['title', 'Titelfolie'], ['section', 'Kapitel'], ['text', 'Titel + Text'], ['two', 'Zwei Spalten'],
  ['quote', 'Zitat'], ['number', 'Große Zahl'], ['image', 'Bild']
]
const md = s => DOMPurify.sanitize(marked.parse(String(s || '')))
// https-Bilder; dazu eigene Medien beim lokalen Testen (http://localhost/media/…)
const safeUrl = u => (/^https:\/\/|^http:\/\/localhost(:\d+)?\/media\//.test(u || '') ? u : '')

export function renderSlide (s) {
  const t = `<h2>${esc(s.title)}</h2>`
  let inner
  switch (s.layout) {
    case 'title': inner = `<h1>${esc(s.title)}</h1><div class="sub">${md(s.body)}</div>`; break
    case 'section': inner = `<div class="kicker">Kapitel</div><h1>${esc(s.title)}</h1>`; break
    case 'two': inner = `${t}<div class="cols2"><div>${md(s.body)}</div><div>${md(s.body2)}</div></div>`; break
    case 'quote': inner = `<blockquote>${md(s.body)}</blockquote><div class="src">${esc(s.title)}</div>`; break
    case 'number': inner = `<div class="big${String(s.title || '').length > 8 ? ' long' : ''}">${esc(s.title)}</div><div class="sub">${md(s.body)}</div>`; break
    case 'image': inner = `${s.title ? t : ''}<figure>${safeUrl(s.image) ? `<img src="${esc(safeUrl(s.image))}" alt="">` : '<div class="noimg">Bild-URL fehlt</div>'}<figcaption>${md(s.body)}</figcaption></figure>`; break
    default: inner = `${t}<div class="body">${md(s.body)}</div>`
  }
  return `<div class="slide l-${esc(s.layout || 'text')}"><div class="slide-in">${inner}</div></div>`
}

export function mount (ctx) {
  const { conn, work, cfg } = ctx
  const slides = conn.ydoc.getArray('slides')
  work.classList.add('slides-work')
  work.innerHTML = `<nav class="rail" id="rail" aria-label="Folien"></nav>
    <div class="stage-wrap"><div class="stage" id="stage"></div></div>
    <div class="inspector" id="insp"></div>`
  const rail = work.querySelector('#rail')
  const stage = work.querySelector('#stage')
  const insp = work.querySelector('#insp')
  {
    const cfg = ctx.cfg || {}
    const base = cfg.embed ? (cfg.base || '') : ''
    ctx.tools.innerHTML = `<button class="btn small" id="addslide">+ Folie</button><a class="btn small" href="${base}/d/${encodeURIComponent(cfg.docId || '')}/export.pptx" target="_blank" rel="noopener" title="Als PowerPoint herunterladen">↓ pptx</a><button class="btn small primary" id="present">Präsentieren</button>`
  }
  let current = null
  let peers = []
  const list = () => slides.toArray()
  const find = id => list().find(m => m.get('id') === id)
  const newId = () => Math.random().toString(16).slice(2, 18)

  function renderRail () {
    const byFocus = new Map(peers.filter(p => p.focus?.slide).map(p => [p.focus.slide, p]))
    rail.innerHTML = list().map((m, i) => {
      const s = m.toJSON(); const p = byFocus.get(s.id)
      return `<button class="thumb${s.id === current ? ' on' : ''}${p ? ' peer' : ''}" data-id="${esc(s.id)}" draggable="true"${p ? ` style="--c:${esc(p.color)}" data-who="${esc(p.name)}"` : ''}>
        <span class="nr">${i + 1}</span><div class="mini">${renderSlide(s)}</div></button>`
    }).join('') || '<p class="muted small" style="padding:8px">Noch keine Folien.</p>'
  }
  function renderStage () {
    const m = current && find(current)
    stage.innerHTML = m ? renderSlide(m.toJSON()) : '<p class="muted">Keine Folie ausgewählt.</p>'
  }
  function renderInspector (force) {
    const m = current && find(current)
    if (!m) { insp.innerHTML = ''; return }
    const s = m.toJSON()
    // Felder, in denen gerade getippt wird, nicht überschreiben
    if (!force && insp.dataset.id === s.id) {
      for (const el of insp.querySelectorAll('[data-f]')) if (el !== document.activeElement && el.value !== (s[el.dataset.f] ?? '')) el.value = s[el.dataset.f] ?? ''
      return
    }
    insp.dataset.id = s.id
    const show = f => ({ body2: s.layout === 'two', image: s.layout === 'image' }[f] ?? true)
    insp.innerHTML = `<label>Layout<select data-f="layout">${LAYOUTS.map(([v, l]) => `<option value="${v}"${v === s.layout ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
      <label>${s.layout === 'number' ? 'Zahl' : s.layout === 'quote' ? 'Quelle' : 'Titel'}<input data-f="title" value="${esc(s.title)}"></label>
      <label>${s.layout === 'quote' ? 'Zitat' : s.layout === 'two' ? 'Linke Spalte' : s.layout === 'title' || s.layout === 'number' ? 'Untertitel' : 'Text (Markdown)'}<textarea data-f="body" rows="6">${esc(s.body)}</textarea></label>
      ${show('body2') ? `<label>Rechte Spalte<textarea data-f="body2" rows="6">${esc(s.body2)}</textarea></label>` : ''}
      ${show('image') ? `<label>Bild-URL (https)<input data-f="image" value="${esc(s.image)}"></label>` : ''}
      <label>Sprechernotizen<textarea data-f="notes" rows="4">${esc(s.notes)}</textarea></label>
      <div class="row"><button class="btn ghost small" data-act="up">↑</button><button class="btn ghost small" data-act="down">↓</button><button class="btn ghost small" data-act="dup">Duplizieren</button><span class="spacer"></span><button class="btn danger small" data-act="del">Löschen</button></div>`
  }
  function select (id) {
    current = id
    conn.awareness.setLocalStateField('focus', { slide: id })
    const m = find(id); if (m) ctx.setQuote(m.get('title') || '')
    renderRail(); renderStage(); renderInspector(true)
    rail.querySelector('.thumb.on')?.scrollIntoView({ block: 'nearest' })
  }
  const all = () => { if (current && !find(current)) current = list()[0]?.get('id') || null; if (!current && list().length) current = list()[0].get('id'); renderRail(); renderStage(); renderInspector() }

  rail.addEventListener('click', e => { const b = e.target.closest('.thumb'); if (b) select(b.dataset.id) })
  // Ziehen zum Umsortieren
  let dragId = null
  rail.addEventListener('dragstart', e => { dragId = e.target.closest('.thumb')?.dataset.id })
  rail.addEventListener('dragover', e => e.preventDefault())
  rail.addEventListener('drop', e => {
    e.preventDefault()
    const to = e.target.closest('.thumb')?.dataset.id
    if (!dragId || !to || dragId === to) return
    move(dragId, list().findIndex(m => m.get('id') === to))
  })
  function move (id, index) {
    const i = list().findIndex(m => m.get('id') === id)
    if (i < 0) return
    conn.ydoc.transact(() => {
      const obj = slides.get(i).toJSON(); slides.delete(i, 1)
      const m = new Y.Map(); for (const [k, v] of Object.entries(obj)) m.set(k, v)
      slides.insert(Math.max(0, Math.min(index, slides.length)), [m])
    })
  }
  insp.addEventListener('input', e => {
    const f = e.target.dataset.f
    const m = current && find(current)
    if (!f || !m) return
    m.set(f, e.target.value)
    if (f === 'layout') renderInspector(true)
  })
  insp.addEventListener('click', e => {
    const act = e.target.closest('[data-act]')?.dataset.act
    const i = list().findIndex(m => m.get('id') === current)
    if (!act || i < 0) return
    if (act === 'up') move(current, i - 1)
    if (act === 'down') move(current, i + 1)
    if (act === 'dup') { const m = new Y.Map(); for (const [k, v] of Object.entries({ ...slides.get(i).toJSON(), id: newId() })) m.set(k, v); slides.insert(i + 1, [m]); select(m.get('id')) }
    if (act === 'del') {
      const b = e.target.closest('[data-act]')
      if (b.dataset.armed !== '1') { b.dataset.armed = '1'; b.textContent = 'Wirklich?'; return }
      slides.delete(i, 1)
    }
  })
  ctx.tools.querySelector('#addslide').onclick = () => {
    const i = list().findIndex(m => m.get('id') === current)
    const m = new Y.Map()
    for (const [k, v] of Object.entries({ id: newId(), layout: 'text', title: 'Neue Folie', body: '- ', body2: '', image: '', notes: '' })) m.set(k, v)
    slides.insert(i + 1, [m])
    select(m.get('id'))
  }

  // Präsentieren: Vollbild, Pfeiltasten, Notizen nicht sichtbar
  ctx.tools.querySelector('#present').onclick = () => {
    const ov = document.createElement('div')
    ov.className = 'present'
    document.body.append(ov)
    let i = Math.max(0, list().findIndex(m => m.get('id') === current))
    const show = () => { const s = list()[i]?.toJSON(); ov.innerHTML = s ? `${renderSlide(s)}<div class="pnr">${i + 1} / ${list().length}</div>` : '' }
    const close = () => { document.removeEventListener('keydown', key); slides.unobserveDeep(show); ov.remove(); if (document.fullscreenElement) document.exitFullscreen() }
    const key = e => {
      if (['ArrowRight', 'PageDown', ' '].includes(e.key)) { i = Math.min(i + 1, list().length - 1); show() }
      if (['ArrowLeft', 'PageUp'].includes(e.key)) { i = Math.max(i - 1, 0); show() }
      if (e.key === 'Escape') close()
    }
    ov.onclick = e => { if (e.clientX > innerWidth / 3) { i = Math.min(i + 1, list().length - 1) } else { i = Math.max(i - 1, 0) } show() }
    document.addEventListener('keydown', key)
    slides.observeDeep(show)
    show()
    if (!cfg.embed) ov.requestFullscreen?.().catch(() => {})
  }

  slides.observeDeep(all)
  conn.provider.on('sync', all)
  ctx.onPresence(ps => {
    const next = ps.filter(p => !p.self && p.focus?.slide)
    if (JSON.stringify(next.map(p => [p.name, p.focus.slide])) !== JSON.stringify(peers.map(p => [p.name, p.focus.slide]))) { peers = next; renderRail() }
  })
  ctx.reveal = q => { const m = list().find(x => x.get('title') === q); if (m) select(m.get('id')) }
  ctx.describe = data => { try { return JSON.parse(data).map((s, i) => `${i + 1}. ${s.title}\n${s.body || ''}`).join('\n\n') } catch { return data } }
  all()
}
