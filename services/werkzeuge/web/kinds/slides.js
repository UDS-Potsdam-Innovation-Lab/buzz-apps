// Folien: Y.Array 'slides' mit Y.Map je Folie {id, layout, title, body, body2, image, notes}.
import * as Y from 'yjs'
import { marked } from 'marked'
import DOMPurify from 'dompurify'
import { esc, api } from '../core.js'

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
    ctx.tools.innerHTML = `<button class="btn small" id="addslide">+ Folie</button>` +
      `<details class="dropdown"><summary class="btn small" title="Herunterladen">↓</summary><div class="dropdown-menu"><a class="btn ghost small" href="${base}/d/${encodeURIComponent(cfg.docId || '')}/export.pptx" target="_blank" rel="noopener">PowerPoint (.pptx)</a><button class="btn ghost small" id="pdf">PDF (Drucken)</button></div></details>` +
      `<button class="btn small primary" id="present">Präsentieren</button>` +
      `${cfg.embed ? '' : '<details class="dropdown"><summary class="btn small primary" title="Weitere Arten zu präsentieren" aria-label="Weitere Arten zu präsentieren">▾</summary><div class="dropdown-menu"><button class="btn ghost small" id="presenter" title="Zweites Fenster mit Notizen, nächster Folie und Zeit">Mit Referentenansicht</button></div></details>'}`
  }
  let current = null
  let peers = []
  // Rückgängig/Wiederholen: nur eigene Änderungen (nicht die anderer Personen oder Agenten).
  // Jede Folien-Aktion (neu, duplizieren, löschen, verschieben, Auswahl) ist ein eigener Schritt.
  const undo = new Y.UndoManager(slides, { captureTimeout: 600 })
  const step = () => undo.stopCapturing()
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
      ${show('image') ? `<label>Bild-URL (https)<input data-f="image" value="${esc(s.image)}"></label><label class="btn small upload">Bild hochladen …<input type="file" accept="image/png,image/jpeg,image/gif,image/webp" data-upload hidden></label><span class="muted small" data-upstat></span>` : ''}
      <label>Sprechernotizen<textarea data-f="notes" rows="4">${esc(s.notes)}</textarea></label>
      <div class="row"><button class="btn ghost small" data-act="undo" title="Rückgängig (Strg/⌘+Z)" aria-label="Rückgängig"${undo.canUndo() ? '' : ' disabled'}>↶</button><button class="btn ghost small" data-act="redo" title="Wiederholen (Strg/⌘+Umschalt+Z)" aria-label="Wiederholen"${undo.canRedo() ? '' : ' disabled'}>↷</button><button class="btn ghost small" data-act="up">↑</button><button class="btn ghost small" data-act="down">↓</button><button class="btn ghost small" data-act="dup">Duplizieren</button><span class="spacer"></span><button class="btn danger small" data-act="del">Löschen</button></div>`
  }
  function select (id) {
    if (id !== current) step()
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
    step()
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
    if (act === 'undo' || act === 'redo') { undo[act](); renderInspector(true); return }
    if (!act || i < 0) return
    step()
    if (act === 'up') move(current, i - 1)
    if (act === 'down') move(current, i + 1)
    if (act === 'dup') { const m = new Y.Map(); for (const [k, v] of Object.entries({ ...slides.get(i).toJSON(), id: newId() })) m.set(k, v); slides.insert(i + 1, [m]); select(m.get('id')) }
    if (act === 'del') {
      const b = e.target.closest('[data-act]')
      if (b.dataset.armed !== '1') { b.dataset.armed = '1'; b.textContent = 'Wirklich?'; return }
      slides.delete(i, 1)
    }
  })
  // Bild hochladen: landet unter /media (inhaltsadressiert), die Folie bekommt die Adresse
  insp.addEventListener('change', async e => {
    if (!e.target.matches('[data-upload]')) return
    const f = e.target.files?.[0]; const m = current && find(current)
    const st = insp.querySelector('[data-upstat]')
    if (!f || !m) return
    if (f.size > 8_000_000) { st.textContent = 'Das Bild ist größer als 8 MB.'; return }
    st.textContent = 'Wird hochgeladen …'
    try {
      const r = await api(cfg, `/d/${encodeURIComponent(cfg.docId)}/media`, { method: 'POST', headers: { 'content-type': f.type || 'application/octet-stream' }, body: f })
      const j = await r.json()
      if (!r.ok) throw new Error(j.error || r.status)
      step(); m.set('image', j.url); step(); st.textContent = ''; renderInspector(true)
    } catch (err) { st.textContent = 'Hochladen fehlgeschlagen: ' + err.message }
    e.target.value = ''
  })

  const syncUndo = () => {
    const ub = insp.querySelector('[data-act=undo]'); const rb = insp.querySelector('[data-act=redo]')
    if (ub) ub.disabled = !undo.canUndo()
    if (rb) rb.disabled = !undo.canRedo()
  }
  for (const ev of ['stack-item-added', 'stack-item-popped', 'stack-cleared']) undo.on(ev, syncUndo)
  const undoKey = e => {
    if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'z' || !work.isConnected) return
    if (e.target.closest?.('input, textarea, select, [contenteditable]')) return // dort gilt das Rückgängig des Feldes
    if (document.querySelector('.present')) return
    e.preventDefault(); (e.shiftKey ? undo.redo() : undo.undo()); renderInspector(true)
  }
  document.addEventListener('keydown', undoKey)

  // PDF: alle Folien in ein Druckfenster (16:9-Seiten), dort „Als PDF sichern“
  ctx.tools.querySelector('#pdf').onclick = () => {
    ctx.tools.querySelector('.dropdown')?.removeAttribute('open')
    const w = window.open('', '_blank')
    if (!w) { alert('Das Druckfenster wurde blockiert. Bitte Pop-ups für diese Seite erlauben.'); return }
    const css = [...document.querySelectorAll('link[rel=stylesheet]')].map(l => `<link rel="stylesheet" href="${esc(l.href)}">`).join('')
    w.document.write(`<!doctype html><html lang="de"><head><meta charset="utf-8"><title>${esc(cfg.title || 'Folien')}</title>${css}
      <style>@page{size:13.333in 7.5in;margin:0}html,body{margin:0;background:#fff}.pdf-page{width:13.333in;height:7.5in;break-after:page;overflow:hidden}.pdf-page .slide{width:100%;height:100%}.pdf-hint{font:14px system-ui;padding:12px;background:#fffbe6}@media print{.pdf-hint{display:none}}</style></head>
      <body><div class="pdf-hint">Im Druckdialog „Als PDF sichern“ wählen. Hintergrundgrafiken einschalten, falls Farben fehlen.</div>${list().map(m => `<div class="pdf-page">${renderSlide(m.toJSON())}</div>`).join('')}</body></html>`)
    w.document.close()
    const ready = () => Promise.all([...w.document.images].map(i => i.complete ? 0 : new Promise(r => { i.onload = i.onerror = r }))).then(() => w.document.fonts?.ready)
    w.addEventListener('load', () => ready().then(() => { w.focus(); w.print() }))
  }

  ctx.tools.querySelector('#addslide').onclick = () => {
    step()
    const i = list().findIndex(m => m.get('id') === current)
    const m = new Y.Map()
    for (const [k, v] of Object.entries({ id: newId(), layout: 'text', title: 'Neue Folie', body: '- ', body2: '', image: '', notes: '' })) m.set(k, v)
    slides.insert(i + 1, [m])
    select(m.get('id'))
  }

  // Präsentieren: Vollbild im Hauptfenster; mit Referentenansicht zusätzlich ein zweites Fenster
  // mit aktueller und nächster Folie, Notizen, Zeit. Beide Fenster steuern dieselbe Position.
  function present (withPresenter) {
    if (document.querySelector('.present')) return
    const ov = document.createElement('div')
    ov.className = 'present'
    document.body.append(ov)
    let i = Math.max(0, list().findIndex(m => m.get('id') === current))
    const started = Date.now()
    let pw = null; let tick = null
    const fmt = ms => { const t = Math.floor(ms / 1000); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}` }
    const show = () => {
      const n = list().length
      i = Math.max(0, Math.min(i, n - 1))
      const s = list()[i]?.toJSON()
      ov.innerHTML = s ? `${renderSlide(s)}<div class="pnr">${i + 1} / ${n}</div>` : ''
      if (pw && !pw.closed) {
        const nx = list()[i + 1]?.toJSON()
        const d = pw.document
        d.getElementById('cur').innerHTML = s ? renderSlide(s) : ''
        d.getElementById('next').innerHTML = nx ? renderSlide(nx) : '<p class="muted">Ende</p>'
        d.getElementById('notes').innerHTML = s?.notes ? md(s.notes) : '<p class="muted">Keine Notizen.</p>'
        d.getElementById('pos').textContent = `${i + 1} / ${n}`
      }
    }
    const go = d => { i = Math.max(0, Math.min(i + d, list().length - 1)); show() }
    const key = e => {
      if (['ArrowRight', 'PageDown', ' ', 'Enter'].includes(e.key)) { e.preventDefault(); go(1) }
      if (['ArrowLeft', 'PageUp', 'Backspace'].includes(e.key)) { e.preventDefault(); go(-1) }
      if (e.key === 'Home') { i = 0; show() }
      if (e.key === 'End') { i = list().length - 1; show() }
      if (e.key === 'Escape') close()
    }
    const close = () => {
      document.removeEventListener('keydown', key); slides.unobserveDeep(show); clearInterval(tick); ov.remove()
      if (pw && !pw.closed) pw.close()
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
      const id = list()[i]?.get('id'); if (id) select(id)
    }
    ov.onclick = e => go(e.clientX > innerWidth / 3 ? 1 : -1)
    document.addEventListener('keydown', key)
    slides.observeDeep(show)
    if (withPresenter) {
      pw = window.open('', 'collabhub-referent', 'width=1100,height=720')
      if (pw) {
        const css = [...document.querySelectorAll('link[rel=stylesheet]')].map(l => `<link rel="stylesheet" href="${esc(l.href)}">`).join('')
        pw.document.write(`<!doctype html><html lang="de"><head><meta charset="utf-8"><title>Referentenansicht · ${esc(cfg.title || '')}</title>${css}</head>
          <body class="presenter"><div class="pv-main"><div class="pv-label">Jetzt</div><div id="cur"></div></div>
          <aside class="pv-side"><div class="pv-label">Als Nächstes</div><div id="next" class="pv-next"></div>
          <div class="pv-label">Notizen</div><div id="notes" class="pv-notes"></div></aside>
          <footer class="pv-bar"><button class="btn small" id="prev">← Zurück</button><button class="btn small primary" id="fwd">Weiter →</button>
          <span id="pos" class="pv-pos"></span><span class="spacer"></span><span class="pv-time" title="Seit Beginn">⏱ <b id="timer">0:00</b></span><span class="pv-clock" id="clock"></span>
          <button class="btn small" id="reset" title="Zeit neu starten">↺</button><button class="btn small danger" id="end">Beenden</button></footer></body></html>`)
        pw.document.close()
        let t0 = started
        const d = pw.document
        d.getElementById('prev').onclick = () => go(-1)
        d.getElementById('fwd').onclick = () => go(1)
        d.getElementById('reset').onclick = () => { t0 = Date.now() }
        d.getElementById('end').onclick = close
        pw.addEventListener('keydown', key)
        pw.addEventListener('beforeunload', () => { pw = null })
        tick = setInterval(() => {
          if (!pw || pw.closed) return
          d.getElementById('timer').textContent = fmt(Date.now() - t0)
          d.getElementById('clock').textContent = new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })
        }, 500)
      } else alert('Das zweite Fenster wurde blockiert. Bitte Pop-ups für diese Seite erlauben.')
    }
    show()
    if (!cfg.embed) ov.requestFullscreen?.().catch(() => {})
  }
  ctx.tools.querySelector('#present').onclick = () => present(false)
  ctx.tools.querySelector('#presenter')?.addEventListener('click', e => { e.target.closest('details')?.removeAttribute('open'); present(true) })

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
