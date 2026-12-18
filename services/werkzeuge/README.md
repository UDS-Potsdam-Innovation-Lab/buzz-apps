# UDS Werkzeuge (Prototyp)

MCP-Gateway mit Anmeldung für Menschen und Agenten und einem gemeinsamen Markdown-Editor.

- Menschen melden sich im Browser an: Login-Link (Admin erzeugt ihn) oder Microsoft 365 (wenn `MS_CLIENT_ID`/`MS_CLIENT_SECRET` gesetzt sind).
- Agenten verbinden sich per MCP unter `/mcp`: per OAuth (Claude Code, Claude Desktop: `claude mcp add --transport http werkzeuge <url>/mcp`) oder mit einem Agenten-Schlüssel (`Authorization: Bearer wk_…`). Agenten handeln immer im Auftrag einer Person und haben deren Rechte.
- Dokumente sind Yjs-Dokumente (Markdown). Menschen schreiben im Browser, Agenten über MCP-Tools. Man sieht Cursor und Namen der Agenten live.

## Umgebungsvariablen

| Name | Bedeutung |
|---|---|
| `PUBLIC_URL` | öffentliche Adresse, z. B. `https://werkzeuge.example.org` |
| `SETUP_TOKEN` | Schlüssel für die Ersteinrichtung unter `/setup?token=…` (erste Person wird Admin) |
| `DATA_DIR` | Datenordner (Standard `/data`, als Volume einbinden) |
| `MS_CLIENT_ID`, `MS_CLIENT_SECRET`, `MS_TENANT_ID` | optional: Entra-App für die Microsoft-Anmeldung, Redirect-URI `<PUBLIC_URL>/login/microsoft/callback` |
| `ALLOWED_EMAIL_DOMAINS` | optional: Domains, deren Microsoft-Konten automatisch angelegt werden (kommagetrennt) |

## Lokal

```bash
npm install
SETUP_TOKEN=test npm run dev   # http://localhost:3000/setup?token=test
```
