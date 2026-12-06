# buzz-apps

Web-Apps, die Buzz-Agents bauen. Jede App liegt in `apps/<slug>` und läuft auf
Coolify (apps.uds.university, Projekt „Buzz Apps“) unter `https://app-<slug>.uds.university`.

- CLI: `~/.buzz/bin/buzz-apps` (create, deploy, status, list, logs) — Token aus `~/.config/oeros/coolify.env`.
- Buzz-Plugin: `plugin/` (`uds.coolify-apps`), Agent-Werkzeuge `coolapps_*` und Panel.
- Coolify zieht das Repo über einen nur lesenden Deploy-Key.

Apps sind öffentlich. Keine vertraulichen Daten einbauen.
