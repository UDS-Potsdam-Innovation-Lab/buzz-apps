# buzz-apps

Web-Apps, die Buzz-Agents bauen, und das Buzz-Plugin dazu. Jede App liegt in `apps/<slug>`
und läuft auf Coolify (apps.uds.university, Projekt „Buzz Apps“) unter `https://app-<slug>.uds.university`.
Coolify zieht das Repo über einen nur lesenden Deploy-Key.

**Apps sind öffentlich, dieses Repo auch. Keine vertraulichen Daten einbauen.**

| Ordner | Inhalt |
|---|---|
| `apps/<slug>/` | die Apps (statisch oder Node) |
| `plugin/` | Buzz-Plugin `uds.coolify-apps`: Agent-Werkzeuge `coolapps_*`, Seite „UDS Apps“ im App-Dock |
| `cli/buzz-apps` | CLI, die das Plugin startet (create, deploy, status, list, logs, visibility, check) |
| `services/pfoertner/` | Anmeldedienst für private Apps |

## Plugin installieren

Das Plugin läuft nur in Buzz Desktop unter macOS und Linux (es startet `bash`).

1. **Voraussetzungen** auf dem eigenen Rechner: `bash`, `curl`, `jq`, `git`, `rsync`.
2. **Coolify-Token** in `~/.config/oeros/coolify.env` ablegen (bekommst du von jan; nie ins Repo, nie in den Chat):
   ```sh
   mkdir -p ~/.config/oeros
   printf 'COOLIFY_TOKEN=%s\n' '<token>' > ~/.config/oeros/coolify.env
   chmod 600 ~/.config/oeros/coolify.env
   ```
3. **CLI installieren** (das Plugin erwartet sie unter `~/.buzz/bin/buzz-apps`):
   ```sh
   git clone https://github.com/UDS-Potsdam-Innovation-Lab/buzz-apps ~/.buzz/REPOS/buzz-apps
   mkdir -p ~/.buzz/bin
   install -m 755 ~/.buzz/REPOS/buzz-apps/cli/buzz-apps ~/.buzz/bin/buzz-apps
   ~/.buzz/bin/buzz-apps check
   ```
   `check` muss `"ok": true` melden.
4. **Plugin hinzufügen:** Buzz → Settings → Plugins → Manage plugins → Add from Git
   - Repository: `https://github.com/UDS-Potsdam-Innovation-Lab/buzz-apps`
   - Folder: `plugin`

   Buzz fragt beim Installieren, ob das Plugin `bash` starten darf. Bestätigen.

Ausrollen (`deploy`) schreibt nach `main` dieses Repos. Dafür brauchst du Schreibrechte in der
GitHub-Organisation und ein angemeldetes `git` (z. B. `gh auth login`). Lesen (`list`, `status`, `logs`) geht mit dem Token allein.

## Einstellungen

Die CLI enthält keine Coolify-UUIDs. Sie sucht Projekt, Server und Deploy-Key über ihre Namen.
Abweichungen kommen in die Umgebung oder in `~/.config/buzz-apps/config.env`:

| Variable | Standard |
|---|---|
| `COOLIFY_API` | `https://apps.uds.university/api/v1` |
| `BUZZ_APPS_PROJECT` | `Buzz Apps` |
| `BUZZ_APPS_ENVIRONMENT` | `production` |
| `BUZZ_APPS_SERVER` | leer: der Server, auf dem Coolify selbst läuft |
| `BUZZ_APPS_DEPLOY_KEY` | `buzz-apps-deploy-key` |
| `BUZZ_APPS_DESTINATION_UUID` | leer; nur nötig, wenn der Server mehrere Docker-Netze hat |
| `BUZZ_APPS_DOMAIN` | `uds.university` |
| `BUZZ_APPS_CHECKOUT` | `~/.buzz/REPOS/buzz-apps` |
| `BUZZ_APPS_CLI` | `~/.buzz/bin/buzz-apps` (Pfad, den das Plugin startet) |

Den Token liest die CLI nur aus `~/.config/oeros/coolify.env`.

## Private Apps

`buzz-apps visibility <slug> private` stellt eine App hinter den Pförtner (`services/pfoertner`, Coolify-App
`buzz-pfoertner`, Traefik forward-auth). Wer sie aufruft, schreibt in Buzz dem Agent **Pförtner** eine DM
`login <slug>` und bekommt einen Einmal-Link; danach gilt die Anmeldung 30 Tage in diesem Browser.
Weil nur Community-Mitglieder dem Agent schreiben können, haben genau sie Zugang.
`buzz-apps visibility <slug> public` macht die App wieder öffentlich.
