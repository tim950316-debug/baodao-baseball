// 寶島職棒雲端存檔：每組雲端代碼一個獨立的儲存空間（Durable Object），代碼本身不會被存下來
import { DurableObject } from "cloudflare:workers";
const DAY = 864e5, BODY = 9e6, DOC = 4e5, QUOTA = 24e6, IDLE = 400 * DAY;
const KEY = /^[0-9A-HJKMNP-TV-Z]{20}$/, PATH = /^[A-Za-z0-9_-]{1,40}$/, B64 = /^[A-Za-z0-9+/]*={0,2}$/;
const hex = async s => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, "0")).join("");
const J = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "content-type": "application/json" } });

export default {
  async fetch(req, env) {
    const org = req.headers.get("Origin") || "", ok = env.ORIGINS.split(",").includes(org);
    const out = r => { const h = new Headers(r.headers); h.set("Vary", "Origin"); h.set("Cache-Control", "no-store"); h.set("X-Content-Type-Options", "nosniff"); if (ok) h.set("Access-Control-Allow-Origin", org); return new Response(r.body, { status: r.status, headers: h }); };
    if (!ok) return out(J({ e: "origin" }, 403));
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: { "Access-Control-Allow-Origin": org, "Access-Control-Allow-Methods": "GET,POST,DELETE", "Access-Control-Allow-Headers": "authorization,content-type", "Access-Control-Max-Age": "86400", "Vary": "Origin" } });
    try {
      const u = new URL(req.url), ip = req.headers.get("CF-Connecting-IP") || "0";
      if (!(await env.RL.limit({ key: ip })).success) return out(J({ e: "slow" }, 429));
      const key = (req.headers.get("Authorization") || "").replace(/^Bearer /, "");
      if (!KEY.test(key)) return out(J({ e: "key" }, 401));
      if (+(req.headers.get("Content-Length") || 0) > BODY) return out(J({ e: "big" }, 413));
      const id = await hex("baodao:" + key), stub = env.SAVE.get(env.SAVE.idFromName(id));
      const at = req.method + " " + u.pathname;
      if (at === "POST /v1/new") {
        const g = await env.REG.get(env.REG.idFromName("all")).admit((await hex(new Date().toISOString().slice(0, 10) + ip)).slice(0, 16));
        if (g) return out(J({ e: g }, 429));
        return out(await stub.create(id) ? J({ ok: 1 }) : J({ e: "exists" }, 409));
      }
      if (at === "GET /v1/doc" || at === "POST /v1/batch" || at === "DELETE /v1/all" || at === "GET /v1/info") return out(await stub.fetch(req));
      return out(J({ e: "path" }, 404));
    } catch (e) {
      console.error(JSON.stringify({ msg: String(e && e.message || e).slice(0, 200) }));
      return out(J({ e: "busy" }, 503));
    }
  }
};

