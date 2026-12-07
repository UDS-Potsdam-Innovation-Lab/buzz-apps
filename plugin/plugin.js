// UDS Apps (Coolify): Builderlab-Apps-Ersatz.
// - Panel "UDS Apps" neben dem Chat (Knopf in der Kanal-Kopfzeile): App-Liste,
//   Status, Öffnen, Logs.
// - Seite "UDS Apps" (Plugins-Karte in der Seitenleiste) mit derselben Ansicht.
// - Settings-Karte: prüft CLI, Token, Coolify-API und Projekt.
// - Agent-Werkzeuge coolapps_* für Agents.
// Alles läuft über die CLI ~/.buzz/bin/buzz-apps (Coolify-API, Repo
// UDS-Potsdam-Innovation-Lab/buzz-apps). Der Token bleibt in der CLI.
export const inject = ["react", "agents", "panels", "pages", "settingsCards", "browser", "host"];

const APP_URL = /^https:\/\/app-[a-z0-9-]+\.uds\.university(\/|$)/;
const SLUG = /^[a-z][a-z0-9-]{1,38}[a-z0-9]$/;
// Panel-Ziele: "uds-apps:" (Liste) und "uds-apps:<slug>" (eine App).
const TARGET = /^uds-apps:([a-z0-9-]*)$/;
const LIST_TARGET = "uds-apps:";
const REFRESH_MS = 20000;

