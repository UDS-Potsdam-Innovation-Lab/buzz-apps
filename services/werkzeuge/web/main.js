import { connect, shell } from './core.js'
import * as text from './kinds/text.js'
import * as sheet from './kinds/sheet.js'
import * as slides from './kinds/slides.js'
import * as app from './kinds/app.js'

const KINDS = { text, sheet, slides, app }

export function start (root, cfg) {
  const mod = KINDS[cfg.kind] || text
  const conn = connect(cfg)
  const ctx = shell(root, cfg, conn, { views: mod.VIEWS, narrowView: mod.NARROW_VIEW })
  mod.mount(ctx)
  return ctx
}
