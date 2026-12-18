# KI-CollabHub (Prototyp)

MCP-Gateway mit Anmeldung für Menschen und Agenten und einem gemeinsamen Markdown-Editor.

- Menschen melden sich im Browser an: Login-Link (Admin erzeugt ihn) oder Microsoft 365 (wenn `MS_CLIENT_ID`/`MS_CLIENT_SECRET` gesetzt sind).
- Agenten verbinden sich per MCP unter `/mcp`: per OAuth (Claude Code, Claude Desktop: `claude mcp add --transport http werkzeuge <url>/mcp`) oder mit einem Agenten-Schlüssel (`Authorization: Bearer wk_…`). Agenten handeln immer im Auftrag einer Person und haben deren Rechte.
- Vier Arten, alle live gemeinsam (Yjs): **Text** (Markdown), **Tabelle** (rund 140 Excel-Funktionen aus Cloudflare OS, deutsch und englisch; Import und Export als xlsx/csv; Diagramme und Pivot-Tabellen, die live mitrechnen), **Folien** (Layouts, Präsentieren), **App** (HTML/JS wie ein Claude-Artefakt, abgeschottet im iframe). Menschen arbeiten im Browser, Agenten über MCP-Tools; man sieht live, wer woran arbeitet.
- **MCP App:** `create` und `open` liefern eine Oberfläche (`ui://werkzeuge/view.html`), die Clients mit MCP-Apps-Unterstützung direkt im Chat zeigen. Sie verbindet sich mit einem kurzlebigen Schlüssel nur für dieses Dokument.
- **App-Rechte** (Besitzer:in, im Teilen-Bereich): Werkzeuge keine/nur lesen/lesen+ändern, einzelne sperren, KI, persönlicher Speicher, gemeinsamer Speicher nur lesen; serverseitig erzwungen. Nutzer:innen wählen bei der Zustimmung einzelne Werkzeuge ab.
- **App-Schnittstelle** (`window.collabhub` in Apps, `window.werkzeuge` als Alias): `get/set/delete/keys/onChange` (gemeinsamer Speicher, live), `mine.get/set` (pro Person, serverseitig), `me()`, `llm.complete()` (nur mit `ANTHROPIC_API_KEY`), `tools.list/call()` (Gateway-Werkzeuge als die Person, die die App nutzt; die App erklärt sie in `<meta name="collabhub-tools" content="list,read">`, Zustimmung einmal, Änderungen pro Aufruf bestätigen). Kein Netzwerk nach außen (CSP).

## Umgebungsvariablen

| Name | Bedeutung |
|---|---|
| `PUBLIC_URL` | öffentliche Adresse, z. B. `https://collabhub.example.org` |
| `SETUP_TOKEN` | Schlüssel für die Ersteinrichtung unter `/setup?token=…` (erste Person wird Admin) |
| `DATA_DIR` | Datenordner (Standard `/data`, als Volume einbinden) |
| `MS_CLIENT_ID`, `MS_CLIENT_SECRET`, `MS_TENANT_ID` | optional: Entra-App für die Microsoft-Anmeldung, Redirect-URI `<PUBLIC_URL>/login/microsoft/callback` |
| `MS_ALLOWED_TENANTS` | optional: erlaubte Entra-Tenant-IDs (kommagetrennt). Ohne Angabe gilt nur `MS_TENANT_ID`, wenn das eine Tenant-ID ist; sonst ist die Microsoft-Anmeldung gesperrt. Konten werden an die feste Microsoft-ID gebunden, nicht an die E-Mail. |
| `ANTHROPIC_API_KEY`, `LLM_MODEL`, `LLM_PER_HOUR` | optional: KI-Aufrufe aus Apps über das Gateway |
| `ALLOWED_EMAIL_DOMAINS` | optional: Domains, deren Microsoft-Konten automatisch angelegt werden (kommagetrennt) |

## Lokal

```bash
npm install
SETUP_TOKEN=test npm run dev   # http://localhost:3000/setup?token=test
```

## Änderungsprotokoll

Sichtbare Änderungen in `server/changelog.js` eintragen; sie erscheinen unter `/neu`.
