// LINEログイン → Supabaseログイン → 招待の処理。元の参戦帳で起きた不具合への対策を引き継いでいる
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { LIFF_ID, SUPABASE_KEY, SUPABASE_URL } from "../config";
import { supabaseBackend } from "./backend-supabase";
import { clearCache, get, isNetErr, ls, readCache, refresh, reload, set, setBackend, toast, withTimeout } from "./store";
import { EMPTY } from "./types";

type Liff = (typeof import("@line/liff"))["default"];
let sb: SupabaseClient;
let liffP: Promise<Liff> | null = null;

/** LINEから戻った直後のURLか、LINEの中で開かれた時のURLか */
const fromLine = () => /[?&](code|liffClientId|liff\.state|liff\.referrer)=/.test(location.search) || /access_token=/.test(location.hash);

export function inviteIn(search: string): string | null {
  const q = new URLSearchParams(search);
  const direct = q.get("invite");
  if (direct) return direct;
  const st = q.get("liff.state"); // LINE経由では、元の ?invite= がこの中に入る
  return st ? new URLSearchParams(st.slice(st.indexOf("?") + 1)).get("invite") : null;
}
/** 画面がログインへ切り替わる前に、招待の番号を端末へ残す */
function keepInvite() {
  const t = inviteIn(location.search);
  if (t && /^[0-9a-z]{16,64}$/i.test(t)) ls.set("invite", t);
}
function cleanUrl() {
  if (location.search) history.replaceState(history.state, "", location.pathname + (location.hash.startsWith("#/") ? location.hash : ""));
}

function loadLiff(): Promise<Liff> {
  liffP ??= (async () => {
    const { default: liff } = await withTimeout(import("@line/liff"));
    await withTimeout(liff.init({ liffId: LIFF_ID }));
    return liff;
  })().catch((e) => { liffP = null; throw e; });
  return liffP;
}

class LoopError extends Error {}
/** 3分以内に3回を超えてログインへ移動したら止める */
function goLogin(liff: Liff) {
  const now = Date.now();
  let tries: number[] = [];
  try { tries = (JSON.parse(ls.get("tries") ?? "[]") as number[]).filter((t) => now - t < 180000); } catch { /* 壊れていたら数え直す */ }
  if (tries.length >= 3) { ls.del("tries"); throw new LoopError("ログインを繰り返しています。少し時間をおいて、もう一度お試しください"); }
  ls.set("tries", JSON.stringify([...tries, now]));
  liff.login({ redirectUri: location.href.split("#")[0] });
}

/** true=ログインできた / false=LINEのログイン画面へ移動中 */
async function lineLogin(): Promise<boolean> {
  const liff = await loadLiff();
  const idToken = liff.isLoggedIn() ? liff.getIDToken() : null;
  if (!idToken) { goLogin(liff); return false; }
  const res = await withTimeout(fetch(`${SUPABASE_URL}/functions/v1/line-auth`, {
    method: "POST", headers: { "Content-Type": "application/json", apikey: SUPABASE_KEY }, body: JSON.stringify({ idToken }),
  }));
  const j = (await res.json().catch(() => ({}))) as { token_hash?: string; error?: string };
  if (res.status === 401) { liff.logout(); goLogin(liff); return false; } // LINEの証明は1時間で切れるので取り直す
  if (!res.ok || !j.token_hash) throw new Error(j.error ?? "LINEログインに失敗しました");
  const v = await withTimeout(sb.auth.verifyOtp({ token_hash: j.token_hash, type: "magiclink" }));
  if (v.error) throw new Error(v.error.message);
  ls.del("tries");
  return true;
}

/** 残っているログインがサーバーでも有効か。通信できない時は例外 */
async function sessionUser(): Promise<string | null> {
  const s = await withTimeout(sb.auth.getSession());
  if (s.error && isNetErr(s.error)) throw s.error;
  if (!s.data.session) return null;
  const u = await withTimeout(sb.auth.getUser());
  if (u.data.user) return u.data.user.id;
  if (u.error && (isNetErr(u.error) || (u.error.status ?? 0) >= 500)) throw new Error("network error");
  await sb.auth.signOut({ scope: "local" }).catch(() => {});
  return null;
}

