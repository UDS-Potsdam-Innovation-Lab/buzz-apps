// App (generisches Artefakt): HTML-Code in Y.Text 'md', läuft abgeschottet im iframe (sandbox ohne same-origin).
// Schnittstelle in der App: window.collabhub (siehe BRIDGE; window.werkzeuge bleibt als Alias für ältere Apps). Alles läuft über postMessage an diese Seite.
import { EditorView, basicSetup } from 'codemirror'
import { DEFAULT_POLICY, READ_TOOLS, toolBlocked } from '../../shared/policy.js'
import { html } from '@codemirror/lang-html'
import { EditorState } from '@codemirror/state'
import { yCollab } from 'y-codemirror.next'
import { editorTheme } from './text.js'
import { api, esc, store } from '../core.js'

export const VIEWS = [['code', 'Code'], ['split', 'Beides'], ['run', 'App']]
export const NARROW_VIEW = 'run'
const READ_ONLY = new Set(READ_TOOLS)

const CSP = "default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' https://cdn.jsdelivr.net https://unpkg.com https://cdnjs.cloudflare.com; " +
  "style-src 'unsafe-inline' https://cdn.jsdelivr.net https://unpkg.com https://cdnjs.cloudflare.com https://fonts.googleapis.com; " +
  "img-src data: blob: https:; font-src data: https:; media-src data: blob: https:; connect-src 'none'; frame-src 'none'; form-action 'none'"

// Wird vor den App-Code gesetzt
const BRIDGE = `<script>(()=>{let n=0;const w=new Map(),L=new Set();
const call=(op,args)=>new Promise((ok,no)=>{const id=++n;w.set(id,{ok,no});parent.postMessage({wk:1,id,op,args},'*')});
addEventListener('message',e=>{if(e.source!==parent)return;const d=e.data||{};if(d.wk!==1)return;
if(d.change){for(const f of L)try{f(d.change.key,d.change.value)}catch(x){console.error(x)}return}
const p=w.get(d.id);if(!p)return;w.delete(d.id);d.error?p.no(new Error(d.error)):p.ok(d.result)});
window.collabhub={get:k=>call('get',{k}),set:(k,v)=>call('set',{k,v}),delete:k=>call('del',{k}),keys:()=>call('keys',{}),
onChange:f=>{L.add(f);return()=>L.delete(f)},me:()=>call('me',{}),
mine:{get:k=>call('mine.get',{k}),set:(k,v)=>call('mine.set',{k,v})},
llm:{complete:o=>call('llm',typeof o==='string'?{prompt:o}:o)},
tools:{list:()=>call('tools.list',{}),call:(name,args)=>call('tools.call',{name,args:args||{}})}};
window.werkzeuge=window.collabhub;window.claude=window.claude||{complete:p=>window.collabhub.llm.complete(p)};
addEventListener('error',e=>parent.postMessage({wk:1,op:'log',args:{level:'error',msg:String(e.message)}},'*'));})()</script>`

