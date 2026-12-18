# Vorbilder und übernommene Teile (regelmäßig auf Neuerungen prüfen)

Hier steht, was KI-CollabHub von anderen Projekten übernimmt oder nachbaut, mit dem Stand, gegen den zuletzt verglichen wurde.
Beim Prüfen: Änderungen seit dem genannten Commit ansehen, Relevantes übernehmen, Stand hier aktualisieren.

## Cloudflare OS (Apache-2.0)

Repo: https://github.com/cloudflare/cloudflare-os · zuletzt verglichen: `19ad1723e2` (2026-12-17)

| Bereich bei Cloudflare OS | Pfad | Bei uns | Art |
|---|---|---|---|
| Blaupausen (Kopie ohne Daten) | `docs/blueprints.md` | Tool `copy`, „Als Vorlage kopieren“ | nachgebaut |
| Teilen mit Rechten der Empfangenden | `docs/sharing.md` | Apps laufen mit den Rechten der Betrachtenden, App-Rechte | nachgebaut |
| Gatekeeper (Zugänge zu Fremdsystemen, Regeln, Protokoll) | `docs/gatekeeper-*.md`, `.agents/skills/write-gatekeeper/` | Protokoll (`server/audit.js`); Gatekeeper selbst geplant | teilweise |
| KI über Gateway, Kosten je Person | `docs/ai-gateway-billing.md` | `/api/llm` mit Stundenlimit je Person, Protokoll | teilweise |
| Ungelesen-Stand | `docs/user-unread-*.md` | – | offen |
| Sheets-Blueprint | `packages/bundled-blueprints/blueprints/workspace-sheets/` (`lib/formula.ts`, `xlsx.ts`, `pivot.ts`, `charts.ts`) | `lib/formula.ts` übernommen als `shared/vendor/cf-formula.js` (Anpassung in `shared/formula.js`); xlsx/csv über `server/sheetio.js` | **übernommen** (formula.ts @ 19ad1723e2); `charts.ts` (valueAxis) und `pivot.ts` (Rechnung) **angepasst übernommen** in `shared/analysis.js` @ 19ad1723e2 |
| Slides-Blueprint | `packages/bundled-blueprints/blueprints/workspace-slides/` (`lib/layouts.ts`, `pptx.ts`, `branding.ts`) | eigene Folien (`web/kinds/slides.js`); PPTX-Renderer `libraries/pptx` + `libraries/zip` übernommen als `server/vendor/cf-pptx.js`, Anpassung `server/slidesio.js` | **übernommen** (pptx/zip @ 19ad1723e2); `lib/layouts.ts` beobachten |
| Docs-Blueprint | `packages/bundled-blueprints/blueprints/workspace-docs/` | eigener Texteditor (`web/kinds/text.js`) | beobachten |
| Agenten-Regeln für sichtbares Editieren | README der Blueprints („How agents should edit“) | schrittweises Tippen/Setzen (`server/docs.js` agentWrite/agentSetCells) | nachgebaut |

Übernommener Code muss den Apache-2.0-Hinweis behalten (Datei-Kopf + Eintrag in `NOTICE`).

## nod (n8n Labs, Apache-2.0)

Repo: https://github.com/n8n-io/nod · zuletzt verglichen: `914cebaa07` (2026-12-18)

| Bereich bei nod | Pfad | Bei uns | Art |
|---|---|---|---|
| PPTX im Browser lesen und zeichnen | `src/web/components/attachment-slides.tsx` | Folien-Import `server/slidesio.js` (fromPptx, serverseitig) | nachgebaut |
| xlsx/csv-Import, Format- und Datumserkennung, Warnung bei nicht unterstützten Teilen | `src/web/lib/sheet-edit.ts`, `src/web/lib/convert.tsx` | `server/sheetio.js` (gleiche Bibliothek @e965/xlsx, Trennzeichen-Erkennung) | nachgebaut |
| Regeln und Vorlage für HTML-Seiten von Agenten | `src/runtime/skills/artifacts/references/pages.md` | `shared/app-guide.js` (Tool app_guide, Grundgerüst neuer Apps) | nachgebaut |
| Artefakte mit Versionen, gleicher Pfad = neue Version | `src/server/artifacts.ts` | Versionen je Dokument | nachgebaut |

## MCP Apps (Spezifikation 2026-01-26)

https://modelcontextprotocol.io/extensions/apps/overview · Ressource `ui://werkzeuge/view.html`, `web/view.js`. Prüfen: neue Host-Nachrichten, Anzeige-Modi, CSP-Felder.

## Gestaltung

- nod.n8n.io (n8n Labs): Farben, Pills, Mono-Großbuchstaben, nur nachempfunden (Code-Kandidaten siehe Abschnitt nod).
- Schriften Geist und Geist Mono (SIL OFL 1.1, Paket `geist` 1.10.0), `web/fonts/`.

## Bibliotheken

Yjs, y-protocols, y-websocket, y-codemirror.next, CodeMirror 6, @modelcontextprotocol/sdk, marked, DOMPurify: über `package.json`, Updates per `npm outdated`.
