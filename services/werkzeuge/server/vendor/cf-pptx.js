// Aus Cloudflare OS übernommen (Apache-2.0), https://github.com/cloudflare/cloudflare-os
// Quelle: packages/bundled-blueprints/libraries/pptx/src/pptx.ts und libraries/zip/src/zip.ts @ 19ad1723e2
// Von TypeScript nach JavaScript gebündelt (esbuild), sonst unverändert. Siehe NOTICE.
// ../../../../.scratch/cfos/lib/zip/src/zip.ts
var encoder = new TextEncoder();
var UTF8_DATA_DESCRIPTOR_FLAGS = 2056;
var DEFLATE_METHOD = 8;
var DOS_TIME = 0;
var DOS_DATE = 33;
var CRC32_TABLE = new Uint32Array(256);
for (let i = 0; i < CRC32_TABLE.length; ++i) {
  let value = i;
  for (let bit = 0; bit < 8; ++bit) {
    value = value & 1 ? 3988292384 ^ value >>> 1 : value >>> 1;
  }
  CRC32_TABLE[i] = value >>> 0;
}
function crc32(bytes, previous = 0) {
  let value = (previous ^ 4294967295) >>> 0;
  for (let i = 0; i < bytes.length; ++i) value = CRC32_TABLE[(value ^ bytes[i]) & 255] ^ value >>> 8;
  return (value ^ 4294967295) >>> 0;
}
function record(size, write) {
  const bytes = new Uint8Array(size);
  write(new DataView(bytes.buffer));
  return bytes;
}
function localHeader(nameLength) {
  return record(30, (view) => {
    view.setUint32(0, 67324752, true);
    view.setUint16(4, 20, true);
    view.setUint16(6, UTF8_DATA_DESCRIPTOR_FLAGS, true);
    view.setUint16(8, DEFLATE_METHOD, true);
    view.setUint16(10, DOS_TIME, true);
    view.setUint16(12, DOS_DATE, true);
    view.setUint16(26, nameLength, true);
  });
}
function dataDescriptor(crc, compressedSize, uncompressedSize) {
  return record(16, (view) => {
    view.setUint32(0, 134695760, true);
    view.setUint32(4, crc, true);
    view.setUint32(8, compressedSize, true);
    view.setUint32(12, uncompressedSize, true);
  });
}
function centralHeader(entry) {
  return record(46, (view) => {
    view.setUint32(0, 33639248, true);
    view.setUint16(4, 20, true);
    view.setUint16(6, 20, true);
    view.setUint16(8, UTF8_DATA_DESCRIPTOR_FLAGS, true);
    view.setUint16(10, DEFLATE_METHOD, true);
    view.setUint16(12, DOS_TIME, true);
    view.setUint16(14, DOS_DATE, true);
    view.setUint32(16, entry.crc, true);
    view.setUint32(20, entry.compressedSize, true);
    view.setUint32(24, entry.uncompressedSize, true);
    view.setUint16(28, entry.name.length, true);
    view.setUint32(42, entry.localOffset, true);
  });
}
function endOfCentralDirectory(entryCount, centralSize, centralOffset) {
  return record(22, (view) => {
    view.setUint32(0, 101010256, true);
    view.setUint16(8, entryCount, true);
    view.setUint16(10, entryCount, true);
    view.setUint32(12, centralSize, true);
    view.setUint32(16, centralOffset, true);
  });
}
function byteStream(data) {
  if (typeof data !== "string") return data;
  return new ReadableStream({
    start(controller) {
      controller.enqueue(encoder.encode(data));
      controller.close();
    }
  });
}
async function* generateZip(entries) {
  const centralEntries = [];
  let offset = 0;
  const emit = (bytes) => {
    offset += bytes.byteLength;
    return bytes;
  };
  for (const { name: rawName, data } of entries) {
    const name = encoder.encode(rawName);
    const localOffset = offset;
    yield emit(localHeader(name.byteLength));
    yield emit(name);
    let crc = 0;
    let compressedSize = 0;
    let uncompressedSize = 0;
    const measured = byteStream(data).pipeThrough(new TransformStream({
      transform(chunk, controller) {
        uncompressedSize += chunk.byteLength;
        crc = crc32(chunk, crc);
        controller.enqueue(chunk);
      }
    }));
    for await (const chunk of measured.pipeThrough(new CompressionStream("deflate-raw"))) {
      compressedSize += chunk.byteLength;
      yield emit(chunk);
    }
    yield emit(dataDescriptor(crc, compressedSize, uncompressedSize));
    centralEntries.push({ name, crc, compressedSize, uncompressedSize, localOffset });
  }
  const centralOffset = offset;
  for (const entry of centralEntries) {
    yield emit(centralHeader(entry));
    yield emit(entry.name);
  }
  yield emit(endOfCentralDirectory(centralEntries.length, offset - centralOffset, centralOffset));
}
function createZip(entries) {
  const iterator = generateZip(entries);
  return new ReadableStream({
    async pull(controller) {
      const result = await iterator.next();
      if (result.done) controller.close();
      else controller.enqueue(result.value);
    },
    // Settles once the generator has finished closing; the stream's `cancel` contract is
    // `Promise<void>`. `reason` keeps the stream API's own (untyped) parameter type, which is what
    // the generator's `return` takes.
    async cancel(reason) {
      await iterator.return(reason);
    }
  });
}

