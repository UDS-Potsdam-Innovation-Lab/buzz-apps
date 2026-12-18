import { build } from 'esbuild'
import fs from 'node:fs'
fs.mkdirSync('dist', { recursive: true })
await build({ entryPoints: { editor: 'web/editor.js', view: 'web/view.js' }, bundle: true, minify: true, format: 'esm', outdir: 'dist', target: 'es2020', logLevel: 'warning' })
fs.copyFileSync('web/app.css', 'dist/app.css')
fs.cpSync('web/fonts', 'dist/fonts', { recursive: true })
fs.copyFileSync('web/cli.mjs', 'dist/cli.mjs')
fs.cpSync('web/neu', 'dist/neu', { recursive: true })
console.log('gebaut: dist/editor.js, dist/view.js, dist/app.css')