export function apply(ctx) {
  const React = ctx.react;
  const h = React.createElement;
  const { useState, useEffect, useCallback, useRef } = React;
  const ui = ctx.reflect?.get?.("ui");

  // Führt die CLI aus und liefert ihr stdout oder wirft mit stderr.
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
      if (code !== 0) throw new Error(cliError(err || out) || `buzz-apps beendet mit ${code}`);
      return out.trim();
    } finally {
      signal?.removeEventListener?.("abort", abort);
    }
  }
  function cliError(text) {
    const t = (text || "").trim();
    try { return JSON.parse(t.split("\n").pop()).error || t; } catch { return t; }
  }
  const runJson = async (args, signal) => JSON.parse(await run(args, signal));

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
  const slugFromUrl = (url) => /^https:\/\/app-([a-z0-9-]+)\.uds\.university/.exec(url)?.[1];

  // ---------- Darstellung ----------

  // Coolify-Status "running:healthy" usw. -> Text und Farbe (Host-Tokens).
  function statusInfo(status) {
    const s = String(status || "unknown");
    const [state] = s.split(":");
    if (state === "running") return { label: "läuft", color: "var(--icon-success)" };
    if (state === "exited" || state === "stopped") return { label: "gestoppt", color: "var(--text-subtle)" };
    if (/(starting|restarting|deploying|building|in_progress|queued)/.test(s)) return { label: "startet", color: "var(--text-warning)" };
    if (/(degraded|unhealthy|failed|error)/.test(s)) return { label: "Fehler", color: "var(--text-danger)" };
    return { label: s, color: "var(--text-subtle)" };
  }
  function Dot({ status }) {
    const { label, color } = statusInfo(status);
    return h("span", { style: { display: "inline-flex", alignItems: "center", gap: 6, fontSize: "0.85em", whiteSpace: "nowrap" }, title: String(status || "") },
      h("span", { "aria-hidden": true, style: { width: 8, height: 8, borderRadius: "50%", background: color, flex: "none" } }),
      label);
  }
  function ago(value) {
    if (!value) return "";
    const t = Date.parse(/Z$|[+-]\d\d:?\d\d$/.test(value) ? value : value.replace(" ", "T") + "Z");
    if (Number.isNaN(t)) return "";
    const m = Math.round((Date.now() - t) / 60000);
    if (m < 1) return "gerade eben";
    if (m < 60) return `vor ${m} Min.`;
    const hrs = Math.round(m / 60);
    if (hrs < 48) return `vor ${hrs} Std.`;
    return `vor ${Math.round(hrs / 24)} Tagen`;
  }
  function Btn({ onClick, children, title, disabled, variant }) {
    if (ui?.Button) return h(ui.Button, { onClick, title, disabled, variant: variant ?? "subtle", size: "sm" }, children);
    return h("button", { type: "button", onClick, title, disabled }, children);
  }
  function OpenLink({ url, children }) {
    // Buzz öffnet Links mit target=_blank im System-Browser.
    return h("a", { href: url, target: "_blank", rel: "noreferrer noopener", style: { whiteSpace: "nowrap" } }, children ?? "Öffnen ↗");
  }
  function Message({ children, tone }) {
    return h("p", { style: { margin: 0, color: tone === "error" ? "var(--text-danger)" : "var(--text-subtle)", fontSize: "0.9em", whiteSpace: "pre-wrap" } }, children);
  }

  // Lädt die App-Liste, alle REFRESH_MS neu, solange die Ansicht offen ist.
  function useApps() {
    const [state, setState] = useState({ apps: null, error: null, loading: true, at: 0 });
    const alive = useRef(true);
    const load = useCallback(async () => {
      setState((s) => ({ ...s, loading: true }));
      try {
        const apps = await runJson(["list"]);
        apps.sort((a, b) => a.slug.localeCompare(b.slug));
        if (alive.current) setState({ apps, error: null, loading: false, at: Date.now() });
      } catch (e) {
        if (alive.current) setState((s) => ({ ...s, error: String(e?.message ?? e), loading: false }));
      }
    }, []);
    useEffect(() => {
      alive.current = true;
      void load();
      const id = setInterval(() => { if (document.visibilityState !== "hidden") void load(); }, REFRESH_MS);
      return () => { alive.current = false; clearInterval(id); };
    }, [load]);
    return [state, load];
  }

  function AppRow({ app, onSelect }) {
    return h("li", {
      style: { display: "flex", alignItems: "center", gap: "var(--space-2)", padding: "var(--space-2) 0", borderBottom: "1px solid var(--border-standard)", flexWrap: "wrap" },
    },
      h("div", { style: { flex: "1 1 10rem", minWidth: 0 } },
        h("button", {
          type: "button", onClick: () => onSelect(app.slug), title: "Details und Logs",
          style: { all: "unset", cursor: "pointer", fontWeight: 600 },
        }, app.slug),
        h("div", { style: { fontSize: "0.8em", color: "var(--text-subtle)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } },
          (app.url || "").replace(/^https:\/\//, ""), app.build_pack ? ` · ${app.build_pack}` : ""),
      ),
      h(Dot, { status: app.status }),
      app.url && h(OpenLink, { url: app.url }),
    );
  }

  function AppDetail({ slug, onBack, openInline }) {
    const [info, setInfo] = useState(null);
    const [error, setError] = useState(null);
    const [logs, setLogs] = useState(null);
    const [busy, setBusy] = useState(false);
    const [preview, setPreview] = useState(false);
    const load = useCallback(async () => {
      setBusy(true);
      try { setInfo(await runJson(["status", slug])); setError(null); }
      catch (e) { setError(String(e?.message ?? e)); }
      finally { setBusy(false); }
    }, [slug]);
    useEffect(() => {
      void load();
      const id = setInterval(() => { if (document.visibilityState !== "hidden") void load(); }, REFRESH_MS);
      return () => clearInterval(id);
    }, [load]);
    const showLogs = async () => {
      setLogs("Lade Log …");
      try { setLogs((await run(["logs", slug])) || "(leer)"); }
      catch (e) { setLogs(`Fehler: ${e?.message ?? e}`); }
    };
    const copy = () => info?.url && ctx.host.writeClipboardText?.(info.url);
    return h("div", { style: { display: "grid", gap: "var(--space-2)" } },
      onBack && h("div", null, h(Btn, { onClick: onBack, variant: "ghost" }, "← Alle Apps")),
      h("h3", { style: { margin: 0 } }, slug),
      error && h(Message, { tone: "error" }, error),
      info && h("dl", { style: { display: "grid", gridTemplateColumns: "auto 1fr", gap: "4px var(--space-2)", margin: 0, fontSize: "0.9em" } },
        h("dt", null, "Status"), h("dd", { style: { margin: 0 } }, h(Dot, { status: info.status })),
        h("dt", null, "URL"), h("dd", { style: { margin: 0, wordBreak: "break-all" } }, info.url ? h(OpenLink, { url: info.url }, info.url.replace(/^https:\/\//, "")) : "—"),
        h("dt", null, "Typ"), h("dd", { style: { margin: 0 } }, info.build_pack || "—"),
        h("dt", null, "Zuletzt online"), h("dd", { style: { margin: 0 } }, ago(info.last_online_at) || "—"),
      ),
      h("div", { style: { display: "flex", gap: "var(--space-2)", flexWrap: "wrap" } },
        info?.url && h(OpenLink, { url: info.url }, "Im Browser öffnen ↗"),
        info?.url && openInline && h(Btn, { onClick: () => openInline(info.url) }, "Hier anzeigen"),
        info?.url && !openInline && canEmbed() && h(Btn, { onClick: () => setPreview(!preview) }, preview ? "Vorschau schließen" : "Vorschau"),
        info?.url && ctx.host.writeClipboardText && h(Btn, { onClick: copy }, "Link kopieren"),
        h(Btn, { onClick: showLogs }, "Deploy-Log"),
        h(Btn, { onClick: load, disabled: busy }, busy ? "…" : "Aktualisieren"),
      ),
      preview && info?.url && canEmbed() && h("div", {
        style: { height: "60vh", minHeight: 240, border: "1px solid var(--border-standard)", borderRadius: 6, overflow: "hidden" },
      }, h(View, { url: info.url, storage: "uds-coolify-apps", label: slug })),
      logs != null && h("pre", {
        style: { margin: 0, maxHeight: "40vh", overflow: "auto", fontSize: "0.75em", padding: "var(--space-2)", background: "var(--surface-inset-subtle)", borderRadius: 6, whiteSpace: "pre-wrap" },
      }, logs),
    );
  }

  function AppsView({ initialSlug, openInline, compact }) {
    const [state, reload] = useApps();
    const [slug, setSlug] = useState(initialSlug || null);
    useEffect(() => { setSlug(initialSlug || null); }, [initialSlug]);
    if (slug) return h(AppDetail, { slug, onBack: () => setSlug(null), openInline });
    const { apps, error, loading, at } = state;
    return h("div", { style: { display: "grid", gap: "var(--space-2)" } },
      h("div", { style: { display: "flex", alignItems: "center", gap: "var(--space-2)" } },
        h("strong", { style: { flex: 1 } }, apps ? `${apps.length} App${apps.length === 1 ? "" : "s"}` : "Apps"),
        h(Btn, { onClick: reload, disabled: loading, title: at ? `Stand ${new Date(at).toLocaleTimeString()}` : undefined }, loading ? "…" : "Aktualisieren"),
      ),
      error && h(Message, { tone: "error" }, error),
      apps && apps.length === 0 && h(Message, null, "Noch keine Apps. Bitte einen Agent, eine mit coolapps_create anzulegen."),
      apps && apps.length > 0 && h("ul", { style: { listStyle: "none", margin: 0, padding: 0 } },
        apps.map((app) => h(AppRow, { key: app.slug, app, onSelect: setSlug }))),
      !compact && h(Message, null, "Apps laufen auf Coolify (apps.uds.university, Projekt „Buzz Apps“) und sind öffentlich erreichbar."),
    );
  }

  // ---------- Panel neben dem Chat ----------

  const View = ctx.browser?.View;
  const canEmbed = () => Boolean(ctx.browser?.available && View);

  function AppsIcon() {
    return h("svg", { width: 16, height: 16, viewBox: "0 0 16 16", fill: "none", stroke: "currentColor", strokeWidth: 1.5, "aria-hidden": true },
      h("rect", { x: 1.75, y: 1.75, width: 5, height: 5, rx: 1 }),
      h("rect", { x: 9.25, y: 1.75, width: 5, height: 5, rx: 1 }),
      h("rect", { x: 1.75, y: 9.25, width: 5, height: 5, rx: 1 }),
      h("rect", { x: 9.25, y: 9.25, width: 5, height: 5, rx: 1 }));
  }

  function Launcher({ toggle, pressed }) {
    return h("button", {
      type: "button",
      "aria-label": "UDS Apps",
      title: "UDS Apps (Coolify)",
      "aria-expanded": pressed,
      onClick: (e) => { e.currentTarget.focus(); toggle(LIST_TARGET); },
      style: {
        display: "inline-flex", alignItems: "center", justifyContent: "center", width: 28, height: 28,
        border: 0, borderRadius: 6, cursor: "pointer", color: "inherit",
        background: pressed ? "var(--affordance-selected)" : "transparent",
      },
    }, h(AppsIcon));
  }

  function AppsPanel({ target, context }) {
    const m = TARGET.exec(target);
    const slug = m?.[1] || null;
    ctx.panels.useTabTitle?.(slug ? `App: ${slug}` : "UDS Apps");
    const openInline = canEmbed() && context?.open ? (url) => context.open(url) : undefined;
    return h("div", { style: { padding: "var(--space-panel-inset)", overflow: "auto", height: "100%", boxSizing: "border-box" } },
      h(AppsView, { initialSlug: slug, openInline, compact: true }));
  }

  ctx.panels.register({
    id: "apps",
    title: "UDS Apps",
    tabIcon: AppsIcon,
    matches: (target) => typeof target === "string" && TARGET.test(target),
    channelLauncher: Launcher,
    channelPlacement: "side",
    keepOpen: true,
    component: AppsPanel,
  });

  // Eingebettete App (nur wo Buzz eine Browser-Ansicht hat, derzeit macOS).
  // Anderswo öffnen App-Links ganz normal im System-Browser.
  function AppView({ target }) {
    ctx.panels.useTabTitle?.(new URL(target).hostname);
    return h(View, { url: target, storage: "uds-coolify-apps", label: new URL(target).hostname });
  }
  ctx.panels.register({
    id: "app",
    title: "UDS App",
    inline: false,
    keepOpen: true,
    matches: (target) => canEmbed() && typeof target === "string" && APP_URL.test(target),
    component: AppView,
  });

  // ---------- Seite ----------

  ctx.pages.register({
    id: "apps",
    title: "UDS Apps",
    primary: true,
    component: function AppsPage() {
      return h("div", { style: { padding: "var(--space-panel-inset)", maxWidth: "48rem", overflow: "auto", height: "100%", boxSizing: "border-box" } },
        h("h1", { style: { marginTop: 0 } }, "UDS Apps"),
        h(AppsView, {}));
    },
  });

  // ---------- Settings ----------

  ctx.settingsCards.register({
    id: "settings",
    title: "UDS Apps (Coolify)",
    personal: true,
    component: function AppsSettings() {
      const [res, setRes] = useState(null);
      const [busy, setBusy] = useState(false);
      const check = useCallback(async () => {
        setBusy(true);
        try { setRes({ ok: true, ...(await runJson(["check"])) }); }
        catch (e) { setRes({ ok: false, error: String(e?.message ?? e) }); }
        finally { setBusy(false); }
      }, []);
      useEffect(() => { void check(); }, [check]);
      const row = (k, v) => [h("dt", { key: `${k}-k` }, k), h("dd", { key: `${k}-v`, style: { margin: 0, wordBreak: "break-all" } }, v)];
      return h("div", { className: "ui-card", style: { padding: "var(--space-panel-inset)", display: "grid", gap: "var(--space-2)" } },
        h("p", { style: { margin: 0 } }, "Agents veröffentlichen Web-Apps mit den Werkzeugen coolapps_* auf Coolify. Die Liste öffnest du mit dem Apps-Knopf in der Kopfzeile eines Kanals."),
        res == null && h(Message, null, "Prüfe Verbindung …"),
        res && !res.ok && h(Message, { tone: "error" }, `Nicht bereit: ${res.error}\nDie CLI ~/.buzz/bin/buzz-apps braucht den Coolify-Token in ~/.config/oeros/coolify.env.`),
        res?.ok && h("dl", { style: { display: "grid", gridTemplateColumns: "auto 1fr", gap: "4px var(--space-2)", margin: 0, fontSize: "0.9em" } },
          row("Status", h(Dot, { status: "running" })),
          row("Coolify", `${res.coolify_version} · ${res.api}`),
          row("Projekt", res.project),
          row("Repo", res.repo),
          row("Domains", res.domain),
          row("Sicht", "öffentlich (Anmeldung folgt in Stufe 2)"),
        ),
        h("div", null, h(Btn, { onClick: check, disabled: busy }, busy ? "Prüfe …" : "Erneut prüfen")),
      );
    },
  });

  // ---------- Agent-Werkzeuge ----------

  ctx.agents.addInstructions({
    id: "usage",
    text: "Web-Apps veröffentlichst du mit den Werkzeugen coolapps_* auf Coolify (https://app-<slug>.uds.university), nicht mit apps_* (Builderlab). Apps sind öffentlich erreichbar: keine vertraulichen Daten hineinbauen.",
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
    name: "coolapps_logs",
    description: "Ende des letzten Build-/Deploy-Logs einer App, um einen fehlgeschlagenen Deploy zu verstehen.",
    inputSchema: { type: "object", properties: { slug: { type: "string" } }, required: ["slug"], additionalProperties: false },
    async call(client, _context, args) { return run(["logs", slugOf(args)], client?.signal); },
  });

  ctx.agents.addTool({
    name: "coolapps_open",
    description: "Öffne eine App im UDS-Apps-Panel neben dieser Unterhaltung, wenn der Besitzer sie gerade ansieht. Poste die URL trotzdem in der Antwort.",
    inputSchema: { type: "object", properties: { url: { type: "string" } }, required: ["url"], additionalProperties: false },
    async call(_client, context, args) {
      const url = str(args, "url");
      if (!APP_URL.test(url)) throw new Error("Keine UDS-App-URL (https://app-<slug>.uds.university)");
      if (!context?.channel) throw new Error("Keine Unterhaltung, neben der die App aufgehen kann");
      // Eingebettet, wo möglich; sonst die App-Karte im Panel (Status, Öffnen).
      const target = canEmbed() ? url : `uds-apps:${slugFromUrl(url)}`;
      const opened = ctx.panels.requestOpen({
        target,
        channelId: context.channel,
        ...(context.root ? { rootId: context.root } : {}),
      });
      return opened
        ? "Neben der Unterhaltung geöffnet."
        : "Nicht geöffnet: Der Besitzer sieht diese Unterhaltung gerade nicht in der Desktop-App. Poste die URL.";
    },
  });
}