export class Save extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env); this.sql = ctx.storage.sql;
    this.has = this.sql.exec("SELECT 1 FROM sqlite_master WHERE name='d'").toArray().length > 0;
  }
  create(id) {
    if (this.has) return false;
    this.ctx.storage.transactionSync(() => {
      this.sql.exec("CREATE TABLE d(p TEXT PRIMARY KEY, v TEXT NOT NULL) WITHOUT ROWID");
      this.sql.exec("CREATE TABLE m(k TEXT PRIMARY KEY, v) WITHOUT ROWID");
      this.sql.exec("INSERT INTO m VALUES('id',?),('seen',?),('rep',0)", id, Date.now());
    });
    this.has = true; this.ctx.storage.setAlarm(Date.now() + 2 * DAY); return true;
  }
  m(k) { return this.sql.exec("SELECT v FROM m WHERE k=?", k).toArray()[0]?.v; }
  setM(k, v) { this.sql.exec("INSERT INTO m VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v", k, v); }
  bytes() { return this.sql.exec("SELECT COALESCE(SUM(LENGTH(v)),0) n FROM d").one().n; }
  async report() { const n = this.bytes(), r = this.m("rep") || 0; if (Math.abs(n - r) > 5e5) { await this.env.REG.get(this.env.REG.idFromName("all")).size(n - r); this.setM("rep", n); } return n; }
  async fetch(req) {
    if (!this.has) return J({ e: "none" }, 404);
    const u = new URL(req.url);
    if (Date.now() - this.m("seen") > DAY) { this.setM("seen", Date.now()); await this.ctx.storage.setAlarm(Date.now() + IDLE); }
    if (req.method === "GET" && u.pathname === "/v1/info") return J({ ok: 1, bytes: this.bytes() });
    if (req.method === "GET") {
      const p = u.searchParams.get("p") || "", r = PATH.test(p) && this.sql.exec("SELECT v FROM d WHERE p=?", p).toArray()[0];
      return r ? new Response('{"v":' + r.v + "}", { headers: { "content-type": "application/json" } }) : J({ v: null });
    }
    if (req.method === "DELETE") { await this.wipe(); return J({ ok: 1 }); }
    const txt = await req.text(); if (txt.length > BODY) return J({ e: "big" }, 413);
    let b; try { b = JSON.parse(txt); } catch { return J({ e: "json" }, 400); }
    const set = Object.entries(b && b.set || {}), del = b && b.del || [], base = Object.entries(b && b.base || {});
    if (set.length > 80 || !Array.isArray(del) || del.length > 80 || base.length > 10) return J({ e: "json" }, 400);
    const rows = [];
    for (const [p, v] of set) {
      if (!PATH.test(p) || !v || typeof v !== "object" || Array.isArray(v)) return J({ e: "json" }, 400);
      if (typeof v.d === "string" && !B64.test(v.d)) return J({ e: "json" }, 400);
      const s = JSON.stringify(v); if (s.length > (typeof v.d === "string" ? DOC : 2e4)) return J({ e: "big" }, 413);
      rows.push([p, s]);
    }
    for (const p of del) if (typeof p !== "string" || !PATH.test(p)) return J({ e: "json" }, 400);
    /* 雲端已經有別台裝置存的更新進度：不要默默蓋掉 */
    for (const [p, ts] of base) { const r = PATH.test(p) && this.sql.exec("SELECT v FROM d WHERE p=?", p).toArray()[0], c = r && JSON.parse(r.v); if (c && !c.del && +c.ts > 0 && +c.ts !== +ts) return J({ e: "conflict", v: c }, 409); }
    let full = false;
    try {
      this.ctx.storage.transactionSync(() => {
        for (const p of del) this.sql.exec("DELETE FROM d WHERE p=?", p);
        for (const [p, s] of rows) this.sql.exec("INSERT INTO d VALUES(?,?) ON CONFLICT(p) DO UPDATE SET v=excluded.v", p, s);
        if (this.bytes() > QUOTA) { full = true; throw Error("full"); }
      });
    } catch (e) { if (full) return J({ e: "full" }, 413); throw e; }
    const first = !this.m("rep") && rows.length; await this.report();
    if (first) await this.ctx.storage.setAlarm(Date.now() + IDLE);
    return J({ ok: 1 });
  }
  async wipe() {
    await this.env.REG.get(this.env.REG.idFromName("all")).gone(this.m("rep") || 0);
    await this.ctx.storage.deleteAlarm(); await this.ctx.storage.deleteAll(); this.has = false;
  }
  /* 開了卻沒用（2 天）或 400 天沒連線就清掉 */
  async alarm() {
    if (!this.has) return; const idle = Date.now() - this.m("seen"), n = this.bytes();
    if (idle >= IDLE - DAY || !n) await this.wipe(); else await this.ctx.storage.setAlarm(this.m("seen") + IDLE);
  }
}

/* 總量管制：避免有人亂開空間把免費額度用光 */
export class Registry extends DurableObject {
  constructor(ctx, env) { super(ctx, env); this.sql = ctx.storage.sql; this.sql.exec("CREATE TABLE IF NOT EXISTS t(k TEXT PRIMARY KEY, n INTEGER NOT NULL) WITHOUT ROWID"); }
  n(k) { return this.sql.exec("SELECT n FROM t WHERE k=?", k).toArray()[0]?.n || 0; }
  add(k, d) { this.sql.exec("INSERT INTO t VALUES(?,?) ON CONFLICT(k) DO UPDATE SET n=MAX(0,n+excluded.n)", k, d); }
  admit(ip) {
    const day = new Date().toISOString().slice(0, 10), a = `i${day}${ip}`, b = `d${day}`;
    if (this.n(a) >= 6) return "many"; if (this.n(b) >= 200 || this.n("acct") >= 3000 || this.n("bytes") > 4e9) return "closed";
    if (!this.n(b)) this.sql.exec("DELETE FROM t WHERE (k LIKE 'i2%' OR k LIKE 'd2%')");
    this.add(a, 1); this.add(b, 1); this.add("acct", 1); return "";
  }
  size(d) { this.add("bytes", Math.round(d)); }
  gone(n) { this.add("acct", -1); this.add("bytes", -Math.round(n)); }
}
