# Nod auf Coolify

[Nod](https://github.com/n8n-io/nod) (Apache-2.0, vom n8n-Team) ist ein persönlicher
Agent mit eigener Sandbox und eigenem Browser. Diese Compose-Datei baut Nod direkt aus
einem festen Upstream-Commit und läuft als Coolify-Anwendung (Build Pack "Docker Compose").

- Eine Instanz gehört genau einer Person; das Zugangs-Token gibt vollen Zugriff.
- Coolify-Umgebungsvariablen: `NOD_PUBLIC_URL` (exakte HTTPS-Adresse), `NOD_AUTH_TOKEN`
  (`openssl rand -hex 32`), `NOD_VAULT_KEY` (`openssl rand -base64 32`),
  `NOD_POSTGRES_PASSWORD` (`openssl rand -hex 32`). Vault-Schlüssel nie verlieren:
  ohne ihn sind gespeicherte Anmeldungen unbrauchbar.
- Domain in Coolify auf den Dienst `server`, Port 4310.
- Der Dienst `runtime` bekommt den Docker-Socket, lässt aber nur `exec`/`inspect` auf
  die beiden Nod-Container durch. Coolify-Option „Consistent Container Names“ an,
  dann `NOD_WORKSPACE_CONTAINER=nod-workspace-<app-uuid>` und
  `NOD_BROWSER_CONTAINER=nod-browser-<app-uuid>` als Variablen setzen.
- Update: Commit-Hash in `compose.yaml` (zwei Stellen) ersetzen, neu deployen.
