// UDS Apps (Coolify): Builderlab-Apps-Ersatz.
// Agent-Werkzeuge rufen die CLI buzz-apps auf (cli/buzz-apps in diesem Repo,
// installiert nach ~/.buzz/bin/buzz-apps; Coolify-API und Repo
// UDS-Potsdam-Innovation-Lab/buzz-apps); ein Panel zeigt eine App
// neben dem Chat, wo Buzz eine Browser-Ansicht hat (macOS).
export const inject = ["react", "agents", "panels", "browser", "host", "pages"];

const APP_URL = /^https:\/\/app-[a-z0-9-]+\.uds\.university(\/|$)/;
const SLUG = /^[a-z][a-z0-9-]{1,38}[a-z0-9]$/;

export function apply(ctx) {
  const React = ctx.react;

  // Führt die CLI aus und liefert ihr JSON (stdout) oder wirft mit stderr.
  async function run(args, signal) {
    if (!ctx.host.spawn) throw new Error("Diese Buzz-Version kann keine Prozesse starten (nur Desktop).");
    let out = "";
    let err = "";
    const proc = await ctx.host.spawn("buzz-apps", {
      args,
      onStdout: (d) => { out += d; },
      onStderr: (d) => { err += d; },
    });
    const abort = () => { void proc.kill(); };
    signal?.addEventListener?.("abort", abort, { once: true });
    try {
      const code = await proc.exited;
      if (code !== 0) throw new Error((err || out || `buzz-apps beendet mit ${code}`).trim());
      return out.trim();
    } finally {
      signal?.removeEventListener?.("abort", abort);
    }
  }

  const str = (args, name) => {
    const v = args?.[name];
    if (typeof v !== "string" || !v.trim()) throw new Error(`${name} fehlt`);
    return v.trim();
  };
  const slugOf = (args) => {
    const s = str(args, "slug");
    if (!SLUG.test(s)) throw new Error("slug: a-z, 0-9 und '-', 3–40 Zeichen, beginnt mit Buchstabe");
    return s;
  };

  // Panel: öffnet eine App-URL beside the conversation.
  const View = ctx.browser.View;
  function AppView({ target }) {
    if (!ctx.browser.available || !View) {
      return React.createElement(
        "div",
        { style: { padding: "var(--space-panel-inset)" } },
        React.createElement("p", null, "Diese Buzz-Version kann Apps nicht eingebettet anzeigen."),
        React.createElement("a", { href: target, target: "_blank", rel: "noreferrer" }, target),
      );
    }
    return React.createElement(View, { url: target, storage: "uds-coolify-apps", label: new URL(target).hostname });
  }
  ctx.panels.register({
    id: "app",
    title: "UDS App",
    inline: false,
    keepOpen: true,
    matches: (target) => typeof target === "string" && APP_URL.test(target),
    component: AppView,
  });


  // Seite in der Navigation: Übersicht aller Agent-Apps.
  function AppsPage() {
    const [state, setState] = React.useState({ loading: true, apps: [], error: "" });
    const load = React.useCallback(() => {
      setState((s) => ({ ...s, loading: true, error: "" }));
      run(["list"]).then(
        (out) => setState({ loading: false, apps: JSON.parse(out || "[]"), error: "" }),
        (e) => setState({ loading: false, apps: [], error: String(e?.message || e) }),
      );
    }, []);
    React.useEffect(() => { load(); }, [load]);
    const h = React.createElement;
    return h("section", { style: { padding: "var(--space-panel-inset)", display: "grid", gap: "var(--space-2)" } },
      h("h1", null, "UDS Apps"),
      h("p", null, "Web-Apps, die Agents auf Coolify (apps.uds.university) ausgerollt haben. Agents legen sie mit den Werkzeugen coolapps_* an. Apps sind öffentlich, außer sie wurden privat geschaltet (Anmeldung per DM „login <slug>“ an den Agent Pförtner)."),
      h("div", null, h("button", { type: "button", onClick: load, disabled: state.loading }, state.loading ? "Lädt …" : "Aktualisieren")),
      state.error ? h("p", { role: "alert" }, "Fehler: " + state.error) : null,
      !state.loading && !state.error && state.apps.length === 0 ? h("p", null, "Noch keine Apps.") : null,
      ...state.apps.map((a) => h("div", { key: a.slug, className: "ui-card", style: { padding: "var(--space-2)", display: "grid", gap: "4px" } },
        h("strong", null, a.slug),
        h("a", { href: a.url, target: "_blank", rel: "noreferrer" }, a.url),
        h("span", { style: { color: "var(--color-text-secondary, inherit)" } }, "Status: " + (a.status || "unbekannt")),
      )),
    );
  }
  ctx.pages.register({ id: "main", title: "UDS Apps", primary: true, placement: "dock", icon: 'data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A//www.w3.org/2000/svg%22%20width%3D%2224%22%20height%3D%2224%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%20stroke%3D%22currentColor%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%20%3E%20%3Cpath%20stroke%3D%22none%22%20d%3D%22M0%200h24v24H0z%22%20fill%3D%22none%22%20/%3E%20%3Cpath%20d%3D%22M4%205a1%201%200%200%201%201%20-1h4a1%201%200%200%201%201%201v4a1%201%200%200%201%20-1%201h-4a1%201%200%200%201%20-1%20-1l0%20-4%22%20/%3E%20%3Cpath%20d%3D%22M4%2015a1%201%200%200%201%201%20-1h4a1%201%200%200%201%201%201v4a1%201%200%200%201%20-1%201h-4a1%201%200%200%201%20-1%20-1l0%20-4%22%20/%3E%20%3Cpath%20d%3D%22M14%2015a1%201%200%200%201%201%20-1h4a1%201%200%200%201%201%201v4a1%201%200%200%201%20-1%201h-4a1%201%200%200%201%20-1%20-1l0%20-4%22%20/%3E%20%3Cpath%20d%3D%22M14%207l6%200%22%20/%3E%20%3Cpath%20d%3D%22M17%204l0%206%22%20/%3E%20%3C/svg%3E', component: AppsPage });

  ctx.agents.addInstructions({
    id: "usage",
    text: "Web-Apps veröffentlichst du mit den Werkzeugen coolapps_* auf Coolify (https://app-<slug>.uds.university), nicht mit apps_* (Builderlab). Apps sind öffentlich, bis jemand sie mit coolapps_visibility privat schaltet (nur Community-Mitglieder, Anmeldung per DM „login <slug>“ an den Agent Pförtner). Vertrauliches nur in private Apps.",
  });

  ctx.agents.addTool({
    name: "coolapps_create",
    description:
      "Lege eine neue Web-App auf Coolify an (einmal pro App). runtime static: ein Ordner mit index.html. runtime node: ein Ordner mit package.json und Skript \"start\", Server auf Port 3000. Liefert slug und URL https://app-<slug>.uds.university. Danach coolapps_deploy.",
    inputSchema: {
      type: "object",
      properties: {
        slug: { type: "string", description: "Kurzname, a-z 0-9 und '-', 3–40 Zeichen; wird Teil der URL." },
        runtime: { type: "string", enum: ["static", "node"], description: "Standard static." },
      },
      required: ["slug"],
      additionalProperties: false,
    },
    async call(client, _context, args) {
      const runtime = args.runtime ?? "static";
      if (runtime !== "static" && runtime !== "node") throw new Error("runtime: static oder node");
      return run(["create", slugOf(args), runtime], client?.signal);
    },
  });

  ctx.agents.addTool({
    name: "coolapps_deploy",
    description:
      "Veröffentliche einen Ordner als neue Version einer mit coolapps_create angelegten App und warte, bis sie läuft (bis ca. 10 Minuten). Der Ordner muss ein absoluter Pfad im Home-Verzeichnis sein; bei static liegt index.html direkt darin (gebaute Seite, z. B. dist/). Liefert commit, result (finished/failed) und http_status. Bei failed: coolapps_logs lesen, beheben, erneut deployen.",
    inputSchema: {
      type: "object",
      properties: {
        slug: { type: "string" },
        dir: { type: "string", description: "Absoluter Pfad des Ordners." },
      },
      required: ["slug", "dir"],
      additionalProperties: false,
    },
    async call(client, _context, args) {
      const dir = str(args, "dir");
      if (!dir.startsWith("/")) throw new Error("dir muss ein absoluter Pfad sein");
      return run(["deploy", slugOf(args), dir], client?.signal);
    },
  });

  ctx.agents.addTool({
    name: "coolapps_status",
    description: "Zustand und URL einer App.",
    inputSchema: { type: "object", properties: { slug: { type: "string" } }, required: ["slug"], additionalProperties: false },
    async call(client, _context, args) { return run(["status", slugOf(args)], client?.signal); },
  });

  ctx.agents.addTool({
    name: "coolapps_list",
    description: "Alle Agent-Apps auf Coolify mit URL und Zustand.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    async call(client) { return run(["list"], client?.signal); },
  });

  ctx.agents.addTool({
    name: "coolapps_visibility",
    description: "App privat (nur Community-Mitglieder; Anmeldung per DM 'login <slug>' an den Agent Pförtner) oder öffentlich schalten. Nur auf Wunsch des Besitzers.",
    inputSchema: { type: "object", properties: { slug: { type: "string" }, visibility: { type: "string", enum: ["private", "public"] } }, required: ["slug", "visibility"], additionalProperties: false },
    async call(client, _context, args) {
      const v = str(args, "visibility");
      if (v !== "private" && v !== "public") throw new Error("visibility: private oder public");
      return run(["visibility", slugOf(args), v], client?.signal);
    },
  });

  ctx.agents.addTool({
    name: "coolapps_logs",
    description: "Ende des letzten Build-/Deploy-Logs einer App, um einen fehlgeschlagenen Deploy zu verstehen.",
    inputSchema: { type: "object", properties: { slug: { type: "string" } }, required: ["slug"], additionalProperties: false },
    async call(client, _context, args) { return run(["logs", slugOf(args)], client?.signal); },
  });

  ctx.agents.addTool({
    name: "coolapps_open",
    description: "Öffne eine App neben dieser Unterhaltung in Buzz, wenn der Besitzer sie gerade ansieht. Poste die URL trotzdem in der Antwort.",
    inputSchema: { type: "object", properties: { url: { type: "string" } }, required: ["url"], additionalProperties: false },
    async call(_client, context, args) {
      const url = str(args, "url");
      if (!APP_URL.test(url)) throw new Error("Keine UDS-App-URL (https://app-<slug>.uds.university)");
      if (!context?.channel) throw new Error("Keine Unterhaltung, neben der die App aufgehen kann");
      const opened = ctx.panels.requestOpen({
        target: url,
        channelId: context.channel,
        ...(context.root ? { rootId: context.root } : {}),
      });
      return opened
        ? "Neben der Unterhaltung geöffnet."
        : "Nicht geöffnet: Der Besitzer sieht diese Unterhaltung gerade nicht in der Desktop-App. Poste die URL.";
    },
  });
}
