// Aus Cloudflare OS übernommen (Apache-2.0), https://github.com/cloudflare/cloudflare-os
// Quelle: packages/bundled-blueprints/blueprints/workspace-sheets/files/lib/formula.ts @ 19ad1723e2
// Von TypeScript nach JavaScript übersetzt (esbuild), sonst unverändert. Siehe NOTICE.
function colToLetter(c) {
  let s = "";
  c += 1;
  while (c > 0) {
    const m = (c - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    c = Math.floor((c - 1) / 26);
  }
  return s;
}
function letterToCol(s) {
  let c = 0;
  for (const ch of s.toUpperCase()) c = c * 26 + (ch.charCodeAt(0) - 64);
  return c - 1;
}
function rcToRef(r, c) {
  return colToLetter(c) + (r + 1);
}
function parseRef(ref) {
  const m = /^\$?([A-Za-z]+)\$?(\d+)$/.exec(ref);
  if (!m) return null;
  return { r: parseInt(m[2], 10) - 1, c: letterToCol(m[1]) };
}
class CellError {
  constructor(v) {
    this.value = v;
  }
  toString() {
    return this.value;
  }
}
class HyperlinkValue {
  constructor(url, label) {
    this.url = url;
    this.label = label || url;
  }
  toString() {
    return this.label;
  }
}
function safeHyperlinkUrl(value) {
  try {
    const url = new URL(String(value));
    return url.protocol === "http:" || url.protocol === "https:" ? url.href : null;
  } catch (error) {
    return null;
  }
}
const ERR = {
  DIV0: () => new CellError("#DIV/0!"),
  VALUE: () => new CellError("#VALUE!"),
  REF: () => new CellError("#REF!"),
  NAME: () => new CellError("#NAME?"),
  NA: () => new CellError("#N/A"),
  NUM: () => new CellError("#NUM!"),
  CYCLE: () => new CellError("#CYCLE!")
};
const isErr = (v) => v instanceof CellError;
const isMatrix = (v) => typeof v === "object" && v !== null && v.matrix === true;
const ERROR_LITERAL = /^#(?:NULL!|DIV\/0!|VALUE!|REF!|NAME\?|NUM!|N\/A)/i;
function tokenize(src) {
  const tokens = [];
  let i = 0;
  const n = src.length;
  while (i < n) {
    const ch = src[i];
    if (ch === " " || ch === "	" || ch === "\n" || ch === "\r") {
      i++;
      continue;
    }
    const singleQuotedSheet = ch === "'" && (() => {
      for (let j = i + 1; j < n; j++) {
        if (src[j] === "\\" && src[j + 1] === "'") {
          j++;
          continue;
        }
        if (src[j] === "'") {
          if (src[j + 1] === "'") {
            j++;
            continue;
          }
          return src[j + 1] === "!";
        }
      }
      return false;
    })();
    if (ch === '"' || ch === "'" && !singleQuotedSheet) {
      const quote = ch;
      let j = i + 1, str = "";
      while (j < n) {
        if (src[j] === quote) {
          if (src[j + 1] === quote) {
            str += quote;
            j += 2;
            continue;
          }
          j++;
          break;
        }
        if (quote === "'" && src[j] === "\\" && src[j + 1] === quote) {
          str += quote;
          j += 2;
          continue;
        }
        str += src[j++];
      }
      tokens.push({ t: "str", v: str });
      i = j;
      continue;
    }
    if (/[0-9]/.test(ch) || ch === "." && /[0-9]/.test(src[i + 1] || "")) {
      let j = i;
      while (j < n && /[0-9.]/.test(src[j])) j++;
      if (src[j] === "e" || src[j] === "E") {
        j++;
        if (src[j] === "+" || src[j] === "-") j++;
        while (j < n && /[0-9]/.test(src[j])) j++;
      }
      tokens.push({ t: "num", v: parseFloat(src.slice(i, j)) });
      i = j;
      continue;
    }
    const two = src.slice(i, i + 2);
    if (two === "<=" || two === ">=" || two === "<>") {
      tokens.push({ t: "op", v: two });
      i += 2;
      continue;
    }
    if ("+-*/^&=<>%".includes(ch)) {
      tokens.push({ t: "op", v: ch });
      i++;
      continue;
    }
    if (ch === "(") {
      tokens.push({ t: "lp" });
      i++;
      continue;
    }
    if (ch === ")") {
      tokens.push({ t: "rp" });
      i++;
      continue;
    }
    if (ch === ",") {
      tokens.push({ t: "comma" });
      i++;
      continue;
    }
    if (ch === ":") {
      tokens.push({ t: "colon" });
      i++;
      continue;
    }
    if (ch === "{") {
      tokens.push({ t: "lb" });
      i++;
      continue;
    }
    if (ch === "}") {
      tokens.push({ t: "rb" });
      i++;
      continue;
    }
    if (ch === ";") {
      tokens.push({ t: "semi" });
      i++;
      continue;
    }
    if (ch === "#") {
      const error = ERROR_LITERAL.exec(src.slice(i));
      if (error) {
        tokens.push({ t: "err", v: error[0].toUpperCase() });
        i += error[0].length;
        continue;
      }
    }
    if (/[A-Za-z_$]/.test(ch) || ch === "'") {
      let j = i, word = "";
      if (ch === "'") {
        j++;
        while (j < n) {
          if ((src[j] === "\\" || src[j] === "'") && src[j + 1] === "'") {
            word += "''";
            j += 2;
            continue;
          }
          if (src[j] === "'") break;
          word += src[j++];
        }
        j++;
        word = "'" + word + "'";
      } else {
        while (j < n && /[A-Za-z0-9_$.]/.test(src[j])) word += src[j++];
      }
      if (src[j] === "!") {
        word += "!";
        j++;
        while (j < n && /[A-Za-z0-9_$]/.test(src[j])) word += src[j++];
      }
      tokens.push({ t: "word", v: word });
      i = j;
      continue;
    }
    if ("@[]".includes(ch)) {
      tokens.push({ t: "op", v: ch });
      i++;
      continue;
    }
    i++;
  }
  return tokens;
}
function parseFormula(src) {
  const tokens = tokenize(src);
  let pos = 0;
  const peek = () => tokens[pos];
  const next = () => tokens[pos++];
  const peekOp = () => {
    const tk = peek();
    return tk && tk.t === "op" ? tk.v : null;
  };
  function parseExpr(minbp = 0) {
    let left = parseUnary();
    while (true) {
      const tk = peek();
      if (!tk || tk.t !== "op") break;
      const bp = BP[tk.v];
      if (bp == null || bp.lbp <= minbp) break;
      next();
      const right = parseExpr(bp.lbp - (bp.right ? 1 : 0));
      left = { k: "bin", op: tk.v, a: left, b: right };
    }
    return left;
  }
  function parseUnary() {
    const tk = peek();
    if (tk && tk.t === "op" && (tk.v === "-" || tk.v === "+")) {
      next();
      return { k: "un", op: tk.v, a: parseUnary() };
    }
    let node = parsePrimary();
    while (peekOp() === "%") {
      next();
      node = { k: "pct", a: node };
    }
    return node;
  }
  function parsePrimary() {
    const tk = next();
    if (!tk) throw ERR.VALUE();
    if (tk.t === "num") return { k: "num", v: tk.v };
    if (tk.t === "str") return { k: "str", v: tk.v };
    if (tk.t === "err") {
      if (peek()?.t === "colon") {
        next();
        const end = next();
        if (!end || end.t !== "word" && end.t !== "err") throw ERR.VALUE();
        return { k: "err", v: "#REF!" };
      }
      return { k: "err", v: tk.v };
    }
    if (tk.t === "lb") return parseArray();
    if (tk.t === "lp") {
      const e = parseExpr(0);
      if (peek()?.t === "rp") next();
      return { k: "paren", a: e };
    }
    if (tk.t === "word") {
      if (peek()?.t === "lp") {
        next();
        const args = [];
        const argument = () => peek()?.t === "comma" || peek()?.t === "rp" ? { k: "missing" } : parseExpr(0);
        if (!(peek()?.t === "rp")) {
          args.push(argument());
          while (peek()?.t === "comma") {
            next();
            args.push(argument());
          }
        }
        if (peek()?.t === "rp") next();
        return { k: "call", name: tk.v.toUpperCase(), args };
      }
      const up = tk.v.toUpperCase();
      if (up === "TRUE") return { k: "bool", v: true };
      if (up === "FALSE") return { k: "bool", v: false };
      let ref = { k: "ref", ref: tk.v };
      if (peek()?.t === "colon") {
        next();
        const end = next();
        if (!end || end.t !== "word") throw ERR.VALUE();
        ref = { k: "range", a: tk.v, b: end.v };
      }
      return ref;
    }
    throw ERR.VALUE();
  }
  function parseArray() {
    const rows = [[]];
    for (; ; ) {
      let tk = next(), sign = 1, signed = false;
      while (tk && tk.t === "op" && (tk.v === "-" || tk.v === "+")) {
        if (tk.v === "-") sign = -sign;
        signed = true;
        tk = next();
      }
      if (!tk) throw ERR.VALUE();
      let item;
      if (tk.t === "num") item = sign * tk.v;
      else if (signed) throw ERR.VALUE();
      else if (tk.t === "str") item = tk.v;
      else if (tk.t === "err") item = new CellError(tk.v);
      else if (tk.t === "word" && /^(TRUE|FALSE)$/i.test(tk.v)) item = tk.v.toUpperCase() === "TRUE";
      else throw ERR.VALUE();
      rows[rows.length - 1].push(item);
      const sep = next();
      if (sep?.t === "comma") continue;
      if (sep?.t === "semi") {
        rows.push([]);
        continue;
      }
      if (sep?.t === "rb") break;
      throw ERR.VALUE();
    }
    if (rows.some((row) => row.length !== rows[0].length)) throw ERR.VALUE();
    return { k: "array", rows };
  }
  const ast = parseExpr(0);
  if (pos !== tokens.length) throw ERR.VALUE();
  return ast;
}
const BP = {
  "=": { lbp: 1 },
  "<>": { lbp: 1 },
  "<": { lbp: 1 },
  ">": { lbp: 1 },
  "<=": { lbp: 1 },
  ">=": { lbp: 1 },
  "&": { lbp: 2 },
  "+": { lbp: 3 },
  "-": { lbp: 3 },
  "*": { lbp: 4 },
  "/": { lbp: 4 },
  "^": { lbp: 5 }
  // left-associative, as in Excel: 2^3^2 = 64
};
function serializeAst(node) {
  switch (node.k) {
    case "num":
      return String(node.v);
    case "str":
      return '"' + node.v.replace(/"/g, '""') + '"';
    case "bool":
      return node.v ? "TRUE" : "FALSE";
    case "err":
      return node.v;
    case "array":
      return "{" + node.rows.map((row) => row.map((item) => isErr(item) ? item.value : typeof item === "boolean" ? item ? "TRUE" : "FALSE" : typeof item === "string" ? '"' + item.replace(/"/g, '""') + '"' : String(item)).join(",")).join(";") + "}";
    case "missing":
      return "";
    case "ref":
      return node.ref;
    case "range":
      return node.a + ":" + node.b;
    case "paren":
      return "(" + serializeAst(node.a) + ")";
    case "un":
      return node.op + serializeAst(node.a);
    case "pct":
      return serializeAst(node.a) + "%";
    case "bin":
      return serializeAst(node.a) + node.op + serializeAst(node.b);
    case "call":
      return node.name + "(" + node.args.map(serializeAst).join(",") + ")";
  }
  return "";
}
function unwrapParens(node) {
  return node && node.k === "paren" ? unwrapParens(node.a) : node;
}
function isReference(node) {
  const n = unwrapParens(node);
  return n.k === "ref" || n.k === "call" && n.name === "INDEX";
}
const SHEET_PREFIX_SOURCE = "(?:(?:'(?:\\\\'|''|[^'])+'|[A-Za-z_][A-Za-z0-9_.]*)!)?";
const CELL_SOURCE = "(?<![A-Za-z0-9_.$])\\$?[A-Z]{1,2}\\$?[1-9]\\d*(?![A-Za-z0-9_!]|\\s*\\()";
const ENDPOINT_SOURCE = SHEET_PREFIX_SOURCE + CELL_SOURCE;
const ENDPOINT_PATTERN = new RegExp(ENDPOINT_SOURCE, "gi");
const REFERENCE_PATTERN = new RegExp(`${ENDPOINT_SOURCE}(?:\\s*:\\s*${ENDPOINT_SOURCE})?`, "gi");
function* formulaReferences(value, endpoints = false) {
  const pattern = endpoints ? ENDPOINT_PATTERN : REFERENCE_PATTERN;
  let cursor = 1, quote = null;
  for (const match of value.matchAll(pattern)) {
    while (cursor < match.index) {
      const char = value[cursor++];
      if (quote) {
        if (quote === "'" && char === "\\" && value[cursor] === quote) {
          cursor++;
          continue;
        }
        if (char === quote) {
          if (value[cursor] === quote) cursor++;
          else quote = null;
        }
      } else if (char === '"' || char === "'") quote = char;
    }
    if (quote) continue;
    let inBounds = true;
    for (const endpoint of match[0].matchAll(ENDPOINT_PATTERN)) {
      const row = /\$?([1-9]\d*)$/.exec(endpoint[0]);
      if (!row || Number(row[1]) > 5e4) {
        inBounds = false;
        break;
      }
    }
    if (inBounds) yield { start: match.index, end: match.index + match[0].length, text: match[0] };
  }
}
function shiftFormulaReferences(value, rowDelta, columnDelta) {
  let result = "", start = 0;
  for (const reference of formulaReferences(value, true)) {
    const bang = reference.text.lastIndexOf("!"), prefix = reference.text.slice(0, bang + 1);
    const match = /^(\$?)([A-Z]{1,2})(\$?)([1-9]\d*)$/i.exec(reference.text.slice(bang + 1));
    if (!match) continue;
    let column = 0;
    for (const letter of match[2].toUpperCase()) column = column * 26 + letter.charCodeAt(0) - 64;
    column = column - 1 + (match[1] ? 0 : columnDelta);
    const row = Number(match[4]) - 1 + (match[3] ? 0 : rowDelta);
    let replacement = "#REF!";
    if (row >= 0 && column >= 0) {
      let letters = "";
      for (let index = column + 1; index > 0; index = Math.floor((index - 1) / 26)) letters = String.fromCharCode(65 + (index - 1) % 26) + letters;
      replacement = prefix + match[1] + letters + match[3] + (row + 1);
    }
    result += value.slice(start, reference.start) + replacement;
    start = reference.end;
  }
  return result + value.slice(start);
}
const DATE_EPOCH = Date.UTC(1899, 11, 30);
const DAY_MS = 864e5;
function serialToDate(s) {
  return new Date(DATE_EPOCH + Math.round((s < 60 ? s + 1 : s) * DAY_MS));
}
function dateToSerial(d) {
  const n = (d.getTime() - DATE_EPOCH) / DAY_MS;
  return n < 61 ? n - 1 : n;
}
function excelDate(y, m, d) {
  y = Math.trunc(y);
  m = Math.trunc(m);
  d = Math.trunc(d);
  if (y >= 0 && y < 1900) y += 1900;
  y += Math.floor((m - 1) / 12);
  m = ((m - 1) % 12 + 12) % 12;
  if (y < 1900 || y > 9999) return ERR.NUM();
  let serial;
  if (y === 1900 && m <= 1) serial = (m ? 31 : 0) + d;
  else if (y === 1900) serial = 60 + (Date.UTC(1900, m, d) - Date.UTC(1900, 1, 28)) / DAY_MS;
  else serial = dateToSerial(new Date(Date.UTC(y, m, d)));
  return serial < 0 ? ERR.NUM() : serial;
}
function dateParts(serial, shown) {
  const seconds = shown ? Math.round(serial * 86400) : Math.floor(Math.round(serial * DAY_MS) / 1e3);
  const day = Math.floor(seconds / 86400), time = seconds - day * 86400;
  let y = 1900, mo = 1, d = 0;
  if (day === 60) {
    mo = 2;
    d = 29;
  } else if (day !== 0) {
    const date = serialToDate(day);
    y = date.getUTCFullYear();
    mo = date.getUTCMonth() + 1;
    d = date.getUTCDate();
  }
  return { y, mo, d, h: Math.floor(time / 3600), mi: Math.floor(time % 3600 / 60), s: time % 60, weekday: ((day - 1) % 7 + 7) % 7 };
}
function toNum(v) {
  if (isErr(v)) throw v;
  if (v == null || v === "") return 0;
  if (typeof v === "number") return v;
  if (typeof v === "boolean") return v ? 1 : 0;
  const s = String(v).trim();
  if (s === "") return 0;
  const n = Number(s.replace(/,/g, "").replace(/%$/, ""));
  if (!Number.isFinite(n)) throw ERR.VALUE();
  return s.endsWith("%") ? n / 100 : n;
}
function toStr(v) {
  if (isErr(v)) throw v;
  if (v instanceof HyperlinkValue) return v.label;
  if (v == null) return "";
  if (typeof v === "boolean") return v ? "TRUE" : "FALSE";
  if (typeof v === "number") return numberText(v);
  return String(v);
}
function numberText(n) {
  const x = Number(n.toPrecision(15));
  return (Math.abs(x) >= 1e15 ? x.toExponential() : String(x)).replace(/e([+-])(\d)$/, "e$10$2").toUpperCase();
}
function toBool(v) {
  if (isErr(v)) throw v;
  if (typeof v === "boolean") return v;
  if (typeof v === "number") return v !== 0;
  if (v == null || v === "") return false;
  const s = String(v).toUpperCase();
  if (s === "TRUE") return true;
  if (s === "FALSE") return false;
  return toNum(v) !== 0;
}
function fmtNumber(n, decimals, thousands) {
  const opts = { minimumFractionDigits: decimals, maximumFractionDigits: decimals };
  if (!thousands) opts.useGrouping = false;
  return n.toLocaleString("en-US", opts);
}
function fmtGeneral(n) {
  if (!Number.isFinite(n)) return "#NUM!";
  if (Number.isInteger(n) && Math.abs(n) < 1e15) return String(n);
  const abs = Math.abs(n);
  if (abs !== 0 && (abs >= 1e11 || abs < 1e-6)) return n.toExponential(5).replace(/\.?0+e/, "e").replace(/e([+-])(\d)$/, "e$10$2").toUpperCase();
  let s = n.toPrecision(11);
  if (s.includes(".")) s = s.replace(/0+$/, "").replace(/\.$/, "");
  return s;
}
function pad2(x) {
  return String(x).padStart(2, "0");
}
function fmtDate(serial) {
  const d = dateParts(serial, true);
  return `${pad2(d.mo)}/${pad2(d.d)}/${d.y}`;
}
function fmtTime(serial) {
  const d = dateParts(serial, true);
  let h = d.h;
  const ap = h >= 12 ? "PM" : "AM";
  h = h % 12 || 12;
  return `${h}:${pad2(d.mi)}:${pad2(d.s)} ${ap}`;
}
function displayValue(computed, fmt) {
  if (isErr(computed)) return { text: computed.value, err: true };
  if (computed instanceof HyperlinkValue) return { text: computed.label, link: computed.url };
  if (computed == null || computed === "") return { text: "" };
  const nf = fmt?.nf;
  const d = fmt?.d;
  if (typeof computed === "boolean") return { text: computed ? "TRUE" : "FALSE", center: true };
  if (typeof computed === "number") {
    if (!Number.isFinite(computed)) return { text: "#NUM!", err: true };
    let text2;
    switch (nf) {
      case "number":
        text2 = fmtNumber(computed, d ?? 2, true);
        break;
      // Rounded half away from zero, as Excel's #,##0 does (Math.round would give -2 for -2.5).
      case "integer":
        text2 = fmtNumber(computed, 0, true);
        break;
      case "currency":
        text2 = (computed < 0 ? "-$" : "$") + fmtNumber(Math.abs(computed), d ?? 2, true);
        break;
      case "percent":
        text2 = fmtNumber(computed * 100, d ?? 2, true) + "%";
        break;
      // Excel's form, as the format menu shows it: 1.01E+03.
      case "scientific":
        text2 = computed.toExponential(d ?? 2).replace(/e([+-])(\d)$/, "e$10$2").toUpperCase();
        break;
      case "date":
        text2 = fmtDate(computed);
        break;
      case "time":
        text2 = fmtTime(computed);
        break;
      case "datetime":
        text2 = fmtDate(computed) + " " + fmtTime(computed);
        break;
      case "text":
        text2 = fmtGeneral(computed);
        break;
      default:
        text2 = d != null ? fmtNumber(computed, d, false) : fmtGeneral(computed);
    }
    return { text: text2, numeric: true };
  }
  if (nf === "text") return { text: String(computed) };
  const text = String(computed);
  const link = safeHyperlinkUrl(text);
  return link ? { text, link } : { text };
}
const sharedAstCache = /* @__PURE__ */ new Map();
class DeepEvaluation {
  constructor(sheetId, r, c) {
    this.sheetId = sheetId;
    this.r = r;
    this.c = c;
  }
}
const DEEP_LIMIT = 200;
class EvaluationBudget {
}
function makeEngine(model, limits = { work: 0, budget: Infinity }) {
  const cache = /* @__PURE__ */ new Map();
  const inProgress = /* @__PURE__ */ new Set();
  if (sharedAstCache.size > 1e5) sharedAstCache.clear();
  const astCache = sharedAstCache;
  let depth = 0;
  const pending = /* @__PURE__ */ new Set();
  function spend(n) {
    if ((limits.work += n) > limits.budget) throw new EvaluationBudget();
  }
  function computeCell(sheetId, r, c) {
    if (depth > 0) return evalCellRef(sheetId, r, c);
    const stack = [{ sheetId, r, c }];
    const keyOf = (item) => item.sheetId + "!" + rcToRef(item.r, item.c);
    try {
      for (; ; ) {
        const top = stack[stack.length - 1];
        try {
          const value = evalCellRef(top.sheetId, top.r, top.c);
          stack.pop();
          if (!stack.length) return value;
          pending.delete(keyOf(stack[stack.length - 1]));
        } catch (e) {
          if (!(e instanceof DeepEvaluation)) throw e;
          pending.add(keyOf(top));
          stack.push({ sheetId: e.sheetId, r: e.r, c: e.c });
        }
      }
    } finally {
      pending.clear();
      depth = 0;
    }
  }
  function sheetByName(name) {
    if (/^'.*'$/.test(name)) name = name.slice(1, -1).replace(/''/g, "'");
    for (const id of model.sheetOrder) if (model.sheets[id].name.toLowerCase() === name.toLowerCase()) return id;
    return null;
  }
  function splitRef(ref, defSheet) {
    let sheetId = defSheet;
    let cellPart = ref;
    const bang = ref.lastIndexOf("!");
    if (bang >= 0) {
      const sid = sheetByName(ref.slice(0, bang));
      if (!sid) return null;
      sheetId = sid;
      cellPart = ref.slice(bang + 1);
    }
    const rc = parseRef(cellPart);
    if (!rc) return null;
    return { sheetId, r: rc.r, c: rc.c };
  }
  function rawCellValue(sheetId, r, c) {
    const cells = model.cells[sheetId];
    if (!cells) return null;
    const cell = cells[rcToRef(r, c)];
    if (!cell || cell.value === "" || cell.value == null) return null;
    return cell.value;
  }
  const dependents = /* @__PURE__ */ new Map();
  const readerRanges = /* @__PURE__ */ new Map();
  const rangeIndex = /* @__PURE__ */ new Map();
  const volatile = /* @__PURE__ */ new Set();
  let reader = null;
  function noteRead(reader2, cellKey) {
    let set = dependents.get(cellKey);
    if (!set) dependents.set(cellKey, set = /* @__PURE__ */ new Set());
    set.add(reader2);
  }
  function noteRange(reader2, sheetId, r1, c1, r2, c2) {
    let list = readerRanges.get(reader2);
    if (!list) readerRanges.set(reader2, list = []);
    list.push({ sheetId, r1, c1, r2, c2 });
    let set = rangeIndex.get(sheetId);
    if (!set) rangeIndex.set(sheetId, set = /* @__PURE__ */ new Set());
    set.add(reader2);
  }
  function resetAll() {
    cache.clear();
    dependents.clear();
    readerRanges.clear();
    rangeIndex.clear();
    volatile.clear();
  }
  function invalidate(changes) {
    const queue = [], seen = /* @__PURE__ */ new Set();
    const push = (key) => {
      if (!seen.has(key)) {
        seen.add(key);
        queue.push(key);
      }
    };
    for (const change of changes) push(change.sheetId + "!" + change.ref);
    for (const key of volatile) push(key);
    volatile.clear();
    let work = 0;
    for (let i = 0; i < queue.length; i++) {
      const key = queue[i];
      cache.delete(key);
      const direct = dependents.get(key);
      if (direct) for (const formula of direct) push(formula);
      const bang = key.lastIndexOf("!"), sheetId = key.slice(0, bang);
      const readers = rangeIndex.get(sheetId);
      if (readers?.size) {
        const p = parseRef(key.slice(bang + 1));
        if (p) for (const formula of readers) {
          const list = readerRanges.get(formula);
          if (!list) continue;
          work += list.length;
          for (const g of list) if (g.sheetId === sheetId && p.r >= g.r1 && p.r <= g.r2 && p.c >= g.c1 && p.c <= g.c2) {
            push(formula);
            break;
          }
        }
      }
      if (work > 4e6 || queue.length > 25e4) {
        resetAll();
        return false;
      }
    }
    return true;
  }
  function evalCellRef(sheetId, r, c) {
    spend(1);
    const key = sheetId + "!" + rcToRef(r, c);
    if (cache.has(key)) return cache.get(key);
    if (inProgress.has(key) || pending.has(key)) return ERR.CYCLE();
    const raw = rawCellValue(sheetId, r, c);
    if (raw == null) return null;
    let result;
    if (raw[0] === "=") {
      if (depth >= DEEP_LIMIT) throw new DeepEvaluation(sheetId, r, c);
      inProgress.add(key);
      depth++;
      const outer = reader;
      reader = key;
      readerRanges.delete(key);
      try {
        let ast = astCache.get(raw);
        if (ast === void 0) {
          try {
            ast = parseFormula(raw.slice(1));
          } catch (e) {
            ast = e instanceof CellError ? e : ERR.VALUE();
          }
          astCache.set(raw, ast);
        }
        const here = { sheetId, r, c };
        const value = isErr(ast) ? ast : ast.k === "bin" ? evalBin(ast, here, true) : evalNode(ast, here);
        result = isMatrix(value) ? !isErr(ast) && unwrapParens(ast).k === "range" ? value.get(0, 0) : intersect(value, here) : value;
        if (result === null) result = 0;
      } catch (e) {
        if (e instanceof DeepEvaluation || e instanceof EvaluationBudget) throw e;
        result = isErr(e) ? e : ERR.VALUE();
      } finally {
        inProgress.delete(key);
        depth--;
        reader = outer;
      }
    } else {
      result = literalValue(raw);
    }
    cache.set(key, result);
    return result;
  }
  function literalValue(raw) {
    if (raw[0] === "'") return raw.slice(1);
    const s = raw.trim();
    if (s === "") return "";
    if (/^(TRUE|FALSE)$/i.test(s)) return /^true$/i.test(s);
    if (/^[-+]?\$?[\d,]*\.?\d+%?$/.test(s) && /\d/.test(s)) {
      const neg = s.startsWith("-");
      const cleaned = s.replace(/[$,+%-]/g, "");
      let n = Number(cleaned);
      if (Number.isFinite(n)) {
        if (s.endsWith("%")) n /= 100;
        return neg ? -n : n;
      }
    }
    return raw;
  }
  function intersect(m, ctx) {
    if (m.r1 == null || m.c1 == null || m.rows === 1 && m.cols === 1) return m.get(0, 0);
    if (m.cols === 1 && ctx.r >= m.r1 && ctx.r < m.r1 + m.rows) return m.get(ctx.r - m.r1, 0);
    if (m.rows === 1 && ctx.c >= m.c1 && ctx.c < m.c1 + m.cols) return m.get(0, ctx.c - m.c1);
    return ERR.VALUE();
  }
  function makeMatrix(sheetId, r1, c1, r2, c2) {
    return {
      matrix: true,
      sheetId,
      r1,
      c1,
      r2,
      c2,
      // (Read after evaluation too, e.g. a formula showing a range: then it starts a fresh computation.)
      get(i, j) {
        return computeCell(sheetId, r1 + i, c1 + j);
      },
      rows: r2 - r1 + 1,
      cols: c2 - c1 + 1
    };
  }
  function evalNode(node, ctx) {
    switch (node.k) {
      case "num":
        return node.v;
      case "str":
        return node.v;
      case "bool":
        return node.v;
      case "err":
        return new CellError(node.v);
      case "array":
        spend(node.rows.length * node.rows[0].length);
        return arrayMatrix(node.rows);
      // An empty argument; the function library gives it its meaning.
      case "missing":
        return null;
      case "pct": {
        const v = evalNode(node.a, ctx);
        return pctScalar(isMatrix(v) ? intersect(v, ctx) : v);
      }
      case "paren":
        return evalNode(node.a, ctx);
      case "ref": {
        const p = splitRef(node.ref, ctx.sheetId);
        if (!p) return ERR.REF();
        if (reader) noteRead(reader, p.sheetId + "!" + rcToRef(p.r, p.c));
        return evalCellRef(p.sheetId, p.r, p.c);
      }
      case "range": {
        const a = splitRef(node.a, ctx.sheetId);
        const b = splitRef(node.b, ctx.sheetId);
        if (!a || !b) return ERR.REF();
        const r1 = Math.min(a.r, b.r), c1 = Math.min(a.c, b.c), r2 = Math.max(a.r, b.r), c2 = Math.max(a.c, b.c);
        if (reader) noteRange(reader, a.sheetId, r1, c1, r2, c2);
        return makeMatrix(a.sheetId, r1, c1, r2, c2);
      }
      case "un": {
        const v = evalNode(node.a, ctx);
        return unScalar(node.op, isMatrix(v) ? intersect(v, ctx) : v);
      }
      case "bin":
        return evalBin(node, ctx);
      case "call":
        return callFn(node, ctx);
    }
    return ERR.VALUE();
  }
  function evalBin(node, ctx, whole = false) {
    let a = evalNode(node.a, ctx), b = evalNode(node.b, ctx);
    if (isMatrix(a)) a = intersect(a, ctx);
    if (isMatrix(b)) b = intersect(b, ctx);
    return binScalar(node.op, a, b, whole);
  }
  function binScalar(op, a, b, whole = false) {
    if (isErr(a)) return a;
    if (isErr(b)) return b;
    try {
      if (op === "&") return cellText(toStr(a) + toStr(b));
      if ("=<>".includes(op[0]) || op === "<=" || op === ">=" || op === "<>") return compare(a, b, op);
      const x = toNum(a), y = toNum(b);
      switch (op) {
        case "+":
        case "-": {
          const r = op === "+" ? x + y : x - y;
          return whole && Math.abs(r) < Math.max(Math.abs(x), Math.abs(y)) * 1e-15 ? 0 : r;
        }
        case "*":
          return x * y;
        case "/":
          return y === 0 ? ERR.DIV0() : x / y;
        case "^":
          return power(x, y);
      }
    } catch (e) {
      return isErr(e) ? e : ERR.VALUE();
    }
    return ERR.VALUE();
  }
  function unScalar(op, v) {
    if (isErr(v)) return v;
    try {
      return op === "-" ? -toNum(v) : +toNum(v);
    } catch (e) {
      return e;
    }
  }
  function pctScalar(v) {
    if (isErr(v)) return v;
    try {
      return divSafe(toNum(v), 100);
    } catch (e) {
      return e;
    }
  }
  function arrayOf(node, ctx) {
    if (node.k === "paren") return arrayOf(node.a, ctx);
    if (node.k !== "bin" && node.k !== "un" && node.k !== "pct") return H.matrixOf(node, ctx);
    const operands = node.k === "bin" ? [arrayOf(node.a, ctx), arrayOf(node.b, ctx)] : [arrayOf(node.a, ctx)];
    let rows = 1, cols = 1;
    for (const m of operands) {
      rows = Math.max(rows, m.rows);
      cols = Math.max(cols, m.cols);
    }
    if (operands.some((m) => m.rows !== 1 && m.rows !== rows || m.cols !== 1 && m.cols !== cols)) {
      return { matrix: true, rows: 1, cols: 1, get: () => ERR.VALUE() };
    }
    const at = (m, i, j) => m.get(m.rows === 1 ? 0 : i, m.cols === 1 ? 0 : j);
    const [x, y] = operands;
    return { matrix: true, rows, cols, get: (i, j) => {
      spend(1);
      return node.k === "bin" ? binScalar(node.op, at(x, i, j), at(y, i, j)) : node.k === "un" ? unScalar(node.op, at(x, i, j)) : pctScalar(at(x, i, j));
    } };
  }
  function compare(a, b, op) {
    const blankAs = (other) => typeof other === "number" ? 0 : typeof other === "boolean" ? false : "";
    let x = a instanceof HyperlinkValue ? a.label : a, y = b instanceof HyperlinkValue ? b.label : b;
    if (x == null) x = blankAs(y);
    if (y == null) y = blankAs(x);
    const rank = (v) => typeof v === "number" ? 0 : typeof v === "boolean" ? 2 : 1;
    let cmp;
    if (rank(x) !== rank(y)) cmp = rank(x) - rank(y);
    else if (typeof x === "number") cmp = Number(x.toPrecision(15)) - Number(y.toPrecision(15));
    else if (typeof x === "boolean") cmp = Number(x) - Number(y);
    else {
      const p = String(x).toLowerCase(), q = String(y).toLowerCase();
      cmp = p < q ? -1 : p > q ? 1 : 0;
    }
    switch (op) {
      case "=":
        return cmp === 0;
      case "<>":
        return cmp !== 0;
      case "<":
        return cmp < 0;
      case ">":
        return cmp > 0;
      case "<=":
        return cmp <= 0;
      case ">=":
        return cmp >= 0;
    }
  }
  const H = {
    evalNode,
    isErr,
    ERR,
    toNum,
    toStr,
    toBool,
    compare,
    serialToDate,
    dateToSerial,
    // Scalar values from arg nodes, ranges expanded, read as they're needed: a big, mostly empty
    // range is never held as an array.
    *flatVals(args, ctx) {
      for (const node of args) {
        const v = evalNode(node, ctx);
        if (isMatrix(v)) {
          for (let i = 0; i < v.rows; i++) for (let j = 0; j < v.cols; j++) yield v.get(i, j);
        } else yield v;
      }
    },
    // flat list of numbers, ignoring blanks & non-numeric text (aggregation style)
    // As in Excel, a single reference counts like a range (only its numbers: SUM(A1) skips text
    // "5" and TRUE there), while a value given directly is coerced, and text that isn't a number is #VALUE!.
    flatNums(args, ctx) {
      const out = [];
      for (const node of args) {
        if (node.k === "missing") {
          out.push(0);
          continue;
        }
        const v = evalNode(node, ctx);
        if (isReference(node) && !isMatrix(v)) collectNums({ matrix: true, rows: 1, cols: 1, get: () => v }, out);
        else collectNums(v, out);
      }
      return out;
    },
    scalar(node, ctx) {
      const v = evalNode(node, ctx);
      return isMatrix(v) ? intersect(v, ctx) : v;
    },
    matrixOf(node, ctx) {
      const v = evalNode(node, ctx);
      return isMatrix(v) ? v : { matrix: true, rows: 1, cols: 1, get: () => v };
    },
    arrayOf,
    resize(node, ctx, rows, cols) {
      const one = unwrapParens(node), p = one.k === "ref" ? splitRef(one.ref, ctx.sheetId) : null;
      const m = p ? null : H.matrixOf(node, ctx);
      if (m && m.rows === rows && m.cols === cols) return m;
      const at = p ?? (m?.sheetId != null && m.r1 != null && m.c1 != null ? { sheetId: m.sheetId, r: m.r1, c: m.c1 } : null);
      if (!at) throw ERR.VALUE();
      if (reader) noteRange(reader, at.sheetId, at.r, at.c, at.r + rows - 1, at.c + cols - 1);
      return makeMatrix(at.sheetId, at.r, at.c, at.r + rows - 1, at.c + cols - 1);
    }
  };
  function collectNums(v, out) {
    if (isMatrix(v)) {
      for (let i = 0; i < v.rows; i++) for (let j = 0; j < v.cols; j++) {
        const c = v.get(i, j);
        if (isErr(c)) throw c;
        if (typeof c === "number") out.push(c);
        else if (typeof c === "boolean") {
        }
      }
    } else {
      if (isErr(v)) throw v;
      if (typeof v === "number") out.push(v);
      else if (typeof v === "boolean") out.push(v ? 1 : 0);
      else if (typeof v === "string" || v instanceof HyperlinkValue) out.push(toNum(v instanceof HyperlinkValue ? v.label : v.trim() === "" ? "x" : v));
    }
  }
  function callFn(node, ctx) {
    const fn = FUNCTIONS[node.name];
    if (!fn) return ERR.NAME();
    if (reader && VOLATILE_FUNCTIONS.has(node.name)) volatile.add(reader);
    try {
      const r = fn(node.args, ctx, H, { evalCellRef, splitRef, makeMatrix, model });
      return r === void 0 ? null : r;
    } catch (e) {
      if (e instanceof DeepEvaluation || e instanceof EvaluationBudget) throw e;
      return isErr(e) ? e : ERR.VALUE();
    }
  }
  return {
    model,
    computeRef(sheetId, ref) {
      const rc = parseRef(ref);
      return rc ? computeCell(sheetId, rc.r, rc.c) : ERR.REF();
    },
    invalidate
  };
}
const VOLATILE_FUNCTIONS = /* @__PURE__ */ new Set(["RAND", "RANDBETWEEN", "NOW", "TODAY"]);
function divSafe(a, b) {
  return b === 0 ? ERR.DIV0() : a / b;
}
function digits15(x) {
  return Number(x.toPrecision(15));
}
const MAX_TEXT = 32767;
function cellText(text) {
  return text.length > MAX_TEXT ? ERR.VALUE() : text;
}
function joinText(values, separator, skipEmpty = false) {
  const parts = [];
  let length = -separator.length;
  for (const v of values) {
    const part = toStr(v);
    if (part === "" && (skipEmpty || !separator)) continue;
    if ((length += separator.length + part.length) > MAX_TEXT) return ERR.VALUE();
    parts.push(part);
  }
  return parts.join(separator);
}
function arrayMatrix(rows) {
  return { matrix: true, rows: rows.length, cols: rows[0].length, get: (i, j) => rows[i][j] };
}
function power(x, y) {
  if (x === 0 && y === 0) return ERR.NUM();
  if (x === 0 && y < 0) return ERR.DIV0();
  let r;
  if (x < 0 && !Number.isInteger(y)) {
    const root = Math.round(1 / y);
    if (root % 2 === 0 || Math.abs(1 / y - root) > 1e-10) return ERR.NUM();
    r = -Math.pow(-x, y);
  } else r = Math.pow(x, y);
  return Number.isFinite(r) ? r : ERR.NUM();
}
const FUNCTIONS = (() => {
  const F = {};
  const numArgs = (args, ctx, H) => H.flatNums(args, ctx);
  const s = (args, ctx, H, i) => H.scalar(args[i], ctx);
  F.SUM = (a, c, H) => numArgs(a, c, H).reduce((x, y) => x + y, 0);
  F.SUMSQ = (a, c, H) => numArgs(a, c, H).reduce((x, y) => x + y * y, 0);
  F.PRODUCT = (a, c, H) => {
    const n = numArgs(a.filter((node) => node.k !== "missing"), c, H);
    return n.length ? n.reduce((x, y) => x * y, 1) : 0;
  };
  F.AVERAGE = (a, c, H) => {
    const n = numArgs(a, c, H);
    if (!n.length) return ERR.DIV0();
    return n.reduce((x, y) => x + y, 0) / n.length;
  };
  F.AVERAGEA = (a, c, H) => {
    let total = 0, count = 0;
    for (const node of a) {
      const result = H.evalNode(node, c);
      const v = !isMatrix(result) && isReference(node) ? { matrix: true, rows: 1, cols: 1, get: () => result } : result;
      if (isMatrix(v)) {
        for (let i = 0; i < v.rows; i++) for (let j = 0; j < v.cols; j++) {
          const x = v.get(i, j);
          if (isErr(x)) throw x;
          if (x == null || x === "") continue;
          total += typeof x === "number" ? x : x === true ? 1 : 0;
          count++;
        }
      } else if (v != null) {
        total += H.toNum(v);
        count++;
      }
    }
    return count ? total / count : ERR.DIV0();
  };
  F.COUNT = (a, c, H) => {
    let count = 0;
    for (const node of a) {
      if (node.k === "missing") {
        count++;
        continue;
      }
      let v;
      try {
        v = H.evalNode(node, c);
      } catch (e) {
        if (!isErr(e)) throw e;
        continue;
      }
      if (isMatrix(v)) {
        for (let i = 0; i < v.rows; i++) for (let j = 0; j < v.cols; j++) if (typeof v.get(i, j) === "number") count++;
      } else if (isReference(node)) {
        if (typeof v === "number") count++;
      } else if (typeof v === "number" || typeof v === "boolean") count++;
      else if (typeof v === "string" && v.trim() !== "") {
        try {
          toNum(v);
          count++;
        } catch (e) {
        }
      }
    }
    return count;
  };
  F.COUNTA = (a, c, H) => {
    let n = a.filter((node) => node.k === "missing").length;
    for (const v of H.flatVals(a.filter((node) => node.k !== "missing"), c)) if (v != null) n++;
    return n;
  };
  F.COUNTBLANK = (a, c, H) => {
    let n = 0;
    for (const v of H.flatVals(a, c)) if (v == null || v === "") n++;
    return n;
  };
  F.MAX = (a, c, H) => {
    const n = numArgs(a, c, H);
    return n.length ? n.reduce((x, y) => y > x ? y : x) : 0;
  };
  F.MIN = (a, c, H) => {
    const n = numArgs(a, c, H);
    return n.length ? n.reduce((x, y) => y < x ? y : x) : 0;
  };
  F.MEDIAN = (a, c, H) => {
    const n = numArgs(a, c, H).sort((x, y) => x - y);
    if (!n.length) return ERR.NUM();
    const m = n.length >> 1;
    return n.length % 2 ? n[m] : (n[m - 1] + n[m]) / 2;
  };
  F.MODE = (a, c, H) => {
    const n = numArgs(a, c, H);
    const m = {};
    let best = null, bc = 0;
    for (const x of n) {
      m[x] = (m[x] || 0) + 1;
      if (m[x] > bc) {
        bc = m[x];
        best = x;
      }
    }
    return bc > 1 ? best : ERR.NA();
  };
  F.ABS = (a, c, H) => Math.abs(H.toNum(s(a, c, H, 0)));
  F.SIGN = (a, c, H) => Math.sign(H.toNum(s(a, c, H, 0)));
  F.SQRT = (a, c, H) => {
    const x = H.toNum(s(a, c, H, 0));
    return x < 0 ? ERR.NUM() : Math.sqrt(x);
  };
  F.POWER = (a, c, H) => power(H.toNum(s(a, c, H, 0)), H.toNum(s(a, c, H, 1)));
  F.EXP = (a, c, H) => Math.exp(H.toNum(s(a, c, H, 0)));
  F.LN = (a, c, H) => {
    const x = H.toNum(s(a, c, H, 0));
    return x <= 0 ? ERR.NUM() : Math.log(x);
  };
  F.LOG10 = (a, c, H) => {
    const x = H.toNum(s(a, c, H, 0));
    return x <= 0 ? ERR.NUM() : Math.log10(x);
  };
  F.LOG = (a, c, H) => {
    const x = H.toNum(s(a, c, H, 0));
    const b = a.length > 1 ? H.toNum(s(a, c, H, 1)) : 10;
    return x <= 0 ? ERR.NUM() : Math.log(x) / Math.log(b);
  };
  F.MOD = (a, c, H) => {
    const y = H.toNum(s(a, c, H, 1));
    if (y === 0) return ERR.DIV0();
    const x = H.toNum(s(a, c, H, 0));
    return x - Math.floor(x / y) * y;
  };
  F.INT = (a, c, H) => Math.floor(H.toNum(s(a, c, H, 0)));
  F.TRUNC = (a, c, H) => {
    const x = H.toNum(s(a, c, H, 0));
    const d = a.length > 1 ? H.toNum(s(a, c, H, 1)) : 0;
    const f = Math.pow(10, d);
    return Math.trunc(digits15(x * f)) / f;
  };
  F.ROUND = (a, c, H) => {
    const x = H.toNum(s(a, c, H, 0));
    const d = a.length > 1 ? H.toNum(s(a, c, H, 1)) : 0;
    const f = Math.pow(10, d);
    return (x < 0 ? -1 : 1) * Math.round(digits15(Math.abs(x) * f)) / f;
  };
  F.ROUNDUP = (a, c, H) => {
    const x = H.toNum(s(a, c, H, 0));
    const d = a.length > 1 ? H.toNum(s(a, c, H, 1)) : 0;
    const f = Math.pow(10, d);
    return (x < 0 ? -1 : 1) * Math.ceil(digits15(Math.abs(x) * f)) / f;
  };
  F.ROUNDDOWN = (a, c, H) => {
    const x = H.toNum(s(a, c, H, 0));
    const d = a.length > 1 ? H.toNum(s(a, c, H, 1)) : 0;
    const f = Math.pow(10, d);
    return (x < 0 ? -1 : 1) * Math.floor(digits15(Math.abs(x) * f)) / f;
  };
  F.MROUND = (a, c, H) => {
    const x = H.toNum(s(a, c, H, 0));
    const m = H.toNum(s(a, c, H, 1));
    return m === 0 ? 0 : Math.round(x / m) * m;
  };
  F.CEILING = (a, c, H) => {
    const x = H.toNum(s(a, c, H, 0));
    const m = a.length > 1 ? H.toNum(s(a, c, H, 1)) : 1;
    return m === 0 ? 0 : Math.ceil(digits15(x / m)) * m;
  };
  F.FLOOR = (a, c, H) => {
    const x = H.toNum(s(a, c, H, 0));
    const m = a.length > 1 ? H.toNum(s(a, c, H, 1)) : 1;
    return m === 0 ? 0 : Math.floor(digits15(x / m)) * m;
  };
  F.PI = () => Math.PI;
  F.SQRTPI = (a, c, H) => Math.sqrt(H.toNum(s(a, c, H, 0)) * Math.PI);
  F.RAND = () => Math.random();
  F.RANDBETWEEN = (a, c, H) => {
    const lo = Math.ceil(H.toNum(s(a, c, H, 0)));
    const hi = Math.floor(H.toNum(s(a, c, H, 1)));
    return lo + Math.floor(Math.random() * (hi - lo + 1));
  };
  F.GCD = (a, c, H) => {
    const n = numArgs(a, c, H).map((x) => Math.abs(Math.trunc(x)));
    const g = (x, y) => y ? g(y, x % y) : x;
    return n.reduce((x, y) => g(x, y), 0);
  };
  F.LCM = (a, c, H) => {
    const n = numArgs(a, c, H).map((x) => Math.abs(Math.trunc(x)));
    const g = (x, y) => y ? g(y, x % y) : x;
    return n.reduce((x, y) => x && y ? x * y / g(x, y) : 0, 1);
  };
  F.FACT = (a, c, H) => {
    let x = Math.floor(H.toNum(s(a, c, H, 0)));
    if (x < 0 || x > 170) return ERR.NUM();
    let r = 1;
    for (let i = 2; i <= x; i++) r *= i;
    return r;
  };
  F.RADIANS = (a, c, H) => H.toNum(s(a, c, H, 0)) * Math.PI / 180;
  F.DEGREES = (a, c, H) => H.toNum(s(a, c, H, 0)) * 180 / Math.PI;
  for (const fn of ["SIN", "COS", "TAN", "ASIN", "ACOS", "ATAN", "SINH", "COSH", "TANH"]) F[fn] = (a, c, H) => Math[fn.toLowerCase()](H.toNum(s(a, c, H, 0)));
  F.ATAN2 = (a, c, H) => Math.atan2(H.toNum(s(a, c, H, 1)), H.toNum(s(a, c, H, 0)));
  function matchCriteria(val, crit) {
    if (crit == null) return val == null || val === "";
    let c = typeof crit === "string" ? crit : String(crit);
    const m = /^(<=|>=|<>|=|<|>)(.*)$/.exec(c);
    let op = "=", rhs = c;
    if (m) {
      op = m[1];
      rhs = m[2];
    }
    const rn = Number(rhs);
    const rhsNum = rhs.trim() !== "" && Number.isFinite(rn);
    if (op === "=" || op === "<>") {
      let eq;
      if (rhsNum && typeof val === "number") eq = val === rn;
      else if (/[*?]/.test(rhs)) eq = wildcardMatches(rhs, String(val ?? ""));
      else eq = String(val ?? "").toLowerCase() === rhs.toLowerCase();
      return op === "=" ? eq : !eq;
    }
    if (rhsNum) return typeof val === "number" && (op === "<" ? val < rn : op === ">" ? val > rn : op === "<=" ? val <= rn : val >= rn);
    if (typeof val !== "string" || val === "") return false;
    const x = val.toLowerCase(), y = rhs.toLowerCase();
    const cmp = x < y ? -1 : x > y ? 1 : 0;
    return op === "<" ? cmp < 0 : op === ">" ? cmp > 0 : op === "<=" ? cmp <= 0 : cmp >= 0;
  }
  const item = (m, k) => m.get(Math.floor(k / m.cols), k % m.cols);
  const numbersOf = (m) => {
    const o = [];
    for (let k = 0; k < m.rows * m.cols; k++) {
      const v = item(m, k);
      if (typeof v === "number") o.push(v);
    }
    return o;
  };
  F.SUMIF = (a, c, H) => {
    const range = H.matrixOf(a[0], c);
    const crit = a.length > 1 ? H.scalar(a[1], c) : null;
    const sumRange = a.length > 2 ? H.resize(a[2], c, range.rows, range.cols) : range;
    let t = 0;
    for (let k = 0; k < range.rows * range.cols; k++) if (matchCriteria(item(range, k), crit)) {
      const v = item(sumRange, k);
      if (typeof v === "number") t += v;
    }
    return t;
  };
  F.COUNTIF = (a, c, H) => {
    const range = H.matrixOf(a[0], c);
    const crit = a.length > 1 ? H.scalar(a[1], c) : null;
    let n = 0;
    for (let k = 0; k < range.rows * range.cols; k++) if (matchCriteria(item(range, k), crit)) n++;
    return n;
  };
  F.AVERAGEIF = (a, c, H) => {
    const range = H.matrixOf(a[0], c);
    const crit = a.length > 1 ? H.scalar(a[1], c) : null;
    const avgRange = a.length > 2 ? H.resize(a[2], c, range.rows, range.cols) : range;
    let t = 0, n = 0;
    for (let k = 0; k < range.rows * range.cols; k++) if (matchCriteria(item(range, k), crit)) {
      const v = item(avgRange, k);
      if (typeof v === "number") {
        t += v;
        n++;
      }
    }
    return n ? t / n : ERR.DIV0();
  };
  function ifsEach(a, c, H, startIdx, target, visit) {
    const pairs = [];
    for (let i = startIdx; i + 1 < a.length; i += 2) pairs.push([H.matrixOf(a[i], c), H.scalar(a[i + 1], c)]);
    const shape = target ?? pairs[0]?.[0];
    if (!shape) return;
    if (pairs.some(([m]) => m.rows !== shape.rows || m.cols !== shape.cols)) throw ERR.VALUE();
    outer: for (let k = 0; k < shape.rows * shape.cols; k++) {
      for (const [m, crit] of pairs) if (!matchCriteria(item(m, k), crit)) continue outer;
      visit(k);
    }
  }
  F.SUMIFS = (a, c, H) => {
    const sum = H.matrixOf(a[0], c);
    let t = 0;
    ifsEach(a, c, H, 1, sum, (k) => {
      const v = item(sum, k);
      if (typeof v === "number") t += v;
    });
    return t;
  };
  F.COUNTIFS = (a, c, H) => {
    let n = 0;
    ifsEach(a, c, H, 0, null, () => n++);
    return n;
  };
  F.AVERAGEIFS = (a, c, H) => {
    const avg = H.matrixOf(a[0], c);
    let t = 0, n = 0;
    ifsEach(a, c, H, 1, avg, (k) => {
      const v = item(avg, k);
      if (typeof v === "number") {
        t += v;
        n++;
      }
    });
    return n ? t / n : ERR.DIV0();
  };
  F.SUMPRODUCT = (a, c, H) => {
    const mats = a.map((nd) => H.arrayOf(nd, c));
    const rows = mats[0].rows, cols = mats[0].cols;
    if (mats.some((m) => m.rows !== rows || m.cols !== cols)) return ERR.VALUE();
    let t = 0;
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
      let p = 1;
      for (const m of mats) {
        const v = m.get(i, j);
        if (isErr(v)) return v;
        p *= typeof v === "number" ? v : 0;
      }
      t += p;
    }
    return t;
  };
  function stdVar(vals, pop, variance) {
    if (vals.length < (pop ? 1 : 2)) return ERR.DIV0();
    const mean = vals.reduce((x, y) => x + y, 0) / vals.length;
    const ss = vals.reduce((x, y) => x + (y - mean) ** 2, 0);
    const v = ss / (vals.length - (pop ? 0 : 1));
    return variance ? v : Math.sqrt(v);
  }
  F.STDEV = (a, c, H) => stdVar(numArgs(a, c, H), false, false);
  F.STDEVP = (a, c, H) => stdVar(numArgs(a, c, H), true, false);
  F.VAR = (a, c, H) => stdVar(numArgs(a, c, H), false, true);
  F.VARP = (a, c, H) => stdVar(numArgs(a, c, H), true, true);
  F.LARGE = (a, c, H) => {
    const n = numbersOf(H.matrixOf(a[0], c)).sort((x, y) => y - x);
    const k = H.toNum(s(a, c, H, 1));
    return n[k - 1] ?? ERR.NUM();
  };
  F.SMALL = (a, c, H) => {
    const n = numbersOf(H.matrixOf(a[0], c)).sort((x, y) => x - y);
    const k = H.toNum(s(a, c, H, 1));
    return n[k - 1] ?? ERR.NUM();
  };
  F.RANK = (a, c, H) => {
    const x = H.toNum(s(a, c, H, 0));
    const arr = numbersOf(H.matrixOf(a[1], c));
    const asc = a.length > 2 && H.toBool(s(a, c, H, 2));
    const sorted = arr.slice().sort((p, q) => asc ? p - q : q - p);
    const i = sorted.indexOf(x);
    return i < 0 ? ERR.NA() : i + 1;
  };
  F.PERCENTILE = (a, c, H) => {
    const arr = numbersOf(H.matrixOf(a[0], c)).sort((x, y) => x - y);
    const p = H.toNum(s(a, c, H, 1));
    if (!arr.length) return ERR.NUM();
    const idx = p * (arr.length - 1);
    const lo = Math.floor(idx);
    return arr[lo] + (arr[Math.min(lo + 1, arr.length - 1)] - arr[lo]) * (idx - lo);
  };
  const pick = (node, c, H) => node == null || node.k === "missing" ? 0 : H.scalar(node, c);
  F.IF = (a, c, H) => {
    const t = H.toBool(H.scalar(a[0], c));
    if (t) return a.length > 1 ? pick(a[1], c, H) : true;
    return a.length > 2 ? pick(a[2], c, H) : false;
  };
  F.IFS = (a, c, H) => {
    for (let i = 0; i + 1 < a.length; i += 2) if (H.toBool(H.scalar(a[i], c))) return pick(a[i + 1], c, H);
    return ERR.NA();
  };
  F.IFERROR = (a, c, H) => {
    const v = H.scalar(a[0], c);
    return isErr(v) ? a.length > 1 ? pick(a[1], c, H) : "" : v;
  };
  F.IFNA = (a, c, H) => {
    const v = H.scalar(a[0], c);
    return isErr(v) && v.value === "#N/A" ? pick(a[1], c, H) : v;
  };
  function logicals(a, c, H) {
    let count = 0, trues = 0;
    const add = (b) => {
      count++;
      if (b) trues++;
    };
    for (const node of a) {
      if (node.k === "missing") {
        add(false);
        continue;
      }
      const v = H.evalNode(node, c);
      if (!isMatrix(v) && !isReference(node)) {
        if (v != null) add(H.toBool(v));
        continue;
      }
      const m = isMatrix(v) ? v : { matrix: true, rows: 1, cols: 1, get: () => v };
      for (let k = 0; k < m.rows * m.cols; k++) {
        const x = item(m, k);
        if (isErr(x)) throw x;
        if (typeof x === "number" || typeof x === "boolean") add(x !== 0 && x !== false);
      }
    }
    if (!count) throw ERR.VALUE();
    return { count, trues };
  }
  F.AND = (a, c, H) => {
    const { count, trues } = logicals(a, c, H);
    return trues === count;
  };
  F.OR = (a, c, H) => logicals(a, c, H).trues > 0;
  F.XOR = (a, c, H) => logicals(a, c, H).trues % 2 === 1;
  F.NOT = (a, c, H) => !H.toBool(H.scalar(a[0], c));
  F.TRUE = () => true;
  F.FALSE = () => false;
  F.SWITCH = (a, c, H) => {
    const target = H.scalar(a[0], c);
    let i = 1;
    for (; i + 1 < a.length; i += 2) {
      if (H.compare(target, H.scalar(a[i], c), "=")) return pick(a[i + 1], c, H);
    }
    return i < a.length ? pick(a[i], c, H) : ERR.NA();
  };
  F.CONCAT = (a, c, H) => joinText(H.flatVals(a, c), "");
  F.CONCATENATE = F.CONCAT;
  F.TEXTJOIN = (a, c, H) => {
    const delim = H.toStr(H.scalar(a[0], c));
    const skip = H.toBool(H.scalar(a[1], c));
    return joinText(H.flatVals(a.slice(2), c), delim, skip);
  };
  F.LEFT = (a, c, H) => {
    const t = H.toStr(H.scalar(a[0], c));
    const n = a.length > 1 ? H.toNum(H.scalar(a[1], c)) : 1;
    return t.slice(0, Math.max(0, n));
  };
  F.RIGHT = (a, c, H) => {
    const t = H.toStr(H.scalar(a[0], c));
    const n = a.length > 1 ? H.toNum(H.scalar(a[1], c)) : 1;
    return n <= 0 ? "" : t.slice(-n);
  };
  F.MID = (a, c, H) => {
    const t = H.toStr(H.scalar(a[0], c));
    const start = H.toNum(H.scalar(a[1], c));
    const len = H.toNum(H.scalar(a[2], c));
    return t.slice(Math.max(0, start - 1), Math.max(0, start - 1) + Math.max(0, len));
  };
  F.LEN = (a, c, H) => H.toStr(H.scalar(a[0], c)).length;
  F.LOWER = (a, c, H) => H.toStr(H.scalar(a[0], c)).toLowerCase();
  F.UPPER = (a, c, H) => H.toStr(H.scalar(a[0], c)).toUpperCase();
  F.PROPER = (a, c, H) => H.toStr(H.scalar(a[0], c)).replace(/\b\w/g, (m) => m.toUpperCase()).replace(/\B\w/g, (m) => m.toLowerCase());
  F.TRIM = (a, c, H) => H.toStr(H.scalar(a[0], c)).replace(/\s+/g, " ").trim();
  F.CLEAN = (a, c, H) => H.toStr(H.scalar(a[0], c)).replace(/[\x00-\x1F]/g, "");
  F.SUBSTITUTE = (a, c, H) => {
    const t = H.toStr(H.scalar(a[0], c));
    const oldT = H.toStr(H.scalar(a[1], c));
    const newT = H.toStr(H.scalar(a[2], c));
    if (a.length > 3) {
      const inst = Math.trunc(H.toNum(H.scalar(a[3], c)));
      if (!(inst >= 1)) return ERR.VALUE();
      if (oldT === "") return t;
      let k = 0;
      let idx = -1;
      while ((idx = t.indexOf(oldT, idx + 1)) >= 0) {
        if (++k === inst) return t.slice(0, idx) + newT + t.slice(idx + oldT.length);
      }
      return t;
    }
    return oldT === "" ? t : joinText(t.split(oldT), newT);
  };
  F.REPLACE = (a, c, H) => {
    const t = H.toStr(H.scalar(a[0], c));
    const start = H.toNum(H.scalar(a[1], c));
    const len = H.toNum(H.scalar(a[2], c));
    const newT = H.toStr(H.scalar(a[3], c));
    return cellText(t.slice(0, start - 1) + newT + t.slice(start - 1 + len));
  };
  F.FIND = (a, c, H) => {
    const find = H.toStr(H.scalar(a[0], c));
    const within = H.toStr(H.scalar(a[1], c));
    const start = a.length > 2 ? H.toNum(H.scalar(a[2], c)) : 1;
    const i = within.indexOf(find, start - 1);
    return i < 0 ? ERR.VALUE() : i + 1;
  };
  F.SEARCH = (a, c, H) => {
    const find = H.toStr(H.scalar(a[0], c)), within = H.toStr(H.scalar(a[1], c));
    const start = a.length > 2 ? H.toNum(H.scalar(a[2], c)) : 1;
    if (start < 1 || start > within.length + 1) return ERR.VALUE();
    const index = wildcardSearch(wildcardSegments(find, true), within.slice(start - 1));
    return index >= 0 ? index + start : ERR.VALUE();
  };
  F.REPT = (a, c, H) => {
    const text = H.toStr(H.scalar(a[0], c)), times = Math.max(0, Math.trunc(H.toNum(H.scalar(a[1], c))));
    if (!text) return "";
    return text.length * times > MAX_TEXT ? ERR.VALUE() : text.repeat(times);
  };
  F.EXACT = (a, c, H) => H.toStr(H.scalar(a[0], c)) === H.toStr(H.scalar(a[1], c));
  F.CHAR = (a, c, H) => {
    const n = Math.trunc(H.toNum(H.scalar(a[0], c)));
    if (n < 1 || n > 255) return ERR.VALUE();
    return n >= 128 && n < 160 && CP1252[n - 128] ? CP1252[n - 128] : String.fromCharCode(n);
  };
  F.UNICHAR = (a, c, H) => String.fromCodePoint(H.toNum(H.scalar(a[0], c)));
  F.CODE = (a, c, H) => {
    const t = H.toStr(H.scalar(a[0], c));
    if (!t) return ERR.VALUE();
    const i = CP1252.indexOf(t[0]);
    return i >= 0 ? 128 + i : t.charCodeAt(0);
  };
  F.UNICODE = (a, c, H) => {
    const t = H.toStr(H.scalar(a[0], c));
    return t ? t.codePointAt(0) : ERR.VALUE();
  };
  F.T = (a, c, H) => {
    const v = H.scalar(a[0], c);
    return typeof v === "string" ? v : "";
  };
  F.VALUE = (a, c, H) => H.toNum(H.scalar(a[0], c));
  F.TEXT = (a, c, H) => {
    const value = H.scalar(a[0], c), f = H.toStr(H.scalar(a[1], c));
    let v;
    try {
      v = H.toNum(value);
    } catch (e) {
      if (isErr(value)) throw value;
      const text = H.toStr(value), sections = formatSections(f);
      const section = sections.length > 3 ? sections[3] : sections.find((part) => /@/.test(part.replace(/"[^"]*"/g, "")));
      if (section == null) return text;
      const ats = (section.replace(/"[^"]*"/g, "").match(/@/g) || []).length;
      if (section.length + ats * text.length > MAX_TEXT) return ERR.VALUE();
      return section.replace(/"([^"]*)"|@/g, (m, quoted) => quoted ?? text);
    }
    return applyTextFormat(v, f);
  };
  F.HYPERLINK = (a, c, H) => {
    const rawUrl = H.toStr(H.scalar(a[0], c));
    const url = safeHyperlinkUrl(rawUrl);
    if (!url) return ERR.VALUE();
    const label = a.length > 1 ? H.toStr(H.scalar(a[1], c)) : rawUrl;
    return new HyperlinkValue(url, label);
  };
  function formatSections(f) {
    const sections = [""];
    for (let i = 0; i < f.length; i++) {
      if (f[i] === '"') {
        const j = f.indexOf('"', i + 1), end = j < 0 ? f.length : j;
        sections[sections.length - 1] += f.slice(i, end + 1);
        i = end;
      } else if (f[i] === "\\") {
        sections[sections.length - 1] += f.slice(i, i + 2);
        i++;
      } else if (f[i] === ";") sections.push("");
      else sections[sections.length - 1] += f[i];
    }
    return sections;
  }
  function applyTextFormat(v, f) {
    const sections = formatSections(f);
    let section = sections[0], value = v, sign = "";
    if (v < 0 && sections.length > 1 && sections[1] !== "") {
      section = sections[1];
      value = -v;
    } else if (v === 0 && sections.length > 2 && sections[2] !== "") section = sections[2];
    else if (v < 0) {
      value = -v;
      sign = "-";
    }
    section = section.replace(/\[[^\]]*\]/g, "");
    const plain = section.replace(/"[^"]*"|\\./g, "");
    if (/^general$/i.test(plain.trim())) return sign + fmtGeneral(value);
    if (/[ydhs]|am\/pm|a\/p|m/i.test(plain.replace(/E[+-]/gi, "")) && !/[0#?]/.test(plain)) return sign + formatDatePattern(value, section);
    const parts = [];
    for (let i = 0; i < section.length; i++) {
      const ch = section[i];
      if (ch === '"') {
        const j = section.indexOf('"', i + 1), end = j < 0 ? section.length : j;
        parts.push({ text: section.slice(i + 1, end) });
        i = end;
      } else if (ch === "\\") {
        parts.push({ text: section[i + 1] ?? "" });
        i++;
      } else if (ch === "_") {
        parts.push({ text: " " });
        i++;
      } else if (ch === "*") i++;
      else if ("0#?.,".includes(ch) || (ch === "E" || ch === "e") && /[+-]/.test(section[i + 1] ?? "")) {
        const run = /^(?:[0#?.,]|[Ee][+-][0#?]+)+/.exec(section.slice(i))[0];
        parts.push({ code: run });
        i += run.length - 1;
      } else parts.push({ text: ch });
    }
    const code = parts.filter((part) => part.code != null).map((part) => part.code).join("");
    if (!code) return sign + parts.map((part) => part.text === "@" ? fmtGeneral(value) : part.text).join("");
    const percents = (plain.match(/%/g) || []).length;
    value *= Math.pow(100, percents);
    const exponentMatch = /[Ee]([+-])([0#?]+)/.exec(code);
    let mantissaCode = exponentMatch ? code.slice(0, exponentMatch.index) : code;
    const scaling = /,+(?=\.|$)/.exec(mantissaCode);
    if (scaling && !exponentMatch) {
      value /= Math.pow(1e3, scaling[0].length);
      mantissaCode = mantissaCode.replace(/,+(?=\.|$)/, "");
    }
    const [intCode, fracCode = ""] = mantissaCode.split(".");
    const grouping = /[0#?],+[0#?]/.test(intCode);
    const fracPlaces = fracCode.replace(/[^0#?]/g, "").length, fracMin = fracCode.replace(/[^0?]/g, "").length;
    let exponent = 0;
    if (exponentMatch && value !== 0) {
      const intPlaces = Math.max(1, intCode.replace(/[^0#?]/g, "").length);
      exponent = Math.floor(Math.log10(value)) - (intPlaces - 1);
      value /= Math.pow(10, exponent);
      if (Number(value.toFixed(fracPlaces)) >= Math.pow(10, intPlaces)) {
        value /= 10;
        exponent++;
      }
    }
    const fixed = value.toLocaleString("en-US", { minimumFractionDigits: fracPlaces, maximumFractionDigits: fracPlaces, useGrouping: false });
    let [intDigits, fracDigits = ""] = fixed.split(".");
    while (fracDigits.length > fracMin && fracDigits.endsWith("0")) fracDigits = fracDigits.slice(0, -1);
    const intMin = intCode.replace(/[^0]/g, "").length;
    if (intDigits === "0" && !intMin) intDigits = "";
    intDigits = intDigits.padStart(intMin, "0");
    if (grouping) intDigits = intDigits.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    let number = intDigits + (mantissaCode.includes(".") ? "." + fracDigits : "");
    if (exponentMatch) {
      const digits = String(Math.abs(exponent)).padStart(exponentMatch[2].replace(/[^0]/g, "").length, "0");
      number += "E" + (exponent < 0 ? "-" : exponentMatch[1] === "+" ? "+" : "") + digits;
    }
    const codeParts = parts.filter((part) => part.code != null);
    if (codeParts.length > 1 && !mantissaCode.includes(".") && !exponentMatch && !grouping) {
      let digits = intDigits.replace(/^0+(?=\d)/, "");
      const filled = parts.map((part) => part.code == null ? part.text : "");
      for (let k = parts.length - 1; k >= 0; k--) {
        const piece = parts[k].code;
        if (piece == null) continue;
        let out = "";
        for (let j = piece.length - 1; j >= 0; j--) {
          if (!"0#?".includes(piece[j])) continue;
          out = (digits ? digits.slice(-1) : piece[j] === "0" ? "0" : piece[j] === "?" ? " " : "") + out;
          digits = digits.slice(0, -1);
        }
        filled[k] = out;
      }
      const firstCode = parts.indexOf(codeParts[0]);
      filled[firstCode] = digits + filled[firstCode];
      return sign + filled.join("");
    }
    let placed = false;
    return sign + parts.map((part) => part.code == null ? part.text : placed ? "" : (placed = true, number)).join("");
  }
  function formatDatePattern(serial, f) {
    const d = dateParts(serial, true);
    const M = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    const D = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    const tokens = [];
    for (let i = 0; i < f.length; ) {
      const rest = f.slice(i);
      const ampm = /^(am\/pm|a\/p)/i.exec(rest);
      if (ampm) {
        tokens.push({ k: "ampm", v: ampm[0] });
        i += ampm[0].length;
        continue;
      }
      if (f[i] === '"') {
        const j = f.indexOf('"', i + 1);
        tokens.push({ k: "text", v: f.slice(i + 1, j < 0 ? f.length : j) });
        i = j < 0 ? f.length : j + 1;
        continue;
      }
      if (f[i] === "\\") {
        tokens.push({ k: "text", v: f[i + 1] || "" });
        i += 2;
        continue;
      }
      const run = /^(y+|m+|d+|h+|s+)/i.exec(rest);
      if (run) {
        tokens.push({ k: run[0][0].toLowerCase(), v: run[0].length });
        i += run[0].length;
        continue;
      }
      tokens.push({ k: "text", v: f[i++] });
    }
    const twelve = tokens.some((t) => t.k === "ampm");
    const near = (i, step, kind) => {
      for (let j = i + step; j >= 0 && j < tokens.length; j += step) {
        if (tokens[j].k === "text") continue;
        return tokens[j].k === kind;
      }
      return false;
    };
    return tokens.map((t, i) => {
      switch (t.k) {
        case "y":
          return t.v <= 2 ? String(d.y).slice(-2) : String(d.y);
        case "m":
          if (t.v <= 2 && (near(i, -1, "h") || near(i, 1, "s"))) return t.v === 2 ? pad2(d.mi) : String(d.mi);
          return t.v >= 5 ? M[d.mo - 1][0] : t.v === 4 ? M[d.mo - 1] : t.v === 3 ? M[d.mo - 1].slice(0, 3) : t.v === 2 ? pad2(d.mo) : String(d.mo);
        case "d":
          return t.v >= 4 ? D[d.weekday] : t.v === 3 ? D[d.weekday].slice(0, 3) : t.v === 2 ? pad2(d.d) : String(d.d);
        case "h": {
          const h = twelve ? d.h % 12 || 12 : d.h;
          return t.v >= 2 ? pad2(h) : String(h);
        }
        case "s":
          return t.v >= 2 ? pad2(d.s) : String(d.s);
        case "ampm": {
          const pm = d.h >= 12;
          const s2 = t.v.length > 3 ? pm ? "PM" : "AM" : pm ? "P" : "A";
          return t.v[0] === t.v[0].toLowerCase() ? s2.toLowerCase() : s2;
        }
        default:
          return t.v;
      }
    }).join("");
  }
  F.CHOOSE = (a, c, H) => {
    const i = Math.trunc(H.toNum(H.scalar(a[0], c)));
    return i >= 1 && i < a.length ? pick(a[i], c, H) : ERR.VALUE();
  };
  F.ROW = (a, c, H, R) => {
    if (!a.length) return c.r + 1;
    const nd = unwrapParens(a[0]);
    if (nd.k === "ref") {
      const p = R.splitRef(nd.ref, c.sheetId);
      return p ? p.r + 1 : ERR.REF();
    }
    if (nd.k === "range") {
      const p = R.splitRef(nd.a, c.sheetId);
      return p ? p.r + 1 : ERR.REF();
    }
    return ERR.REF();
  };
  F.COLUMN = (a, c, H, R) => {
    if (!a.length) return c.c + 1;
    const nd = unwrapParens(a[0]);
    if (nd.k === "ref") {
      const p = R.splitRef(nd.ref, c.sheetId);
      return p ? p.c + 1 : ERR.REF();
    }
    if (nd.k === "range") {
      const p = R.splitRef(nd.a, c.sheetId);
      return p ? p.c + 1 : ERR.REF();
    }
    return ERR.REF();
  };
  F.ROWS = (a, c, H) => H.matrixOf(a[0], c).rows;
  F.COLUMNS = (a, c, H) => H.matrixOf(a[0], c).cols;
  function approxMatch(count, at, target, H, op = "<=") {
    const kind = (v) => typeof (v instanceof HyperlinkValue ? v.label : v);
    const want = kind(target ?? 0);
    let found = -1;
    for (let k = 0; k < count; k++) {
      const v = at(k);
      if (v == null || isErr(v) || kind(v) !== want) continue;
      if (H.compare(v, target, op)) found = k;
      else break;
    }
    return found;
  }
  F.MATCH = (a, c, H) => {
    const target = H.scalar(a[0], c);
    const m = H.matrixOf(a[1], c);
    const type = a.length > 2 ? H.toNum(H.scalar(a[2], c)) : 1;
    if (type === 0) {
      for (let k = 0; k < m.rows * m.cols; k++) {
        const v = item(m, k);
        if (typeof target === "string" && /[*?]/.test(target)) {
          if (wildcardMatches(target, String(v ?? ""))) return k + 1;
        } else if (H.compare(v, target, "=")) return k + 1;
      }
      return ERR.NA();
    }
    const found = approxMatch(m.rows * m.cols, (k) => item(m, k), target, H, type > 0 ? "<=" : ">=");
    return found < 0 ? ERR.NA() : found + 1;
  };
  F.INDEX = (a, c, H, R) => {
    const m = H.matrixOf(a[0], c);
    let row = a.length > 1 ? Math.trunc(H.toNum(H.scalar(a[1], c))) : 0;
    let col = a.length > 2 ? Math.trunc(H.toNum(H.scalar(a[2], c))) : 0;
    if (m.rows === 1 && a.length === 2) {
      col = row;
      row = 1;
    } else if (a.length === 2 && m.cols > 1 && m.r1 != null) return ERR.REF();
    if (col === 0 && m.cols === 1) col = 1;
    if (row === 0 && m.rows === 1) row = 1;
    if (row < 0 || col < 0) return ERR.VALUE();
    if (row > m.rows || col > m.cols) return ERR.REF();
    if (row && col) return m.get(row - 1, col - 1);
    const r0 = row ? row - 1 : 0, c0 = col ? col - 1 : 0, rows = row ? 1 : m.rows, cols = col ? 1 : m.cols;
    if (m.sheetId != null && m.r1 != null && m.c1 != null) return R.makeMatrix(m.sheetId, m.r1 + r0, m.c1 + c0, m.r1 + r0 + rows - 1, m.c1 + c0 + cols - 1);
    return { matrix: true, rows, cols, get: (i, j) => m.get(r0 + i, c0 + j) };
  };
  F.VLOOKUP = (a, c, H) => {
    const target = H.scalar(a[0], c);
    const m = H.matrixOf(a[1], c);
    const colIdx = H.toNum(H.scalar(a[2], c));
    const approx = a.length > 3 ? H.toBool(H.scalar(a[3], c)) : true;
    if (colIdx < 1 || colIdx > m.cols) return ERR.REF();
    let found = -1;
    if (approx) found = approxMatch(m.rows, (i) => m.get(i, 0), target, H);
    else for (let i = 0; i < m.rows; i++) {
      const v = m.get(i, 0);
      if (typeof target === "string" && /[*?]/.test(target) ? wildcardMatches(target, String(v ?? "")) : H.compare(v, target, "=")) {
        found = i;
        break;
      }
    }
    return found < 0 ? ERR.NA() : m.get(found, colIdx - 1);
  };
  F.HLOOKUP = (a, c, H) => {
    const target = H.scalar(a[0], c);
    const m = H.matrixOf(a[1], c);
    const rowIdx = H.toNum(H.scalar(a[2], c));
    const approx = a.length > 3 ? H.toBool(H.scalar(a[3], c)) : true;
    if (rowIdx < 1 || rowIdx > m.rows) return ERR.REF();
    let found = -1;
    if (approx) found = approxMatch(m.cols, (j) => m.get(0, j), target, H);
    else for (let j = 0; j < m.cols; j++) if (H.compare(m.get(0, j), target, "=")) {
      found = j;
      break;
    }
    return found < 0 ? ERR.NA() : m.get(rowIdx - 1, found);
  };
  F.LOOKUP = (a, c, H) => {
    const target = H.scalar(a[0], c);
    const m = H.matrixOf(a[1], c);
    const result = a.length > 2 ? H.matrixOf(a[2], c) : m;
    const found = approxMatch(m.rows * m.cols, (k) => item(m, k), target, H);
    return found < 0 || found >= result.rows * result.cols ? ERR.NA() : item(result, found);
  };
  F.TODAY = () => {
    const n = /* @__PURE__ */ new Date();
    return Math.floor(dateToSerial(new Date(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()))));
  };
  F.NOW = () => {
    const n = /* @__PURE__ */ new Date();
    return dateToSerial(new Date(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate(), n.getHours(), n.getMinutes(), n.getSeconds())));
  };
  F.DATE = (a, c, H) => excelDate(H.toNum(s(a, c, H, 0)), H.toNum(s(a, c, H, 1)), H.toNum(s(a, c, H, 2)));
  F.TIME = (a, c, H) => {
    const [h, m, sec] = [0, 1, 2].map((i) => Math.trunc(H.toNum(s(a, c, H, i))));
    const total = h * 3600 + m * 60 + sec;
    if (h > 32767 || m > 32767 || sec > 32767 || total < 0) throw ERR.NUM();
    return total % 86400 / 86400;
  };
  const partsOf = (a, c, H) => {
    const serial = H.toNum(s(a, c, H, 0));
    if (serial < 0) throw ERR.NUM();
    return dateParts(serial, false);
  };
  F.YEAR = (a, c, H) => partsOf(a, c, H).y;
  F.MONTH = (a, c, H) => partsOf(a, c, H).mo;
  F.DAY = (a, c, H) => partsOf(a, c, H).d;
  F.HOUR = (a, c, H) => partsOf(a, c, H).h;
  F.MINUTE = (a, c, H) => partsOf(a, c, H).mi;
  F.SECOND = (a, c, H) => partsOf(a, c, H).s;
  F.WEEKDAY = (a, c, H) => {
    const d = partsOf(a, c, H).weekday;
    const type = a.length > 1 ? H.toNum(s(a, c, H, 1)) : 1;
    if (type === 2) return d === 0 ? 7 : d;
    if (type === 3) return (d + 6) % 7;
    return d + 1;
  };
  F.WEEKNUM = (a, c, H) => {
    const serial = Math.floor(H.toNum(s(a, c, H, 0))), d = partsOf(a, c, H);
    const start = excelDate(d.y, 1, 1);
    return Math.floor((serial - start + dateParts(start, false).weekday) / 7) + 1;
  };
  F.DAYS = (a, c, H) => H.toNum(s(a, c, H, 0)) - H.toNum(s(a, c, H, 1));
  F.EDATE = (a, c, H) => {
    const d = serialToDate(Math.floor(H.toNum(s(a, c, H, 0))));
    const mo = Math.trunc(H.toNum(s(a, c, H, 1)));
    const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + mo + 1, 0)).getUTCDate();
    return dateToSerial(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + mo, Math.min(d.getUTCDate(), last))));
  };
  F.EOMONTH = (a, c, H) => {
    const d = serialToDate(H.toNum(s(a, c, H, 0)));
    const mo = H.toNum(s(a, c, H, 1));
    return dateToSerial(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + mo + 1, 0)));
  };
  F.DATEDIF = (a, c, H) => {
    const n1 = Math.floor(H.toNum(s(a, c, H, 0))), n2 = Math.floor(H.toNum(s(a, c, H, 1)));
    const unit = H.toStr(H.scalar(a[2], c)).toUpperCase();
    if (n1 > n2) return ERR.NUM();
    const s1 = serialToDate(n1), s2 = serialToDate(n2);
    const months = (s2.getUTCFullYear() - s1.getUTCFullYear()) * 12 + (s2.getUTCMonth() - s1.getUTCMonth()) - (s2.getUTCDate() < s1.getUTCDate() ? 1 : 0);
    if (unit === "D") return n2 - n1;
    if (unit === "M") return months;
    if (unit === "Y") return Math.floor(months / 12);
    if (unit === "YM") return months % 12;
    if (unit === "MD") {
      const back = new Date(Date.UTC(s2.getUTCFullYear(), s2.getUTCMonth() - (s2.getUTCDate() < s1.getUTCDate() ? 1 : 0), s1.getUTCDate()));
      return Math.round((s2.getTime() - back.getTime()) / 864e5);
    }
    if (unit === "YD") {
      let start = new Date(Date.UTC(s2.getUTCFullYear(), s1.getUTCMonth(), s1.getUTCDate()));
      if (start > s2) start = new Date(Date.UTC(s2.getUTCFullYear() - 1, s1.getUTCMonth(), s1.getUTCDate()));
      return Math.round((s2.getTime() - start.getTime()) / 864e5);
    }
    return ERR.NUM();
  };
  F.ISBLANK = (a, c, H) => {
    const v = H.scalar(a[0], c);
    return v == null || v === "";
  };
  F.ISNUMBER = (a, c, H) => typeof H.scalar(a[0], c) === "number";
  F.ISTEXT = (a, c, H) => typeof H.scalar(a[0], c) === "string";
  F.ISNONTEXT = (a, c, H) => typeof H.scalar(a[0], c) !== "string";
  F.ISLOGICAL = (a, c, H) => typeof H.scalar(a[0], c) === "boolean";
  F.ISERROR = (a, c, H) => isErr(H.scalar(a[0], c));
  F.ISERR = (a, c, H) => {
    const v = H.scalar(a[0], c);
    return isErr(v) && v.value !== "#N/A";
  };
  F.ISNA = (a, c, H) => {
    const v = H.scalar(a[0], c);
    return isErr(v) && v.value === "#N/A";
  };
  F.ISEVEN = (a, c, H) => Math.trunc(H.toNum(H.scalar(a[0], c))) % 2 === 0;
  F.ISODD = (a, c, H) => Math.abs(Math.trunc(H.toNum(H.scalar(a[0], c))) % 2) === 1;
  F.N = (a, c, H) => {
    const v = H.scalar(a[0], c);
    if (typeof v === "number") return v;
    if (typeof v === "boolean") return v ? 1 : 0;
    return 0;
  };
  F.NA = () => ERR.NA();
  F.ERRORTYPE = (a, c, H) => {
    const v = H.scalar(a[0], c);
    if (!isErr(v)) return ERR.NA();
    const map = { "#NULL!": 1, "#DIV/0!": 2, "#VALUE!": 3, "#REF!": 4, "#NAME?": 5, "#NUM!": 6, "#N/A": 7 };
    return map[v.value] || ERR.NA();
  };
  F["ERROR.TYPE"] = F.ERRORTYPE;
  return F;
})();
function wildcardSegments(pattern, tilde) {
  const segments = [[]];
  for (let i = 0; i < pattern.length; i++) {
    const ch = pattern[i];
    if (tilde && ch === "~" && i + 1 < pattern.length && "*?~".includes(pattern[i + 1])) segments[segments.length - 1].push(foldCase(pattern[++i]));
    else if (ch === "*") segments.push([]);
    else segments[segments.length - 1].push(ch === "?" ? null : foldCase(ch));
  }
  return segments;
}
function foldCase(ch) {
  const upper = ch.toUpperCase();
  return upper.length === 1 && !(ch.charCodeAt(0) >= 128 && upper.charCodeAt(0) < 128) ? upper : ch;
}
function foldText(text) {
  return Array.from({ length: text.length }, (_, i) => foldCase(text[i]));
}
function segmentAt(segment, text, at) {
  if (at + segment.length > text.length) return false;
  for (let k = 0; k < segment.length; k++) if (segment[k] !== null && segment[k] !== text[at + k]) return false;
  return true;
}
function findSegment(segment, text, from, limit) {
  for (let at = from; at + segment.length <= limit; at++) if (segmentAt(segment, text, at)) return at;
  return -1;
}
function placeSegments(segments, text, from, limit) {
  let at = from;
  for (const segment of segments) {
    const found = findSegment(segment, text, at, limit);
    if (found < 0) return -1;
    at = found + segment.length;
  }
  return at;
}
function wildcardMatches(pattern, value) {
  const segments = wildcardSegments(pattern, false), text = foldText(value);
  const first = segments[0], last = segments[segments.length - 1];
  if (segments.length === 1) return first.length === text.length && segmentAt(first, text, 0);
  const lastAt = text.length - last.length;
  if (lastAt < first.length || !segmentAt(first, text, 0) || !segmentAt(last, text, lastAt)) return false;
  return placeSegments(segments.slice(1, -1), text, first.length, lastAt) >= 0;
}
function wildcardSearch(segments, value) {
  const text = foldText(value), [first, ...rest] = segments;
  for (let at = 0; at + first.length <= text.length; at++) {
    if (!segmentAt(first, text, at)) continue;
    return placeSegments(rest, text, at + first.length, text.length) >= 0 ? at : -1;
  }
  return -1;
}
const CP1252 = ["\u20AC", "", "\u201A", "\u0192", "\u201E", "\u2026", "\u2020", "\u2021", "\u02C6", "\u2030", "\u0160", "\u2039", "\u0152", "", "\u017D", "", "", "\u2018", "\u2019", "\u201C", "\u201D", "\u2022", "\u2013", "\u2014", "\u02DC", "\u2122", "\u0161", "\u203A", "\u0153", "", "\u017E", "\u0178"];
const FUNCTION_NAMES = Object.keys(FUNCTIONS).sort();
const FUNCTION_HELP = {
  SUM: ["SUM(value1, [value2, \u2026])", "Adds numbers or ranges."],
  AVERAGE: ["AVERAGE(value1, [value2, \u2026])", "Returns the arithmetic mean."],
  COUNT: ["COUNT(value1, [value2, \u2026])", "Counts numeric values."],
  COUNTA: ["COUNTA(value1, [value2, \u2026])", "Counts non-empty values."],
  COUNTIF: ["COUNTIF(range, criterion)", "Counts cells matching a condition."],
  COUNTIFS: ["COUNTIFS(range1, criterion1, \u2026)", "Counts rows matching multiple conditions."],
  SUMIF: ["SUMIF(range, criterion, [sum_range])", "Sums values matching a condition."],
  SUMIFS: ["SUMIFS(sum_range, range1, criterion1, \u2026)", "Sums values matching multiple conditions."],
  AVERAGEIF: ["AVERAGEIF(range, criterion, [average_range])", "Averages values matching a condition."],
  MIN: ["MIN(value1, [value2, \u2026])", "Returns the smallest number."],
  MAX: ["MAX(value1, [value2, \u2026])", "Returns the largest number."],
  MEDIAN: ["MEDIAN(value1, [value2, \u2026])", "Returns the median value."],
  ROUND: ["ROUND(value, places)", "Rounds a number to a specified precision."],
  ROUNDUP: ["ROUNDUP(value, places)", "Rounds a number away from zero."],
  ROUNDDOWN: ["ROUNDDOWN(value, places)", "Rounds a number toward zero."],
  IF: ["IF(condition, value_if_true, [value_if_false])", "Returns values based on a condition."],
  IFS: ["IFS(condition1, value1, [condition2, value2, \u2026])", "Tests multiple conditions in order."],
  IFERROR: ["IFERROR(value, fallback)", "Returns a fallback when a value is an error."],
  IFNA: ["IFNA(value, fallback)", "Returns a fallback for #N/A."],
  AND: ["AND(condition1, [condition2, \u2026])", "Returns TRUE when every condition is true."],
  OR: ["OR(condition1, [condition2, \u2026])", "Returns TRUE when any condition is true."],
  NOT: ["NOT(condition)", "Reverses a logical value."],
  CONCAT: ["CONCAT(value1, [value2, \u2026])", "Joins text values."],
  TEXTJOIN: ["TEXTJOIN(delimiter, ignore_empty, text1, \u2026)", "Joins text with a delimiter."],
  LEFT: ["LEFT(text, [characters])", "Returns characters from the beginning of text."],
  RIGHT: ["RIGHT(text, [characters])", "Returns characters from the end of text."],
  MID: ["MID(text, start, length)", "Returns characters from the middle of text."],
  LEN: ["LEN(text)", "Returns the number of characters."],
  TEXT: ["TEXT(value, format)", "Formats a number as text."],
  HYPERLINK: ["HYPERLINK(url, [link_label])", "Creates a clickable HTTP or HTTPS link."],
  VLOOKUP: ["VLOOKUP(search_key, range, column, [approximate])", "Looks down the first column of a range."],
  HLOOKUP: ["HLOOKUP(search_key, range, row, [approximate])", "Looks across the first row of a range."],
  INDEX: ["INDEX(reference, row, [column])", "Returns a value at a row and column."],
  MATCH: ["MATCH(search_key, range, [search_type])", "Returns the position of a matching value."],
  LOOKUP: ["LOOKUP(search_key, search_range, [result_range])", "Finds a value in a sorted range."],
  TODAY: ["TODAY()", "Returns the current date."],
  NOW: ["NOW()", "Returns the current date and time."],
  DATE: ["DATE(year, month, day)", "Builds a date from year, month, and day."],
  YEAR: ["YEAR(date)", "Returns the year of a date."],
  MONTH: ["MONTH(date)", "Returns the month of a date."],
  DAY: ["DAY(date)", "Returns the day of the month."],
  PRODUCT: ["PRODUCT(value1, [value2, \u2026])", "Multiplies numbers or ranges."],
  ABS: ["ABS(value)", "Returns the absolute value."],
  SQRT: ["SQRT(value)", "Returns the positive square root."],
  MOD: ["MOD(dividend, divisor)", "Returns the remainder after division."],
  POWER: ["POWER(base, exponent)", "Raises a number to a power."],
  STDEV: ["STDEV(value1, [value2, \u2026])", "Estimates sample standard deviation."],
  VAR: ["VAR(value1, [value2, \u2026])", "Estimates sample variance."],
  RANK: ["RANK(value, range, [ascending])", "Returns a value\u2019s rank in a range."],
  LARGE: ["LARGE(range, rank)", "Returns the nth largest value."],
  SWITCH: ["SWITCH(expression, case1, value1, [default])", "Matches an expression to cases."],
  UPPER: ["UPPER(text)", "Converts text to uppercase."],
  LOWER: ["LOWER(text)", "Converts text to lowercase."],
  TRIM: ["TRIM(text)", "Removes repeated and surrounding spaces."],
  SUBSTITUTE: ["SUBSTITUTE(text, old_text, new_text, [instance])", "Replaces matching text."],
  CHOOSE: ["CHOOSE(index, choice1, [choice2, \u2026])", "Returns a choice by numeric index."],
  WEEKDAY: ["WEEKDAY(date, [type])", "Returns the weekday number."],
  EDATE: ["EDATE(start_date, months)", "Moves a date by a number of months."],
  DATEDIF: ["DATEDIF(start_date, end_date, unit)", "Returns the difference between two dates."]
};
function functionHelp(name) {
  return FUNCTION_HELP[name] || [`${name}(value, \u2026)`, "Spreadsheet function."];
}
function readableInk(hex) {
  let h = String(hex || "").replace("#", "");
  if (h.length === 3 || h.length === 4) h = h.slice(0, 3).split("").map((x) => x + x).join("");
  if (h.length < 6) return "";
  const lin = (v) => {
    v /= 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  const L = 0.2126 * lin(parseInt(h.slice(0, 2), 16)) + 0.7152 * lin(parseInt(h.slice(2, 4), 16)) + 0.0722 * lin(parseInt(h.slice(4, 6), 16));
  return L > 0.36 ? "#1b1b1f" : "#f4f4f5";
}
export {
  CellError,
  ERR,
  EvaluationBudget,
  FUNCTIONS,
  FUNCTION_NAMES,
  HyperlinkValue,
  colToLetter,
  displayValue,
  fmtGeneral,
  formulaReferences,
  functionHelp,
  isErr,
  isMatrix,
  letterToCol,
  makeEngine,
  parseFormula,
  parseRef,
  rcToRef,
  readableInk,
  safeHyperlinkUrl,
  serializeAst,
  shiftFormulaReferences,
  tokenize,
  unwrapParens
};
