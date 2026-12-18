// Kleine Formel-Engine für Tabellen (Server und Browser).
// Zellen: "A1" -> Rohwert ("12", "Text", "=SUM(A1:A3)*2").
// Unterstützt: + - * / ^ &, Vergleiche, Bezüge, Bereiche, Prozent, Funktionen unten.

export function colName (c) {
  let s = ''
  for (c += 1; c > 0; c = Math.floor((c - 1) / 26)) s = String.fromCharCode(65 + ((c - 1) % 26)) + s
  return s
}
export function parseRef (ref) {
  const m = /^\$?([A-Z]+)\$?(\d+)$/.exec(String(ref).toUpperCase().trim())
  if (!m) return null
  let c = 0
  for (const ch of m[1]) c = c * 26 + (ch.charCodeAt(0) - 64)
  return [c - 1, Number(m[2]) - 1]
}
export const ref = (c, r) => colName(c) + (r + 1)

class FErr { constructor (code) { this.code = code } toString () { return this.code } }
export const isErr = v => v instanceof FErr
const ERR = { div0: new FErr('#DIV/0!'), value: new FErr('#WERT!'), ref: new FErr('#BEZUG!'), name: new FErr('#NAME?'), cycle: new FErr('#ZIRKEL!'), na: new FErr('#NV') }

// ---------- Tokenizer ----------
function tokenize (s) {
  const t = []
  let i = 0
  while (i < s.length) {
    const ch = s[i]
    if (/\s/.test(ch)) { i++; continue }
    if (ch === '"') {
      let j = i + 1; let v = ''
      while (j < s.length) { if (s[j] === '"') { if (s[j + 1] === '"') { v += '"'; j += 2; continue } break } v += s[j++] }
      t.push({ k: 'str', v }); i = j + 1; continue
    }
    const num = /^(\d+(\.\d+)?|\.\d+)([eE][+-]?\d+)?/.exec(s.slice(i))
    if (num && !/[A-Za-z]/.test(s[i])) { t.push({ k: 'num', v: Number(num[0]) }); i += num[0].length; continue }
    const id = /^\$?[A-Za-z_][A-Za-z0-9_.]*\$?\d*(:\$?[A-Za-z]+\$?\d+)?/.exec(s.slice(i))
    if (id) { t.push({ k: 'id', v: id[0].toUpperCase() }); i += id[0].length; continue }
    const op = /^(<=|>=|<>|[-+*/^&=<>(),;:%])/.exec(s.slice(i))
    if (op) { t.push({ k: 'op', v: op[0] === ';' ? ',' : op[0] }); i += op[0].length; continue }
    throw ERR.name
  }
  return t
}

// ---------- Parser (Pratt) ----------
function parse (src) {
  const toks = tokenize(src)
  let p = 0
  const peek = () => toks[p]
  const next = () => toks[p++]
  const expect = v => { const t = next(); if (!t || t.v !== v) throw ERR.value }
  const PREC = { '=': 1, '<>': 1, '<': 1, '>': 1, '<=': 1, '>=': 1, '&': 2, '+': 3, '-': 3, '*': 4, '/': 4, '^': 5 }
  function primary () {
    const t = next()
    if (!t) throw ERR.value
    if (t.k === 'num') return { n: 'num', v: t.v }
    if (t.k === 'str') return { n: 'str', v: t.v }
    if (t.k === 'op' && t.v === '(') { const e = expr(0); expect(')'); return e }
    if (t.k === 'op' && t.v === '-') return { n: 'neg', a: expr(5) }
    if (t.k === 'op' && t.v === '+') return expr(5)
    if (t.k === 'id') {
      if (peek()?.v === '(') {
        next(); const args = []
        if (peek()?.v !== ')') { do { args.push(expr(0)) } while (peek()?.v === ',' && next()) }
        expect(')')
        return { n: 'fn', name: t.v, args }
      }
      if (t.v === 'TRUE' || t.v === 'WAHR') return { n: 'bool', v: true }
      if (t.v === 'FALSE' || t.v === 'FALSCH') return { n: 'bool', v: false }
      if (t.v.includes(':')) { const [a, b] = t.v.split(':'); const A = parseRef(a); const B = parseRef(b); if (!A || !B) throw ERR.ref; return { n: 'range', a: A, b: B } }
      const r = parseRef(t.v)
      if (r) return { n: 'ref', r }
      throw ERR.name
    }
    throw ERR.value
  }
  function expr (min) {
    let left = primary()
    for (;;) {
      const t = peek()
      if (t?.k === 'op' && t.v === '%') { next(); left = { n: 'pct', a: left }; continue }
      const pr = t?.k === 'op' ? PREC[t.v] : undefined
      if (pr === undefined || pr < min) break
      next()
      left = { n: 'bin', op: t.v, a: left, b: expr(t.v === '^' ? pr : pr + 1) }
    }
    return left
  }
  const e = expr(0)
  if (p < toks.length) throw ERR.value
  return e
}

