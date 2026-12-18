// Folien: Y.Array 'slides' mit Y.Map je Folie {id, layout, title, body, body2, image, notes}.
import * as Y from 'yjs'
import { marked } from 'marked'
import DOMPurify from 'dompurify'
import { esc, api } from '../core.js'
import { parseTable, parseItems, slideChartSvg, EXAMPLES, CHART_TYPES } from '../../shared/slidedata.js'
import { normalizeTheme, applyPreset, themeStyle, contrastWarnings, PRESETS, FONTS, LOGO_POS, COLOR_FIELDS } from '../../shared/theme.js'

export const LAYOUTS = [
  ['title', 'Titelfolie'], ['section', 'Kapitel'], ['text', 'Titel + Text'], ['two', 'Zwei Spalten'],
  ['quote', 'Zitat'], ['number', 'Große Zahl'], ['image', 'Bild'],
  ['table', 'Tabelle'], ['chart', 'Diagramm'], ['cards', 'Karten'], ['timeline', 'Zeitstrahl']
]
const md = s => DOMPurify.sanitize(marked.parse(String(s || '')))
const mdi = s => DOMPurify.sanitize(marked.parseInline(String(s || '')))
// https-Bilder; dazu eigene Medien beim lokalen Testen (http://localhost/media/…)
const safeUrl = u => (/^https:\/\/|^http:\/\/localhost(:\d+)?\/media\//.test(u || '') ? u : '')

// theme: Design des Foliensatzes (wie ein Master); pos: { nr, total } für Foliennummern
const DATA_LAYOUTS = new Set(['table', 'chart', 'cards', 'timeline'])
const BODY_LABEL = { quote: 'Zitat', two: 'Linke Spalte', title: 'Untertitel', number: 'Untertitel', table: 'Tabelle (Markdown)', chart: 'Daten', cards: 'Karten', timeline: 'Schritte' }
const BODY_HINT = {
  table: 'Erste Zeile ist der Kopf, darunter | --- | --- |.',
  chart: 'Je Zeile „Bezeichnung: Zahl“. Mehrere Reihen als Tabelle: erste Spalte Bezeichnungen, jede weitere Spalte eine Reihe.',
  cards: 'Je Listenpunkt eine Karte: „- **Titel** Text“. Bis zu 8 Karten.',
  timeline: 'Je Listenpunkt ein Schritt: „- 2025: Text“. Bis zu 7 Schritte.'
}

export function renderSlide (s, theme = {}, pos = {}) {
  const th = normalizeTheme(theme)
  // data-field: welches Feld ein Bereich zeigt (für das Bearbeiten direkt auf der Folie)
  const T = 'data-field="title"'; const B = 'data-field="body"'
  const t = `<h2 ${T}>${esc(s.title)}</h2>`
  let inner
  switch (s.layout) {
    case 'title': inner = `<h1 ${T}>${esc(s.title)}</h1><div class="sub" ${B}>${md(s.body)}</div>`; break
    case 'section': inner = `<div class="kicker">Kapitel</div><h1 ${T}>${esc(s.title)}</h1>`; break
    case 'two': inner = `${t}<div class="cols2"><div ${B}>${md(s.body)}</div><div data-field="body2">${md(s.body2)}</div></div>`; break
    case 'quote': inner = `<blockquote ${B}>${md(s.body)}</blockquote><div class="src" ${T}>${esc(s.title)}</div>`; break
    case 'number': inner = `<div class="big${String(s.title || '').length > 8 ? ' long' : ''}" ${T}>${esc(s.title)}</div><div class="sub" ${B}>${md(s.body)}</div>`; break
    case 'image': inner = `<h2 ${T}>${esc(s.title)}</h2><figure>${safeUrl(s.image) ? `<img src="${esc(safeUrl(s.image))}" alt="">` : '<div class="noimg">Bild fehlt (rechts hochladen)</div>'}<figcaption ${B}>${md(s.body)}</figcaption></figure>`; break
    case 'table': {
      const rows = parseTable(s.body)
      inner = `${t}<div class="data-table" ${B}>${rows ? `<table><thead><tr>${rows[0].map(c => `<th>${mdi(c)}</th>`).join('')}</tr></thead><tbody>${rows.slice(1).map(r => `<tr>${r.map(c => `<td>${mdi(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>` : '<p class="hint">Tabelle in Markdown: | Kopf | Kopf |, darunter | --- | --- |</p>'}</div>`
      break
    }
    case 'chart': inner = `${t}<div class="chart-wrap" ${B}>${slideChartSvg(s.body, s.chart, { ...th, fontCss: FONTS[th.font].css })}</div>`; break
    case 'cards': {
      const items = parseItems(s.body, 'cards')
      inner = `${t}<div class="cards n${Math.min(items.length, 8)}" ${B}>${items.map(it => `<div class="scard"><b>${mdi(it.title)}</b>${it.text ? `<span>${mdi(it.text)}</span>` : ''}</div>`).join('') || '<p class="hint">Je Listenpunkt eine Karte: - **Titel** Text</p>'}</div>`
      break
    }
    case 'timeline': {
      const items = parseItems(s.body, 'timeline')
      inner = `${t}<ol class="timeline n${items.length}" ${B}>${items.map(it => `<li><b>${mdi(it.title)}</b><span>${mdi(it.text)}</span></li>`).join('') || '<li class="hint">Je Listenpunkt ein Schritt: - 2025: Text</li>'}</ol>`
      break
    }
    default: inner = `${t}<div class="body" ${B}>${md(s.body)}</div>`
  }
  const logo = th.logo && safeUrl(th.logo) ? `<img class="slide-logo pos-${th.logoPos}" src="${esc(safeUrl(th.logo))}" alt="">` : ''
  const foot = th.footer || (th.numbers && pos.nr) ? `<div class="slide-foot"><span>${esc(th.footer)}</span>${th.numbers && pos.nr ? `<span class="slide-nr">${pos.nr}${pos.total ? ` / ${pos.total}` : ''}</span>` : ''}</div>` : ''
  return `<div class="slide l-${esc(s.layout || 'text')}" style="${esc(themeStyle(th))}"><div class="slide-in">${inner}</div>${logo}${foot}</div>`
}

export function mount (ctx) {
  const { conn, work, cfg } = ctx
  const slides = conn.ydoc.getArray('slides')
  const themeMap = conn.ydoc.getMap('theme')
  let theme = normalizeTheme(themeMap.toJSON())
  let tab = 'slide' // Seitenbereich: Folie oder Design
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
  const undo = new Y.UndoManager([slides, themeMap], { captureTimeout: 600 })
  // Folie mit Design und Nummer (i = Position im Satz)
  const rs = (s, i) => renderSlide(s, theme, { nr: i + 1, total: list().length })
  const step = () => undo.stopCapturing()
  const list = () => slides.toArray()
  const find = id => list().find(m => m.get('id') === id)
  const newId = () => Math.random().toString(16).slice(2, 18)

  function renderRail () {
    const byFocus = new Map(peers.filter(p => p.focus?.slide).map(p => [p.focus.slide, p]))
    rail.innerHTML = list().map((m, i) => {
      const s = m.toJSON(); const p = byFocus.get(s.id)
      return `<button class="thumb${s.id === current ? ' on' : ''}${p ? ' peer' : ''}" data-id="${esc(s.id)}" draggable="true"${p ? ` style="--c:${esc(p.color)}" data-who="${esc(p.name)}"` : ''}>
        <span class="nr">${i + 1}</span><div class="mini">${rs(s, i)}</div></button>`
    }).join('') || '<p class="muted small" style="padding:8px">Noch keine Folien.</p>'
  }
  // Direkt auf der Folie bearbeiten: Titel als Text, Inhalte als Markdown in einem Feld an Ort und Stelle.
  // Solange dort getippt wird, zeichnet die Bühne nicht neu (sonst ginge der Cursor verloren).
  let editing = null
  const plainOk = (() => { try { const d = document.createElement('div'); d.contentEditable = 'plaintext-only'; return d.contentEditable === 'plaintext-only' } catch { return false } })()
  function startEdit (el) {
    const m = current && find(current)
    const f = el.dataset.field
    if (!m || !f || editing) return
    step()
    if (f === 'title') {
      el.contentEditable = plainOk ? 'plaintext-only' : 'true'
      el.spellcheck = true
      editing = { el, f }
      el.focus()
      const r = document.createRange(); r.selectNodeContents(el); r.collapse(false)
      const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r)
      el.oninput = () => { m.set('title', el.innerText.replace(/\s*\n\s*/g, ' ')); ctx.setQuote(m.get('title') || '') }
      el.onkeydown = e => { if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); el.blur() } }
      // Beim Verlassen nur dieses Element zurücksetzen, nicht die ganze Bühne (sonst geht ein Klick auf das nächste Feld verloren)
      el.onblur = () => { editing = null; step(); el.removeAttribute('contenteditable'); el.oninput = el.onkeydown = el.onblur = null; if (!el.textContent.trim()) el.dataset.empty = 'Titel'; else delete el.dataset.empty }
      return
    }
    const ta = document.createElement('textarea')
    ta.className = 'inline-md'
    ta.value = m.get(f) || ''
    ta.setAttribute('aria-label', f === 'body2' ? 'Rechte Spalte (Markdown)' : 'Text (Markdown)')
    ta.placeholder = '- Stichpunkt'
    el.replaceChildren(ta)
    el.classList.add('editing')
    editing = { el, f }
    const fit = () => { ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 'px' }
    fit(); ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length)
    ta.oninput = () => { m.set(f, ta.value); fit() }
    ta.onkeydown = e => { if (e.key === 'Escape') { e.preventDefault(); ta.blur() } }
    ta.onblur = () => {
      editing = null; step()
      el.classList.remove('editing')
      el.innerHTML = md(m.get(f) || '')
      if (!el.textContent.trim()) el.dataset.empty = 'Text'; else delete el.dataset.empty
    }
  }
  stage.addEventListener('click', e => { const el = e.target.closest('[data-field]'); if (el && stage.contains(el) && !el.isContentEditable && !e.target.closest('textarea')) startEdit(el) })
  stage.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('[data-field]') && !editing) { e.preventDefault(); startEdit(e.target) } })

  function renderStage () {
    if (editing && stage.contains(editing.el)) return
    const m = current && find(current)
    stage.innerHTML = m ? rs(m.toJSON(), list().indexOf(m)) : '<p class="muted">Keine Folie ausgewählt.</p>'
    for (const el of stage.querySelectorAll('[data-field]')) {
      el.tabIndex = 0
      el.title = el.dataset.field === 'title' ? 'Klicken zum Bearbeiten' : 'Klicken zum Bearbeiten (Markdown)'
      if (!el.textContent.trim()) el.dataset.empty = el.dataset.field === 'title' ? 'Titel' : 'Text'
    }
  }
  const tabs = () => `<div class="seg" role="tablist"><button class="btn small${tab === 'slide' ? ' on' : ' ghost'}" data-tab="slide" role="tab" aria-selected="${tab === 'slide'}">Folie</button><button class="btn small${tab === 'design' ? ' on' : ' ghost'}" data-tab="design" role="tab" aria-selected="${tab === 'design'}" title="Design für alle Folien (wie ein Master)">Design</button></div>`
  function renderDesign (force) {
    const t = theme
    if (!force && insp.dataset.id === '__design') {
      for (const el of insp.querySelectorAll('[data-t]')) {
        if (el === document.activeElement) continue
        const v = t[el.dataset.t]
        if (el.type === 'checkbox') el.checked = !!v; else if (el.value !== String(v ?? '')) el.value = v ?? ''
      }
      for (const b of insp.querySelectorAll('[data-preset]')) b.classList.toggle('on', b.dataset.preset === t.preset)
      const w = insp.querySelector('[data-warn]'); if (w) w.innerHTML = warnHtml()
      const lg = insp.querySelector('[data-logo]'); if (lg) lg.innerHTML = logoHtml()
      return
    }
    insp.dataset.id = '__design'
    insp.innerHTML = `${tabs()}
      <p class="muted small">Gilt für alle Folien dieses Satzes, auch im Export (PowerPoint, PDF).</p>
      <div class="presets">${Object.entries(PRESETS).map(([k, p]) => `<button class="preset${k === t.preset ? ' on' : ''}" data-preset="${k}" title="Vorlage ${esc(p.label)}"><span class="sw" style="background:${p.bg};color:${p.fg};font-family:${esc(FONTS[p.font].css)}"><b style="background:${p.titleBg};color:${p.titleFg}">Aa</b><i style="background:${p.accent}"></i></span>${esc(p.label)}</button>`).join('')}</div>
      <div class="colors">${COLOR_FIELDS.map(([k, l]) => `<label class="color"><input type="color" data-t="${k}" value="${esc(t[k])}"><span>${esc(l)}</span></label>`).join('')}</div>
      <div data-warn>${warnHtml()}</div>
      <label>Schrift<select data-t="font">${Object.entries(FONTS).map(([k, f]) => `<option value="${k}"${k === t.font ? ' selected' : ''}>${esc(f.label)}</option>`).join('')}</select></label>
      <div class="stack small"><b>Logo</b><div data-logo>${logoHtml()}</div>
        <label>Position<select data-t="logoPos">${Object.entries(LOGO_POS).map(([k, l]) => `<option value="${k}"${k === t.logoPos ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label></div>
      <label>Fußzeile<input data-t="footer" maxlength="80" placeholder="z. B. Name der Veranstaltung" value="${esc(t.footer)}"></label>
      <label class="check"><input type="checkbox" data-t="numbers"${t.numbers ? ' checked' : ''}> Foliennummern</label>`
  }
  const warnHtml = () => { const w = contrastWarnings(theme); return w.length ? `<div class="warn small">⚠ Schwer lesbar: ${w.map(esc).join('; ')}</div>` : '' }
  const logoHtml = () => `${theme.logo ? `<img class="logo-prev" src="${esc(safeUrl(theme.logo))}" alt="Logo"> <button class="btn ghost small" data-act="logo-del">Entfernen</button>` : ''}<label class="btn small upload">${theme.logo ? 'Anderes Logo …' : 'Logo hochladen …'}<input type="file" accept="image/png,image/jpeg,image/gif,image/webp" data-upload="logo" hidden></label><span class="muted small" data-upstat></span>`
  function renderInspector (force) {
    if (tab === 'design') return renderDesign(force)
    const m = current && find(current)
    if (!m) { insp.innerHTML = tabs(); insp.dataset.id = ''; return }
    const s = m.toJSON()
    // Felder, in denen gerade getippt wird, nicht überschreiben
    if (!force && insp.dataset.id === s.id) {
      for (const el of insp.querySelectorAll('[data-f]')) if (el !== document.activeElement && el.value !== (s[el.dataset.f] ?? '')) el.value = s[el.dataset.f] ?? ''
      return
    }
    insp.dataset.id = s.id
    const show = f => ({ body2: s.layout === 'two', image: s.layout === 'image' }[f] ?? true)
    insp.innerHTML = `${tabs()}<label>Layout<select data-f="layout">${LAYOUTS.map(([v, l]) => `<option value="${v}"${v === s.layout ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
      <label>${s.layout === 'number' ? 'Zahl' : s.layout === 'quote' ? 'Quelle' : 'Titel'}<input data-f="title" value="${esc(s.title)}"></label>
      ${s.layout === 'chart' ? `<label>Diagrammart<select data-f="chart">${Object.entries(CHART_TYPES).map(([v, l]) => `<option value="${v}"${v === (s.chart || 'bar') ? ' selected' : ''}>${l}</option>`).join('')}</select></label>` : ''}
      <label>${BODY_LABEL[s.layout] || 'Text (Markdown)'}<textarea data-f="body" rows="${DATA_LAYOUTS.has(s.layout) ? 8 : 6}"${DATA_LAYOUTS.has(s.layout) ? ' class="mono-area"' : ''}>${esc(s.body)}</textarea></label>
      ${BODY_HINT[s.layout] ? `<p class="muted small hint-line">${BODY_HINT[s.layout]}</p>` : ''}
      ${(s.layout === 'chart' || s.layout === 'table') && !cfg.embed ? `<details class="from-sheet"${s.source ? ' open' : ''}><summary class="small">Aus einer CollabHub-Tabelle übernehmen</summary><div class="stack">
        <label>Tabelle<select data-sheet><option value="">Wird geladen …</option></select></label>
        <label>Bereich<input data-range placeholder="A1:B6" value="${esc(String(s.source || '').split('!')[1] || '')}"></label>
        <div class="row"><button class="btn small" data-act="from-sheet">Übernehmen</button><span class="muted small" data-sheetstat>${s.source ? 'Verknüpft: „Übernehmen“ holt die aktuellen Werte.' : ''}</span></div></div></details>` : ''}
      ${show('body2') ? `<label>Rechte Spalte<textarea data-f="body2" rows="6">${esc(s.body2)}</textarea></label>` : ''}
      ${show('image') ? `<label>Bild-URL (https)<input data-f="image" value="${esc(s.image)}"></label><label class="btn small upload">Bild hochladen …<input type="file" accept="image/png,image/jpeg,image/gif,image/webp" data-upload hidden></label><span class="muted small" data-upstat></span>` : ''}
      <label>Sprechernotizen<textarea data-f="notes" rows="4">${esc(s.notes)}</textarea></label>
      <div class="row"><button class="btn ghost small" data-act="undo" title="Rückgängig (Strg/⌘+Z)" aria-label="Rückgängig"${undo.canUndo() ? '' : ' disabled'}>↶</button><button class="btn ghost small" data-act="redo" title="Wiederholen (Strg/⌘+Umschalt+Z)" aria-label="Wiederholen"${undo.canRedo() ? '' : ' disabled'}>↷</button><button class="btn ghost small" data-act="up">↑</button><button class="btn ghost small" data-act="down">↓</button><button class="btn ghost small" data-act="dup">Duplizieren</button><span class="spacer"></span><button class="btn danger small" data-act="del">Löschen</button></div>`
    fillSheets(m)
  }
  // „Aus einer CollabHub-Tabelle übernehmen“: Liste der Tabellen einmal laden
  let sheetList = null
  async function fillSheets (m) {
    const sel = insp.querySelector('[data-sheet]')
    if (!sel) return
    try {
      if (!sheetList) { const r = await api(cfg, '/api/sheets'); if (!r.ok) throw new Error(r.status); sheetList = await r.json() }
    } catch { sel.innerHTML = '<option value="">Liste nicht verfügbar</option>'; return }
    const cur = String(m.get('source') || '').split('!')[0]
    sel.innerHTML = sheetList.length ? `<option value="">Tabelle wählen …</option>${sheetList.map(d => `<option value="${esc(d.id)}"${d.id === cur ? ' selected' : ''}>${esc(d.title)}</option>`).join('')}` : '<option value="">Noch keine Tabelle angelegt</option>'
  }
  async function fromSheet () {
    const m = current && find(current)
    const id = insp.querySelector('[data-sheet]')?.value; const range = insp.querySelector('[data-range]')?.value.trim()
    const st = insp.querySelector('[data-sheetstat]')
    if (!m || !st) return
    if (!id || !range) { st.textContent = 'Bitte Tabelle und Bereich angeben, z. B. A1:B6.'; return }
    st.textContent = 'Wird geholt …'
    try {
      const r = await api(cfg, `/d/${encodeURIComponent(id)}/range.md?range=${encodeURIComponent(range)}`)
      const j = await r.json()
      if (!r.ok) throw new Error(j.error || r.status)
      step(); conn.ydoc.transact(() => { m.set('body', j.markdown); m.set('source', `${id}!${range.toUpperCase()}`) }); step()
      renderInspector(true)
      const st2 = insp.querySelector('[data-sheetstat]'); if (st2) st2.textContent = 'Übernommen. Erneut klicken holt die aktuellen Werte.'
    } catch (err) { st.textContent = 'Ging nicht: ' + err.message }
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
    const tk = e.target.dataset.t
    if (tk) {
      conn.ydoc.transact(() => {
        themeMap.set(tk, e.target.type === 'checkbox' ? e.target.checked : e.target.value)
        if (tk === 'font' || COLOR_FIELDS.some(([k]) => k === tk)) themeMap.set('preset', 'eigen') // eigene Farben/Schrift
      })
      return
    }
    const f = e.target.dataset.f
    const m = current && find(current)
    if (!f || !m) return
    if (f === 'layout' && EXAMPLES[e.target.value] && !String(m.get('body') || '').replace(/^[-\s]*$/, '')) {
      conn.ydoc.transact(() => { m.set('layout', e.target.value); m.set('body', EXAMPLES[e.target.value]) })
    } else m.set(f, e.target.value)
    if (f === 'layout') renderInspector(true)
  })
  insp.addEventListener('click', e => {
    const tb = e.target.closest('[data-tab]')?.dataset.tab
    if (tb) { tab = tb; renderInspector(true); return }
    const pr = e.target.closest('[data-preset]')?.dataset.preset
    if (pr) { step(); const n = applyPreset(themeMap.toJSON(), pr); conn.ydoc.transact(() => { for (const [k, v] of Object.entries(n)) themeMap.set(k, v) }); step(); return }
    if (e.target.closest('[data-act]')?.dataset.act === 'logo-del') { themeMap.set('logo', ''); return }
    const act = e.target.closest('[data-act]')?.dataset.act
    const i = list().findIndex(m => m.get('id') === current)
    if (act === 'undo' || act === 'redo') { undo[act](); renderInspector(true); return }
    if (act === 'from-sheet') { fromSheet(); return }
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
    const forLogo = e.target.dataset.upload === 'logo'
    const f = e.target.files?.[0]; const m = forLogo ? themeMap : current && find(current)
    const st = insp.querySelector('[data-upstat]')
    if (!f || !m) return
    if (f.size > 8_000_000) { st.textContent = 'Das Bild ist größer als 8 MB.'; return }
    st.textContent = 'Wird hochgeladen …'
    try {
      const r = await api(cfg, `/d/${encodeURIComponent(cfg.docId)}/media`, { method: 'POST', headers: { 'content-type': f.type || 'application/octet-stream' }, body: f })
      const j = await r.json()
      if (!r.ok) throw new Error(j.error || r.status)
      step(); m.set(forLogo ? 'logo' : 'image', j.url); step(); st.textContent = ''; renderInspector(true)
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
      <body><div class="pdf-hint">Im Druckdialog „Als PDF sichern“ wählen. Hintergrundgrafiken einschalten, falls Farben fehlen.</div>${list().map((m, j) => `<div class="pdf-page">${rs(m.toJSON(), j)}</div>`).join('')}</body></html>`)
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
      ov.innerHTML = s ? `${rs(s, i)}<div class="pnr">${i + 1} / ${n}</div>` : ''
      if (pw && !pw.closed) {
        const nx = list()[i + 1]?.toJSON()
        const d = pw.document
        d.getElementById('cur').innerHTML = s ? rs(s, i) : ''
        d.getElementById('next').innerHTML = nx ? rs(nx, i + 1) : '<p class="muted">Ende</p>'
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
      document.removeEventListener('keydown', key); slides.unobserveDeep(show); themeMap.unobserve(show); clearInterval(tick); ov.remove()
      if (pw && !pw.closed) pw.close()
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
      const id = list()[i]?.get('id'); if (id) select(id)
    }
    ov.onclick = e => go(e.clientX > innerWidth / 3 ? 1 : -1)
    document.addEventListener('keydown', key)
    slides.observeDeep(show)
    themeMap.observe(show)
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
  themeMap.observe(() => { theme = normalizeTheme(themeMap.toJSON()); renderRail(); renderStage(); renderInspector() })
  conn.provider.on('sync', () => { theme = normalizeTheme(themeMap.toJSON()); all() })
  ctx.onPresence(ps => {
    const next = ps.filter(p => !p.self && p.focus?.slide)
    if (JSON.stringify(next.map(p => [p.name, p.focus.slide])) !== JSON.stringify(peers.map(p => [p.name, p.focus.slide]))) { peers = next; renderRail() }
  })
  ctx.reveal = q => { const m = list().find(x => x.get('title') === q); if (m) select(m.get('id')) }
  ctx.describe = data => { try { return JSON.parse(data).map((s, i) => `${i + 1}. ${s.title}\n${s.body || ''}`).join('\n\n') } catch { return data } }
  all()
}