async function enter(uid: string) {
  const token = ls.get("invite");
  let opened: string | null = null;
  if (token) {
    const r = await withTimeout(sb.rpc("redeem_invite", { p_token: token }));
    if (r.error) { // 番号は残し、次に開いた時にやり直す
      if (isNetErr(r.error)) throw new Error("network error");
      throw new Error("招待を確認できませんでした。開き直してもう一度お試しください");
    }
    ls.del("invite");
    opened = r.data as string | null;
    if (!opened) toast("この招待リンクは使用済みか、期限が切れています");
  }
  const p = await withTimeout(sb.from("profiles").select("display_name,approved,blocked,is_admin").eq("user_id", uid).maybeSingle());
  if (p.error) throw new Error(p.error.message);
  if (!p.data?.approved || p.data.blocked) {
    clearCache();
    set({ phase: "uninvited", data: EMPTY, me: uid });
    return;
  }
  const other = get().me && get().me !== uid; // 別の人の内容を見せない
  set({ me: uid, myName: p.data.display_name, admin: p.data.is_admin, ...(other ? { data: EMPTY, loaded: false } : {}) });
  await reload();
  set({ phase: "ready" });
  const team = get().data.teams.find((t) => t.id === opened);
  if (team) { location.hash = "#/"; toast(`チーム「${team.name}」に参加しました`); }
}

let booting = false;
export async function boot() {
  if (booting) return;
  booting = true;
  const c = readCache();
  if (c && get().phase !== "ready") set({ ...c, phase: "ready", loaded: true }); // まず前回の内容を出し、裏で確かめる
  else if (get().phase !== "ready") set({ phase: "boot", message: "" });
  try {
    if (fromLine()) await loadLiff(); // Supabaseより先に、LINEの戻り値を処理する
    cleanUrl();
    let uid = await sessionUser();
    if (!uid) {
      if (get().phase !== "ready") set({ phase: "login" });
      if (!(await lineLogin())) return;
      uid = await sessionUser();
      if (!uid) throw new Error("ログインを確認できませんでした");
    }
    await enter(uid);
  } catch (e) {
    if (get().phase === "ready" && (isNetErr(e) || !(e instanceof LoopError))) { set({ offline: isNetErr(e) }); if (!isNetErr(e)) toast((e as Error).message); return; }
    set({ phase: "error", message: isNetErr(e) ? "通信できませんでした。電波のよい所で、もう一度お試しください" : (e as Error).message });
  } finally { booting = false; }
}

async function share(text: string): Promise<"sent" | "opened" | "cancelled"> {
  try {
    const liff = await loadLiff();
    if (liff.isLoggedIn() && liff.isApiAvailable("shareTargetPicker")) {
      const r = await liff.shareTargetPicker([{ type: "text", text }]);
      return r ? "sent" : "cancelled";
    }
  } catch { /* 使えない時はLINEの共有画面へ */ }
  const url = "https://line.me/R/share?text=" + encodeURIComponent(text);
  if (!window.open(url, "_blank")) location.href = url;
  return "opened";
}

/** LINEの中から、Safariなどのブラウザで同じページを開く */
export async function openInBrowser() {
  const url = location.origin + location.pathname;
  try {
    const liff = await loadLiff();
    liff.openWindow({ url, external: true });
  } catch { location.href = url + "?openExternalBrowser=1"; } // LINEが用意している、外のブラウザで開く指定
}

export function start() {
  keepInvite();
  sb = createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { detectSessionInUrl: false, flowType: "implicit", storageKey: "tabi-plan-auth" },
  });
  setBackend(supabaseBackend(sb, share, () => {
    clearCache();
    void sb.auth.signOut({ scope: "local" }).catch(() => {});
    set({ phase: "error", message: "アカウントを削除しました", data: EMPTY, me: "" });
  }));
  void boot();
  const again = () => {
    if (document.visibilityState !== "visible" || booting) return;
    if (get().phase === "ready" && get().loaded && !get().offline) void refresh();
    else if (get().phase === "ready") void boot();
  };
  document.addEventListener("visibilitychange", again);
  addEventListener("online", again);
  setInterval(again, 30000);
}
