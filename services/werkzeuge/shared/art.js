// Kleine Illustrationen im Papierfalt-Stil (Low-Poly, Facetten in Abstufungen der Hauptfarbe und Papiergrau).
// Farben kommen aus CSS-Klassen (.pf-*), damit hell und dunkel passen.

const P = (cls, pts) => `<polygon class="pf-${cls}" points="${pts}"/>`

// Werkzeugarten als gefaltete Papier-Symbole (viewBox 64×64)
export const KIND_ART = {
  text: P('p1', '14,8 40,8 52,20 52,58 14,58') + P('p2', '14,58 52,58 52,36') + P('p3', '14,8 14,58 24,48 24,18') +
    P('m2', '40,8 40,20 52,20') + P('m3', '40,8 52,20 46,14') +
    '<rect class="pf-ink" x="26" y="28" width="18" height="2.6" rx="1.3"/><rect class="pf-ink" x="26" y="35" width="14" height="2.6" rx="1.3"/><rect class="pf-ink" x="26" y="42" width="16" height="2.6" rx="1.3"/>',
  sheet: P('p1', '10,12 54,12 54,54 10,54') + P('p2', '10,54 54,54 54,30') +
    P('m1', '14,16 30,16 14,30') + P('m2', '30,16 30,30 14,30') + P('m3', '34,16 50,16 34,30') + P('m1', '50,16 50,30 34,30') +
    P('p3', '14,34 30,34 14,50') + P('p2', '30,34 30,50 14,50') + P('m2', '34,34 50,34 34,50') + P('m4', '50,34 50,50 34,50'),
  slides: P('p1', '8,12 56,12 56,42 8,42') + P('p2', '8,42 56,42 56,12') + P('m1', '26,19 42,27 26,35') + P('m3', '26,27 42,27 26,35') +
    P('p3', '30,42 34,42 30,58 26,58') + P('p3', '34,42 38,58 34,58 30,42') + P('m4', '8,10 56,10 56,13 8,13'),
  app: P('m1', '32,8 54,20 32,32 10,20') + P('m2', '10,20 32,32 32,58 10,46') + P('m3', '54,20 54,46 32,58 32,32') +
    P('m4', '32,32 54,20 54,30') + P('p1', '10,20 32,8 32,16') + '<circle class="pf-ink" cx="20" cy="38" r="2.4"/><circle class="pf-ink" cx="25" cy="41" r="2.4"/>'
}
export const kindArt = (kind, size = 36) => `<svg class="pf" viewBox="0 0 64 64" width="${size}" height="${size}" aria-hidden="true">${KIND_ART[kind] || KIND_ART.text}</svg>`

// Agent: facettierter Edelstein mit Papiergesicht (viewBox um 0,0, Radius ~60)
const agent = (cls = ['m1', 'm2', 'm3', 'm4']) => {
  const o = [[0, -65], [46, -46], [64, 0], [46, 46], [0, 65], [-46, 46], [-64, 0], [-46, -46]]
  let s = ''
  for (let i = 0; i < 8; i++) { const a = o[i]; const b = o[(i + 1) % 8]; s += P(cls[i % 4], `0,0 ${a} ${b}`) }
  return s + P('p1', '-22,-28 22,-28 36,0 22,28 -22,28 -36,0') + P('p2', '22,-28 36,0 22,28 0,0') + P('p3', '-22,28 22,28 0,0') +
    '<ellipse class="pf-eye" cx="-12" cy="-2" rx="5" ry="7"/><ellipse class="pf-eye" cx="12" cy="-2" rx="5" ry="7"/>'
}
// Mensch: gefaltete Papierfigur (Kopf + Oberkörper)
const human = () => P('w1', '-18,-58 18,-58 26,-36 0,-22 -26,-36') + P('w2', '18,-58 26,-36 0,-22') +
  P('w1', '-46,40 -30,-8 0,-16 30,-8 46,40') + P('w2', '0,-16 30,-8 46,40 0,40') + P('w3', '-30,-8 0,-16 -12,40 -46,40') +
  '<ellipse class="pf-eye" cx="-8" cy="-40" rx="3.2" ry="4.4"/><ellipse class="pf-eye" cx="8" cy="-40" rx="3.2" ry="4.4"/>'
const plane = P('p1', '-40,16 42,-18 0,20') + P('p3', '0,20 42,-18 8,38') + P('p2', '0,20 8,38 -4,28')
const shadow = (x, y, rx) => `<ellipse class="pf-shadow" cx="${x}" cy="${y}" rx="${rx}" ry="${rx / 7}"/>`

// Startbild: Mensch und Agent, dazwischen ein Papierflieger, dahinter die Werkzeuge
export const heroArt = () => `<svg class="pf hero-art" viewBox="0 0 720 240" role="img" aria-label="Ein Mensch und ein Agent arbeiten gemeinsam an Texten, Tabellen, Folien und Apps">
  ${shadow(130, 222, 70)}${shadow(590, 222, 70)}${shadow(360, 222, 110)}
  <g class="float-a" transform="translate(130,150)">${human()}</g>
  <g transform="translate(300,138) scale(1.35)">${KIND_ART.text}</g>
  <g transform="translate(372,150) scale(1.15)">${KIND_ART.sheet}</g>
  <g transform="translate(318,84) scale(1.05)">${KIND_ART.slides}</g>
  <g transform="translate(386,96) scale(.9)">${KIND_ART.app}</g>
  <path class="pf-trail" d="M190 112 C 240 40, 300 30, 344 52"/><path class="pf-trail" d="M470 60 C 500 40, 530 70, 548 96"/>
  <g class="float-b" transform="translate(470,58) rotate(-8)">${plane}</g>
  <g class="float-c" transform="translate(590,146)">${agent()}</g>
  <g transform="translate(646,86) scale(.22)">${agent(['w1', 'w2', 'w3', 'w1'])}</g>
</svg>`

// Kleine Szene für leere Listen und Hilfe
export const emptyArt = () => `<svg class="pf" viewBox="0 0 200 120" width="200" height="120" aria-hidden="true">${shadow(100, 112, 60)}<g transform="translate(60,46) scale(1.1)">${KIND_ART.text}</g><g class="float-b" transform="translate(140,44) scale(.6) rotate(-10)">${plane}</g></svg>`
export const plugArt = () => `<svg class="pf" viewBox="0 0 160 120" width="120" height="90" aria-hidden="true">${shadow(80, 112, 50)}<g transform="translate(80,62) scale(.7)">${agent()}</g><g class="float-b" transform="translate(130,26) scale(.45) rotate(-12)">${plane}</g></svg>`

// Wer hat geändert: Mensch, Agent oder beide gemeinsam (kleines Symbol fürs Protokoll)
export const WHO_LABEL = { human: 'Mensch', agent: 'Agent', both: 'Mensch und Agent gemeinsam' }
export const whoArt = (who, size = 26) => {
  const inner = who === 'human' ? `<g transform="translate(32,41) scale(.52)">${human()}</g>`
    : who === 'agent' ? `<g transform="translate(32,32) scale(.44)">${agent()}</g>`
      : `<g transform="translate(21,41) scale(.42)">${human()}</g><g transform="translate(45,34) scale(.3)">${agent()}</g>`
  return `<svg class="pf who who-${who}" viewBox="0 0 64 64" width="${size}" height="${size}" role="img" aria-label="${WHO_LABEL[who] || ''}"><title>${WHO_LABEL[who] || ''}</title>${inner}</svg>`
}