export function wrapApp (code) {
  const head = `<meta http-equiv="Content-Security-Policy" content="${CSP}"><meta charset="utf-8">${BRIDGE}`
  const m = /^\s*<!doctype[^>]*>/i.exec(code)
  return m ? m[0] + head + code.slice(m[0].length) : head + code
}
export const declaredTools = code => {
  const m = /<meta\s+name=["'](?:collabhub|werkzeuge)-tools["']\s+content=["']([^"']*)["']/i.exec(code)
  return m ? m[1].split(/[\s,]+/).filter(Boolean) : []
}

export function mount (ctx) {
  const { conn, work, cfg } = ctx
  const policy = { ...DEFAULT_POLICY, ...(cfg.policy || {}) }
  const ytext = conn.ydoc.getText('md')
  const data = conn.ydoc.getMap('data')
  work.classList.add('split-work', 'app-work')
  work.innerHTML = `<div class="pane editor-pane"></div>
    <div class="pane run-pane"><div class="gate" id="gate" hidden></div><div class="applog small" id="applog" hidden></div><iframe id="frame" title="App" sandbox="allow-scripts allow-forms allow-modals allow-downloads"></iframe></div>`
  const [edEl, runEl] = work.children
  const frame = runEl.querySelector('#frame')
  const gate = runEl.querySelector('#gate')
  const log = runEl.querySelector('#applog')
  ctx.tools.innerHTML = '<button class="btn small" id="reload" title="App neu starten">↻</button>'
  const view = new EditorView({
    parent: edEl,
    state: EditorState.create({ doc: ytext.toString(), extensions: [basicSetup, html(), EditorView.lineWrapping, editorTheme, yCollab(ytext, conn.awareness)] })
  })

  let last = null
  let timer = 0
  const run = (force) => {
    const code = ytext.toString()
    if (!force && code === last) return
    last = code
    log.hidden = true; log.textContent = ''
    frame.srcdoc = wrapApp(code)
  }
  ytext.observe(() => { clearTimeout(timer); timer = setTimeout(() => { if (work.dataset.view !== 'code') run() }, 700) })
  ctx.onView = v => { if (v !== 'code') run() }
  ctx.tools.querySelector('#reload').onclick = () => run(true)
  data.observe(ev => { for (const key of ev.keysChanged) frame.contentWindow?.postMessage({ wk: 1, change: { key, value: data.get(key) ?? null } }, '*') })

  // Zustimmung und Bestätigung in der Oberfläche des Hosts (nicht in der App)
  const ask = (html) => new Promise(resolve => {
    gate.innerHTML = html + '<div class="row"><button class="btn primary small" data-a="1">Erlauben</button><button class="btn ghost small" data-a="0">Ablehnen</button></div>'
    gate.hidden = false
    gate.onclick = e => { const b = e.target.closest('[data-a]'); if (!b) return; gate.hidden = true; resolve(b.dataset.a === '1') }
  })
  // Zustimmung der Person, die die App benutzt: pro Werkzeug abwählbar, gespeichert pro Dokument und Werkzeugliste
  const consentKey = () => `wk.consent2.${cfg.docId}`
  const usable = () => declaredTools(ytext.toString()).filter(t => !toolBlocked(policy, t))
  function consented (tools) {
    try { const c = JSON.parse(store.get(consentKey()) || 'null'); if (c && c.want === [...tools].sort().join(',')) return c.allowed } catch {}
    return null
  }
  async function consent (tools) {
    const have = consented(tools)
    if (have) return have
    const allowed = await new Promise(resolve => {
      gate.innerHTML = `<b>Diese App möchte Werkzeuge in deinem Namen nutzen.</b> Wähle ab, was sie nicht darf:
        <div class="tool-checks">${tools.map(t => `<label class="check"><input type="checkbox" value="${esc(t)}" checked> <code>${esc(t)}</code> <span class="badge">${READ_TOOLS.includes(t) ? 'liest' : 'ändert'}</span></label>`).join('')}</div>
        <span class="muted small">Lesen geht danach ohne Rückfrage, jede Änderung bestätigst du einzeln. Zurücksetzen unter „Teilen“.</span>
        <div class="row"><button class="btn primary small" data-a="1">Auswahl erlauben</button><button class="btn ghost small" data-a="0">Nichts erlauben</button></div>`
      gate.hidden = false
      gate.onclick = e => {
        const b = e.target.closest('[data-a]'); if (!b) return
        gate.hidden = true
        resolve(b.dataset.a === '1' ? [...gate.querySelectorAll('input:checked')].map(i => i.value) : [])
      }
    })
    store.set(consentKey(), JSON.stringify({ want: [...tools].sort().join(','), allowed }))
    return allowed
  }
  ctx.resetConsent = () => store.set(consentKey(), '')

  const handlers = {
    get: ({ k }) => data.get(String(k)) ?? null,
    set: ({ k, v }) => { if (policy.shared === 'ro') throw new Error('Gemeinsamer Speicher ist für diese App nur lesbar.'); const s = JSON.stringify(v ?? null); if (s.length > 256 * 1024) throw new Error('Wert zu groß (max. 256 KB)'); data.set(String(k), JSON.parse(s)); return true },
    del: ({ k }) => { if (policy.shared === 'ro') throw new Error('Gemeinsamer Speicher ist für diese App nur lesbar.'); data.delete(String(k)); return true },
    keys: () => [...data.keys()],
    me: () => ({ name: cfg.me.name, id: cfg.me.id }),
    'mine.get': async ({ k }) => (await (await api(cfg, `/api/kv/${cfg.docId}?k=${encodeURIComponent(k)}`)).json()).value ?? null,
    'mine.set': async ({ k, v }) => { const r = await api(cfg, `/api/kv/${cfg.docId}`, { method: 'POST', headers: { 'content-type': 'text/plain' }, body: JSON.stringify({ k, v }) }); if (!r.ok) throw new Error((await r.json()).error); return true },
    llm: async (args) => { const r = await api(cfg, '/api/llm', { method: 'POST', headers: { 'content-type': 'text/plain' }, body: JSON.stringify({ ...args, doc: cfg.docId }) }); const j = await r.json(); if (!r.ok) throw new Error(j.error); return j.text },
    'tools.list': () => { const u = usable(); const c = consented(u); return c ? u.filter(t => c.includes(t)) : u },
    'tools.call': async ({ name, args }) => {
      const declared = declaredTools(ytext.toString())
      if (!declared.includes(name)) throw new Error(`Tool ${name} ist nicht in <meta name="collabhub-tools"> erklärt`)
      const blocked = toolBlocked(policy, name, args)
      if (blocked) throw new Error(blocked)
      if (!(await consent(usable())).includes(name)) throw new Error(`Du hast ${name} für diese App nicht erlaubt.`)
      if (!READ_ONLY.has(name) && !(await ask(`<b>Die App möchte ändern:</b> <code>${esc(name)}</code><pre>${esc(JSON.stringify(args, null, 1).slice(0, 600))}</pre>`))) throw new Error('Abgelehnt')
      const r = await api(cfg, '/api/tool', { method: 'POST', headers: { 'content-type': 'text/plain' }, body: JSON.stringify({ name, args, doc: cfg.docId }) })
      const j = await r.json()
      if (!r.ok || j.isError) throw new Error(j.error || j.text)
      try { return JSON.parse(j.text) } catch { return j.text }
    }
  }
  addEventListener('message', async e => {
    if (e.source !== frame.contentWindow) return
    const d = e.data || {}
    if (d.wk !== 1) return
    if (d.op === 'log') { log.hidden = false; log.textContent = `Fehler in der App: ${d.args.msg}`; return }
    const fn = handlers[d.op]
    try {
      if (!fn) throw new Error(`Unbekannt: ${d.op}`)
      frame.contentWindow.postMessage({ wk: 1, id: d.id, result: await fn(d.args || {}) }, '*')
    } catch (err) {
      frame.contentWindow?.postMessage({ wk: 1, id: d.id, error: err.message }, '*')
    }
  })
  conn.provider.on('sync', () => { if (work.dataset.view !== 'code') run() })
  ctx.reveal = q => { const i = ytext.toString().indexOf(q); if (i >= 0) { view.dispatch({ selection: { anchor: i, head: i + q.length }, scrollIntoView: true }); view.focus() } }
  ctx.initView()
}
