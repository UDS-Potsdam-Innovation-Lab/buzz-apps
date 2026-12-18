// Echte PowerPoint-Diagramme (DrawingML-Charts) für Folien mit dem Layout chart.
// Der Renderer (vendor/cf-pptx.js) kennt keine Diagramme: dort steht zunächst ein Platzhalter-Rechteck
// in der Markierungsfarbe CHART_MARK. withCharts ersetzt es durch ein Diagramm samt eingebetteter
// Excel-Tabelle, damit „Daten bearbeiten“ in PowerPoint funktioniert.
import { unzipSync, zipSync, strFromU8, strToU8 } from 'fflate'
import * as XLSX from '@e965/xlsx'
import { seriesColors, mix } from '../shared/slidedata.js'

export const CHART_MARK = '#C0FFEE'
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const SHEET = 'Tabelle1'
const x = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
const hex = c => String(c || '#000000').replace('#', '').toUpperCase()
const col = i => String.fromCharCode(65 + i)
const fill = c => `<a:solidFill><a:srgbClr val="${hex(c)}"/></a:solidFill>`
const txPr = (size, color, font) => `<c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="${size}">${fill(color)}<a:latin typeface="${x(font)}"/></a:defRPr></a:pPr><a:endParaRPr lang="de-DE"/></a:p></c:txPr>`

function strCache (vals) { return `<c:strCache><c:ptCount val="${vals.length}"/>${vals.map((v, i) => `<c:pt idx="${i}"><c:v>${x(v)}</c:v></c:pt>`).join('')}</c:strCache>` }
function numCache (vals) { return `<c:numCache><c:formatCode>General</c:formatCode><c:ptCount val="${vals.length}"/>${vals.map((v, i) => v == null ? '' : `<c:pt idx="${i}"><c:v>${v}</c:v></c:pt>`).join('')}</c:numCache>` }

