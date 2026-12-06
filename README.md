# buzz-apps

Web-Apps, die Buzz-Agents bauen. Jede App liegt in `apps/<slug>` und läuft auf
Coolify (apps.uds.university, Projekt „Buzz Apps“) unter `https://app-<slug>.uds.university`.

- CLI: `cli/buzz-apps` (create, deploy, status, list, logs, check), installiert als `~/.buzz/bin/buzz-apps` — Token aus `~/.config/oeros/coolify.env`.
- Buzz-Plugin: `plugin/` (`uds.coolify-apps`):
  - Panel „UDS Apps“ neben dem Chat: Knopf in der Kanal-Kopfzeile, App-Liste mit Status, Öffnen, Link kopieren, Deploy-Log.
  - Seite „UDS Apps“ (Plugins in der Seitenleiste) und Settings-Karte (prüft Token, API, Projekt).
  - Agent-Werkzeuge `coolapps_*`; `coolapps_open` öffnet die App-Karte im Panel.
  - Eingebettete App-Ansicht nur, wo Buzz eine Browser-Ansicht hat (macOS); sonst öffnen Apps im System-Browser.
- Plugin installieren: Buzz → Settings → Plugins → Manage plugins → Add → Browse → Ordner `plugin/`.
- Coolify zieht das Repo über einen nur lesenden Deploy-Key.

Apps sind öffentlich. Keine vertraulichen Daten einbauen.
