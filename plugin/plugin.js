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


  // Seite in der Navigation: Übersicht aller Agent-Apps, aufgebaut wie die
  // Buzz-Seiten Docs und Workflows (Host-Klassen .panel, .panel-header,
  // .buzz-button; eigene Regeln nur mit Host-Tokens, Präfix uds-apps-).
  const ICON = 'data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A//www.w3.org/2000/svg%22%20width%3D%2224%22%20height%3D%2224%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%20stroke%3D%22currentColor%22%20stroke-width%3D%222%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%20%3E%20%3Cpath%20stroke%3D%22none%22%20d%3D%22M0%200h24v24H0z%22%20fill%3D%22none%22%20/%3E%20%3Cpath%20d%3D%22M4%205a1%201%200%200%201%201%20-1h4a1%201%200%200%201%201%201v4a1%201%200%200%201%20-1%201h-4a1%201%200%200%201%20-1%20-1l0%20-4%22%20/%3E%20%3Cpath%20d%3D%22M4%2015a1%201%200%200%201%201%20-1h4a1%201%200%200%201%201%201v4a1%201%200%200%201%20-1%201h-4a1%201%200%200%201%20-1%20-1l0%20-4%22%20/%3E%20%3Cpath%20d%3D%22M14%2015a1%201%200%200%201%201%20-1h4a1%201%200%200%201%201%201v4a1%201%200%200%201%20-1%201h-4a1%201%200%200%201%20-1%20-1l0%20-4%22%20/%3E%20%3Cpath%20d%3D%22M14%207l6%200%22%20/%3E%20%3Cpath%20d%3D%22M17%204l0%206%22%20/%3E%20%3C/svg%3E';
  const CSS = `
.uds-apps-page{display:flex;flex-direction:column;height:100%;min-height:0}
.uds-apps-body{flex:1;min-height:0;overflow:auto;padding:var(--space-4);display:flex;flex-direction:column;gap:var(--space-4)}
.uds-apps-body.uds-apps-body>*{flex-shrink:0;width:min(100%,52rem);margin-inline:auto}
.uds-apps-body.uds-apps-body>p{margin-block:0}
.uds-apps-icon{display:inline-block;width:16px;height:16px;background:currentColor;-webkit-mask:var(--i) center/contain no-repeat;mask:var(--i) center/contain no-repeat}
.uds-apps-search{box-sizing:border-box;display:flex;width:100%;min-height:var(--size-control);align-items:center;gap:var(--space-row-gap);border:1px solid var(--border-prominent);border-radius:var(--radius-pill);padding:0 var(--space-control-inset);background:var(--surface-panel);color:var(--text-metadata);font-size:var(--text-body-sm)}
.uds-apps-search input{flex:1;width:0;min-width:0;margin:0;padding:0;border:0;outline:none;background:transparent;color:var(--text-standard);font:inherit;appearance:none}
.uds-apps-search input::placeholder{color:var(--text-metadata);opacity:1}
.uds-apps-grid{list-style:none;padding:0;margin:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,clamp(8rem,(100% - var(--space-4)) / 2,11rem)),1fr));gap:var(--space-4)}
.uds-apps-tile{display:grid;grid-template-columns:minmax(0,1fr);gap:var(--space-1);border-radius:var(--radius-row);color:var(--text-standard);text-decoration:none}
.uds-apps-thumb{display:block;width:100%;aspect-ratio:8/5;overflow:hidden;border-radius:var(--radius-row);background:var(--affordance-subtle);margin-block-end:var(--space-1)}
.uds-apps-tile:is(:hover,:focus-visible) .uds-apps-thumb{background:var(--affordance-subtle-hover)}
.uds-apps-tile:focus-visible{outline:2px solid var(--text-standard);outline-offset:2px}
.uds-apps-paper{fill:var(--surface-preview-paper);filter:drop-shadow(var(--shadow-xs))}
.uds-apps-thumb-text{display:grid;row-gap:var(--space-1);justify-items:start;color:var(--text-metadata);overflow-wrap:anywhere}
.uds-apps-error{margin:0;color:var(--text-danger)}
`;
  if (typeof document !== "undefined" && !document.getElementById("uds-apps-css")) {
    const el = document.createElement("style");
    el.id = "uds-apps-css";
    el.textContent = CSS;
    document.head.appendChild(el);
  }
  const svg = (paths, size = 16) => React.createElement("svg", { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" },
    ...paths.map((d, i) => React.createElement("path", { key: i, d })));
  const REFRESH = ["M20 11a8.1 8.1 0 0 0 -15.5 -2m-.5 -4v4h4", "M4 13a8.1 8.1 0 0 0 15.5 2m.5 4v-4h-4"];
  const SEARCH = ["M3 10a7 7 0 1 0 14 0a7 7 0 1 0 -14 0", "M21 21l-6 -6"];
  const STATUS = { running: "läuft", exited: "gestoppt", stopped: "gestoppt", starting: "startet", restarting: "startet neu", degraded: "gestört" };
  const statusText = (st) => { const k = String(st || "").split(":")[0]; return STATUS[k] ?? (k || "unbekannt"); };

  function AppsPage() {
    const [state, setState] = React.useState({ loading: true, apps: [], error: "" });
    const [query, setQuery] = React.useState("");
    const load = React.useCallback(() => {
      setState((s) => ({ ...s, loading: true, error: "" }));
      run(["list"]).then(
        (out) => setState({ loading: false, apps: JSON.parse(out || "[]"), error: "" }),
        (e) => setState({ loading: false, apps: [], error: String(e?.message || e) }),
      );
    }, []);
    React.useEffect(() => { load(); }, [load]);
    const h = React.createElement;
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    const shown = state.apps.filter((a) => words.every((w) => `${a.slug} ${a.url}`.toLowerCase().includes(w)));
    const tile = (a) => h("li", { key: a.slug },
      h("a", { className: "uds-apps-tile", href: a.url, target: "_blank", rel: "noreferrer", "aria-label": a.slug, title: a.url },
        h("svg", { className: "uds-apps-thumb", viewBox: "0 0 240 150", "aria-hidden": "true" },
          h("path", { className: "uds-apps-paper", d: "M22 149V48a18 18 0 0 1 18-18h160a18 18 0 0 1 18 18v101Z" }),
          h("foreignObject", { x: 40, y: 50, width: 160, height: 99, overflow: "hidden" },
            h("div", { className: "uds-apps-thumb-text" },
              h("span", { className: "uds-apps-icon", style: { "--i": `url("${ICON}")`, width: 20, height: 20 } }),
              h("div", { className: "line-clamp-2 text-caption" }, new URL(a.url).hostname)))),
        h("span", { className: "line-clamp-2 text-card-title", style: { overflowWrap: "anywhere" } }, a.slug),
        h("span", { style: { display: "flex", gap: "var(--space-1)", alignItems: "center", flexWrap: "wrap" } }, h("span", { className: "buzz-badge", "data-buzz-ui": "", "data-tone": statusText(a.status) === "läuft" ? "success" : undefined }, statusText(a.status)), a.visibility === "private" ? h("span", { className: "buzz-badge", "data-buzz-ui": "" }, "privat") : null)));
    return h("section", { "aria-label": "UDS Apps", "data-buzz-surface": "", "data-shape": "panel", className: "panel uds-apps-page" },
      h("header", { "data-buzz-ui": "", className: "panel-header", "data-variant": "default" },
        h("div", { className: "panel-header-title" },
          h("div", { className: "panel-header-label" },
            h("span", { className: "panel-header-label-icon", "aria-hidden": "true" }, h("span", { className: "uds-apps-icon", style: { "--i": `url("${ICON}")` } })),
            h("h2", null, "UDS Apps"))),
        h("div", { className: "panel-header-actions" },
          h("button", { type: "button", "data-buzz-ui": "", className: "buzz-button", "data-variant": "ghost", "data-size": "sm", "data-icon-variant": "ghost", "data-icon-size": "sm", "data-icon-shape": "control",
            "aria-label": "Aktualisieren", title: "Aktualisieren", onClick: load, disabled: state.loading, "aria-busy": state.loading || undefined },
            h("span", { className: "buzz-button-label" }, svg(REFRESH))))),
      h("div", { className: "uds-apps-body" },
        h("div", { className: "search-field uds-apps-search", "data-buzz-ui": "", "data-variant": "capsule" }, svg(SEARCH),
          h("input", { type: "search", value: query, placeholder: "Suchen", "aria-label": "Apps durchsuchen", onChange: (e) => setQuery(e.target.value) })),
        state.error ? h("p", { role: "alert", className: "uds-apps-error text-body-sm" }, "Fehler: " + state.error) : null,
        h("ul", { className: "uds-apps-grid", "aria-label": "Apps", "aria-busy": state.loading || undefined }, ...shown.map(tile)),
        !state.loading && !state.error && !state.apps.length ? h("div", { "data-buzz-ui": "", className: "buzz-empty-state", "data-frame": "none" },
          h("div", { className: "buzz-empty-state-content" },
            h("span", { className: "buzz-empty-state-icon", "aria-hidden": "true" }, h("span", { className: "uds-apps-icon", style: { "--i": `url("${ICON}")`, width: 32, height: 32 } })),
            h("div", { className: "buzz-empty-state-copy" },
              h("h3", { className: "buzz-empty-state-title" }, "Noch keine Apps"),
              h("p", { className: "buzz-empty-state-description" }, "Bitte einen Agent, eine Web-App zu bauen; er rollt sie mit coolapps_create aus.")))) : null,
        !state.loading && query && !shown.length && state.apps.length ? h("p", { role: "status", className: "text-body-sm text-subtle" }, "Keine passenden Apps.") : null,
        h("p", { className: "text-caption text-subtle" }, "Web-Apps, die Agents mit den Werkzeugen coolapps_* auf Coolify ausrollen. Öffentlich, außer privat geschaltet (Anmeldung per DM „login <slug>“ an den Agent Pförtner).")));
  }
  ctx.pages.register({ id: "main", title: "UDS Apps", primary: true, layout: "workspace", placement: "dock", icon: ICON, component: AppsPage });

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
