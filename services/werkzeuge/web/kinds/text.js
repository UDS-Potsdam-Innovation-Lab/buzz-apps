import { EditorView, basicSetup } from 'codemirror'
import { markdown } from '@codemirror/lang-markdown'
import { EditorState } from '@codemirror/state'
import { yCollab } from 'y-codemirror.next'
import { marked } from 'marked'
import DOMPurify from 'dompurify'

export const editorTheme = EditorView.theme({
  '&': { height: '100%', fontSize: '15px', backgroundColor: 'transparent', color: 'var(--text)' },
  '.cm-scroller': { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', lineHeight: '1.6' },
  '.cm-content': { padding: '24px 0', caretColor: 'var(--text)', maxWidth: '820px', margin: '0 auto' },
  '.cm-gutters': { display: 'none' },
  '.cm-activeLine': { backgroundColor: 'transparent' },
  '&.cm-focused': { outline: 'none' },
  '.cm-ySelectionInfo': { fontFamily: 'system-ui, sans-serif', fontSize: '11px', opacity: '1', padding: '1px 4px', borderRadius: '4px', top: '-1.3em' }
})

export const VIEWS = [['edit', 'Schreiben'], ['split', 'Beides'], ['preview', 'Vorschau']]

export function mount (ctx) {
  const { conn, work } = ctx
  const ytext = conn.ydoc.getText('md')
  work.classList.add('split-work')
  work.innerHTML = '<div class="pane editor-pane"></div><div class="pane preview-pane md"></div>'
  const [edEl, preview] = work.children
  const view = new EditorView({
    parent: edEl,
    state: EditorState.create({ doc: ytext.toString(), extensions: [basicSetup, markdown(), EditorView.lineWrapping, editorTheme, yCollab(ytext, conn.awareness)] })
  })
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
