// MCP-Werkzeuge. Jeder Aufruf läuft als Agent im Auftrag einer Person und hat höchstens deren Rechte.
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import { person, principalOf, personByEmail, humans, save } from './store.js'
import { PUBLIC_URL } from './auth.js'
import * as docs from './docs.js'

const ok = (data) => ({ content: [{ type: 'text', text: typeof data === 'string' ? data : JSON.stringify(data, null, 2) }] })
const fail = (msg) => ({ content: [{ type: 'text', text: msg }], isError: true })
const link = id => `${PUBLIC_URL}/d/${id}`

function headings (md) {
  const out = []
  let pos = 0
  let fence = false
  for (const line of md.split('\n')) {
    if (/^\s*(```|~~~)/.test(line)) fence = !fence
    const m = !fence && /^(#{1,6})\s+(.*)$/.exec(line)
    if (m) out.push({ level: m[1].length, text: m[2].trim(), start: pos, end: pos + line.length })
    pos += line.length + 1
  }
  return out
}
function findSection (md, heading) {
  const hs = headings(md)
  const want = heading.replace(/^#+\s*/, '').trim().toLowerCase()
  const i = hs.findIndex(h => h.text.toLowerCase() === want)
  if (i < 0) return null
  const h = hs[i]
  const next = hs.slice(i + 1).find(n => n.level <= h.level)
  return { heading: h, bodyStart: Math.min(h.end + 1, md.length), end: next ? next.start : md.length }
}

export function buildServer (actor) {
  const server = new McpServer({ name: 'uds-werkzeuge', version: '0.1.0' }, {
    instructions: 'Gemeinsame Werkzeuge der UDS für Menschen und Agenten. Dokumente sind Markdown und werden live mit Menschen im Browser geteilt: ' +
      'Menschen sehen deinen Cursor und deinen Namen, während du schreibst. Lies ein Dokument vor dem Ändern (doc_read), ändere gezielt ' +
      '(doc_replace_section, doc_edit, doc_insert) statt alles zu ersetzen, und nutze doc_comment für Rückfragen und Vorschläge. ' +
      'Nenne Menschen den Link aus doc_read, damit sie mitlesen können.'
  })
  const principal = principalOf(actor)
  const need = (id) => {
    const meta = docs.getMeta(id)
    if (!meta || !docs.canAccess(actor, meta)) throw new Error(`Dokument ${id} nicht gefunden oder kein Zugriff`)
    return meta
  }
  const tool = (name, description, schema, fn) => server.registerTool(name, { description, inputSchema: schema }, async (args) => {
    try { return await fn(args) } catch (e) { return fail(e.message) }
  })

  tool('whoami', 'Zeigt, als wer du hier arbeitest und für wen.', {}, async () =>
    ok({ du: actor.name, art: actor.kind, im_auftrag_von: principal?.name, oberflaeche: PUBLIC_URL }))

  tool('docs_list', 'Listet die Dokumente, auf die du Zugriff hast.', {}, async () =>
    ok(docs.listDocs(actor).map(m => ({
      id: m.id, titel: m.title, besitzer: person(m.owner)?.name, fuer_alle: m.team,
      geaendert: new Date(m.updated).toISOString(), gerade_da: docs.presence(m.id).map(u => u.name), link: link(m.id)
    }))))

  tool('doc_create', 'Legt ein neues Markdown-Dokument an. Besitzer ist die Person, für die du arbeitest.', {
    title: z.string().describe('Titel'),
    markdown: z.string().optional().describe('Anfangsinhalt in Markdown'),
    fuer_alle: z.boolean().optional().describe('Für alle im Team sichtbar (Standard: nein)')
  }, async ({ title, markdown, fuer_alle }) => {
    const meta = docs.createDoc(actor, title, markdown || `# ${title}\n\n`)
    if (fuer_alle) { meta.team = true; save() }
    return ok({ id: meta.id, link: link(meta.id) })
  })

  tool('doc_read', 'Liest ein Dokument: Markdown, Gliederung, offene Kommentare und wer gerade darin ist.', {
    id: z.string()
  }, async ({ id }) => {
    const meta = need(id)
    const md = docs.getRoom(id).text.toString()
    return ok({
      id, titel: meta.title, link: link(id), gerade_da: docs.presence(id),
      gliederung: headings(md).map(h => `${'#'.repeat(h.level)} ${h.text}`),
      offene_kommentare: docs.comments(id).filter(c => !c.resolved),
      markdown: md
    })
  })

  tool('doc_replace_section', 'Ersetzt den Inhalt unter einer Überschrift (bis zur nächsten Überschrift gleicher oder höherer Ebene). Die Überschrift selbst bleibt.', {
    id: z.string(), heading: z.string().describe('Text der Überschrift, ohne #'), markdown: z.string().describe('Neuer Inhalt unter der Überschrift')
  }, async ({ id, heading, markdown }) => {
    need(id)
    const md = docs.getRoom(id).text.toString()
    const s = findSection(md, heading)
    if (!s) return fail(`Überschrift „${heading}“ nicht gefunden. Vorhanden: ${headings(md).map(h => h.text).join(' | ')}`)
    const body = '\n' + markdown.trim() + '\n' + (s.end < md.length ? '\n' : '')
    await docs.agentWrite(id, actor, s.bodyStart, s.end, body)
    return ok(`Abschnitt „${s.heading.text}“ ersetzt.`)
  })

  tool('doc_edit', 'Ersetzt eine Textstelle, die genau einmal vorkommt, durch neuen Text.', {
    id: z.string(), find: z.string().min(1), replace: z.string()
  }, async ({ id, find, replace }) => {
    need(id)
    const md = docs.getRoom(id).text.toString()
    const i = md.indexOf(find)
    if (i < 0) return fail('Textstelle nicht gefunden. Erst doc_read aufrufen.')
    if (md.indexOf(find, i + 1) >= 0) return fail('Textstelle kommt mehrfach vor. Mehr Kontext angeben.')
    await docs.agentWrite(id, actor, i, i + find.length, replace)
    return ok('Geändert.')
  })

  tool('doc_insert', 'Fügt Markdown ein: am Ende, am Anfang oder am Ende eines Abschnitts.', {
    id: z.string(), markdown: z.string(),
    where: z.enum(['end', 'start', 'section_end']).optional().describe('Standard: end'),
    heading: z.string().optional().describe('Bei section_end: Überschrift des Abschnitts')
  }, async ({ id, markdown, where = 'end', heading }) => {
    need(id)
    const md = docs.getRoom(id).text.toString()
    let at = md.length
    if (where === 'start') at = 0
    if (where === 'section_end') {
      const s = heading && findSection(md, heading)
      if (!s) return fail('Abschnitt nicht gefunden.')
      at = s.end
    }
    let text = markdown
    if (at > 0 && md[at - 1] !== '\n') text = '\n' + text
    if (!text.endsWith('\n')) text += '\n'
    if (at < md.length) text += '\n'
    await docs.agentWrite(id, actor, at, at, text)
    return ok('Eingefügt.')
  })

  tool('doc_comment', 'Schreibt einen Kommentar, optional zu einer Textstelle (quote). Gut für Fragen und Vorschläge an Menschen.', {
    id: z.string(), text: z.string(), quote: z.string().optional().describe('Zitierte Textstelle aus dem Dokument')
  }, async ({ id, text, quote }) => {
    need(id)
    const c = docs.addComment(id, actor, quote, text)
    return ok({ kommentar: c.id })
  })

  tool('doc_history', 'Listet die Versionen eines Dokuments (wer, wann).', { id: z.string() }, async ({ id }) => {
    need(id)
    return ok(docs.versions(id).map(v => ({ v: v.v, wann: new Date(v.at).toISOString(), wer: v.by.map(b => b.name), notiz: v.note, zeichen: v.text.length })))
  })

  tool('doc_restore', 'Stellt eine frühere Version wieder her (als neue Änderung, nichts geht verloren).', {
    id: z.string(), v: z.number().int()
  }, async ({ id, v }) => {
    need(id)
    const ver = docs.versions(id).find(x => x.v === v)
    if (!ver) return fail('Version nicht gefunden.')
    const room = docs.getRoom(id)
    await docs.agentWrite(id, actor, 0, room.text.length, ver.text)
    return ok(`Version ${v} wiederhergestellt.`)
  })

  tool('doc_share', 'Teilt ein Dokument (nur wenn die Person, für die du arbeitest, es besitzt): für alle im Team oder mit einer Person per E-Mail.', {
    id: z.string(), fuer_alle: z.boolean().optional(), email: z.string().optional()
  }, async ({ id, fuer_alle, email }) => {
    const meta = need(id)
    if (!docs.isOwner(actor, meta)) return fail('Nur die besitzende Person kann teilen.')
    if (typeof fuer_alle === 'boolean') meta.team = fuer_alle
    if (email) {
      const p = personByEmail(email)
      if (!p) return fail(`Keine Person mit ${email}. Bekannt: ${humans().map(h => h.name).join(', ')}`)
      meta.editors = [...new Set([...(meta.editors || []), p.id])]
    }
    save()
    return ok({ fuer_alle: meta.team, personen: (meta.editors || []).map(e => person(e)?.name) })
  })

  return server
}