// ../../../../.scratch/cfos/lib/pptx/src/pptx.ts
var encoder2 = new TextEncoder();
var PML_NS = "http://schemas.openxmlformats.org/presentationml/2006/main";
var DML_NS = "http://schemas.openxmlformats.org/drawingml/2006/main";
var REL_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
var PACKAGE_REL_NS = "http://schemas.openxmlformats.org/package/2006/relationships";
var CONTENT_TYPE_NS = "http://schemas.openxmlformats.org/package/2006/content-types";
var SLIDE_WIDTH = 12192e3;
var SLIDE_HEIGHT = 6858e3;
var PX_TO_EMU = 10160;
var PX_TO_LINE_EMU = PX_TO_EMU;
var PX_TO_POINT = PX_TO_EMU / 12700;
var MAX_DRAWING_COORDINATE = 2147483647;
var ARIAL_ASCENT = 0.905;
var ARIAL_DESCENT = 0.212;
var ARIAL_LINE_HEIGHT = 1.15;
var PPT_SINGLE_LINE = 1.2;
var INHERITED_LINE_HEIGHT = 1.4;
var PPT_EXTRA_LEADING_ABOVE = 0.2;
var BULLET_DOT = 6;
var ARIAL_BULLET_DISC = 0.2476;
var MIN_FONT_SCALE = 0.6;
var MAX_SLIDES = 500;
var MAX_BLOCKS_PER_SLIDE = 1e3;
var MAX_TOTAL_BLOCKS = 1e4;
var MAX_ADAPTED_BLOCKS_PER_SLIDE = 2e3;
var MAX_TOTAL_ADAPTED_BLOCKS = 2e4;
var MAX_TEXT_LENGTH = 1e6;
var MAX_TOTAL_TEXT_LENGTH = 8e6;
var MAX_LINE_BREAKS = 1e4;
var MAX_TOTAL_LINE_BREAKS = 5e4;
var MAX_HIGHLIGHT_TERMS = 128;
var MAX_HIGHLIGHT_WORK = 8e6;
var MAX_TOTAL_HIGHLIGHT_WORK = 32e6;
var MAX_HIGHLIGHT_TRANSITIONS = 4096;
var MAX_TOTAL_HIGHLIGHT_TRANSITIONS = 32768;
var TEXT_CHUNK_SIZE = 64 * 1024;
var MAX_MEDIA_COUNT = 1024;
var MAX_MEDIA_ENCODED_BYTES = 24 * 1024 * 1024;
var MAX_TOTAL_MEDIA_ENCODED_BYTES = 48 * 1024 * 1024;
var MAX_MEDIA_DECODED_BYTES = 16 * 1024 * 1024;
var MAX_TOTAL_MEDIA_DECODED_BYTES = 32 * 1024 * 1024;
var MAX_IMAGE_DIMENSION = 8192;
var MAX_IMAGE_PIXELS = 16777216;
var MAX_TOTAL_IMAGE_PIXELS = 67108864;
var COLORS = {
  page: "F5F1EB",
  surface: "FFF9EF",
  surfaceSoft: "FFF4E6",
  text: "2B0B05",
  muted: "7B6254",
  subtle: "A89082",
  border: "EAD6C4",
  borderLight: "F2E3D5",
  orange: "FF5F2E",
  ruby: "FF6633",
  tangerine: "F6821F",
  mango: "FBAD41"
};
var HIGHLIGHT_COLOR = { rgb: COLORS.orange, alpha: 1 };
function normalizeXml(value) {
  const input = String(value ?? "");
  const parts = [];
  let start = 0;
  for (let i = 0; i < input.length; ++i) {
    const code = input.charCodeAt(i);
    if (code === 9 || code === 10 || code >= 32 && code <= 55295 || code >= 57344 && code <= 65533) continue;
    if (code >= 55296 && code <= 56319) {
      const low = input.charCodeAt(i + 1);
      if (low >= 56320 && low <= 57343) {
        ++i;
        continue;
      }
    }
    parts.push(input.slice(start, i));
    if (code === 13) {
      parts.push("\n");
      if (input.charCodeAt(i + 1) === 10) ++i;
    } else {
      parts.push("\uFFFD");
    }
    start = i + 1;
  }
  if (start === 0) return input;
  parts.push(input.slice(start));
  return parts.join("");
}
function xmlAttribute(value) {
  return normalizeXml(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}
function* escapedText(value) {
  let start = 0;
  for (let i = 0; i < value.length; ++i) {
    const code = value.charCodeAt(i);
    if (code !== 38 && code !== 60 && code !== 62) continue;
    if (i > start) yield value.slice(start, i);
    yield code === 38 ? "&amp;" : code === 60 ? "&lt;" : "&gt;";
    start = i + 1;
  }
  if (start < value.length) yield value.slice(start);
}
function textStream(generator) {
  return new ReadableStream({
    pull(controller) {
      const parts = [];
      let length = 0;
      while (length < TEXT_CHUNK_SIZE) {
        const result = generator.next();
        if (result.done) {
          if (parts.length) controller.enqueue(encoder2.encode(parts.join("")));
          controller.close();
          return;
        }
        parts.push(result.value);
        length += result.value.length;
      }
      controller.enqueue(encoder2.encode(parts.join("")));
    },
    cancel(reason) {
      generator.return(reason);
    }
  }, { highWaterMark: 0 });
}
function primitiveNumber(value) {
  if (typeof value !== "number" && typeof value !== "string") return NaN;
  if (typeof value === "string" && value.trim() === "") return NaN;
  return Number(value);
}
function numberOr(value, fallback, minimum = -Infinity, maximum = Infinity) {
  const number = primitiveNumber(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.max(minimum, Math.min(maximum, number));
}
function cssNumber(value, fallback, minimum, maximum) {
  if (!value) return fallback;
  return numberOr(value, fallback, minimum, maximum);
}
function opacity(value, fallback = 1) {
  return numberOr(value, fallback, 0, 1);
}
function positionPixels(value, fallback = 0) {
  return numberOr(
    value,
    fallback,
    -MAX_DRAWING_COORDINATE / PX_TO_EMU,
    MAX_DRAWING_COORDINATE / PX_TO_EMU
  );
}
function sizePixels(value, fallback) {
  return numberOr(value, fallback, 0, MAX_DRAWING_COORDINATE / PX_TO_EMU);
}
function emuPosition(value) {
  return Math.max(
    -MAX_DRAWING_COORDINATE,
    Math.min(MAX_DRAWING_COORDINATE, Math.round(value * PX_TO_EMU))
  );
}
function emuSize(value) {
  return Math.max(1, Math.min(MAX_DRAWING_COORDINATE, Math.round(Math.max(0, value) * PX_TO_EMU)));
}
function emuLength(value) {
  return Math.max(0, Math.min(MAX_DRAWING_COORDINATE, Math.round(Math.max(0, value) * PX_TO_EMU)));
}
function boxFromPixels(x, y, width, height) {
  return {
    x: emuPosition(positionPixels(x)),
    y: emuPosition(positionPixels(y)),
    width: emuSize(sizePixels(width, 1)),
    height: emuSize(sizePixels(height, 1))
  };
}
function blockBox(block, defaultWidth, defaultHeight) {
  return boxFromPixels(
    positionPixels(block.x),
    positionPixels(block.y),
    sizePixels(block.w, defaultWidth),
    sizePixels(block.h, defaultHeight)
  );
}
var NAMED_COLORS = {
  black: "000000",
  silver: "C0C0C0",
  gray: "808080",
  grey: "808080",
  white: "FFFFFF",
  maroon: "800000",
  red: "FF0000",
  purple: "800080",
  fuchsia: "FF00FF",
  magenta: "FF00FF",
  green: "008000",
  lime: "00FF00",
  olive: "808000",
  yellow: "FFFF00",
  navy: "000080",
  blue: "0000FF",
  teal: "008080",
  aqua: "00FFFF",
  cyan: "00FFFF",
  orange: "FFA500"
};
function parseCssColor(input) {
  const lower = input.toLowerCase();
  if (lower === "transparent") return null;
  if (Object.hasOwn(NAMED_COLORS, lower)) return { rgb: NAMED_COLORS[lower], alpha: 1 };
  const hex = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/.exec(lower);
  if (hex) {
    const digits = hex[1].length <= 4 ? hex[1].replace(/./g, "$&$&") : hex[1];
    return {
      rgb: digits.slice(0, 6).toUpperCase(),
      alpha: digits.length === 8 ? parseInt(digits.slice(6), 16) / 255 : 1
    };
  }
  const functional = /^rgba?\(([^()]*)\)$/.exec(lower);
  if (!functional) return void 0;
  const parts = functional[1].trim().split(/\s*[,/]\s*|\s+/);
  if (parts.length !== 3 && parts.length !== 4) return void 0;
  const channels = parts.map((part, index) => {
    const percent = part.endsWith("%");
    const number = Number(percent ? part.slice(0, -1) : part);
    const maximum = index === 3 ? 1 : 255;
    return Math.max(0, Math.min(maximum, percent ? number / 100 * maximum : number));
  });
  if (channels.some(Number.isNaN)) return void 0;
  return {
    rgb: channels.slice(0, 3).map((channel) => Math.round(channel).toString(16).padStart(2, "0")).join("").toUpperCase(),
    alpha: channels.length === 4 ? channels[3] : 1
  };
}
function parseColor(value, fallback = null) {
  let input = typeof value === "string" ? value.trim() : "";
  if (!input && fallback) input = fallback;
  const color = parseCssColor(input);
  if (color !== void 0) return color;
  return fallback && input !== fallback ? parseColor(fallback) : null;
}
function solidFill(color, shapeOpacity = 1) {
  if (!color) return "<a:noFill/>";
  const alpha = Math.round(opacity(shapeOpacity) * color.alpha * 1e5);
  const alphaXml = alpha === 1e5 ? "" : `<a:alpha val="${alpha}"/>`;
  return `<a:solidFill><a:srgbClr val="${color.rgb}">${alphaXml}</a:srgbClr></a:solidFill>`;
}
function lineXml(color, widthPixels = 0, dashed = false, shapeOpacity = 1, arrow = false, join = "") {
  const width = Math.max(0, Math.min(
    MAX_DRAWING_COORDINATE,
    Math.round(numberOr(widthPixels, 0, 0, 1e3) * PX_TO_LINE_EMU)
  ));
  if (!color || width === 0) return "<a:ln><a:noFill/></a:ln>";
  let xml = `<a:ln w="${width}" cap="rnd">${solidFill(color, shapeOpacity)}`;
  if (dashed) {
    const dash = Math.min(MAX_DRAWING_COORDINATE, Math.round(6 / (width / PX_TO_LINE_EMU) * 1e5));
    xml += `<a:custDash><a:ds d="${dash}" sp="${dash}"/></a:custDash>`;
  } else {
    xml += '<a:prstDash val="solid"/>';
  }
  xml += join;
  if (arrow) xml += '<a:headEnd type="none"/><a:tailEnd type="triangle" w="lg" len="lg"/>';
  return xml + "</a:ln>";
}
function gradientFill(stops, angle = 0, shapeOpacity = 1) {
  let xml = '<a:gradFill rotWithShape="1"><a:gsLst>';
  for (const stop of stops) {
    const color = parseColor(stop.color, "#000000");
    const alpha = Math.round(opacity(shapeOpacity) * color.alpha * 1e5);
    xml += `<a:gs pos="${stop.position}"><a:srgbClr val="${color.rgb}">`;
    if (alpha !== 1e5) xml += `<a:alpha val="${alpha}"/>`;
    xml += "</a:srgbClr></a:gs>";
  }
  return xml + `</a:gsLst><a:lin ang="${angle}" scaled="1"/></a:gradFill>`;
}
function presetGeometry(preset, radius, width, height) {
  if (preset !== "roundRect") return `<a:prstGeom prst="${preset}"><a:avLst/></a:prstGeom>`;
  const shortSide = Math.max(1, Math.min(width, height));
  const adjustment = Math.round(Math.max(0, Math.min(5e4, radius / shortSide * 1e5)));
  return `<a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val ${adjustment}"/></a:avLst></a:prstGeom>`;
}
function transformXml(box, extra = "") {
  return `<a:xfrm${extra}><a:off x="${box.x}" y="${box.y}"/><a:ext cx="${box.width}" cy="${box.height}"/></a:xfrm>`;
}
function nextShapeId(state) {
  return state.nextShapeId++;
}
function shapeXml(state, name, box, options = {}) {
  const id = nextShapeId(state);
  const preset = options.preset || "rect";
  const fill = options.fill === void 0 ? "<a:noFill/>" : options.fill;
  const line = options.line || "<a:ln><a:noFill/></a:ln>";
  const descr = options.descr == null ? "" : ` descr="${xmlAttribute(options.descr)}"`;
  return `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${xmlAttribute(name)}"${descr}/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr>${transformXml(box)}${presetGeometry(preset, options.radius || 0, box.width / PX_TO_EMU, box.height / PX_TO_EMU)}${fill}${line}</p:spPr></p:sp>`;
}
function* linesOf(text) {
  let start = 0;
  while (true) {
    const end = text.indexOf("\n", start);
    if (end < 0) {
      yield text.slice(start);
      return;
    }
    yield text.slice(start, end);
    start = end + 1;
  }
}
function fontSizeHundredths(pixels) {
  return Math.max(100, Math.min(
    4e5,
    Math.round(cssNumber(pixels, 12, 1, 1e3) * PX_TO_POINT * 100)
  ));
}
function letterSpacingHundredths(value, fontPixels) {
  if (typeof value === "number") {
    return Math.round(numberOr(value, 0, -50, 50) * PX_TO_POINT * 100);
  }
  if (typeof value !== "string") return 0;
  const match = /^\s*(-?(?:\d+(?:\.\d*)?|\.\d+))\s*(em|px)\s*$/i.exec(value);
  if (!match) return 0;
  const amount = Number(match[1]);
  const points = match[2].toLowerCase() === "em" ? amount * fontPixels * PX_TO_POINT : amount * PX_TO_POINT;
  return Math.round(Math.max(-40, Math.min(40, points)) * 100);
}
function runProperties(style, colorOverride) {
  const color = colorOverride || style.color;
  const size = fontSizeHundredths(style.fontSize);
  const bold = isBold(style.weight) ? ' b="1"' : ' b="0"';
  const spacing = letterSpacingHundredths(style.letterSpacing, cssNumber(style.fontSize, 12, 1, 1e3));
  const spacingXml = spacing ? ` spc="${spacing}"` : "";
  const latin = /^[A-Za-z0-9 -]{1,64}$/.test(style.fontFamily ?? "") ? style.fontFamily : "Arial";
  return `lang="en-US" sz="${size}"${bold}${spacingXml} dirty="0">${solidFill(color)}<a:latin typeface="${latin}"/><a:ea typeface="Arial"/><a:cs typeface="Arial"/>`;
}
function parseHighlightTerms(value, label) {
  const terms = /* @__PURE__ */ new Set();
  let entries = 0;
  for (let start = 0; start <= value.length; ++entries) {
    if (entries === MAX_HIGHLIGHT_TERMS) {
      throw new Error(`${label} has too many comma-separated title highlight entries (maximum ${MAX_HIGHLIGHT_TERMS}).`);
    }
    let end = value.indexOf(",", start);
    if (end < 0) end = value.length;
    if (end > start) {
      const term = value.slice(start, end).trim();
      if (term) terms.add(term);
    }
    start = end + 1;
  }
  return [...terms];
}
function highlightMarks(text, terms, label, limits) {
  const work = text.length * terms.length;
  if (work > MAX_HIGHLIGHT_WORK) {
    throw new Error(`${label} title highlights are too complex for PowerPoint export.`);
  }
  limits.totalHighlightWork += work;
  if (limits.totalHighlightWork > MAX_TOTAL_HIGHLIGHT_WORK) {
    throw new Error("Deck title highlights are too complex for PowerPoint export.");
  }
  const marks = new Uint8Array(text.length);
  for (const term of terms) {
    for (let found = text.indexOf(term); found >= 0; found = text.indexOf(term, found + term.length)) {
      const end = found + term.length;
      let marked = false;
      for (let i = found; i < end && !marked; ++i) marked = marks[i] === 1;
      if (!marked) marks.fill(1, found, end);
    }
  }
  let transitions = 0;
  for (let i = 1; i < text.length; ++i) {
    if (marks[i] !== marks[i - 1] && text.charCodeAt(i) !== 10 && text.charCodeAt(i - 1) !== 10) {
      ++transitions;
    }
  }
  if (transitions > MAX_HIGHLIGHT_TRANSITIONS) {
    throw new Error(`${label} title highlights would create too many PowerPoint text runs (maximum ${MAX_HIGHLIGHT_TRANSITIONS} transitions).`);
  }
  limits.totalHighlightTransitions += transitions;
  if (limits.totalHighlightTransitions > MAX_TOTAL_HIGHLIGHT_TRANSITIONS) {
    throw new Error(`Deck title highlights would create too many PowerPoint text runs (maximum ${MAX_TOTAL_HIGHLIGHT_TRANSITIONS} transitions total).`);
  }
  return marks;
}
function bulletSizePercent(style) {
  const fontSize = cssNumber(style.fontSize, 12, 1, 1e3);
  return Math.round(Math.max(25, Math.min(400, BULLET_DOT / ARIAL_BULLET_DISC / fontSize * 100))) * 1e3;
}
function* paragraphXml(text, style, options = {}) {
  const alignment = { left: "l", center: "ctr", right: "r" }[style.align ?? ""] || "l";
  const lineSpacing = Math.round(cssNumber(style.lineHeight, 1.2, 0.5, 4) / PPT_SINGLE_LINE * 1e5);
  let properties = `<a:pPr algn="${alignment}" fontAlgn="base"`;
  if (options.bullet) properties += ` marL="${Math.round(18 * PX_TO_EMU)}" indent="-${Math.round(18 * PX_TO_EMU)}"`;
  properties += `><a:lnSpc><a:spcPct val="${lineSpacing}"/></a:lnSpc>`;
  if (options.spacingAfter) {
    properties += `<a:spcAft><a:spcPts val="${Math.round(options.spacingAfter * PX_TO_POINT * 100)}"/></a:spcAft>`;
  }
  if (options.bullet) {
    properties += `<a:buClr><a:srgbClr val="${COLORS.tangerine}"/></a:buClr><a:buSzPct val="${bulletSizePercent(style)}"/><a:buFont typeface="Arial"/><a:buChar char="&#x2022;"/>`;
  } else {
    properties += "<a:buNone/>";
  }
  properties += "</a:pPr>";
  yield `<a:p>${properties}`;
  const marks = options.highlightMarks;
  const normalRun = `<a:r><a:rPr ${runProperties(style)}</a:rPr><a:t xml:space="preserve">`;
  const highlightRun = marks ? `<a:r><a:rPr ${runProperties(style, options.highlightColor || HIGHLIGHT_COLOR)}</a:rPr><a:t xml:space="preserve">` : normalRun;
  const breakXml = `<a:br><a:rPr ${runProperties(style)}</a:rPr></a:br>`;
  let start = 0;
  for (let end = 0; end <= text.length; ++end) {
    const lineBreak = end === text.length || text.charCodeAt(end) === 10;
    if (!lineBreak && (!marks || marks[end] === marks[start])) continue;
    if (end > start) {
      yield marks && marks[start] ? highlightRun : normalRun;
      yield* escapedText(text.slice(start, end));
      yield "</a:t></a:r>";
    }
    if (lineBreak && end < text.length) yield breakXml;
    start = lineBreak ? end + 1 : end;
  }
  yield `<a:endParaRPr ${runProperties(style)}</a:endParaRPr></a:p>`;
}
function autofitXml(autofit) {
  if (autofit === "grow") return "<a:spAutoFit/>";
  if (typeof autofit !== "number") return "<a:noAutofit/>";
  const scale = Math.round(Math.max(MIN_FONT_SCALE, Math.min(1, autofit)) * 1e5);
  return scale === 1e5 ? "<a:normAutofit/>" : `<a:normAutofit fontScale="${scale}"/>`;
}
function firstBaselineShift(style, anchor) {
  const fontSize = cssNumber(style.fontSize, 12, 1, 1e3);
  const lineHeight = cssNumber(style.lineHeight, 1.2, 0.5, 4);
  const singleHalfLeading = (1 - ARIAL_ASCENT - ARIAL_DESCENT) / 2;
  if (anchor === "ctr") return (singleHalfLeading + (lineHeight - 1) / 2) * fontSize;
  return (singleHalfLeading + PPT_EXTRA_LEADING_ABOVE * (lineHeight - 1)) * fontSize;
}
function cssBaseline(fontSize, lineHeight) {
  return ((lineHeight - ARIAL_ASCENT - ARIAL_DESCENT) / 2 + ARIAL_ASCENT) * fontSize;
}
function* textShapeXml(state, name, box, style, source, options = {}) {
  const id = nextShapeId(state);
  const descr = options.descr == null ? "" : ` descr="${xmlAttribute(options.descr)}"`;
  const preset = options.preset || "rect";
  const fill = options.fill === void 0 ? "<a:noFill/>" : options.fill;
  const line = options.line || "<a:ln><a:noFill/></a:ln>";
  const insets = { ...options.insets };
  const anchor = options.anchor === "middle" ? "ctr" : options.anchor === "bottom" ? "b" : "t";
  const shift = firstBaselineShift(style, anchor);
  if (options.fill === void 0 && options.line === void 0) {
    box = { ...box, y: emuPosition(box.y / PX_TO_EMU - shift) };
  } else if (anchor === "ctr") {
    if (shift > 0) insets.bottom = (insets.bottom || 0) + 2 * shift;
    else insets.top = (insets.top || 0) - 2 * shift;
  } else if (anchor === "t") {
    insets.top = Math.max(0, (insets.top || 0) - shift);
  } else {
    insets.bottom = Math.max(0, (insets.bottom || 0) + shift);
  }
  const wrap = options.wrap === false ? "none" : "square";
  const nonVisual = options.title ? '<p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="title"/></p:nvPr>' : '<p:cNvSpPr txBox="1"/><p:nvPr/>';
  yield `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${xmlAttribute(name)}"${descr}/>` + nonVisual + "</p:nvSpPr><p:spPr>" + transformXml(box) + presetGeometry(preset, options.radius || 0, box.width / PX_TO_EMU, box.height / PX_TO_EMU) + fill + line + `</p:spPr><p:txBody><a:bodyPr wrap="${wrap}" anchor="${anchor}" lIns="${emuLength(insets.left || 0)}" rIns="${emuLength(insets.right || 0)}" tIns="${emuLength(insets.top || 0)}" bIns="${emuLength(insets.bottom || 0)}">${autofitXml(options.autofit)}</a:bodyPr><a:lstStyle/>`;
  if (source.items) {
    for (let i = 0; i < source.items.length; ++i) {
      yield* paragraphXml(source.items[i], style, {
        bullet: true,
        spacingAfter: i + 1 < source.items.length ? source.spacingAfter : 0
      });
    }
    if (!source.items.length) yield* paragraphXml("", style);
  } else {
    yield* paragraphXml(source.text ?? "", style, { highlightMarks: source.highlightMarks, highlightColor: source.highlightColor });
  }
  yield "</p:txBody></p:sp>";
}
function boundedText(value, label, limits, maximum = MAX_TEXT_LENGTH) {
  let text = "";
  if (typeof value === "string") text = value;
  else if (typeof value === "number" || typeof value === "boolean") text = String(value);
  if (text.length > maximum) {
    throw new Error(`${label} is too long for PowerPoint export (${text.length} characters; maximum ${maximum}).`);
  }
  limits.totalText += text.length;
  if (limits.totalText > MAX_TOTAL_TEXT_LENGTH) {
    throw new Error(`Deck text is too large for PowerPoint export (maximum ${MAX_TOTAL_TEXT_LENGTH} characters total).`);
  }
  let lineBreaks = 0;
  for (let i = 0; i < text.length; ++i) {
    if (text.charCodeAt(i) === 13) {
      ++lineBreaks;
      if (text.charCodeAt(i + 1) === 10) ++i;
    } else if (text.charCodeAt(i) === 10) {
      ++lineBreaks;
    }
  }
  if (lineBreaks > MAX_LINE_BREAKS) {
    throw new Error(`${label} has too many line breaks for PowerPoint export (maximum ${MAX_LINE_BREAKS}).`);
  }
  limits.totalLineBreaks += lineBreaks;
  if (limits.totalLineBreaks > MAX_TOTAL_LINE_BREAKS) {
    throw new Error(`Deck text has too many line breaks for PowerPoint export (maximum ${MAX_TOTAL_LINE_BREAKS} total).`);
  }
  return normalizeXml(text);
}
function sourceScalar(value) {
  return typeof value === "string" || typeof value === "number" || typeof value === "boolean" ? value : void 0;
}
function decodedBase64Length(payload) {
  if (!payload || payload.length % 4 !== 0) return null;
  const padding = payload.endsWith("==") ? 2 : payload.endsWith("=") ? 1 : 0;
  return payload.length / 4 * 3 - padding;
}
var BASE64_VALUES = new Int16Array(128).fill(-1);
for (let i = 0; i < 26; ++i) {
  BASE64_VALUES[65 + i] = i;
  BASE64_VALUES[97 + i] = 26 + i;
}
for (let i = 0; i < 10; ++i) BASE64_VALUES[48 + i] = 52 + i;
BASE64_VALUES[43] = 62;
BASE64_VALUES[47] = 63;
function decodeBase64(payload, length) {
  const bytes = new Uint8Array(length);
  let output = 0;
  for (let offset = 0; offset < payload.length; offset += 4) {
    const a = BASE64_VALUES[payload.charCodeAt(offset)];
    const b = BASE64_VALUES[payload.charCodeAt(offset + 1)];
    const thirdPadding = payload[offset + 2] === "=";
    const fourthPadding = payload[offset + 3] === "=";
    const c = thirdPadding ? 0 : BASE64_VALUES[payload.charCodeAt(offset + 2)];
    const d = fourthPadding ? 0 : BASE64_VALUES[payload.charCodeAt(offset + 3)];
    if (a < 0 || b < 0 || c < 0 || d < 0 || thirdPadding && !fourthPadding || offset + 4 !== payload.length && (thirdPadding || fourthPadding) || thirdPadding && (b & 15) !== 0 || fourthPadding && !thirdPadding && (c & 3) !== 0) {
      return null;
    }
    const value = a << 18 | b << 12 | c << 6 | d;
    if (output < length) bytes[output++] = value >>> 16;
    if (output < length) bytes[output++] = value >>> 8 & 255;
    if (output < length) bytes[output++] = value & 255;
  }
  return output === length ? bytes : null;
}
function readUint32(bytes, offset) {
  return bytes[offset] * 16777216 + (bytes[offset + 1] << 16) + (bytes[offset + 2] << 8) + bytes[offset + 3] >>> 0;
}
function pngDimensions(bytes) {
  const signature = [137, 80, 78, 71, 13, 10, 26, 10];
  if (bytes.length < 24 || !signature.every((value, index) => bytes[index] === value)) return null;
  let dimensions = null;
  let sawImageData = false;
  let offset = 8;
  while (offset + 12 <= bytes.length) {
    const length = readUint32(bytes, offset);
    const dataEnd = offset + 8 + length;
    if (dataEnd + 4 > bytes.length) return null;
    if (crc32(bytes.subarray(offset + 4, dataEnd)) !== readUint32(bytes, dataEnd)) return null;
    const type = String.fromCharCode(bytes[offset + 4], bytes[offset + 5], bytes[offset + 6], bytes[offset + 7]);
    if (offset === 8) {
      if (type !== "IHDR" || length !== 13) return null;
      const width = readUint32(bytes, offset + 8);
      const height = readUint32(bytes, offset + 12);
      if (!width || !height) return null;
      dimensions = { width, height };
    } else if (type === "IDAT") {
      sawImageData ||= length > 0;
    } else if (type === "IEND") {
      return length === 0 && sawImageData && dataEnd + 4 === bytes.length ? dimensions : null;
    }
    offset = dataEnd + 4;
  }
  return null;
}
function jpegDimensions(bytes) {
  if (bytes.length < 4 || bytes[0] !== 255 || bytes[1] !== 216 || bytes[2] !== 255 || bytes[bytes.length - 2] !== 255 || bytes[bytes.length - 1] !== 217) return null;
  const startOfFrame = /* @__PURE__ */ new Set([
    192,
    193,
    194,
    195,
    197,
    198,
    199,
    201,
    202,
    203,
    205,
    206,
    207
  ]);
  let dimensions = null;
  let sawScanData = false;
  let offset = 2;
  while (offset < bytes.length) {
    if (bytes[offset] !== 255) return null;
    while (offset < bytes.length && bytes[offset] === 255) ++offset;
    if (offset >= bytes.length) return null;
    const marker = bytes[offset++];
    if (marker === 217) {
      return dimensions && sawScanData && offset === bytes.length ? dimensions : null;
    }
    if (marker === 0 || marker === 216) return null;
    if (marker === 1 || marker >= 208 && marker <= 215) continue;
    if (offset + 1 >= bytes.length) return null;
    const segmentLength = bytes[offset] << 8 | bytes[offset + 1];
    if (segmentLength < 2 || offset + segmentLength > bytes.length) return null;
    if (startOfFrame.has(marker)) {
      if (dimensions || segmentLength < 8) return null;
      const height = bytes[offset + 3] << 8 | bytes[offset + 4];
      const width = bytes[offset + 5] << 8 | bytes[offset + 6];
      if (!width || !height) return null;
      dimensions = { width, height };
    }
    if (marker === 218) {
      offset += segmentLength;
      let scanBytes = 0;
      while (offset < bytes.length) {
        if (bytes[offset] !== 255) {
          ++scanBytes;
          ++offset;
          continue;
        }
        const markerOffset = offset;
        while (offset < bytes.length && bytes[offset] === 255) ++offset;
        if (offset >= bytes.length) return null;
        const scanMarker = bytes[offset];
        if (scanMarker === 0) {
          ++scanBytes;
          ++offset;
          continue;
        }
        if (scanMarker >= 208 && scanMarker <= 215) {
          ++offset;
          continue;
        }
        if (!scanBytes) return null;
        sawScanData = true;
        offset = markerOffset;
        break;
      }
      continue;
    }
    offset += segmentLength;
  }
  return null;
}
function addMedia(bytes, media, mediaState) {
  if (mediaState.media.length >= MAX_MEDIA_COUNT) {
    throw new Error(`Deck contains too many embedded images for PowerPoint export (maximum ${MAX_MEDIA_COUNT}).`);
  }
  const totalPixels = mediaState.totalPixels + media.pixels;
  if (totalPixels > MAX_TOTAL_IMAGE_PIXELS) {
    throw new Error(`Deck images exceed the ${MAX_TOTAL_IMAGE_PIXELS}-pixel aggregate limit.`);
  }
  mediaState.totalPixels = totalPixels;
  const entry = { ...media, index: mediaState.media.length + 1, bytes };
  mediaState.media.push(entry);
  return entry;
}
var OMITTED_IMAGE = { omitted: true };
var IMAGE_DATA_URL = /^data:image\/(png|jpeg);base64,([A-Za-z0-9+/]*={0,2})$/;
function prepareImageSource(value, label, limits, mediaState) {
  if (typeof value !== "string" || value === "") return { placeholder: "No image" };
  if (value.slice(0, 18).toLowerCase() === "data:image/svg+xml") return OMITTED_IMAGE;
  const cached = mediaState.bySource.get(value);
  if (cached) return cached;
  const result = prepareImageData(value, label, limits, mediaState);
  mediaState.bySource.set(value, result);
  return result;
}
function prepareImageData(value, label, limits, mediaState) {
  if (value.length > MAX_MEDIA_ENCODED_BYTES + 64) {
    throw new Error(`${label} exceeds the ${MAX_MEDIA_ENCODED_BYTES}-byte encoded-image limit.`);
  }
  const match = IMAGE_DATA_URL.exec(value);
  if (!match) {
    boundedText(value, label, limits);
    return { placeholder: value.startsWith("data:") ? "Unsupported or malformed image" : "Remote image not included" };
  }
  const payload = match[2];
  if (payload.length > MAX_MEDIA_ENCODED_BYTES) {
    throw new Error(`${label} exceeds the ${MAX_MEDIA_ENCODED_BYTES}-byte encoded-image limit.`);
  }
  limits.encodedBytes += payload.length;
  if (limits.encodedBytes > MAX_TOTAL_MEDIA_ENCODED_BYTES) {
    throw new Error(`Deck images exceed the ${MAX_TOTAL_MEDIA_ENCODED_BYTES}-byte aggregate encoded-image limit.`);
  }
  const decodedLength = decodedBase64Length(payload);
  if (decodedLength == null) return { placeholder: "Malformed image data" };
  if (decodedLength > MAX_MEDIA_DECODED_BYTES) {
    throw new Error(`${label} expands beyond the ${MAX_MEDIA_DECODED_BYTES}-byte decoded-image limit.`);
  }
  limits.decodedBytes += decodedLength;
  if (limits.decodedBytes > MAX_TOTAL_MEDIA_DECODED_BYTES) {
    throw new Error(`Deck images exceed the ${MAX_TOTAL_MEDIA_DECODED_BYTES}-byte aggregate decoded-image limit.`);
  }
  const bytes = decodeBase64(payload, decodedLength);
  if (!bytes) return { placeholder: "Malformed image data" };
  const mime = `image/${match[1]}`;
  const dimensions = mime === "image/png" ? pngDimensions(bytes) : jpegDimensions(bytes);
  if (!dimensions) return { placeholder: "Malformed image data" };
  if (dimensions.width > MAX_IMAGE_DIMENSION || dimensions.height > MAX_IMAGE_DIMENSION) {
    throw new Error(`${label} is ${dimensions.width} x ${dimensions.height}; each image dimension must be at most ${MAX_IMAGE_DIMENSION}px.`);
  }
  if (dimensions.width * dimensions.height > MAX_IMAGE_PIXELS) {
    throw new Error(`${label} is ${dimensions.width} x ${dimensions.height}; images may contain at most ${MAX_IMAGE_PIXELS} pixels.`);
  }
  return { media: addMedia(bytes, {
    extension: mime === "image/png" ? "png" : "jpeg",
    mime,
    aspect: dimensions.width / dimensions.height,
    pixels: dimensions.width * dimensions.height
  }, mediaState) };
}
var SVG_SCRIPT_OPEN = /<(?:[\w.-]+:)?script(?=[\s/>]|$)/gi;
var SVG_SCRIPT_CLOSE = /<\/(?:[\w.-]+:)?script\s*>/gi;
var SVG_EVENT_HANDLER = /(?<=[\s/"'])on[a-z]+\s*=\s*(?:"[^"]*(?:"|$)|'[^']*(?:'|$)|[^\s>]*)/gi;
var SVG_LINK = /(?<=[\s/"'])(?:[\w.-]+:)?(?:href|src)\s*=\s*(?:"([^"]*)(?:"|$)|'([^']*)(?:'|$)|([^\s>]*))/gi;
var SAFE_SVG_LINK = /^\s*(?:#|data:image\/)/i;
function sanitizeSvg(svg) {
  const kept = [];
  let at = 0;
  SVG_SCRIPT_OPEN.lastIndex = 0;
  for (let open = SVG_SCRIPT_OPEN.exec(svg); open; open = SVG_SCRIPT_OPEN.exec(svg)) {
    kept.push(svg.slice(at, open.index));
    const tagEnd = svg.indexOf(">", SVG_SCRIPT_OPEN.lastIndex);
    if (tagEnd < 0) {
      at = svg.length;
    } else if (svg[tagEnd - 1] === "/") {
      at = tagEnd + 1;
    } else {
      SVG_SCRIPT_CLOSE.lastIndex = tagEnd;
      at = SVG_SCRIPT_CLOSE.exec(svg) ? SVG_SCRIPT_CLOSE.lastIndex : svg.length;
    }
    SVG_SCRIPT_OPEN.lastIndex = at;
  }
  kept.push(svg.slice(at));
  return mapSvgTags(sanitizeSvgStyleSheets(kept.join(" ")), (tag) => (SVG_HREF_ANIMATION.test(tag) ? tag.replace(SVG_ATTRIBUTE_NAME, "") : tag).replace(SVG_EVENT_HANDLER, "").replace(SVG_LINK, (link, ...values) => SAFE_SVG_LINK.test(values[0] ?? values[1] ?? values[2] ?? "") ? link : "").replace(SVG_QUOTED_ATTRIBUTE, (attribute, name, double, single) => {
    const decoded = decodeXmlText(double ?? single ?? "");
    const clean = sanitizeSvgCss(decoded);
    return clean === decoded ? attribute : name + '"' + escapeXmlText(clean).replace(/"/g, "&quot;") + '"';
  }));
}
function mapSvgTags(svg, clean) {
  let out = "", at = 0;
  for (let lt = svg.indexOf("<"); lt >= 0; lt = svg.indexOf("<", at)) {
    const opaque = svg.startsWith("<!--", lt) ? "-->" : svg.startsWith("<![CDATA[", lt) ? "]]>" : null;
    if (opaque) {
      const close = svg.indexOf(opaque, lt);
      const end2 = close < 0 ? svg.length : close + opaque.length;
      out += svg.slice(at, end2);
      at = end2;
      continue;
    }
    let end = lt + 1, quote = "";
    for (; end < svg.length; end++) {
      const c = svg[end];
      if (quote) {
        if (c === quote) quote = "";
      } else if (c === '"' || c === "'") quote = c;
      else if (c === ">") break;
    }
    end = Math.min(end + 1, svg.length);
    out += svg.slice(at, lt) + clean(svg.slice(lt, end));
    at = end;
  }
  return out + svg.slice(at);
}
var SVG_HREF_ANIMATION = /^<\s*(?:[\w.-]+:)?(?:animate|set)(?=[\s/>])[\s\S]*?\sattributeName\s*=\s*["']?\s*(?:[\w.-]+:)?href\b/i;
var SVG_ATTRIBUTE_NAME = /\sattributeName\s*=\s*(?:"[^"]*"|'[^']*'|[^\s/>]+)/gi;
var SVG_STYLE_OPEN = /<(?:[\w.-]+:)?style(?=[\s/>]|$)/gi;
var SVG_STYLE_CLOSE = /<\/(?:[\w.-]+:)?style\s*>/gi;
var SVG_QUOTED_ATTRIBUTE = /(?<=[\s/"'])([\w.:-]+\s*=\s*)(?:"([^"]*)"|'([^']*)')/g;
function sanitizeSvgStyleSheets(svg) {
  let out = "", at = 0;
  SVG_STYLE_OPEN.lastIndex = 0;
  for (let open = SVG_STYLE_OPEN.exec(svg); open; open = SVG_STYLE_OPEN.exec(svg)) {
    const tagEnd = svg.indexOf(">", SVG_STYLE_OPEN.lastIndex);
    if (tagEnd < 0) break;
    if (svg[tagEnd - 1] === "/") {
      SVG_STYLE_OPEN.lastIndex = tagEnd + 1;
      continue;
    }
    SVG_STYLE_CLOSE.lastIndex = tagEnd;
    const close = SVG_STYLE_CLOSE.exec(svg);
    const end = close ? close.index : svg.length;
    const css = decodeXmlText(svg.slice(tagEnd + 1, end));
    const clean = sanitizeSvgCss(css);
    if (clean !== css) {
      out += svg.slice(at, tagEnd + 1) + escapeXmlText(clean);
      at = end;
    }
    SVG_STYLE_OPEN.lastIndex = close ? SVG_STYLE_CLOSE.lastIndex : svg.length;
  }
  return out + svg.slice(at);
}
function decodeXmlText(xml) {
  return xml.replace(
    /<!\[CDATA\[([\s\S]*?)(?:\]\]>|$)|<!--[\s\S]*?(?:-->|$)|<[^>]*>?|&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi,
    (match, cdata, entity) => {
      if (cdata !== void 0) return cdata;
      if (entity === void 0) return "";
      const lower = entity.toLowerCase();
      if (!lower.startsWith("#")) return { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" }[lower] ?? match;
      const code = lower.startsWith("#x") ? parseInt(lower.slice(2), 16) : parseInt(lower.slice(1), 10);
      return code > 0 && code <= 1114111 ? String.fromCodePoint(code) : "\uFFFD";
    }
  );
}
function escapeXmlText(text) {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
var CSS_LETTER_ESCAPE = /\\(?:([0-9a-f]{1,6})[ \t\n\r\f]?|([g-z]))/gi;
var CSS_IMPORT = /@import\b[^;]*;?/gi;
var CSS_URL = /url\(\s*(?:"([^"]*)"\s*\)|'([^']*)'\s*\)|([^)]*)(?:\)|$))/gi;
var SAFE_CSS_URL = /^(#|data:image\/)/i;
function sanitizeSvgCss(css) {
  if (!/@|url|\\/i.test(css)) return css;
  const spelled = css.replace(CSS_LETTER_ESCAPE, (escape, hex, letter) => {
    const char = letter ?? String.fromCharCode(Math.min(parseInt(hex ?? "", 16), 65535));
    return /^[a-z]$/i.test(char) ? char : escape;
  });
  const clean = spelled.replace(CSS_IMPORT, "").replace(CSS_URL, (token, double, single, bare) => SAFE_CSS_URL.test((double ?? single ?? bare ?? "").trim()) ? token : "none");
  return clean === spelled ? css : clean;
}
function prepareSvgSource(value, fit, label, limits, mediaState) {
  if (typeof value !== "string" || !value.trim()) return null;
  if (value.length > MAX_MEDIA_ENCODED_BYTES) {
    throw new Error(`${label} exceeds the ${MAX_MEDIA_ENCODED_BYTES}-byte encoded-image limit.`);
  }
  const key = "svg:" + fit + ":" + value;
  const cached = mediaState.bySvgSource.get(key);
  if (cached !== void 0) return cached;
  let result = null;
  let svg = value.trim();
  const start = svg.search(/<svg[\s>]/i);
  if (start >= 0) {
    svg = sanitizeSvg(svg.slice(start));
    const open = /^<svg\b[^>]*>/i.exec(svg);
    if (open) {
      let tag = open[0];
      if (!/\sxmlns\s*=/.test(tag)) tag = tag.replace(/^<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"');
      if (/xlink:/.test(svg) && !/\sxmlns:xlink\s*=/.test(tag)) tag = tag.replace(/^<svg/i, '<svg xmlns:xlink="http://www.w3.org/1999/xlink"');
      if (fit === "fill") tag = tag.replace(/\spreserveAspectRatio\s*=\s*("[^"]*"|'[^']*')/i, "").replace(/^<svg/i, '<svg preserveAspectRatio="none"');
      svg = tag + svg.slice(open[0].length);
      const viewBox = /\sviewBox\s*=\s*["']\s*[-\d.e]+[\s,]+[-\d.e]+[\s,]+([\d.e]+)[\s,]+([\d.e]+)/i.exec(tag);
      const widthAttribute = /\swidth\s*=\s*["']\s*([\d.]+)(px)?\s*["']/i.exec(tag);
      const heightAttribute = /\sheight\s*=\s*["']\s*([\d.]+)(px)?\s*["']/i.exec(tag);
      const width = viewBox ? Number(viewBox[1]) : widthAttribute ? Number(widthAttribute[1]) : 0;
      const height = viewBox ? Number(viewBox[2]) : heightAttribute ? Number(heightAttribute[1]) : 0;
      const bytes = encoder2.encode(svg);
      limits.encodedBytes += bytes.length;
      if (limits.encodedBytes > MAX_TOTAL_MEDIA_ENCODED_BYTES) {
        throw new Error(`Deck images exceed the ${MAX_TOTAL_MEDIA_ENCODED_BYTES}-byte aggregate encoded-image limit.`);
      }
      const aspect = width > 0 && height > 0 ? width / height : null;
      result = { media: addMedia(bytes, { extension: "svg", mime: "image/svg+xml", aspect, pixels: 0 }, mediaState), aspect };
    }
  }
  mediaState.bySvgSource.set(key, result);
  return result;
}
function prepareBlock(source, slideIndex, blockIndex, limits, mediaState) {
  const blockSource = source !== null && typeof source === "object" && !Array.isArray(source) ? source : {};
  const rawProps = blockSource.props;
  const propsSource = rawProps !== null && typeof rawProps === "object" && !Array.isArray(rawProps) ? rawProps : {};
  const label = `Slide ${slideIndex + 1}, block ${blockIndex + 1}`;
  const type = boundedText(blockSource.type, `${label} type`, limits) || "unknown";
  const text = (key, maximum = MAX_TEXT_LENGTH) => boundedText(propsSource[key], `${label} ${key}`, limits, maximum);
  const inlineText = (key) => text(key).replace(/[\t\n ]+/g, " ").trim();
  const props = {};
  switch (type) {
    case "sectionLabel":
      props.text = inlineText("text").toUpperCase();
      break;
    case "title": {
      props.text = text("text");
      props.fontSize = sourceScalar(propsSource.fontSize);
      props.weight = sourceScalar(propsSource.weight);
      props.color = text("color");
      props.letterSpacing = text("letterSpacing");
      props.lineHeight = sourceScalar(propsSource.lineHeight);
      props.fontFamily = text("fontFamily");
      const terms = parseHighlightTerms(text("highlight"), label);
      if (terms.length) props.highlightMarks = highlightMarks(props.text, terms, label, limits);
      props.highlightColor = text("highlightColor");
      break;
    }
    case "subtitle":
    case "text":
      props.text = text("text");
      props.fontSize = sourceScalar(propsSource.fontSize);
      props.weight = sourceScalar(propsSource.weight);
      props.color = text("color");
      props.align = text("align");
      props.lineHeight = sourceScalar(propsSource.lineHeight);
      props.fontFamily = text("fontFamily");
      if (type === "text") props.letterSpacing = text("letterSpacing");
      break;
    case "bulletList":
      props.text = text("text");
      props.treatment = text("treatment");
      break;
    case "card":
      props.eyebrow = inlineText("eyebrow").toUpperCase();
      props.title = inlineText("title");
      props.body = text("body");
      break;
    case "box":
      props.title = inlineText("title");
      props.body = inlineText("body");
      props.dashed = propsSource.dashed;
      break;
    case "tonePill":
      props.tone = text("tone");
      props.text = inlineText("text").toUpperCase();
      break;
    case "divider":
      props.color = text("color");
      props.opacity = sourceScalar(propsSource.opacity);
      break;
    case "shape":
      props.kind = text("kind");
      props.fill = text("fill");
      props.stroke = text("stroke");
      props.strokeWidth = sourceScalar(propsSource.strokeWidth);
      props.radius = sourceScalar(propsSource.radius);
      props.opacity = sourceScalar(propsSource.opacity);
      break;
    case "image":
      props.fit = text("fit");
      props.objectPosition = text("objectPosition");
      props.radius = sourceScalar(propsSource.radius);
      props.alt = text("alt");
      props.decorative = propsSource.decorative === true;
      props.emptyText = inlineText("emptyText");
      props.image = prepareImageSource(propsSource.src, `${label} image`, limits, mediaState);
      props.svgImage = prepareSvgSource(propsSource.svgMarkup, props.fit, `${label} SVG`, limits, mediaState);
      break;
    case "svg":
      break;
    case "brandBar":
      break;
    case "logo":
      props.text = propsSource.text == null ? null : inlineText("text");
      props.variant = text("variant");
      props.scale = sourceScalar(propsSource.scale);
      props.align = text("align");
      break;
    case "arrow":
      props.x1 = sourceScalar(propsSource.x1);
      props.y1 = sourceScalar(propsSource.y1);
      props.x2 = sourceScalar(propsSource.x2);
      props.y2 = sourceScalar(propsSource.y2);
      props.color = text("color");
      props.label = inlineText("label");
      props.dashed = propsSource.dashed;
      props.width = sourceScalar(propsSource.width);
      break;
    default:
      break;
  }
  return {
    type,
    x: sourceScalar(blockSource.x),
    y: sourceScalar(blockSource.y),
    w: sourceScalar(blockSource.w),
    h: sourceScalar(blockSource.h),
    props
  };
}
function prepareDeck(deck, adaptBlock) {
  const limits = {
    totalText: 0,
    totalLineBreaks: 0,
    totalHighlightWork: 0,
    totalHighlightTransitions: 0,
    encodedBytes: 0,
    decodedBytes: 0
  };
  const mediaState = { media: [], bySource: /* @__PURE__ */ new Map(), bySvgSource: /* @__PURE__ */ new Map(), totalPixels: 0 };
  const deckSource = deck !== null && typeof deck === "object" && !Array.isArray(deck) ? deck : null;
  const sourceSlides = deckSource && Array.isArray(deckSource.slides) && deckSource.slides.length > 0 ? deckSource.slides : [{}];
  if (sourceSlides.length > MAX_SLIDES) {
    throw new Error(`Deck has ${sourceSlides.length} slides; PowerPoint export supports at most ${MAX_SLIDES}.`);
  }
  let totalBlocks = 0;
  const sourceBlocksBySlide = sourceSlides.map((source) => {
    const slideSource = source !== null && typeof source === "object" && !Array.isArray(source) ? source : {};
    return Array.isArray(slideSource.blocks) ? slideSource.blocks : [];
  });
  for (const [slideIndex, sourceBlocks] of sourceBlocksBySlide.entries()) {
    if (sourceBlocks.length > MAX_BLOCKS_PER_SLIDE) {
      throw new Error(`Slide ${slideIndex + 1} has ${sourceBlocks.length} blocks; the export limit is ${MAX_BLOCKS_PER_SLIDE} per slide.`);
    }
    totalBlocks += sourceBlocks.length;
    if (totalBlocks > MAX_TOTAL_BLOCKS) {
      throw new Error(`Deck has more than ${MAX_TOTAL_BLOCKS} blocks, the PowerPoint export limit.`);
    }
  }
  let totalAdaptedBlocks = 0;
  const blocksBySlide = adaptBlock ? sourceBlocksBySlide.map((sourceBlocks, slideIndex) => {
    const blocks = [];
    for (const block of sourceBlocks) {
      const replacement = adaptBlock(block);
      const count = replacement === void 0 ? 1 : replacement.length;
      if (blocks.length + count > MAX_ADAPTED_BLOCKS_PER_SLIDE) {
        throw new Error(`Slide ${slideIndex + 1} has more than ${MAX_ADAPTED_BLOCKS_PER_SLIDE} adapted blocks, the PowerPoint export limit.`);
      }
      totalAdaptedBlocks += count;
      if (totalAdaptedBlocks > MAX_TOTAL_ADAPTED_BLOCKS) {
        throw new Error(`Deck has more than ${MAX_TOTAL_ADAPTED_BLOCKS} adapted blocks, the PowerPoint export limit.`);
      }
      if (replacement === void 0) blocks.push(block);
      else for (const adapted of replacement) blocks.push(adapted);
    }
    return blocks;
  }) : sourceBlocksBySlide;
  const slides = Array.from(sourceSlides, (source, slideIndex) => {
    const slideSource = source !== null && typeof source === "object" && !Array.isArray(source) ? source : {};
    const rawBackground = slideSource.background;
    const backgroundSource = rawBackground !== null && typeof rawBackground === "object" && !Array.isArray(rawBackground) ? rawBackground : null;
    const background = backgroundSource ? {
      color: boundedText(backgroundSource.color, `Slide ${slideIndex + 1} background color`, limits),
      inset: backgroundSource.inset,
      coverOrange: backgroundSource.coverOrange
    } : null;
    const blocks = Array.from(blocksBySlide[slideIndex], (block, blockIndex) => prepareBlock(block, slideIndex, blockIndex, limits, mediaState));
    const relationshipByMedia = /* @__PURE__ */ new Map();
    const relationships = [];
    for (const block of blocks) {
      for (const [media, slot] of [
        [block.props.image?.media, "relationshipId"],
        [block.props.svgImage?.media, "svgRelationshipId"]
      ]) {
        if (!media) continue;
        let relationshipId = relationshipByMedia.get(media.index);
        if (!relationshipId) {
          relationshipId = `rId${relationships.length + 2}`;
          relationshipByMedia.set(media.index, relationshipId);
          relationships.push({ id: relationshipId, media });
        }
        block.props[slot] = relationshipId;
      }
    }
    return { background, blocks, relationships };
  });
  return { slides, media: mediaState.media };
}
function pixelBox(block, defaultWidth, defaultHeight) {
  return {
    x: positionPixels(block.x),
    y: positionPixels(block.y),
    width: sizePixels(block.w, defaultWidth),
    height: sizePixels(block.h, defaultHeight)
  };
}
var ARIAL_WIDTHS = [
  278,
  278,
  355,
  556,
  556,
  889,
  667,
  191,
  333,
  333,
  389,
  584,
  278,
  333,
  278,
  278,
  556,
  556,
  556,
  556,
  556,
  556,
  556,
  556,
  556,
  556,
  278,
  278,
  584,
  584,
  584,
  556,
  1015,
  667,
  667,
  722,
  722,
  667,
  611,
  778,
  722,
  278,
  500,
  667,
  556,
  833,
  722,
  778,
  667,
  778,
  722,
  667,
  611,
  722,
  667,
  944,
  667,
  667,
  611,
  278,
  278,
  278,
  469,
  556,
  333,
  556,
  556,
  500,
  556,
  556,
  278,
  556,
  556,
  222,
  222,
  500,
  222,
  833,
  556,
  556,
  556,
  556,
  333,
  500,
  278,
  556,
  500,
  722,
  500,
  500,
  500,
  334,
  260,
  334,
  584
];
var ARIAL_BOLD_WIDTHS = [
  278,
  333,
  474,
  556,
  556,
  889,
  722,
  238,
  333,
  333,
  389,
  584,
  278,
  333,
  278,
  278,
  556,
  556,
  556,
  556,
  556,
  556,
  556,
  556,
  556,
  556,
  333,
  333,
  584,
  584,
  584,
  611,
  975,
  722,
  722,
  722,
  722,
  667,
  611,
  778,
  722,
  278,
  556,
  722,
  611,
  833,
  722,
  778,
  667,
  778,
  722,
  667,
  611,
  722,
  667,
  944,
  667,
  667,
  611,
  333,
  278,
  333,
  584,
  556,
  333,
  556,
  611,
  556,
  611,
  556,
  333,
  611,
  611,
  278,
  278,
  556,
  278,
  889,
  611,
  611,
  611,
  611,
  389,
  556,
  333,
  611,
  556,
  778,
  556,
  556,
  500,
  389,
  280,
  389,
  584
];
function isBold(weight) {
  return numberOr(weight, 400) >= 600;
}
function letterSpacingPixels(value, fontPixels) {
  return letterSpacingHundredths(value, fontPixels) / 100 / PX_TO_POINT;
}
function textWidth(text, fontSize, weight, letterSpacing = 0, start = 0, end = text.length) {
  const widths = isBold(weight) ? ARIAL_BOLD_WIDTHS : ARIAL_WIDTHS;
  let units = 0;
  let count = 0;
  for (let i = start; i < end; ++i) {
    const code = text.codePointAt(i);
    if (code > 65535) ++i;
    if (code === 10) continue;
    units += code >= 32 && code <= 126 ? widths[code - 32] : code > 65535 ? 1e3 : 600;
    ++count;
  }
  return units / 1e3 * fontSize + Math.max(0, count - 1) * letterSpacing;
}
function estimateTextHeight(text, width, fontSize, lineHeight, weight, letterSpacing = "", slack = 2) {
  const maxWidth = Math.max(1, width);
  const spacing = letterSpacingPixels(letterSpacing, fontSize);
  const spaceWidth = textWidth(" ", fontSize, weight) + spacing;
  let lines = 0;
  for (const line of linesOf(text)) {
    let lineWidth = 0;
    let count = 1;
    for (let start = 0; start <= line.length; ) {
      let end = line.indexOf(" ", start);
      if (end < 0) end = line.length;
      const wordWidth = textWidth(line, fontSize, weight, spacing, start, end);
      if (lineWidth && lineWidth + spaceWidth + wordWidth > maxWidth) {
        ++count;
        lineWidth = 0;
      }
      lineWidth += (lineWidth ? spaceWidth : 0) + wordWidth;
      if (lineWidth > maxWidth) {
        count += Math.ceil(lineWidth / maxWidth) - 1;
        lineWidth %= maxWidth;
      }
      start = end + 1;
    }
    lines += count;
  }
  return Math.max(fontSize * lineHeight, lines * fontSize * lineHeight + slack);
}
function naturalTextWidth(text, fontSize, weight, letterSpacing = 0) {
  return Math.max(fontSize * 0.5, textWidth(text, fontSize, weight, letterSpacing) * 1.02);
}
function measureText(text, fontSize, weight = 400, letterSpacing = 0) {
  return {
    width: textWidth(String(text ?? ""), fontSize, weight, letterSpacing),
    ascent: fontSize * ARIAL_ASCENT,
    lineHeight: fontSize * ARIAL_LINE_HEIGHT
  };
}
function* coverArtworkXml(state) {
  const fullSlide = { x: 0, y: 0, width: SLIDE_WIDTH, height: SLIDE_HEIGHT };
  yield shapeXml(state, "Cover gradient", fullSlide, {
    fill: gradientFill([
      { position: 0, color: "#FF5115" },
      { position: 56e3, color: "#FF861F" },
      { position: 1e5, color: "#FFC02C" }
    ], 27e5)
  });
}
function* renderSectionLabel(state, block, name) {
  const props = block.props;
  const width = block.w == null ? Math.max(80, naturalTextWidth(props.text ?? "", 10, 600, 0.5) + 4) : sizePixels(block.w, 200);
  const box = blockBox({ ...block, w: width }, width, 14);
  const style = {
    fontSize: 10,
    weight: 600,
    letterSpacing: "0.05em",
    lineHeight: 1,
    color: parseColor("#FF6633"),
    align: "left"
  };
  yield* textShapeXml(state, name, box, style, { text: props.text ?? "" }, { wrap: false });
}
function autoWidth(block, contentWidth) {
  if (block.w != null) return sizePixels(block.w, contentWidth);
  return Math.max(1, Math.min(contentWidth, 1200 - positionPixels(block.x)));
}
function maxContentWidth(text, fontSize, weight, letterSpacing = "") {
  const spacing = letterSpacingPixels(letterSpacing, fontSize);
  let widest = 0;
  for (const line of linesOf(text)) widest = Math.max(widest, textWidth(line, fontSize, weight, spacing));
  return Math.max(fontSize * 0.5, widest * 1.02);
}
function takeTitle(state) {
  const title = state.titlePending;
  state.titlePending = false;
  return title;
}
function* renderTitle(state, block, name) {
  const props = block.props;
  const text = props.text ?? "";
  const fontSize = cssNumber(props.fontSize, 42, 1, 1e3);
  const lineHeight = cssNumber(props.lineHeight, 1.08, 0.5, 4);
  const letterSpacing = props.letterSpacing || "-0.04em";
  const width = autoWidth(block, maxContentWidth(text, fontSize, props.weight || 900, letterSpacing));
  const height = block.h == null ? estimateTextHeight(text, width, fontSize, lineHeight, props.weight || 900, letterSpacing) : sizePixels(block.h, fontSize * lineHeight);
  yield* textShapeXml(state, name, blockBox({ ...block, w: width, h: height }, width, height), {
    fontSize,
    fontFamily: props.fontFamily,
    weight: props.weight || 900,
    letterSpacing,
    lineHeight,
    color: parseColor(props.color, "#2B0B05"),
    align: "left"
  }, { text, highlightMarks: props.highlightMarks, highlightColor: parseColor(props.highlightColor) }, { autofit: block.h == null && "grow", title: takeTitle(state) });
}
function* renderSubtitle(state, block, name) {
  const props = block.props;
  const text = props.text ?? "";
  const fontSize = cssNumber(props.fontSize, 19, 1, 1e3);
  const lineHeight = cssNumber(props.lineHeight, 1.5, 0.5, 4);
  const width = autoWidth(block, maxContentWidth(text, fontSize, props.weight || 500));
  const height = block.h == null ? estimateTextHeight(text, width, fontSize, lineHeight, props.weight || 500) : sizePixels(block.h, fontSize * lineHeight);
  yield* textShapeXml(state, name, blockBox({ ...block, w: width, h: height }, width, height), {
    fontSize,
    fontFamily: props.fontFamily,
    weight: props.weight || 500,
    lineHeight,
    color: parseColor(props.color, "#7B6254"),
    align: "left"
  }, { text }, { autofit: block.h == null && "grow" });
}
function* renderText(state, block, name) {
  const props = block.props;
  const text = props.text ?? "";
  const fontSize = cssNumber(props.fontSize, 19, 1, 1e3);
  const lineHeight = cssNumber(props.lineHeight, 1.6, 0.5, 4);
  const weight = props.weight || 400;
  const width = autoWidth(block, maxContentWidth(text, fontSize, weight, props.letterSpacing));
  const height = block.h == null ? estimateTextHeight(text, width, fontSize, lineHeight, weight, props.letterSpacing) : sizePixels(block.h, fontSize * lineHeight);
  yield* textShapeXml(state, name, blockBox({ ...block, w: width, h: height }, width, height), {
    fontSize,
    fontFamily: props.fontFamily,
    weight,
    letterSpacing: props.letterSpacing,
    lineHeight,
    color: parseColor(props.color, "#000000"),
    align: ["left", "center", "right"].includes(props.align ?? "") ? props.align : "left"
  }, { text }, { autofit: block.h == null && "grow" });
}
function* renderBullets(state, block, name) {
  const compact = block.props.treatment === "compact";
  const fontSize = compact ? 17 : 19;
  const lineHeight = compact ? 1.45 : 1.5;
  const gap = compact ? 8 : 10;
  const items = [];
  for (const line of linesOf(block.props.text ?? "")) {
    const item = line.replace(/[\t ]+/g, " ").trim();
    if (item) items.push(item);
    if (items.length === 6) break;
  }
  const width = autoWidth(block, 18 + Math.max(0, ...items.map((item) => maxContentWidth(item, fontSize, 400))));
  let height = 1;
  for (const item of items) height += estimateTextHeight(item, Math.max(1, width - 18), fontSize, lineHeight, 400) + gap;
  if (items.length) height -= gap;
  if (block.h != null) height = sizePixels(block.h, height);
  yield* textShapeXml(state, name, blockBox({ ...block, w: width, h: height }, width, height), {
    fontSize,
    weight: 400,
    lineHeight,
    color: parseColor("#000000"),
    align: "left"
  }, { items, spacingAfter: gap }, { autofit: block.h == null && "grow" });
}
function* renderCard(state, block, name) {
  const props = block.props;
  const outerWidth = autoWidth(block, 40 + Math.max(
    props.eyebrow ? maxContentWidth(props.eyebrow, 10, 600, "0.05em") : 0,
    props.title ? maxContentWidth(props.title, 18, 600, "-0.02em") : 0,
    props.body ? maxContentWidth(props.body, 15, 400) : 0
  ));
  const width = Math.max(1, outerWidth - 40);
  const eyebrowHeight = props.eyebrow ? estimateTextHeight(props.eyebrow, width, 10, 1.2, 600, "0.05em", 0) : 0;
  const titleHeight = props.title ? estimateTextHeight(props.title, width, 18, 1.3, 600, "-0.02em", 0) : 0;
  const bodyHeight = props.body ? estimateTextHeight(props.body, width, 15, 1.5, 400) : 0;
  const contentHeight = (props.eyebrow ? eyebrowHeight + 12 : 0) + titleHeight + 12 + bodyHeight;
  const outer = pixelBox(block, outerWidth, 40 + contentHeight);
  const padding = Math.min(20, outer.height / 2);
  const surface = strokeInset(outer, 1);
  yield shapeXml(state, `${name} surface`, boxFromPixels(surface.x, surface.y, surface.width, surface.height), {
    preset: "roundRect",
    radius: 1.5,
    fill: solidFill(parseColor("#FFFFFF")),
    line: lineXml(parseColor("#E5E5E5"), 1)
  });
  const x = outer.x + 20;
  let y = outer.y + padding;
  if (props.eyebrow) {
    yield* textShapeXml(state, `${name} eyebrow`, boxFromPixels(x, y, width, eyebrowHeight), {
      fontSize: 10,
      weight: 600,
      letterSpacing: "0.05em",
      lineHeight: 1.2,
      color: parseColor("#FF6633"),
      align: "left"
    }, { text: props.eyebrow });
    y += eyebrowHeight + 12;
  }
  if (props.title) {
    yield* textShapeXml(state, `${name} title`, boxFromPixels(x, y, width, titleHeight), {
      fontSize: 18,
      weight: 600,
      letterSpacing: "-0.02em",
      lineHeight: 1.3,
      color: parseColor("#000000"),
      align: "left"
    }, { text: props.title });
  }
  y += titleHeight + 12;
  const bodyRoom = Math.max(0, outer.y + outer.height - padding - y);
  yield* textShapeXml(state, `${name} body`, boxFromPixels(x, y, width, bodyRoom), {
    fontSize: 15,
    weight: 400,
    lineHeight: 1.5,
    color: parseColor("#747474"),
    align: "left"
  }, { text: props.body }, { autofit: shrinkScale(props.body ?? "", width, bodyRoom, 15, 1.5, 400) });
}
function shrinkScale(text, width, height, fontSize, lineHeight, weight) {
  let scale = 1;
  while (scale > MIN_FONT_SCALE && estimateTextHeight(text, width, fontSize * scale, lineHeight, weight, "", 0) > height) scale -= 0.025;
  return Math.max(MIN_FONT_SCALE, Math.round(scale * 1e3) / 1e3);
}
function* renderBox(state, block, name) {
  const props = block.props;
  const outerWidth = autoWidth(block, 28 + Math.max(
    props.title ? maxContentWidth(props.title, 16, 600, "-0.02em") : 0,
    props.body ? maxContentWidth(props.body, 14, 400) : 0
  ));
  const width = Math.max(1, outerWidth - 28);
  const titleHeight = props.title ? estimateTextHeight(props.title, width, 16, 1.3, 600, "-0.02em", 0) : 0;
  const bodyHeight = props.body ? estimateTextHeight(props.body, width, 14, 1.45, 400, "", 0) : 0;
  const contentHeight = titleHeight + (props.body ? 6 + bodyHeight : 0);
  const outer = pixelBox(block, outerWidth, 28 + contentHeight);
  const surface = strokeInset(outer, 1);
  yield shapeXml(state, `${name} surface`, boxFromPixels(surface.x, surface.y, surface.width, surface.height), {
    preset: "roundRect",
    radius: 1.5,
    fill: solidFill(parseColor("#FFFFFF")),
    line: lineXml(parseColor("#E5E5E5"), 1, Boolean(props.dashed))
  });
  let y = outer.y + (outer.height - contentHeight) / 2;
  if (props.title) {
    yield* textShapeXml(state, `${name} title`, boxFromPixels(outer.x + 14, y, width, titleHeight), {
      fontSize: 16,
      weight: 600,
      letterSpacing: "-0.02em",
      lineHeight: 1.3,
      color: parseColor("#000000"),
      align: "left"
    }, { text: props.title });
  }
  if (props.body) {
    y += titleHeight + 6;
    yield* textShapeXml(state, `${name} body`, boxFromPixels(outer.x + 14, y, width, bodyHeight), {
      fontSize: 14,
      weight: 400,
      lineHeight: 1.45,
      color: parseColor("#747474"),
      align: "left"
    }, { text: props.body });
  }
}
function* renderTonePill(state, block, name) {
  const props = block.props;
  const tone = {
    neutral: "#747474",
    tangerine: "#F6821F",
    ruby: "#FF6633"
  }[String(props.tone)] || "#F6821F";
  const width = naturalTextWidth(props.text ?? "", 11, 850, 0.06 * 11) + 0.06 * 11 + 24;
  const height = 10 + 11 * INHERITED_LINE_HEIGHT;
  yield* textShapeXml(state, name, blockBox({ ...block, w: width, h: height }, width, height), {
    fontSize: 11,
    weight: 850,
    letterSpacing: "0.06em",
    lineHeight: INHERITED_LINE_HEIGHT,
    color: parseColor(tone),
    align: "center"
  }, { text: props.text ?? "" }, {
    preset: "roundRect",
    radius: Math.min(width, height) / 2,
    fill: solidFill(parseColor(tone), 0.12),
    // Centred with no side insets, so a viewer whose text runs a little wider than the estimate
    // still centres it in the pill.
    anchor: "middle",
    insets: { left: 0, right: 0, top: 0, bottom: 0 },
    wrap: false
  });
}
function renderDivider(state, block, name) {
  return shapeXml(state, name, blockBox(block, 400, 2), {
    fill: solidFill(parseColor(block.props.color, "#EAD6C4"), opacity(block.props.opacity, 1))
  });
}
function strokeInset(box, width) {
  const d = Math.min(width / 2, box.width / 2, box.height / 2);
  return { x: box.x + d, y: box.y + d, width: box.width - 2 * d, height: box.height - 2 * d };
}
function renderShape(state, block, name) {
  const props = block.props;
  const box = pixelBox(block, 200, 200);
  const radius = cssNumber(props.radius, 0, 0, 1e5);
  const preset = props.kind === "ellipse" ? "ellipse" : radius > 0 ? "roundRect" : "rect";
  const shapeOpacity = opacity(props.opacity, 1);
  const stroke = parseColor(props.stroke);
  const width = stroke && props.strokeWidth ? numberOr(props.strokeWidth, 0, 0, 1e3) : 0;
  const inset = strokeInset(box, width);
  return shapeXml(state, name, boxFromPixels(inset.x, inset.y, inset.width, inset.height), {
    preset,
    radius: Math.max(0, radius - width / 2),
    fill: solidFill(parseColor(props.fill), shapeOpacity),
    line: lineXml(parseColor(props.stroke), width, false, shapeOpacity)
  });
}
function pictureXml(state, name, box, relationshipId, alt, radius, crop, svgRelationshipId = "", decorative = false) {
  const id = nextShapeId(state);
  const sourceRectangle = crop ? `<a:srcRect l="${crop.left}" t="${crop.top}" r="${crop.right}" b="${crop.bottom}"/>` : "";
  const preset = radius > 0 ? "roundRect" : "rect";
  const blip = svgRelationshipId ? `<a:blip r:embed="${relationshipId}" cstate="print"><a:extLst><a:ext uri="{96DAC541-7B7A-43D3-8B79-37D633B846F1}"><asvg:svgBlip xmlns:asvg="http://schemas.microsoft.com/office/drawing/2016/SVG/main" r:embed="${svgRelationshipId}"/></a:ext></a:extLst></a:blip>` : `<a:blip r:embed="${relationshipId}" cstate="print"/>`;
  const nonVisual = decorative ? `<p:cNvPr id="${id}" name="${xmlAttribute(name)}"><a:extLst><a:ext uri="{C183D7F6-B498-43B3-948B-1728B52AA6E4}"><adec:decorative xmlns:adec="http://schemas.microsoft.com/office/drawing/2017/decorative" val="1"/></a:ext></a:extLst></p:cNvPr>` : `<p:cNvPr id="${id}" name="${xmlAttribute(name)}" descr="${xmlAttribute(alt)}"/>`;
  return `<p:pic><p:nvPicPr>${nonVisual}<p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill>${blip}${sourceRectangle}<a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr>` + transformXml(box) + presetGeometry(preset, radius, box.width / PX_TO_EMU, box.height / PX_TO_EMU) + "<a:ln><a:noFill/></a:ln></p:spPr></p:pic>";
}
function imageCrop(imageAspect, boxWidth, boxHeight) {
  const boxAspect = Math.max(1e-9, boxWidth / Math.max(1e-9, boxHeight));
  if (imageAspect > boxAspect) {
    const crop2 = Math.round((1 - boxAspect / imageAspect) * 5e4);
    return { left: crop2, top: 0, right: crop2, bottom: 0 };
  }
  const crop = Math.round((1 - imageAspect / boxAspect) * 5e4);
  return { left: 0, top: crop, right: 0, bottom: crop };
}
function containBox(target, imageAspect, position = "") {
  const targetAspect = target.width / Math.max(1e-9, target.height);
  if (imageAspect === targetAspect) return target;
  const words = position.toLowerCase().split(/\s+/);
  const along = (start, end) => words.includes(start) ? 0 : words.includes(end) ? 1 : 0.5;
  if (imageAspect > targetAspect) {
    const height = target.width / imageAspect;
    return { x: target.x, y: target.y + (target.height - height) * along("top", "bottom"), width: target.width, height };
  }
  const width = target.height * imageAspect;
  return { x: target.x + (target.width - width) * along("left", "right"), y: target.y, width, height: target.height };
}
function* renderPlaceholder(state, name, block, text, background, defaultWidth = 320, defaultHeight = 180) {
  const box = blockBox(block, defaultWidth, defaultHeight);
  const fill = background ? solidFill(parseColor(background)) : solidFill(parseColor("#7B6254"), 0.06);
  yield* textShapeXml(state, name, box, {
    fontSize: 11,
    weight: 700,
    letterSpacing: "0.08em",
    lineHeight: 1.2,
    color: parseColor("#A89082"),
    align: "center"
  }, { text: text.toUpperCase() }, {
    preset: "roundRect",
    radius: 2,
    fill,
    line: lineXml(parseColor("#7B6254"), 1, true, 0.35),
    anchor: "middle",
    insets: { left: 8, right: 8, top: 4, bottom: 4 }
  });
}
function* renderImage(state, block, name) {
  const props = block.props;
  const image = props.image ?? { placeholder: "No image" };
  if (image.omitted) return;
  if (!image.media) {
    const label = !props.image?.media && typeof props.image?.placeholder === "string" && props.image.placeholder !== "No image" ? props.image.placeholder : props.emptyText || "No image";
    yield* renderPlaceholder(state, name, block, label, null, 600, 675);
    return;
  }
  const media = image.media;
  const aspect = props.svgImage ? props.svgImage.aspect : media.aspect;
  const target = pixelBox(block, 600, 675);
  let box = target;
  let crop = null;
  if (aspect != null && props.fit === "cover") {
    crop = imageCrop(aspect, target.width, target.height);
  } else if (aspect != null && props.fit !== "fill") {
    box = containBox(target, aspect, props.objectPosition);
  }
  const boxRadius = cssNumber(props.radius, 0, 0, 1e5);
  const gap = Math.max(box.x - target.x, box.y - target.y);
  const radius = gap < boxRadius ? boxRadius - Math.sqrt(boxRadius ** 2 - (boxRadius - gap) ** 2) : 0;
  yield pictureXml(
    state,
    name,
    boxFromPixels(box.x, box.y, box.width, box.height),
    props.relationshipId ?? "",
    props.alt ?? "",
    radius,
    crop,
    props.svgRelationshipId ?? "",
    props.decorative
  );
}
function arrowColor(value) {
  return parseColor({
    muted: "#747474",
    tangerine: "#F6821F",
    ruby: "#FF6633"
  }[String(value)] || "#747474");
}
function connectorXml(state, name, x1, y1, x2, y2, color, width, dashed, arrow = true) {
  const id = nextShapeId(state);
  const left = Math.min(x1, x2);
  const top = Math.min(y1, y2);
  const box = boxFromPixels(left, top, Math.abs(x2 - x1), Math.abs(y2 - y1));
  const flips = `${x2 < x1 ? ' flipH="1"' : ""}${y2 < y1 ? ' flipV="1"' : ""}`;
  return `<p:cxnSp><p:nvCxnSpPr><p:cNvPr id="${id}" name="${xmlAttribute(name)}"/><p:cNvCxnSpPr/><p:nvPr/></p:nvCxnSpPr><p:spPr>` + transformXml(box, flips) + '<a:prstGeom prst="line"><a:avLst/></a:prstGeom>' + lineXml(color, width, dashed, 0.85, arrow) + "</p:spPr></p:cxnSp>";
}
function* renderArrow(state, block, name) {
  const props = block.props;
  const x1 = positionPixels(props.x1);
  const y1 = positionPixels(props.y1);
  const x2 = positionPixels(props.x2);
  const y2 = positionPixels(props.y2);
  const width = props.width ? numberOr(props.width, 2, 0, 1e3) : 2;
  const color = arrowColor(props.color || "muted");
  const length = Math.hypot(x2 - x1, y2 - y1);
  if (length > 0) {
    const ux = (x2 - x1) / length, uy = (y2 - y1) / length;
    const back = 8 * width;
    if (length > back) {
      yield connectorXml(state, name, x1, y1, x2 - ux * back, y2 - uy * back, color, width, Boolean(props.dashed), false);
    }
    const cx = x2 - ux * 3.5 * width, cy = y2 - uy * 3.5 * width;
    const degrees = (Math.atan2(uy, ux) * 180 / Math.PI + 90 + 360) % 360;
    const head = boxFromPixels(cx - 3 * width, cy - 4.5 * width, 6 * width, 9 * width);
    yield `<p:sp><p:nvSpPr><p:cNvPr id="${nextShapeId(state)}" name="${xmlAttribute(name + " head")}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr>${transformXml(head, degrees ? ` rot="${Math.round(degrees * 6e4)}"` : "")}<a:prstGeom prst="triangle"><a:avLst/></a:prstGeom>${solidFill(color, 0.85)}<a:ln><a:noFill/></a:ln></p:spPr></p:sp>`;
  }
  if (props.label) {
    const fontSize = 12;
    const labelWidth = naturalTextWidth(props.label, fontSize, 800, 0.02 * fontSize) + 16;
    yield* textShapeXml(
      state,
      `${name} label`,
      // The browser's SVG text sits on a baseline 8px above the midpoint.
      boxFromPixels(
        (x1 + x2 - labelWidth) / 2,
        (y1 + y2) / 2 - 8 - cssBaseline(fontSize, 1),
        labelWidth,
        fontSize * 1.3
      ),
      {
        fontSize,
        weight: 800,
        letterSpacing: "0.02em",
        lineHeight: 1,
        color,
        align: "center"
      },
      { text: props.label }
    );
  }
}
var LOGO_FONT_PX = 24;
var LOGO_DEFAULT_TEXT = "Workspace";
function* renderLogo(state, block, name) {
  const props = block.props;
  const scale = Number(props.scale) > 0 ? numberOr(props.scale, 1, 0.01, 20) : 1;
  const fontSize = LOGO_FONT_PX * scale;
  const dark = props.variant === "dark";
  const raw = props.text == null ? LOGO_DEFAULT_TEXT : props.text;
  const text = String(raw).replace(/[\t\n\r ]+/g, " ").trim();
  if (!text) return;
  const right = props.align === "right" && block.w != null;
  const width = block.w != null ? sizePixels(block.w, 1) : naturalTextWidth(text, fontSize, 700, -0.02 * fontSize) + fontSize * 0.25;
  yield* textShapeXml(state, name, blockBox({ ...block, w: width, h: fontSize }, width, fontSize), {
    fontSize,
    weight: 700,
    letterSpacing: "-0.02em",
    lineHeight: 1,
    color: parseColor(dark ? "#000000" : "#FFFFFF"),
    align: right ? "right" : "left"
  }, { text }, { wrap: false });
}
function* renderUnknown(state, block, name) {
  const text = `?: ${block.type}`;
  const width = naturalTextWidth(text, 12, 400) + 20;
  const height = 12 + 12 * INHERITED_LINE_HEIGHT;
  yield* textShapeXml(state, name, blockBox({ ...block, w: width, h: height }, width, height), {
    fontSize: 12,
    weight: 400,
    lineHeight: INHERITED_LINE_HEIGHT,
    color: parseColor("#FFFFFF"),
    align: "left"
  }, { text }, {
    preset: "roundRect",
    radius: 4,
    fill: solidFill(parseColor("#BB0000")),
    anchor: "middle",
    insets: { left: 10, right: 10, top: 6, bottom: 6 }
  });
}
function* renderBlockXml(state, block, blockIndex) {
  const name = `Block ${blockIndex + 1} ${block.type}`;
  switch (block.type) {
    case "sectionLabel":
      yield* renderSectionLabel(state, block, name);
      break;
    case "title":
      yield* renderTitle(state, block, name);
      break;
    case "subtitle":
      yield* renderSubtitle(state, block, name);
      break;
    case "text":
      yield* renderText(state, block, name);
      break;
    case "bulletList":
      yield* renderBullets(state, block, name);
      break;
    case "card":
      yield* renderCard(state, block, name);
      break;
    case "box":
      yield* renderBox(state, block, name);
      break;
    case "tonePill":
      yield* renderTonePill(state, block, name);
      break;
    case "divider":
      yield renderDivider(state, block, name);
      break;
    case "shape":
      yield renderShape(state, block, name);
      break;
    case "image":
      yield* renderImage(state, block, name);
      break;
    case "svg":
      break;
    case "arrow":
      yield* renderArrow(state, block, name);
      break;
    // The content-slide brand strip as a native gradient rectangle, which every viewer draws (a
    // stretched tiny PNG did not show up everywhere).
    case "brandBar":
      yield shapeXml(state, name, blockBox(block, 1200, 12), {
        fill: gradientFill([
          { position: 0, color: "#FF6633" },
          { position: 5e4, color: "#F6821F" },
          { position: 1e5, color: "#FBAD41" }
        ], 0)
      });
      break;
    case "logo":
      yield* renderLogo(state, block, name);
      break;
    default:
      yield* renderUnknown(state, block, name);
      break;
  }
}
function slideBackgroundXml(background) {
  const color = parseColor(background?.color, "#F5F1EB");
  return `<p:bg><p:bgPr>${solidFill(color)}<a:effectLst/></p:bgPr></p:bg>`;
}
function groupShapeXml() {
  return '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>';
}
function* slideXml(slide) {
  const state = { nextShapeId: 2, titlePending: true };
  yield `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:sld xmlns:a="${DML_NS}" xmlns:r="${REL_NS}" xmlns:p="${PML_NS}">`;
  yield `<p:cSld>${slideBackgroundXml(slide.background)}<p:spTree>${groupShapeXml()}`;
  if (slide.background?.coverOrange) yield* coverArtworkXml(state);
  if (!slide.background || slide.background.inset !== false) {
    yield shapeXml(state, "Inset surface", boxFromPixels(16, 16, 1168, 643), {
      preset: "roundRect",
      radius: 16,
      fill: solidFill(parseColor("#FFF9EF")),
      line: lineXml(parseColor("#F2E3D5"), 1)
    });
  }
  for (let i = 0; i < slide.blocks.length; ++i) yield* renderBlockXml(state, slide.blocks[i], i);
  yield "</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>";
}
function slideRelationships(slide) {
  let xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="${PACKAGE_REL_NS}"><Relationship Id="rId1" Type="${REL_NS}/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>`;
  for (const relationship of slide.relationships) {
    xml += `<Relationship Id="${relationship.id}" Type="${REL_NS}/image" Target="../media/image${relationship.media.index}.${relationship.media.extension}"/>`;
  }
  return xml + "</Relationships>";
}
function contentTypes(slides, media) {
  let xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="${CONTENT_TYPE_NS}"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>`;
  const mediaTypes = new Map(media.map((item) => [item.extension, item.mime]));
  for (const [extension, mime] of mediaTypes) {
    xml += `<Default Extension="${extension}" ContentType="${mime}"/>`;
  }
  xml += '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/><Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/><Override PartName="/ppt/presProps.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presProps+xml"/><Override PartName="/ppt/viewProps.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.viewProps+xml"/><Override PartName="/ppt/tableStyles.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.tableStyles+xml"/><Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/><Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/><Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>';
  for (let i = 1; i <= slides.length; ++i) {
    xml += `<Override PartName="/ppt/slides/slide${i}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`;
  }
  return xml + "</Types>";
}
function rootRelationships() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="${PACKAGE_REL_NS}"><Relationship Id="rId1" Type="${REL_NS}/officeDocument" Target="ppt/presentation.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="${REL_NS}/extended-properties" Target="docProps/app.xml"/></Relationships>`;
}
function coreProperties() {
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>Workspace Slides</dc:title><dc:creator>Gadgets</dc:creator><cp:lastModifiedBy>Gadgets</cp:lastModifiedBy><cp:revision>1</cp:revision></cp:coreProperties>';
}
function appProperties(slideCount) {
  let titles = `<vt:vector size="${slideCount}" baseType="lpstr">`;
  for (let i = 1; i <= slideCount; ++i) titles += `<vt:lpstr>Slide ${i}</vt:lpstr>`;
  titles += "</vt:vector>";
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes"><Application>Gadgets</Application><PresentationFormat>Widescreen</PresentationFormat><Slides>${slideCount}</Slides><Notes>0</Notes><HiddenSlides>0</HiddenSlides><MMClips>0</MMClips><ScaleCrop>false</ScaleCrop><HeadingPairs><vt:vector size="2" baseType="variant"><vt:variant><vt:lpstr>Slides</vt:lpstr></vt:variant><vt:variant><vt:i4>${slideCount}</vt:i4></vt:variant></vt:vector></HeadingPairs><TitlesOfParts>${titles}</TitlesOfParts><LinksUpToDate>false</LinksUpToDate><SharedDoc>false</SharedDoc><HyperlinksChanged>false</HyperlinksChanged><AppVersion>16.0000</AppVersion></Properties>`;
}
function presentationXml(slideCount) {
  let xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:presentation xmlns:a="${DML_NS}" xmlns:r="${REL_NS}" xmlns:p="${PML_NS}" saveSubsetFonts="1" autoCompressPictures="0"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>`;
  for (let i = 0; i < slideCount; ++i) {
    xml += `<p:sldId id="${256 + i}" r:id="rId${5 + i}"/>`;
  }
  return xml + `</p:sldIdLst><p:sldSz cx="${SLIDE_WIDTH}" cy="${SLIDE_HEIGHT}" type="screen16x9"/><p:notesSz cx="6858000" cy="9144000"/><p:defaultTextStyle><a:defPPr><a:defRPr lang="en-US" sz="1800"><a:latin typeface="Arial"/><a:ea typeface="Arial"/><a:cs typeface="Arial"/></a:defRPr></a:defPPr></p:defaultTextStyle></p:presentation>`;
}
function presentationRelationships(slideCount) {
  let xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="${PACKAGE_REL_NS}"><Relationship Id="rId1" Type="${REL_NS}/slideMaster" Target="slideMasters/slideMaster1.xml"/><Relationship Id="rId2" Type="${REL_NS}/presProps" Target="presProps.xml"/><Relationship Id="rId3" Type="${REL_NS}/viewProps" Target="viewProps.xml"/><Relationship Id="rId4" Type="${REL_NS}/tableStyles" Target="tableStyles.xml"/>`;
  for (let i = 1; i <= slideCount; ++i) {
    xml += `<Relationship Id="rId${i + 4}" Type="${REL_NS}/slide" Target="slides/slide${i}.xml"/>`;
  }
  return xml + "</Relationships>";
}
function presentationProperties() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:presentationPr xmlns:a="${DML_NS}" xmlns:r="${REL_NS}" xmlns:p="${PML_NS}"/>`;
}
function viewProperties() {
  const scale = '<p:scale><a:sx n="1" d="1"/><a:sy n="1" d="1"/></p:scale><p:origin x="0" y="0"/>';
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:viewPr xmlns:a="${DML_NS}" xmlns:r="${REL_NS}" xmlns:p="${PML_NS}" lastView="sldView"><p:normalViewPr><p:restoredLeft sz="15620"/><p:restoredTop sz="94660"/></p:normalViewPr><p:slideViewPr><p:cSldViewPr><p:cViewPr varScale="1">${scale}</p:cViewPr><p:guideLst/></p:cSldViewPr></p:slideViewPr><p:notesTextViewPr><p:cViewPr>${scale}</p:cViewPr></p:notesTextViewPr><p:gridSpacing cx="76200" cy="76200"/></p:viewPr>`;
}
function tableStyles() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><a:tblStyleLst xmlns:a="${DML_NS}" def="{5C22544A-7EE6-4342-B048-85BDC9FD1C3A}"/>`;
}
function masterTextStyle(size, bold, color) {
  return `<a:lvl1pPr algn="l"><a:defRPr lang="en-US" sz="${size}" b="${bold ? 1 : 0}"><a:solidFill><a:srgbClr val="${color}"/></a:solidFill><a:latin typeface="Arial"/><a:ea typeface="Arial"/><a:cs typeface="Arial"/></a:defRPr></a:lvl1pPr>`;
}
function slideMaster() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:sldMaster xmlns:a="${DML_NS}" xmlns:r="${REL_NS}" xmlns:p="${PML_NS}"><p:cSld name="Blank Master"><p:spTree>${groupShapeXml()}</p:spTree></p:cSld><p:clrMap accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" bg1="lt1" bg2="lt2" folHlink="folHlink" hlink="hlink" tx1="dk1" tx2="dk2"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst><p:txStyles><p:titleStyle>${masterTextStyle(3200, true, "000000")}</p:titleStyle><p:bodyStyle>${masterTextStyle(1800, false, "000000")}</p:bodyStyle><p:otherStyle>${masterTextStyle(1800, false, "000000")}</p:otherStyle></p:txStyles></p:sldMaster>`;
}
function slideMasterRelationships() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="${PACKAGE_REL_NS}"><Relationship Id="rId1" Type="${REL_NS}/slideLayout" Target="../slideLayouts/slideLayout1.xml"/><Relationship Id="rId2" Type="${REL_NS}/theme" Target="../theme/theme1.xml"/></Relationships>`;
}
function slideLayout() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:sldLayout xmlns:a="${DML_NS}" xmlns:r="${REL_NS}" xmlns:p="${PML_NS}" type="blank" preserve="1"><p:cSld name="Blank"><p:spTree>${groupShapeXml()}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`;
}
function slideLayoutRelationships() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="${PACKAGE_REL_NS}"><Relationship Id="rId1" Type="${REL_NS}/slideMaster" Target="../slideMasters/slideMaster1.xml"/></Relationships>`;
}
function themeXml() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><a:theme xmlns:a="${DML_NS}" name="Workspace"><a:themeElements><a:clrScheme name="Workspace"><a:dk1><a:sysClr val="windowText" lastClr="000000"/></a:dk1><a:lt1><a:sysClr val="window" lastClr="FFFFFF"/></a:lt1><a:dk2><a:srgbClr val="2B0B05"/></a:dk2><a:lt2><a:srgbClr val="F5F1EB"/></a:lt2><a:accent1><a:srgbClr val="FF6633"/></a:accent1><a:accent2><a:srgbClr val="F6821F"/></a:accent2><a:accent3><a:srgbClr val="FBAD41"/></a:accent3><a:accent4><a:srgbClr val="747474"/></a:accent4><a:accent5><a:srgbClr val="0A95FF"/></a:accent5><a:accent6><a:srgbClr val="9B3FF6"/></a:accent6><a:hlink><a:srgbClr val="0563C1"/></a:hlink><a:folHlink><a:srgbClr val="954F72"/></a:folHlink></a:clrScheme><a:fontScheme name="Arial"><a:majorFont><a:latin typeface="Arial"/><a:ea typeface="Arial"/><a:cs typeface="Arial"/><a:font script="Jpan" typeface="Arial"/><a:font script="Hang" typeface="Arial"/><a:font script="Hans" typeface="Arial"/><a:font script="Hant" typeface="Arial"/></a:majorFont><a:minorFont><a:latin typeface="Arial"/><a:ea typeface="Arial"/><a:cs typeface="Arial"/><a:font script="Jpan" typeface="Arial"/><a:font script="Hang" typeface="Arial"/><a:font script="Hans" typeface="Arial"/><a:font script="Hant" typeface="Arial"/></a:minorFont></a:fontScheme><a:fmtScheme name="Workspace"><a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:gradFill rotWithShape="1"><a:gsLst><a:gs pos="0"><a:schemeClr val="phClr"><a:tint val="50000"/><a:satMod val="300000"/></a:schemeClr></a:gs><a:gs pos="100000"><a:schemeClr val="phClr"><a:shade val="50000"/><a:satMod val="200000"/></a:schemeClr></a:gs></a:gsLst><a:lin ang="16200000" scaled="1"/></a:gradFill><a:gradFill rotWithShape="1"><a:gsLst><a:gs pos="0"><a:schemeClr val="phClr"><a:shade val="51000"/><a:satMod val="130000"/></a:schemeClr></a:gs><a:gs pos="80000"><a:schemeClr val="phClr"><a:shade val="93000"/><a:satMod val="130000"/></a:schemeClr></a:gs><a:gs pos="100000"><a:schemeClr val="phClr"><a:shade val="94000"/><a:satMod val="135000"/></a:schemeClr></a:gs></a:gsLst><a:lin ang="16200000" scaled="0"/></a:gradFill></a:fillStyleLst><a:lnStyleLst><a:ln w="6350" cap="flat" cmpd="sng" algn="ctr"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:prstDash val="solid"/></a:ln><a:ln w="12700" cap="flat" cmpd="sng" algn="ctr"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:prstDash val="solid"/></a:ln><a:ln w="19050" cap="flat" cmpd="sng" algn="ctr"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:prstDash val="solid"/></a:ln></a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"><a:tint val="95000"/><a:satMod val="170000"/></a:schemeClr></a:solidFill><a:gradFill rotWithShape="1"><a:gsLst><a:gs pos="0"><a:schemeClr val="phClr"><a:tint val="93000"/><a:satMod val="150000"/><a:shade val="98000"/></a:schemeClr></a:gs><a:gs pos="100000"><a:schemeClr val="phClr"><a:tint val="98000"/><a:satMod val="130000"/><a:shade val="90000"/></a:schemeClr></a:gs></a:gsLst><a:lin ang="16200000" scaled="0"/></a:gradFill></a:bgFillStyleLst></a:fmtScheme></a:themeElements><a:objectDefaults/><a:extraClrSchemeLst/></a:theme>`;
}
function deckToPptx(deck, adaptBlock) {
  const prepared = prepareDeck(deck, adaptBlock);
  const entries = [
    { name: "[Content_Types].xml", data: contentTypes(prepared.slides, prepared.media) },
    { name: "_rels/.rels", data: rootRelationships() },
    { name: "docProps/core.xml", data: coreProperties() },
    { name: "docProps/app.xml", data: appProperties(prepared.slides.length) },
    { name: "ppt/presentation.xml", data: presentationXml(prepared.slides.length) },
    { name: "ppt/_rels/presentation.xml.rels", data: presentationRelationships(prepared.slides.length) },
    { name: "ppt/presProps.xml", data: presentationProperties() },
    { name: "ppt/viewProps.xml", data: viewProperties() },
    { name: "ppt/tableStyles.xml", data: tableStyles() },
    { name: "ppt/slideMasters/slideMaster1.xml", data: slideMaster() },
    { name: "ppt/slideMasters/_rels/slideMaster1.xml.rels", data: slideMasterRelationships() },
    { name: "ppt/slideLayouts/slideLayout1.xml", data: slideLayout() },
    { name: "ppt/slideLayouts/_rels/slideLayout1.xml.rels", data: slideLayoutRelationships() },
    { name: "ppt/theme/theme1.xml", data: themeXml() }
  ];
  for (let i = 0; i < prepared.slides.length; ++i) {
    const slide = prepared.slides[i];
    entries.push({
      name: `ppt/slides/slide${i + 1}.xml`,
      data: textStream(slideXml(slide))
    });
    entries.push({
      name: `ppt/slides/_rels/slide${i + 1}.xml.rels`,
      data: slideRelationships(slide)
    });
  }
  for (const media of prepared.media) {
    entries.push({
      name: `ppt/media/image${media.index}.${media.extension}`,
      data: new Response(media.bytes).body
    });
  }
  return createZip(entries);
}
export {
  LOGO_DEFAULT_TEXT,
  MAX_TOTAL_TEXT_LENGTH,
  deckToPptx,
  measureText
};