// data: { labels, series: [{ name, values }] } aus parseSeries; type: bar | line | pie
export function chartXml (data, type, th) {
  const n = data.labels.length
  const colors = seriesColors(th.accent)
  const grid = mix(th.fg, th.bg, 0.15); const axis = mix(th.fg, th.bg, 0.4)
  const series = type === 'pie' ? data.series.slice(0, 1) : data.series
  const single = series.length === 1
  const ser = series.map((s, i) => {
    const c = colors[i % colors.length]
    const tx = `<c:tx><c:strRef><c:f>${SHEET}!$${col(i + 1)}$1</c:f>${strCache([s.name])}</c:strRef></c:tx>`
    const cat = `<c:cat><c:strRef><c:f>${SHEET}!$A$2:$A$${n + 1}</c:f>${strCache(data.labels)}</c:strRef></c:cat>`
    const val = `<c:val><c:numRef><c:f>${SHEET}!$${col(i + 1)}$2:$${col(i + 1)}$${n + 1}</c:f>${numCache(s.values)}</c:numRef></c:val>`
    const head = `<c:idx val="${i}"/><c:order val="${i}"/>${tx}`
    if (type === 'pie') {
      const pts = data.labels.map((_, j) => `<c:dPt><c:idx val="${j}"/><c:bubble3D val="0"/><c:spPr>${fill(colors[j % colors.length])}<a:ln w="19050">${fill(th.bg)}</a:ln></c:spPr></c:dPt>`).join('')
      const lbl = `<c:dLbls><c:numFmt formatCode="0 %" sourceLinked="0"/><c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr>${txPr(1400, th.fg, th.ff)}<c:dLblPos val="outEnd"/><c:showLegendKey val="0"/><c:showVal val="0"/><c:showCatName val="0"/><c:showSerName val="0"/><c:showPercent val="1"/><c:showBubbleSize val="0"/><c:showLeaderLines val="1"/></c:dLbls>`
      return `<c:ser>${head}${pts}${lbl}${cat}${val}</c:ser>`
    }
    if (type === 'line') {
      return `<c:ser>${head}<c:spPr><a:ln w="38100" cap="rnd">${fill(c)}<a:round/></a:ln></c:spPr><c:marker><c:symbol val="circle"/><c:size val="7"/><c:spPr>${fill(c)}<a:ln>${fill(c)}</a:ln></c:spPr></c:marker>${cat}${val}<c:smooth val="0"/></c:ser>`
    }
    // Säulen: bei einer Reihe Werte über den Säulen, wie auf Folien üblich
    const lbl = single && n <= 12 ? `<c:dLbls><c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr>${txPr(1400, th.fg, th.ff)}<c:dLblPos val="outEnd"/><c:showLegendKey val="0"/><c:showVal val="1"/><c:showCatName val="0"/><c:showSerName val="0"/><c:showPercent val="0"/><c:showBubbleSize val="0"/></c:dLbls>` : ''
    return `<c:ser>${head}<c:spPr>${fill(c)}</c:spPr><c:invertIfNegative val="0"/>${lbl}${cat}${val}</c:ser>`
  }).join('')
  const axes = `<c:catAx><c:axId val="5001"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="b"/><c:numFmt formatCode="General" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="low"/><c:spPr><a:ln w="9525">${fill(axis)}</a:ln></c:spPr>${txPr(1300, th.fg, th.ff)}<c:crossAx val="5002"/><c:crosses val="autoZero"/><c:auto val="1"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/><c:noMultiLvlLbl val="0"/></c:catAx>` +
    `<c:valAx><c:axId val="5002"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="l"/><c:majorGridlines><c:spPr><a:ln w="9525">${fill(grid)}</a:ln></c:spPr></c:majorGridlines><c:numFmt formatCode="General" sourceLinked="1"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:spPr><a:ln><a:noFill/></a:ln></c:spPr>${txPr(1200, mix(th.fg, th.bg, 0.7), th.ff)}<c:crossAx val="5001"/><c:crosses val="autoZero"/><c:crossBetween val="between"/></c:valAx>`
  const plot = type === 'pie'
    ? `<c:pieChart><c:varyColors val="1"/>${ser}<c:firstSliceAng val="0"/></c:pieChart>`
    : type === 'line'
      ? `<c:lineChart><c:grouping val="standard"/><c:varyColors val="0"/>${ser}<c:marker val="1"/><c:axId val="5001"/><c:axId val="5002"/></c:lineChart>${axes}`
      : `<c:barChart><c:barDir val="col"/><c:grouping val="clustered"/><c:varyColors val="0"/>${ser}<c:gapWidth val="60"/><c:axId val="5001"/><c:axId val="5002"/></c:barChart>${axes}`
  const legend = type === 'pie' || !single ? `<c:legend><c:legendPos val="b"/><c:overlay val="0"/>${txPr(1300, th.fg, th.ff)}</c:legend>` : ''
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="${REL}"><c:lang val="de-DE"/><c:roundedCorners val="0"/><c:chart><c:autoTitleDeleted val="1"/><c:plotArea><c:layout/>${plot}<c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr></c:plotArea>${legend}<c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart><c:spPr><a:noFill/><a:ln><a:noFill/></a:ln></c:spPr>${txPr(1400, th.fg, th.ff)}<c:externalData r:id="rId1"><c:autoUpdate val="0"/></c:externalData></c:chartSpace>`
}

// Eingebettete Tabelle mit denselben Zahlen (Spalte A Bezeichnungen, ab B die Reihen)
export function chartWorkbook (data) {
  const rows = [['', ...data.series.map(s => s.name)], ...data.labels.map((l, i) => [l, ...data.series.map(s => s.values[i] ?? null)])]
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), SHEET)
  return new Uint8Array(XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }))
}

// charts: [{ slide: Index der Folie (ab 0), data, type }]; th: Design mit ff (Schrift für PowerPoint)
export function withCharts (buf, charts, th) {
  if (!charts.length) return buf
  const files = unzipSync(new Uint8Array(buf))
  const str = n => strFromU8(files[n])
  const put = (n, t) => { files[n] = typeof t === 'string' ? strToU8(t) : t }
  const presRels = str('ppt/_rels/presentation.xml.rels')
  const relMap = Object.fromEntries([...presRels.matchAll(/<Relationship [^>]*Id="([^"]+)"[^>]*Target="([^"]+)"/g)].map(m => [m[1], m[2]]))
  const order = [...str('ppt/presentation.xml').matchAll(/<p:sldId [^>]*r:id="([^"]+)"/g)].map(m => relMap[m[1]])
  let types = str('[Content_Types].xml')
  if (!/Extension="xlsx"/.test(types)) types = types.replace('<Default ', '<Default Extension="xlsx" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"/><Default ')
  charts.forEach((c, k) => {
    const target = order[c.slide]
    if (!target || c.data.error) return
    const slideFile = target.replace(/^.*\//, '')
    const path = `ppt/slides/${slideFile}`
    let xml = str(path)
    const at = xml.indexOf(`val="${hex(CHART_MARK)}"`)
    if (at < 0) return
    const start = xml.lastIndexOf('<p:sp>', at); const end = xml.indexOf('</p:sp>', at)
    if (start < 0 || end < 0) return
    const sp = xml.slice(start, end + 7)
    const off = /<a:off x="(\d+)" y="(\d+)"\/>/.exec(sp); const ext = /<a:ext cx="(\d+)" cy="(\d+)"\/>/.exec(sp)
    if (!off || !ext) return
    const n = k + 1
    put(`ppt/charts/chart${n}.xml`, chartXml(c.data, c.type, th))
    put(`ppt/embeddings/Diagrammdaten${n}.xlsx`, chartWorkbook(c.data))
    put(`ppt/charts/_rels/chart${n}.xml.rels`, `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/package" Target="../embeddings/Diagrammdaten${n}.xlsx"/></Relationships>`)
    const relPath = `ppt/slides/_rels/${slideFile}.rels`
    const sr = str(relPath)
    const rid = `rId${Math.max(0, ...[...sr.matchAll(/Id="rId(\d+)"/g)].map(m => +m[1])) + 1}`
    put(relPath, sr.replace('</Relationships>', `<Relationship Id="${rid}" Type="${REL}/chart" Target="../charts/chart${n}.xml"/></Relationships>`))
    const id = 9000 + n
    const frame = `<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="${id}" name="Diagramm ${n}"/><p:cNvGraphicFramePr/><p:nvPr/></p:nvGraphicFramePr><p:xfrm><a:off x="${off[1]}" y="${off[2]}"/><a:ext cx="${ext[1]}" cy="${ext[2]}"/></p:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:r="${REL}" r:id="${rid}"/></a:graphicData></a:graphic></p:graphicFrame>`
    xml = xml.slice(0, start) + frame + xml.slice(end + 7)
    put(path, xml)
    types = types.replace('</Types>', `<Override PartName="/ppt/charts/chart${n}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/></Types>`)
  })
  put('[Content_Types].xml', types)
  const ordered = { '[Content_Types].xml': files['[Content_Types].xml'], ...files }
  return Buffer.from(zipSync(ordered, { level: 6 }))
}
