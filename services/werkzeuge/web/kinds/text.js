import { EditorView, basicSetup } from 'codemirror'
import { markdown } from '@codemirror/lang-markdown'
import { EditorState, Prec } from '@codemirror/state'
import { keymap } from '@codemirror/view'
import * as Y from 'yjs'
import { yCollab, yUndoManagerKeymap } from 'y-codemirror.next'
import { toggleInline, toggleLines, toggleCode, setHeading, insertLink, insertBlock, headingAt } from './mdformat.js'
import { marked } from 'marked'
import DOMPurify from 'dompurify'

export const editorTheme = EditorView.theme({
  '&': { height: '100%', fontSize: '15px', backgroundColor: 'transparent', color: 'var(--text)' },
  '.cm-scroller': { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', lineHeight: '1.6' },
  '.cm-content': { padding: '24px 0', caretColor: 'var(--text)', maxWidth: '820px', margin: '0 auto' },
  '.cm-gutters': { display: 'none' },
  '.cm-activeLine': { backgroundColor: 'transparent' },
  '&.cm-focused': { outline: 'none' },
  // Auswahl in hell und dunkel lesbar (Standard von CodeMirror ist hellblau, im Dunkeln weiß auf hell)
  '.cm-selectionBackground, &.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground': { backgroundColor: 'color-mix(in srgb, var(--main) 38%, transparent)' },
  '.cm-ySelectionInfo': { fontFamily: 'system-ui, sans-serif', fontSize: '11px', opacity: '1', padding: '1px 4px', borderRadius: '4px', top: '-1.3em' }
})

const mac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || '')
const K = mac ? '⌘' : 'Strg+'
const SH = mac ? '⇧' : 'Umschalt+'
const ALT = mac ? '⌥' : 'Alt+'
const fb = (f, label, icon, key, cls = '') => `<button type="button" class="fmt${cls}" data-fmt="${f}" title="${label}${key ? ` (${key})` : ''}" aria-label="${label}">${icon}</button>`
const FMTBAR = `<div class="fmtbar" role="toolbar" aria-label="Formatieren">
  <select class="fmt-h" aria-label="Absatzformat" title="Absatzformat (${K}${ALT}0–3)"><option value="0">Text</option><option value="1">Überschrift 1</option><option value="2">Überschrift 2</option><option value="3">Überschrift 3</option></select>
  <span class="fmt-sep"></span>
  ${fb('bold', 'Fett', '<b>B</b>', `${K}B`)}${fb('italic', 'Kursiv', '<i>I</i>', `${K}I`)}${fb('strike', 'Durchgestrichen', '<s>S</s>', `${K}${SH}X`)}${fb('code', 'Code', '&lt;/&gt;', `${K}E`, ' mono')}${fb('link', 'Link', '🔗', `${K}K`)}
  <span class="fmt-sep"></span>
  ${fb('bullet', 'Aufzählung', '•≡', `${K}${SH}8`)}${fb('number', 'Nummerierte Liste', '1.', `${K}${SH}7`)}${fb('task', 'Checkliste', '☑', `${K}${SH}9`)}${fb('quote', 'Zitat', '❝', '')}
  <span class="fmt-sep"></span>
  ${fb('table', 'Tabelle einfügen', '▦', '')}${fb('hr', 'Trennlinie', '―', '')}
  <span class="fmt-sep"></span>
  ${fb('undo', 'Rückgängig', '↶', `${K}Z`)}${fb('redo', 'Wiederholen', '↷', mac ? '⌘⇧Z' : 'Strg+Y')}
</div>`

export const VIEWS = [['edit', 'Schreiben'], ['split', 'Beides'], ['preview', 'Vorschau']]

