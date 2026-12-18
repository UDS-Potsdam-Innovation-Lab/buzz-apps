// Leitfaden und Grundgerüst für Apps (Art „app“), die Agenten bauen.
// Regeln und Grundgerüst angelehnt an nod (n8n, Apache-2.0): src/runtime/skills/artifacts/references/pages.md

export const APP_BASE = (title = 'Titel') => `<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="collabhub-tools" content="list,read">
<title>${String(title).replace(/[<&]/g, '')}</title>
<style>
  :root {
    color-scheme: light dark;
    --bg: #fafafa; --surface: #fff; --fg: #151515; --muted: #636363;
    --border: #e3e3e3; --control: #8a8a8a; --accent: #1f8a66; --on-accent: #fff;
    --good: #16713a; --warn: #855d00; --bad: #b92323;
    --sans: 'Inter', 'Segoe UI', system-ui, sans-serif;
    --mono: ui-monospace, 'SF Mono', Menlo, Consolas, monospace;
  }
  @media (prefers-color-scheme: dark) {
    :root { --bg: #111; --surface: #1a1a1a; --fg: #ededed; --muted: #a3a3a3; --border: #ffffff1f;
      --accent: #7ddcbc; --on-accent: #0b1f18; --good: #62cf8c; --warn: #e3b84f; --bad: #ff8f8f; }
  }
  *, *::before, *::after { box-sizing: border-box; }
  body { margin: 0; background: var(--bg); color: var(--fg); font: 16px/1.55 var(--sans); -webkit-font-smoothing: antialiased; }
  .page { max-width: 860px; margin: 0 auto; padding: 40px 24px 80px; }
  .page.wide { max-width: 1080px; }
  h1, h2, h3 { line-height: 1.2; margin: 0; text-wrap: balance; }
  h1 { font-size: 32px; font-weight: 600; letter-spacing: -0.02em; }
  h2 { font-size: 21px; font-weight: 600; margin-top: 40px; padding-top: 24px; border-top: 1px solid var(--border); }
  p, ul, ol { max-width: 68ch; margin: 12px 0 0; }
  .eyebrow { font: 500 12px/1.4 var(--mono); letter-spacing: .08em; text-transform: uppercase; color: var(--muted); margin: 0 0 12px; }
  .lede { font-size: 19px; color: var(--muted); margin-top: 12px; }
  .row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-top: 16px; }
  .cols { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 16px; margin-top: 16px; }
  .card { background: var(--surface); border: 1px solid var(--border); border-radius: 12px; padding: 20px; }
  .figure { font-size: 32px; font-weight: 600; letter-spacing: -0.02em; font-variant-numeric: tabular-nums; }
  .pill { display: inline-block; padding: 2px 10px; border: 1px solid var(--border); border-radius: 999px; font-size: 13px; }
  .scroll { overflow-x: auto; margin-top: 16px; }
  table { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; }
  th { text-align: left; font-size: 13px; font-weight: 500; color: var(--muted); }
  th, td { padding: 10px 16px 10px 0; border-bottom: 1px solid var(--border); }
  td.num, th.num { text-align: right; }
  button, input, select, textarea { font: inherit; color: inherit; background: var(--surface); border: 1px solid var(--control); border-radius: 999px; padding: 8px 16px; }
  textarea { border-radius: 12px; width: 100%; }
  button { cursor: pointer; }
  button.primary { background: var(--accent); color: var(--on-accent); border-color: var(--accent); }
  :focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  @media (max-width: 640px) { .page { padding: 24px 16px 56px; } h1 { font-size: 26px; } }
</style>
</head>
<body>
<main class="page">
  <p class="eyebrow">App</p>
  <h1>${String(title).replace(/[<&]/g, '')}</h1>
  <p class="lede">Was diese App tut, in einem Satz.</p>
  <div class="card" style="margin-top:24px">
    <p style="margin:0">Gemeinsamer Zähler: <span class="figure" id="n">0</span></p>
    <div class="row"><button type="button" class="primary" id="plus">+1</button></div>
  </div>
</main>
<script>
  const show = v => { document.getElementById('n').textContent = v ?? 0 }
  collabhub.get('zaehler').then(show)
  collabhub.onChange((k, v) => k === 'zaehler' && show(v))
  document.getElementById('plus').onclick = async () => collabhub.set('zaehler', ((await collabhub.get('zaehler')) || 0) + 1)
</script>
</body>
</html>
`

