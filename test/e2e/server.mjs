// 自動テスト用の小さな Supabase もどき。データの読み書きは本物の PostgREST と PostgreSQL に通す
import { createHmac, randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { createReadStream, existsSync, statSync } from "node:fs";
import http from "node:http";
import { extname, join } from "node:path";

export const SECRET = "test-secret-test-secret-test-secret-1234";
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const jwt = (sub) => { const p = b64({ alg: "HS256", typ: "JWT" }) + "." + b64({ sub, role: "authenticated", aud: "authenticated", exp: Math.floor(Date.now() / 1000) + 3600 });
  return p + "." + createHmac("sha256", SECRET).update(p).digest("base64url"); };
const subOf = (h) => { try { return JSON.parse(Buffer.from(h.split(".")[1], "base64url")).sub; } catch { return null; } };
export const sql = (q) => execFileSync("psql", ["-qXAt", "-h", process.env.PGHOST, "-p", process.env.PGPORT, "-U", "postgres", "-d", "tabi_e2e", "-c", q], { encoding: "utf8" }).trim();
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".jpg": "image/jpeg", ".png": "image/png", ".webmanifest": "application/manifest+json" };

export const log = []; // { user, path, body } 通信内容の確認用
export const flags = { delay: 0, reject401: 0 };
export function serve(port, restPort, dir) {
  const user = (id) => ({ id, aud: "authenticated", role: "authenticated", email: "x@line.invalid", app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" });
  const session = (id) => ({ access_token: jwt(id), token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: "r-" + id, user: user(id) });
  const srv = http.createServer(async (q, r) => {
    const u = new URL(q.url, "http://x");
    const chunks = []; for await (const c of q) chunks.push(c);
    const body = Buffer.concat(chunks).toString();
    const json = (o, s = 200) => { r.writeHead(s, { "content-type": "application/json" }); r.end(JSON.stringify(o)); };
    if (u.pathname === "/functions/v1/line-auth") {
      if (flags.reject401 > 0) { flags.reject401--; return json({ error: "LINEの認証に失敗しました" }, 401); }
      const who = JSON.parse(body).idToken;
      if (!/^[A-Za-z]+$/.test(who)) return json({ error: "LINEの認証に失敗しました" }, 401);
      sql(`insert into auth.users(id,email,raw_user_meta_data) values('${randomUUID()}','${who}@x','{"line_name":"${who}"}') on conflict do nothing`);
      return json({ token_hash: sql(`select id from auth.users where email='${who}@x'`) });
    }
    if (u.pathname === "/auth/v1/verify") return json(session(JSON.parse(body).token_hash));
    if (u.pathname === "/auth/v1/token") return json(session(JSON.parse(body).refresh_token.slice(2)));
    if (u.pathname === "/auth/v1/logout") return json({});
    if (u.pathname === "/auth/v1/user") {
      const id = subOf(q.headers.authorization ?? "");
      return id && sql(`select 1 from auth.users where id='${id}'`) ? json(user(id)) : json({ code: 403, error_code: "user_not_found", msg: "gone" }, 403);
    }
    if (u.pathname.startsWith("/rest/v1/")) {
      if (flags.delay) await new Promise((f) => setTimeout(f, flags.delay));
      const h = { ...q.headers }; delete h.host; delete h.connection; delete h["content-length"]; delete h["accept-encoding"];
      const res = await fetch(`http://127.0.0.1:${restPort}` + q.url.slice(8), { method: q.method, headers: h, body: ["GET", "HEAD"].includes(q.method) ? undefined : body });
      const out = await res.text();
      log.push({ user: subOf(q.headers.authorization ?? ""), method: q.method, path: q.url, body: out });
      const rh = {}; for (const k of ["content-type", "content-range"]) if (res.headers.get(k)) rh[k] = res.headers.get(k);
      r.writeHead(res.status, rh); return r.end(res.status === 204 ? undefined : out);
    }
    let f = join(dir, u.pathname === "/" ? "index.html" : u.pathname);
    if (!existsSync(f) || !statSync(f).isFile()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { "content-type": MIME[extname(f)] ?? "application/octet-stream", "cache-control": "no-cache" });
    createReadStream(f).pipe(r);
  });
  return new Promise((f) => srv.listen(port, "127.0.0.1", () => f(srv)));
}
