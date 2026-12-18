// Tabelle: Raster mit Formeln, live geteilt. Zellen liegen in Y.Map 'cells' ("A1" -> Rohwert).
import { computeAll, display, isErr, colName, parseRef, ref, spills } from '../../shared/formula.js'
import { esc } from '../core.js'
import { parseRange, rangeText, guessRange, fields, chartData, chartSvg, pivotTable, pivotHtml, cleanView, CHART_TYPES, AGGREGATES, MAX_VIEWS } from '../../shared/analysis.js'

export function mount (ctx) {
  const { conn, work } = ctx
  const cells = conn.ydoc.getMap('cells')
  const views = conn.ydoc.getArray('views')
  work.classList.add('sheet-work')
  work.innerHTML = `<div class="formula-bar"><span class="cell-name" id="cellname">A1</span><input id="fx" placeholder="Wert oder =Formel, z. B. =SUMME(B2:B5) oder =SVERWEIS(…)" aria-label="Zellinhalt" spellcheck="false"></div>
    <div class="sheet-body"><div class="grid-wrap" id="gridwrap" tabindex="0"><table class="grid" id="grid"></table></div>
    <aside class="views" id="views" hidden aria-label="Auswertungen"></aside></div>`
  const grid = work.querySelector('#grid')
  const wrap = work.querySelector('#gridwrap')
  const fx = work.querySelector('#fx')
  const nameEl = work.querySelector('#cellname')
  const viewsEl = work.querySelector('#views')
  {
    const cfg = ctx.cfg || {}
    const base = cfg.embed ? (cfg.base || '') : ''
    const id = encodeURIComponent(cfg.docId || '')
    ctx.tools.innerHTML = `<a class="btn small" href="${base}/d/${id}/export.xlsx" target="_blank" rel="noopener" title="Als Excel-Datei herunterladen (mit Formeln)">↓ xlsx</a><a class="btn small" href="${base}/d/${id}/export.csv" target="_blank" rel="noopener" title="Berechnete Werte als CSV herunterladen">↓ csv</a><button type="button" class="btn small" id="addchart" title="Diagramm aus dem markierten Bereich">+ Diagramm</button><button type="button" class="btn small" id="addpivot" title="Pivot-Tabelle aus dem markierten Bereich">+ Pivot</button>`
  }
  let sel = [0, 0]
  let anchor = null // Bereichsauswahl: Startzelle, sel ist das andere Ende
  const box = () => anchor ? { c1: Math.min(anchor[0], sel[0]), r1: Math.min(anchor[1], sel[1]), c2: Math.max(anchor[0], sel[0]), r2: Math.max(anchor[1], sel[1]) } : null
  const inBox = (b, c, r) => b && c >= b.c1 && c <= b.c2 && r >= b.r1 && r <= b.r2
  let editing = null // {input, key}
  let others = []

  let lastVals = {}
  let spillOf = new Map() // übergelaufene Zelle -> Ankerzelle
  const size = () => {
    let mc = 7; let mr = 30
    for (const k of [...cells.keys(), ...Object.keys(lastVals)]) { const r = parseRef(k); if (r) { mc = Math.max(mc, r[0] + 3); mr = Math.max(mr, r[1] + 10) } }
    return [Math.min(mc, 52), Math.min(mr, 2000)]
  }

  function render () {
    const raw = cells.toJSON()
    const vals = computeAll(raw)
    lastVals = vals
    const spilledFrom = new Map()
    for (const [anchor, rng] of Object.entries(spills(vals))) { const [a, z] = rng.split(':').map(parseRef); for (let rr = a[1]; rr <= z[1]; rr++) for (let cc = a[0]; cc <= z[0]; cc++) if (rr !== a[1] || cc !== a[0]) spilledFrom.set(ref(cc, rr), anchor) }
    spillOf = spilledFrom
    const [nc, nr] = size()
    const b = box()
    const focusMap = new Map()
    for (const p of others) for (const c of p.focus?.cells || []) focusMap.set(c, p)
    let html = '<thead><tr><th class="corner"></th>'
    for (let c = 0; c < nc; c++) html += `<th>${colName(c)}</th>`
    html += '</tr></thead><tbody>'
    for (let r = 0; r < nr; r++) {
      html += `<tr><th>${r + 1}</th>`
      for (let c = 0; c < nc; c++) {
        const k = ref(c, r)
        const v = vals[k]
        const p = focusMap.get(k)
        const cls = [typeof v === 'number' ? 'num' : '', isErr(v) ? 'err' : '', sel[0] === c && sel[1] === r ? 'sel' : '', inBox(b, c, r) ? 'inrange' : '', p ? 'peer' : '', String(raw[k] ?? '').startsWith('=') ? 'fx' : '', spilledFrom.has(k) ? 'spill' : ''].filter(Boolean).join(' ')
        html += `<td data-k="${k}" class="${cls}"${p ? ` style="--c:${esc(p.color)}" data-who="${esc(p.name)}"` : ''}>${esc(v === undefined ? '' : display(v))}</td>`
      }
      html += '</tr>'
    }
    grid.innerHTML = html + '</tbody>'
    if (editing) placeEditor()
    syncBar()
  }

  function syncBar () {
    const k = ref(sel[0], sel[1])
    const b = box()
    nameEl.textContent = b && (b.c1 !== b.c2 || b.r1 !== b.r2) ? rangeText(b) : k
    if (document.activeElement !== fx) fx.value = cells.get(k) ?? ''
    const from = spillOf.get(k)
    fx.placeholder = from && !cells.get(k) ? `Übergelaufen aus ${from}: ${cells.get(from) || ''}` : 'Wert oder =Formel, z. B. =SUMME(B2:B5) oder =SVERWEIS(…)'
  }
  function select (c, r, scroll = true, extend = false) {
    if (extend) { if (!anchor) anchor = [...sel] } else anchor = null
    sel = [Math.max(0, c), Math.max(0, r)]
    conn.awareness.setLocalStateField('focus', { cells: [ref(sel[0], sel[1])] })
    ctx.setQuote(ref(sel[0], sel[1]))
    render()
    if (scroll) grid.querySelector('td.sel')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }
  function commit (key, value) {
    if (value === (cells.get(key) ?? '')) return
    if (value === '') cells.delete(key); else cells.set(key, value)
  }
  function placeEditor () {
    const td = grid.querySelector(`td[data-k="${editing.key}"]`)
    if (!td) return
    td.textContent = ''
    td.append(editing.input)
    editing.input.focus()
  }
  function startEdit (initial) {
    const key = ref(sel[0], sel[1])
    const input = document.createElement('input')
    input.className = 'cell-input'
    input.value = initial ?? cells.get(key) ?? ''
    input.spellcheck = false
    editing = { input, key }
    input.onkeydown = e => {
      if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); finish(true); select(sel[0] + (e.key === 'Tab' ? (e.shiftKey ? -1 : 1) : 0), sel[1] + (e.key === 'Enter' ? (e.shiftKey ? -1 : 1) : 0)); wrap.focus() }
      if (e.key === 'Escape') { finish(false); wrap.focus() }
      e.stopPropagation()
    }
    input.oninput = () => { fx.value = input.value }
    input.onblur = () => { if (editing?.input === input) finish(true) }
    placeEditor()
  }
  function finish (save) {
    if (!editing) return
    const { input, key } = editing
    editing = null
    if (save) commit(key, input.value.trim())
    render()
  }

  grid.addEventListener('mousedown', e => {
    const td = e.target.closest('td[data-k]')
    if (!td || e.target.classList.contains('cell-input')) return
    e.preventDefault() // Ziel wird gleich neu gezeichnet; Fokus selbst setzen
    const [c, r] = parseRef(td.dataset.k)
    if (editing) finish(true)
    select(c, r, false, e.shiftKey)
    wrap.focus()
  })
  grid.addEventListener('mouseover', e => {
    if (!(e.buttons & 1) || editing) return
    const td = e.target.closest('td[data-k]'); if (!td) return
    const [c, r] = parseRef(td.dataset.k)
    if (c !== sel[0] || r !== sel[1]) select(c, r, false, true)
  })
  grid.addEventListener('dblclick', e => { if (e.target.closest('td[data-k]')) startEdit() })
  wrap.addEventListener('keydown', e => {
    if (editing) return
    const mv = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], Tab: [e.shiftKey ? -1 : 1, 0], Enter: [0, 1] }[e.key]
    if (e.key === 'F2') { e.preventDefault(); startEdit(); return }
    if (mv) { e.preventDefault(); select(sel[0] + mv[0], sel[1] + mv[1], true, e.shiftKey && e.key.startsWith('Arrow')); return }
    if (e.key === 'Backspace' || e.key === 'Delete') {
      e.preventDefault()
      const b = box() || { c1: sel[0], r1: sel[1], c2: sel[0], r2: sel[1] }
      conn.ydoc.transact(() => { for (let r = b.r1; r <= b.r2; r++) for (let c = b.c1; c <= b.c2; c++) commit(ref(c, r), '') })
      return
    }
    if (e.key.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey) { e.preventDefault(); startEdit(e.key) }
  })
  fx.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); commit(ref(sel[0], sel[1]), fx.value.trim()); fx.blur(); select(sel[0], sel[1] + 1); wrap.focus() }
    if (e.key === 'Escape') { fx.value = cells.get(ref(sel[0], sel[1])) ?? ''; wrap.focus() }
  })
  fx.addEventListener('blur', () => { const k = ref(sel[0], sel[1]); if (fx.value.trim() !== (cells.get(k) ?? '')) commit(k, fx.value.trim()) })

  // Einfügen aus Tabellenkalkulationen (Tab-getrennt)
  wrap.addEventListener('paste', e => {
    const t = e.clipboardData?.getData('text/plain')
    if (!t || editing) return
    e.preventDefault()
    conn.ydoc.transact(() => t.replace(/\r/g, '').split('\n').filter((l, i, a) => l || i < a.length - 1).forEach((line, dr) =>
      line.split('\t').forEach((v, dc) => commit(ref(sel[0] + dc, sel[1] + dr), v.trim()))))
  })
  wrap.addEventListener('copy', e => {
    if (editing) return
    e.preventDefault()
    const b = box() || { c1: sel[0], r1: sel[1], c2: sel[0], r2: sel[1] }
    const rows = []
    for (let r = b.r1; r <= b.r2; r++) { const row = []; for (let c = b.c1; c <= b.c2; c++) row.push(cells.get(ref(c, r)) ?? ''); rows.push(row.join('\t')) }
    e.clipboardData.setData('text/plain', rows.join('\n'))
  })

  // ---------- Auswertungen (Diagramme, Pivots) ----------
  let form = null // { kind, id?, title, range, type, rows, columns, values, aggregate }
  const selRange = () => {
    const b = box()
    if (b && (b.c1 !== b.c2 || b.r1 !== b.r2)) return rangeText(b)
    const g = guessRange(cells.toJSON(), sel[0], sel[1])
    return g ? rangeText(g) : ''
  }
  const opt = (v, label, cur) => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}>${esc(label)}</option>`
  function preview (v, vals) {
    return v.kind === 'chart' ? `<div class="chart-box">${chartSvg(chartData(vals, v), v.type)}</div>` : `<div class="pivot-box">${pivotHtml(pivotTable(vals, v))}</div>`
  }
  function formHtml (vals) {
    const f = form
    const range = parseRange(f.range)
    const names = range ? fields(vals, range).map(x => x.name) : []
    if (f.kind === 'pivot') {
      if (!names.includes(f.rows)) f.rows = names[0] || ''
      if (f.columns && !names.includes(f.columns)) f.columns = ''
      if (f.values && !names.includes(f.values)) f.values = ''
    }
    const fieldSel = (name, label, cur, none) => `<label>${label}<select data-f="${name}">${none ? opt('', none, cur) : ''}${names.map(n => opt(n, n, cur)).join('')}</select></label>`
    return `<form class="view-card editing" id="viewform">
      <div class="view-head"><b>${f.id ? 'Bearbeiten' : f.kind === 'chart' ? 'Neues Diagramm' : 'Neue Pivot-Tabelle'}</b></div>
      <label>Titel<input data-f="title" value="${esc(f.title)}" placeholder="${f.kind === 'chart' ? 'z. B. Umsatz je Monat' : 'z. B. Kosten je Team'}"></label>
      <label>Bereich mit Kopfzeile<span class="row"><input data-f="range" value="${esc(f.range)}" placeholder="A1:C10" spellcheck="false" style="flex:1"><button type="button" class="btn small" id="userange" title="Markierten Bereich übernehmen">Auswahl</button></span></label>
      ${f.kind === 'chart'
        ? `<label>Art<select data-f="type">${Object.entries(CHART_TYPES).map(([k, l]) => opt(k, l, f.type)).join('')}</select></label>`
        : `${fieldSel('rows', 'Zeilen', f.rows)}${fieldSel('columns', 'Spalten (optional)', f.columns, '– keine –')}${fieldSel('values', 'Werte', f.values, '– nur zählen –')}
           <label>Berechnung<select data-f="aggregate"${f.values ? '' : ' disabled'}>${Object.entries(AGGREGATES).filter(([k]) => f.values || k === 'count').map(([k, l]) => opt(k, l, f.values ? f.aggregate : 'count')).join('')}</select></label>`}
      ${range ? preview({ ...f, aggregate: f.values ? f.aggregate : 'count' }, vals) : '<p class="muted small">Bereich wie A1:C10 eingeben oder in der Tabelle markieren (Shift+Klick oder ziehen).</p>'}
      <p class="error small" id="viewerr"></p>
      <div class="row"><button type="button" class="btn primary small" id="viewsave">Speichern</button><button type="button" class="btn ghost small" id="viewcancel">Abbrechen</button></div>
    </form>`
  }
  function renderViews () {
    const list = views.toArray()
    viewsEl.hidden = !list.length && !form
    if (viewsEl.hidden) return
    const vals = computeAll(cells.toJSON())
    const keepFocus = form && document.activeElement?.closest?.('#viewform') ? document.activeElement.dataset.f : null
    viewsEl.innerHTML = (form && !form.id ? formHtml(vals) : '') + list.map(v => form?.id === v.id ? formHtml(vals) : `<section class="view-card" data-id="${esc(v.id)}">
      <div class="view-head"><b>${esc(v.title || (v.kind === 'chart' ? CHART_TYPES[v.type] + 'diagramm' : 'Pivot ' + v.rows))}</b><span class="muted small">${esc(v.range)}</span><span class="spacer"></span>
      <button type="button" class="btn ghost small" data-act="edit" title="Bearbeiten">✎</button><button type="button" class="btn ghost small" data-act="del" title="Entfernen">✕</button></div>
      ${preview(v, vals)}</section>`).join('')
    if (keepFocus) { const el = viewsEl.querySelector(`[data-f="${keepFocus}"]`); if (el) { el.focus(); if (el.setSelectionRange && el.value) el.setSelectionRange(el.value.length, el.value.length) } }
  }
  function openForm (kind, v) {
    form = v ? { ...v } : { kind, title: '', range: selRange(), type: 'bar', rows: '', columns: '', values: '', aggregate: 'sum' }
    if (!v && kind === 'pivot') {
      const range = parseRange(form.range)
      if (range) { const vals = computeAll(cells.toJSON()); const fs = fields(vals, range); form.rows = fs[0]?.name || ''; const numeric = fs.find((f, i) => i > 0 && typeof vals[ref(f.column, range.r1 + 1)] === 'number'); form.values = numeric?.name || '' }
    }
    renderViews()
    viewsEl.querySelector('[data-f="title"]')?.focus()
  }
  ctx.tools.querySelector('#addchart').onclick = () => openForm('chart')
  ctx.tools.querySelector('#addpivot').onclick = () => openForm('pivot')
  viewsEl.addEventListener('input', e => {
    const f = e.target.dataset.f; if (!form || !f) return
    form[f] = e.target.value
    if (f !== 'title') renderViews()
  })
  viewsEl.addEventListener('submit', e => e.preventDefault())
  viewsEl.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); viewsEl.querySelector('#viewsave')?.click() } if (e.key === 'Escape' && form) { form = null; renderViews(); wrap.focus() } })
  viewsEl.addEventListener('click', e => {
    const btn = e.target.closest('button'); if (!btn) return
    if (btn.id === 'userange') { form.range = selRange(); renderViews(); return }
    if (btn.id === 'viewcancel') { form = null; renderViews(); wrap.focus(); return }
    if (btn.id === 'viewsave') {
      const list = views.toArray()
      if (!form.id && list.length >= MAX_VIEWS) { viewsEl.querySelector('#viewerr').textContent = `Höchstens ${MAX_VIEWS} Auswertungen je Tabelle.`; return }
      const r = cleanView({ ...form, id: form.id || Math.random().toString(16).slice(2, 10), aggregate: form.values ? form.aggregate : 'count' })
      if (r.error) { viewsEl.querySelector('#viewerr').textContent = r.error; return }
      const i = list.findIndex(v => v.id === r.view.id)
      form = null
      conn.ydoc.transact(() => { if (i >= 0) views.delete(i, 1); views.insert(i >= 0 ? i : views.length, [r.view]) })
      return
    }
    const card = btn.closest('.view-card[data-id]'); if (!card) return
    const i = views.toArray().findIndex(v => v.id === card.dataset.id); if (i < 0) return
    if (btn.dataset.act === 'del') views.delete(i, 1)
    if (btn.dataset.act === 'edit') openForm(null, views.get(i))
  })
  views.observe(renderViews)
  cells.observe(() => { if (views.length || form) renderViews() })

  cells.observe(render)
  conn.provider.on('sync', () => { render(); renderViews() })
  ctx.onPresence(ps => {
    const next = ps.filter(p => !p.self && p.focus?.cells?.length)
    if (JSON.stringify(next.map(p => [p.name, p.focus.cells])) !== JSON.stringify(others.map(p => [p.name, p.focus.cells]))) { others = next; if (!editing) render() }
  })
  ctx.reveal = q => { const r = parseRef(q); if (r) select(r[0], r[1]) }
  ctx.describe = data => { try { return Object.entries(JSON.parse(data)).map(([k, v]) => `${k}: ${v}`).join('\n') } catch { return data } }
  select(0, 0)
  wrap.focus()
}
