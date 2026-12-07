// Pförtner: Traefik-forward-auth für private UDS-Apps.
// Anmeldung per Einmal-Link, den der Buzz-Agent „Pförtner“ an Community-Mitglieder per DM schickt.
// Keine Abhängigkeiten. Einstellungen über Umgebungsvariablen (siehe README.md).
import http from "node:http";
import crypto from "node:crypto";

const PORT = Number(process.env.PORT || 3000);
const SECRET = process.env.PF_SECRET || "";
const API_TOKEN = process.env.PF_API_TOKEN || "";
const DOMAIN = process.env.PF_DOMAIN || "uds.university"; // nur Hosts *.DOMAIN
const COOKIE_DAYS = Number(process.env.PF_COOKIE_DAYS || 30);
const LINK_MINUTES = Number(process.env.PF_LINK_MINUTES || 15);
const AGENT_NAME = process.env.PF_AGENT_NAME || "Pförtner";
if (SECRET.length < 32 || API_TOKEN.length < 32) {
  console.error("PF_SECRET und PF_API_TOKEN müssen gesetzt sein (mind. 32 Zeichen)");
  process.exit(1);
}
const COOKIE = "__Host-buzz-pf";
const CLAIM_PATH = "/__pf/claim";

const b64 = (s) => Buffer.from(s).toString("base64url");
const unb64 = (s) => Buffer.from(s, "base64url").toString();
const mac = (kind, body) => crypto.createHmac("sha256", SECRET).update(kind + "." + body).digest("base64url");
function seal(kind, obj) { const body = b64(JSON.stringify(obj)); return body + "." + mac(kind, body); }
function open(kind, token) {
  if (typeof token !== "string") return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const want = Buffer.from(mac(kind, body)), got = Buffer.from(sig);
  if (want.length !== got.length || !crypto.timingSafeEqual(want, got)) return null;
  try { const o = JSON.parse(unb64(body)); return o.exp > Date.now() / 1000 ? o : null; } catch { return null; }
}
const validHost = (h) => typeof h === "string" && /^[a-z0-9-]+(\.[a-z0-9-]+)*$/.test(h) && h.endsWith("." + DOMAIN);
const validPubkey = (p) => typeof p === "string" && /^[0-9a-f]{64}$/.test(p);

// Einmal-Links: verbrauchte Nonces bis zum Ablauf merken.
const used = new Map();
setInterval(() => { const now = Date.now() / 1000; for (const [n, exp] of used) if (exp < now) used.delete(n); }, 60_000).unref();

function cookies(req) {
  const out = {};
  for (const part of (req.headers.cookie || "").split(";")) {
    const i = part.indexOf("=");
    if (i > 0) out[part.slice(0, i).trim()] = part.slice(i + 1).trim();
  }
  return out;
}
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
function page(title, html) {
  return `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark"><title>${esc(title)}</title><style>
body{font:16px/1.5 system-ui,sans-serif;margin:0;min-height:100vh;display:grid;place-items:center;background:Canvas;color:CanvasText}
main{max-width:34rem;padding:2rem}h1{font-size:1.4rem;margin:0 0 1rem}code{font:15px ui-monospace,monospace;padding:.15rem .4rem;border-radius:.3rem;background:color-mix(in srgb,CanvasText 10%,Canvas)}
p{margin:.6rem 0}.muted{opacity:.7;font-size:.9rem}</style></head><body><main>${html}</main></body></html>`;
}
function send(res, status, body, headers = {}) {
  res.writeHead(status, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store",
    "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'", "x-frame-options": "DENY", ...headers });
  res.end(body);
}
function json(res, status, obj) {
  res.writeHead(status, { "content-type": "application/json", "cache-control": "no-store" });
  res.end(JSON.stringify(obj));
}
function loginPage(host) {
  const slug = host.split(".")[0];
  return page("Anmeldung", `<h1>Diese App ist privat</h1>
<p><b>${esc(host)}</b> ist nur für Mitglieder unserer Buzz-Community.</p>
<p>Schreib in Buzz dem Agent <b>${esc(AGENT_NAME)}</b> eine Direktnachricht:</p>
<p><code>login ${esc(slug)}</code></p>
<p>Du bekommst einen Link, der dich hier anmeldet. Er gilt ${LINK_MINUTES} Minuten und nur einmal.</p>
<p class="muted">Die Anmeldung gilt danach ${COOKIE_DAYS} Tage in diesem Browser.</p>`);
}