// ---------- Auswertung ----------
const num = v => {
  if (isErr(v)) throw v
  if (typeof v === 'number') return v
  if (typeof v === 'boolean') return v ? 1 : 0
  if (v === '' || v == null) return 0
  const n = Number(String(v).replace(',', '.'))
  if (Number.isNaN(n)) throw ERR.value
  return n
}
const flat = args => args.flat(Infinity)
const nums = args => flat(args).filter(v => { if (isErr(v)) throw v; return typeof v === 'number' })
const FN = {
  SUM: a => nums(a).reduce((x, y) => x + y, 0),
  SUMME: a => FN.SUM(a),
  AVERAGE: a => { const n = nums(a); if (!n.length) throw ERR.div0; return n.reduce((x, y) => x + y, 0) / n.length },
  MITTELWERT: a => FN.AVERAGE(a),
  MIN: a => { const n = nums(a); return n.length ? Math.min(...n) : 0 },
  MAX: a => { const n = nums(a); return n.length ? Math.max(...n) : 0 },
  COUNT: a => nums(a).length,
  ANZAHL: a => FN.COUNT(a),
  COUNTA: a => flat(a).filter(v => v !== '' && v != null).length,
  ANZAHL2: a => FN.COUNTA(a),
  ROUND: ([v, d = 0]) => { const f = 10 ** num(d); return Math.round(num(v) * f) / f },
  RUNDEN: a => FN.ROUND(a),
  ABS: ([v]) => Math.abs(num(v)),
  IF: ([c, a = true, b = false]) => (num(c) ? a : b),
  WENN: a => FN.IF(a),
  AND: a => flat(a).every(v => num(v)),
  UND: a => FN.AND(a),
  OR: a => flat(a).some(v => num(v)),
  ODER: a => FN.OR(a),
  NOT: ([v]) => !num(v),
  CONCAT: a => flat(a).join(''),
  VERKETTEN: a => FN.CONCAT(a),
  LEN: ([v]) => String(v ?? '').length,
  UPPER: ([v]) => String(v ?? '').toUpperCase(),
  LOWER: ([v]) => String(v ?? '').toLowerCase(),
  SUMIF: ([range, crit, sumRange]) => {
    const r = flat([range]); const s = sumRange ? flat([sumRange]) : r
    const test = criterion(crit)
    return r.reduce((acc, v, i) => (test(v) ? acc + (typeof s[i] === 'number' ? s[i] : 0) : acc), 0)
  },
  SUMMEWENN: a => FN.SUMIF(a),
  COUNTIF: ([range, crit]) => { const test = criterion(crit); return flat([range]).filter(test).length },
  ZÄHLENWENN: a => FN.COUNTIF(a),
  TODAY: () => new Date().toISOString().slice(0, 10),
  HEUTE: () => FN.TODAY()
}
function criterion (c) {
  const m = /^(<=|>=|<>|<|>|=)?(.*)$/.exec(String(c))
  const op = m[1] || '='; const raw = m[2]; const n = Number(raw)
  const val = raw !== '' && !Number.isNaN(n) ? n : raw.toLowerCase()
  return v => {
    const x = typeof val === 'number' ? (typeof v === 'number' ? v : Number.NaN) : String(v ?? '').toLowerCase()
    switch (op) { case '=': return x === val; case '<>': return x !== val; case '<': return x < val; case '>': return x > val; case '<=': return x <= val; default: return x >= val }
  }
}

