// Tabelle: Raster mit Formeln, live geteilt. Zellen liegen in Y.Map 'cells' ("A1" -> Rohwert).
import { computeAll, display, isErr, colName, parseRef, ref } from '../../shared/formula.js'
import { esc } from '../core.js'

export function mount (ctx) {
  const { conn, work } = ctx
  const cells = conn.ydoc.getMap('cells')
  work.classList.add('sheet-work')
  work.innerHTML = `<div class="formula-bar"><span class="cell-name" id="cellname">A1</span><input id="fx" placeholder="Wert oder =Formel, z. B. =SUMME(B2:B5) oder =SVERWEIS(…)" aria-label="Zellinhalt" spellcheck="false"></div>
    <div class="grid-wrap" id="gridwrap" tabindex="0"><table class="grid" id="grid"></table></div>`
  const grid = work.querySelector('#grid')
  const wrap = work.querySelector('#gridwrap')
  const fx = work.querySelector('#fx')
  const nameEl = work.querySelector('#cellname')
  {
    const cfg = ctx.cfg || {}
    const base = cfg.embed ? (cfg.base || '') : ''
    const id = encodeURIComponent(cfg.docId || '')
    ctx.tools.innerHTML = `<a class="btn small" href="${base}/d/${id}/export.xlsx" target="_blank" rel="noopener" title="Als Excel-Datei herunterladen (mit Formeln)">↓ xlsx</a><a class="btn small" href="${base}/d/${id}/export.csv" target="_blank" rel="noopener" title="Berechnete Werte als CSV herunterladen">↓ csv</a>`
  }
  let sel = [0, 0]
  let editing = null // {input, key}
  let others = []

  const size = () => {
    let mc = 7; let mr = 30
    for (const k of cells.keys()) { const r = parseRef(k); if (r) { mc = Math.max(mc, r[0] + 3); mr = Math.max(mr, r[1] + 10) } }
    return [Math.min(mc, 52), Math.min(mr, 2000)]
  }

  function render () {
    const raw = cells.toJSON()
    const vals = computeAll(raw)
    const [nc, nr] = size()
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
        const cls = [typeof v === 'number' ? 'num' : '', isErr(v) ? 'err' : '', sel[0] === c && sel[1] === r ? 'sel' : '', p ? 'peer' : '', String(raw[k] ?? '').startsWith('=') ? 'fx' : ''].filter(Boolean).join(' ')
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
    nameEl.textContent = k
    if (document.activeElement !== fx) fx.value = cells.get(k) ?? ''
  }
  function select (c, r, scroll = true) {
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
    select(c, r, false)
    wrap.focus()
  })
  grid.addEventListener('dblclick', e => { if (e.target.closest('td[data-k]')) startEdit() })
  wrap.addEventListener('keydown', e => {
    if (editing) return
    const mv = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], Tab: [e.shiftKey ? -1 : 1, 0], Enter: [0, 1] }[e.key]
    if (e.key === 'F2') { e.preventDefault(); startEdit(); return }
    if (mv) { e.preventDefault(); select(sel[0] + mv[0], sel[1] + mv[1]); return }
    if (e.key === 'Backspace' || e.key === 'Delete') { e.preventDefault(); commit(ref(sel[0], sel[1]), ''); return }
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
    e.clipboardData.setData('text/plain', cells.get(ref(sel[0], sel[1])) ?? '')
  })

  cells.observe(render)
  conn.provider.on('sync', render)
  ctx.onPresence(ps => {
    const next = ps.filter(p => !p.self && p.focus?.cells?.length)
    if (JSON.stringify(next.map(p => [p.name, p.focus.cells])) !== JSON.stringify(others.map(p => [p.name, p.focus.cells]))) { others = next; if (!editing) render() }
  })
  ctx.reveal = q => { const r = parseRef(q); if (r) select(r[0], r[1]) }
  ctx.describe = data => { try { return Object.entries(JSON.parse(data)).map(([k, v]) => `${k}: ${v}`).join('\n') } catch { return data } }
  select(0, 0)
  wrap.focus()
}