export const APP_GUIDE = `# Apps bauen im KI-CollabHub

Eine App ist eine einzige HTML-Datei. Sie läuft abgeschottet (sandbox-iframe), für alle, die sie öffnen, live gemeinsam.

## Was die Umgebung erlaubt
- Kein Netz nach außen: fetch, XMLHttpRequest und WebSocket sind gesperrt. Daten kommen nur über collabhub.*.
- Bibliotheken nur von cdn.jsdelivr.net, unpkg.com oder cdnjs.cloudflare.com (z. B. Chart.js); Schriften von fonts.googleapis.com. Lieber wenig davon: alles CSS in ein <style>, eigenes JavaScript inline.
- Bilder als inline-SVG, data:-URI oder https-Adresse.
- localStorage, sessionStorage und Cookies werfen Fehler. Zustand in Variablen oder im gemeinsamen Speicher.
- Nicht navigieren, keine Formulare absenden: jede Schaltfläche ist <button type="button">.
- Kein alert(), prompt() oder confirm(): eigene Dialoge im Seiteninhalt bauen.

## Schnittstelle window.collabhub
- Gemeinsamer Speicher (für alle): await collabhub.get(key), await collabhub.set(key, value), await collabhub.delete(key), await collabhub.keys(), collabhub.onChange((key, value) => …)
- Wer gerade schaut: await collabhub.me()
- Pro Person: collabhub.mine.get(key) / collabhub.mine.set(key, value)
- KI: await collabhub.llm.complete(prompt)
- Werkzeuge des Hubs: await collabhub.tools.call(name, args); vorher in <meta name="collabhub-tools" content="list,read"> nennen. Wer die App nutzt, stimmt jedem Werkzeug einzeln zu; schreibende Aufrufe werden jedes Mal bestätigt.
- Was die App darf, legt die Besitzer:in unter „Teilen → App-Rechte“ fest; plane mit Ablehnung (try/catch, freundliche Meldung).

## Gestaltung
- Starte vom Grundgerüst (Werkzeug app_guide gibt es zurück, create ohne html nutzt es). Es hat hell und dunkel und folgt dem Thema der Person. Farben nur über die Variablen in :root; ändert sich eine, beide Themen anpassen.
- Höchstens sechs Schriftgrößen und drei Stärken (400 Lesen, 500 Beschriftung, 600 Überschriften). Ein h1, keine Ebene überspringen, Überschriften im Satzanfang groß.
- Akzentfarbe an höchstens zwei Stellen je Bildschirm (aktives Element, eine Kennzahl). Keine Verläufe, Schatten oder Leuchten als Schmuck.
- Abstände aus 4, 8, 12, 16, 24, 32, 48 px; Gruppen durch Raum trennen, erst dann durch Linien. Keine Karte in der Karte.
- Vergleichbare Werte als Tabelle, Zahlen rechtsbündig (td.num), Einheit im Kopf, Tabelle in .scroll.
- Muss bei 375 px Breite funktionieren (neben dem Chat). Raster fallen auf eine Spalte, keine festen Breiten.
- Das Wichtigste zuerst: Titel, ein Satz Zusammenfassung, dann Bedienung.
- Vor dem Abschluss ein Schmuckelement entfernen.

## Prüfen
- Nach write: read aufrufen und den Code ansehen; open zeigt die App live im Chat.
- Fehler im Browser landen nicht beim Agenten: Eingaben prüfen, try/catch um collabhub-Aufrufe, leere Zustände zeigen.
`
