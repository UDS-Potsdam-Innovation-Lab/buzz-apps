// App-Rechte: was eine App darf. Die Besitzer:in legt sie fest, der Server erzwingt sie.
// tools: none (keine Werkzeuge) | read (nur lesende) | write (auch ändernde, jede Änderung bestätigt die Person)
export const READ_TOOLS = ['whoami', 'list', 'read', 'open', 'history', 'search', 'activity', 'export_table', 'export_slides', 'app_guide']
export const WRITE_TOOLS = ['create', 'copy', 'write', 'edit', 'replace_section', 'insert', 'sheet_set', 'sheet_view', 'slides_edit', 'slides_theme', 'app_data', 'comment', 'restore', 'rename', 'import_table', 'import_slides']
export const DEFAULT_POLICY = { tools: 'write', deny: [], llm: true, mine: true, shared: 'rw' }
export const policyOf = meta => ({ ...DEFAULT_POLICY, ...(meta?.policy || {}) })
// null = erlaubt, sonst Grund
export function toolBlocked (policy, name, args) {
  const reads = READ_TOOLS.includes(name) || (name === 'app_data' && !args?.set)
  if (policy.tools === 'none') return 'Diese App darf keine Werkzeuge nutzen.'
  if (policy.tools === 'read' && !reads) return `Diese App darf nur lesen (${name} ändert).`
  if ((policy.deny || []).includes(name)) return `Werkzeug ${name} ist für diese App gesperrt.`
  return null
}