function literal (raw) {
  if (raw == null || raw === '') return ''
  const s = String(raw)
  if (/^-?\d+([.,]\d+)?$/.test(s.trim())) return Number(s.trim().replace(',', '.'))
  if (/^-?\d+([.,]\d+)?\s*%$/.test(s.trim())) return Number(s.trim().replace('%', '').replace(',', '.')) / 100
  return s
}

// Berechnet alle Zellen. cells: Objekt "A1" -> Rohwert. Ergebnis: "A1" -> Wert (Zahl, Text, bool, FErr).
export function computeAll (cells) {
  const cache = new Map()
  const busy = new Set()
  const asts = new Map()
  function value (key) {
    if (cache.has(key)) return cache.get(key)
    const raw = cells[key]
    if (typeof raw !== 'string' || !raw.startsWith('=')) { const v = literal(raw); cache.set(key, v); return v }
    if (busy.has(key)) return ERR.cycle
    busy.add(key)
    let v
    try {
      let ast = asts.get(raw)
      if (!ast) { ast = parse(raw.slice(1)); asts.set(raw, ast) }
      v = ev(ast)
      if (Array.isArray(v)) v = v.flat(Infinity)[0] ?? ''
      if (typeof v === 'number' && !Number.isFinite(v)) v = ERR.div0
    } catch (e) { v = isErr(e) ? e : ERR.value }
    busy.delete(key)
    cache.set(key, v)
    return v
  }
  function ev (n) {
    switch (n.n) {
      case 'num': case 'str': case 'bool': return n.v
      case 'ref': return value(ref(n.r[0], n.r[1]))
      case 'range': {
        const out = []
        const [c1, c2] = [Math.min(n.a[0], n.b[0]), Math.max(n.a[0], n.b[0])]
        const [r1, r2] = [Math.min(n.a[1], n.b[1]), Math.max(n.a[1], n.b[1])]
        if ((c2 - c1 + 1) * (r2 - r1 + 1) > 100000) throw ERR.ref
        for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) out.push(value(ref(c, r)))
        return out
      }
      case 'neg': return -num(ev(n.a))
      case 'pct': return num(ev(n.a)) / 100
      case 'fn': {
        const f = FN[n.name]
        if (!f) throw ERR.name
        if (n.name === 'IF' || n.name === 'WENN') { const c = ev(n.args[0]); if (isErr(c)) throw c; return num(c) ? (n.args[1] ? ev(n.args[1]) : true) : (n.args[2] ? ev(n.args[2]) : false) }
        return f(n.args.map(ev))
      }
      case 'bin': {
        const a = ev(n.a); const b = ev(n.b)
        if (isErr(a)) throw a
        if (isErr(b)) throw b
        switch (n.op) {
          case '+': return num(a) + num(b)
          case '-': return num(a) - num(b)
          case '*': return num(a) * num(b)
          case '/': { const d = num(b); if (d === 0) throw ERR.div0; return num(a) / d }
          case '^': return num(a) ** num(b)
          case '&': return `${a ?? ''}${b ?? ''}`
          case '=': return a === b
          case '<>': return a !== b
          case '<': return a < b
          case '>': return a > b
          case '<=': return a <= b
          case '>=': return a >= b
        }
      }
    }
    throw ERR.value
  }
  const out = {}
  for (const key of Object.keys(cells)) out[key] = value(key)
  return out
}

export function display (v) {
  if (isErr(v)) return v.code
  if (typeof v === 'boolean') return v ? 'WAHR' : 'FALSCH'
  if (typeof v === 'number') return Number.isInteger(v) ? String(v) : String(Math.round(v * 1e10) / 1e10).replace('.', ',')
  return v ?? ''
}
