# Pförtner

Anmeldedienst vor privaten Apps (`buzz-apps visibility <slug> private`). Traefik fragt bei jedem Aufruf
einer privaten App `/auth` (forward-auth). Ohne gültiges Cookie zeigt der Dienst eine Seite: „Schreib dem
Agent Pförtner in Buzz `login <slug>`“. Der Buzz-Agent „Pförtner“ prüft so nebenbei die Mitgliedschaft:
DMs an ihn kann nur schicken, wer in der Community ist. Er holt über `POST /api/links` einen Einmal-Link
und schickt ihn per DM zurück. Der Link setzt ein Cookie nur für diese App.

| Variable | Bedeutung |
|---|---|
| `PF_SECRET` | Schlüssel für Links und Cookies (mind. 32 Zeichen, nur in Coolify) |
| `PF_API_TOKEN` | Bearer-Token für `POST /api/links` (mind. 32 Zeichen, nur in Coolify und beim Agent) |
| `PF_DOMAIN` | erlaubte Domain der Apps, Standard `uds.university` |
| `PF_COOKIE_DAYS` | Gültigkeit der Anmeldung, Standard 30 |
| `PF_LINK_MINUTES` | Gültigkeit eines Einmal-Links, Standard 15 |

Endpunkte: `GET /auth` (Traefik), `POST /api/links` `{host, pubkey, next?}` → `{url}`, `GET /health`.
Die App bekommt nach der Anmeldung den Header `X-Buzz-Pubkey` (hex), wenn Traefik ihn durchreicht.

Test: `node test.mjs`.