export function mount (ctx) {
  const { conn, work } = ctx
  const ytext = conn.ydoc.getText('md')
  work.classList.add('split-work')
  work.innerHTML = `<div class="pane editor-pane">${FMTBAR}</div><div class="pane preview-pane md"></div>`
  const [edEl, preview] = work.children
  const bar = edEl.querySelector('.fmtbar')
  // Rückgängig über Yjs: nur eigene Änderungen, nicht die anderer Personen oder Agenten
  const undoManager = new Y.UndoManager(ytext)
  const run = fn => v => { const s = v.state.selection.main; const r = fn(v.state.doc.toString(), s.from, s.to); if (!r) return false; v.dispatch({ changes: { from: r.from, to: r.to, insert: r.insert }, selection: { anchor: r.anchor, head: r.head }, scrollIntoView: true, userEvent: 'input.format' }); return true }
  const ACTIONS = {
    bold: run((t, a, b) => toggleInline(t, a, b, 'bold')),
    italic: run((t, a, b) => toggleInline(t, a, b, 'italic')),
    strike: run((t, a, b) => toggleInline(t, a, b, 'strike')),
    code: run(toggleCode),
    link: run(insertLink),
    bullet: run((t, a, b) => toggleLines(t, a, b, 'bullet')),
    number: run((t, a, b) => toggleLines(t, a, b, 'number')),
    task: run((t, a, b) => toggleLines(t, a, b, 'task')),
    quote: run((t, a, b) => toggleLines(t, a, b, 'quote')),
    table: run((t, a, b) => insertBlock(t, a, b, 'table')),
    hr: run((t, a, b) => insertBlock(t, a, b, 'hr')),
    undo: () => { undoManager.undo(); return true },
    redo: () => { undoManager.redo(); return true }
  }
  const heading = level => run((t, a, b) => setHeading(t, a, b, level))
  const fmtKeys = Prec.high(keymap.of([
    ...yUndoManagerKeymap,
    { key: 'Mod-b', run: ACTIONS.bold }, { key: 'Mod-i', run: ACTIONS.italic }, { key: 'Mod-k', run: ACTIONS.link },
    { key: 'Mod-Shift-x', run: ACTIONS.strike }, { key: 'Mod-e', run: ACTIONS.code },
    { key: 'Mod-Shift-8', run: ACTIONS.bullet }, { key: 'Mod-Shift-7', run: ACTIONS.number }, { key: 'Mod-Shift-9', run: ACTIONS.task },
    { key: 'Mod-Alt-0', run: heading(0) }, { key: 'Mod-Alt-1', run: heading(1) }, { key: 'Mod-Alt-2', run: heading(2) }, { key: 'Mod-Alt-3', run: heading(3) }
  ]))
  const hsel = bar.querySelector('select')
  const syncBar = EditorView.updateListener.of(u => {
    if (!u.selectionSet && !u.docChanged) return
    const lvl = String(headingAt(u.state.doc.toString(), u.state.selection.main.head))
    if (hsel.value !== lvl) hsel.value = lvl
  })
  const view = new EditorView({
    parent: edEl,
    state: EditorState.create({ doc: ytext.toString(), extensions: [fmtKeys, basicSetup, markdown(), EditorView.lineWrapping, editorTheme, yCollab(ytext, conn.awareness, { undoManager }), syncBar] })
  })
  // Klick auf die Leiste nimmt dem Editor nicht den Fokus (Auswahl bleibt erhalten)
  bar.addEventListener('mousedown', e => { if (e.target.closest('button')) e.preventDefault() })
  bar.addEventListener('click', e => {
    const b = e.target.closest('button[data-fmt]')
    if (!b) return
    ACTIONS[b.dataset.fmt]?.(view)
    view.focus()
  })
  hsel.addEventListener('change', () => { heading(Number(hsel.value))(view); view.focus() })
  let raf = 0
  const render = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { if (work.dataset.view !== 'edit') preview.innerHTML = DOMPurify.sanitize(marked.parse(ytext.toString())) }) }
  ytext.observe(render)
  ctx.onView = render

  const pickQuote = () => { const s = view.state.selection.main; ctx.setQuote(s.empty ? '' : view.state.sliceDoc(s.from, s.to).slice(0, 500)) }
  view.dom.addEventListener('mouseup', pickQuote)
  view.dom.addEventListener('keyup', pickQuote)
  ctx.reveal = q => {
    const i = ytext.toString().indexOf(q)
    if (i >= 0) { view.dispatch({ selection: { anchor: i, head: i + q.length }, scrollIntoView: true }); view.focus() }
  }
  ctx.initView()
}