function forwardAuth(req, res) {
  const host = String(req.headers["x-forwarded-host"] || "").toLowerCase().split(":")[0];
  const uri = String(req.headers["x-forwarded-uri"] || "/");
  if (!validHost(host)) return send(res, 403, page("Nicht erlaubt", "<h1>Unbekannte Adresse</h1>"));
  const url = new URL(uri, "https://" + host);
  if (url.pathname === CLAIM_PATH) {
    const t = open("link", url.searchParams.get("t"));
    if (!t || t.host !== host || used.has(t.n)) {
      return send(res, 401, page("Link ungültig", `<h1>Der Link ist abgelaufen oder schon benutzt</h1>
<p>Schreib dem Agent <b>${esc(AGENT_NAME)}</b> in Buzz noch einmal <code>login ${esc(host.split(".")[0])}</code>.</p>`));
    }
    used.set(t.n, t.exp);
    const exp = Math.floor(Date.now() / 1000) + COOKIE_DAYS * 86400;
    const c = seal("session", { host, pk: t.pk, exp });
    console.log(JSON.stringify({ at: new Date().toISOString(), event: "login", host, pubkey: t.pk }));
    const next = typeof t.next === "string" && t.next.startsWith("/") && !t.next.startsWith("//") ? t.next : "/";
    return send(res, 302, "", { location: next,
      "set-cookie": `${COOKIE}=${c}; Path=/; Max-Age=${COOKIE_DAYS * 86400}; Secure; HttpOnly; SameSite=Lax` });
  }
  const s = open("session", cookies(req)[COOKIE]);
  if (s && s.host === host) {
    res.writeHead(200, { "x-buzz-pubkey": s.pk, "cache-control": "no-store" });
    return res.end();
  }
  return send(res, 401, loginPage(host));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let n = 0; const parts = [];
    req.on("data", (d) => { n += d.length; if (n > 4096) { reject(new Error("zu groß")); req.destroy(); } else parts.push(d); });
    req.on("end", () => resolve(Buffer.concat(parts).toString()));
    req.on("error", reject);
  });
}
function authorized(req) {
  const h = String(req.headers.authorization || "");
  const want = Buffer.from("Bearer " + API_TOKEN), got = Buffer.from(h);
  return want.length === got.length && crypto.timingSafeEqual(want, got);
}

async function mintLink(req, res) {
  if (!authorized(req)) return json(res, 401, { error: "unauthorized" });
  let body;
  try { body = JSON.parse(await readBody(req)); } catch { return json(res, 400, { error: "JSON erwartet" }); }
  const { host, pubkey, next } = body || {};
  if (!validHost(host)) return json(res, 400, { error: "host muss auf ." + DOMAIN + " enden" });
  if (!validPubkey(pubkey)) return json(res, 400, { error: "pubkey: 64 Hex-Zeichen" });
  const exp = Math.floor(Date.now() / 1000) + LINK_MINUTES * 60;
  const t = seal("link", { host, pk: pubkey, n: crypto.randomBytes(12).toString("base64url"), exp,
    ...(typeof next === "string" && next.startsWith("/") && !next.startsWith("//") ? { next } : {}) });
  console.log(JSON.stringify({ at: new Date().toISOString(), event: "link", host, pubkey }));
  return json(res, 200, { url: `https://${host}${CLAIM_PATH}?t=${t}`, expires_at: new Date(exp * 1000).toISOString() });
}

http.createServer(async (req, res) => {
  try {
    const path = new URL(req.url, "http://x").pathname;
    if (path === "/auth") return forwardAuth(req, res);
    if (path === "/api/links" && req.method === "POST") return await mintLink(req, res);
    if (path === "/health") return json(res, 200, { ok: true });
    return send(res, 200, page("Pförtner", `<h1>Pförtner</h1><p>Anmeldedienst für private UDS-Apps.</p>`));
  } catch (e) {
    console.error(e);
    if (!res.headersSent) json(res, 500, { error: "intern" });
  }
}).listen(PORT, () => console.log(`pfoertner auf :${PORT}`));
