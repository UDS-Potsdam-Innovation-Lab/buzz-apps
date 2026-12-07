// Lokaler Test: startet den Dienst und spielt Link -> Claim -> Cookie -> Zugriff durch.
import { spawn } from "node:child_process";
import assert from "node:assert/strict";
const env = { ...process.env, PORT: "39931", PF_SECRET: "s".repeat(40), PF_API_TOKEN: "t".repeat(40) };
const p = spawn(process.execPath, [new URL("./server.mjs", import.meta.url).pathname], { env, stdio: "ignore" });
const base = "http://127.0.0.1:39931";
await new Promise((r) => setTimeout(r, 400));
try {
  const host = "app-test.uds.university", pk = "a".repeat(64);
  const fa = (uri, cookie) => fetch(base + "/auth", { redirect: "manual",
    headers: { "x-forwarded-host": host, "x-forwarded-uri": uri, ...(cookie ? { cookie } : {}) } });
  assert.equal((await fa("/")).status, 401);
  assert.equal((await fetch(base + "/api/links", { method: "POST", body: "{}" })).status, 401);
  const bad = await fetch(base + "/api/links", { method: "POST", headers: { authorization: "Bearer " + env.PF_API_TOKEN },
    body: JSON.stringify({ host: "evil.example.com", pubkey: pk }) });
  assert.equal(bad.status, 400);
  const r = await fetch(base + "/api/links", { method: "POST", headers: { authorization: "Bearer " + env.PF_API_TOKEN },
    body: JSON.stringify({ host, pubkey: pk, next: "/x?y=1" }) });
  const { url } = await r.json();
  const u = new URL(url);
  assert.equal(u.host, host);
  const c = await fa(u.pathname + u.search);
  assert.equal(c.status, 302);
  assert.equal(c.headers.get("location"), "/x?y=1");
  const cookie = c.headers.get("set-cookie").split(";")[0];
  assert.equal((await fa(u.pathname + u.search)).status, 401, "Link nur einmal");
  const ok = await fa("/", cookie);
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get("x-buzz-pubkey"), pk);
  const other = await fetch(base + "/auth", { headers: { "x-forwarded-host": "app-other.uds.university", "x-forwarded-uri": "/", cookie } });
  assert.equal(other.status, 401, "Cookie gilt nur für seinen Host");
  assert.equal((await fa("/", cookie.slice(0, -2) + "xx")).status, 401, "manipuliertes Cookie");
  console.log("ok");
} finally { p.kill(); }
