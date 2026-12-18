import { build } from 'esbuild'
import fs from 'node:fs'
fs.mkdirSync('dist', { recursive: true })
await build({ entryPoints: ['web/editor.js'], bundle: true, minify: true, format: 'esm', outfile: 'dist/editor.js', target: 'es2020', logLevel: 'warning' })
fs.copyFileSync('web/app.css', 'dist/app.css')
console.log('gebaut: dist/editor.js, dist/app.css')
