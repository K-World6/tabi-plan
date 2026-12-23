import { useSyncExternalStore } from "react";
import { EMPTY, type Backend, type Rows, type Snapshot, type Table } from "./types";

export type Phase = "boot" | "login" | "error" | "uninvited" | "ready";
export interface State {
  phase: Phase; message: string; me: string; myName: string; admin: boolean;
  data: Snapshot; offline: boolean; loaded: boolean; toast: string;
  team: string; // 一覧、カレンダー、マップで見るチーム。空なら全部
}
let state: State = { phase: "boot", message: "", me: "", myName: "", admin: false, data: EMPTY, offline: false, loaded: false, toast: "", team: "" };
const subs = new Set<() => void>();
export const get = () => state;
export function set(p: Partial<State>) { state = { ...state, ...p }; subs.forEach((f) => f()); }
export const useStore = () => useSyncExternalStore((f) => (subs.add(f), () => subs.delete(f)), get);

let toastT: ReturnType<typeof setTimeout>;
export function toast(m: string) { clearTimeout(toastT); set({ toast: m }); toastT = setTimeout(() => set({ toast: "" }), 3500); }

// ── 端末への保存(電波がなくても最後に見た内容を開けるように) ──
const P = "tabi-plan-";
export const ls = {
  get(k: string) { try { return localStorage.getItem(P + k); } catch { return null; } },
  set(k: string, v: string) { try { localStorage.setItem(P + k, v); } catch { /* 空きがなくても画面は動かす */ } },
  del(k: string) { try { localStorage.removeItem(P + k); } catch { /* 同上 */ } },
};
state.team = ls.get("team") ?? "";
export function pickTeam(id: string) { ls.set("team", id); set({ team: id }); }
interface Cache { me: string; myName: string; admin: boolean; data: Snapshot }
export function readCache(): Cache | null {
  try {
    const c = JSON.parse(ls.get("cache") ?? "") as Cache;
    const ok = c.me && (["teams", "trips", "members", "profiles", "items", "expenses"] as const).every((k) => Array.isArray(c.data?.[k]));
    return ok ? { ...c, data: { ...EMPTY, ...c.data } } : null;
  } catch { return null; }
}
let persist = true;
export const setPersist = (v: boolean) => { persist = v; };
function saveCache() {
  if (persist && state.me) ls.set("cache", JSON.stringify({ me: state.me, myName: state.myName, admin: state.admin, data: state.data }));
}
export const clearCache = () => ls.del("cache");

// ── 読み込み ──
let backend: Backend;
export const setBackend = (b: Backend) => { backend = b; };
export const api = () => backend;
let writes = 0; // 書き込みの前に始めた読み込みで、新しい内容を古く戻さないための番号
let loading: Promise<void> | null = null;

export class TimeoutError extends Error { constructor() { super("timeout"); } }
export function withTimeout<T>(p: PromiseLike<T>, ms = 15000): Promise<T> {
  return new Promise((res, rej) => {
    const t = setTimeout(() => rej(new TimeoutError()), ms);
    Promise.resolve(p).then((v) => { clearTimeout(t); res(v); }, (e) => { clearTimeout(t); rej(e); });
  });
}
export function isNetErr(e: unknown): boolean {
  const m = String((e as Error)?.message ?? e);
  return e instanceof TimeoutError || (typeof navigator !== "undefined" && navigator.onLine === false)
    || /failed to fetch|load failed|networkerror|network request|network error|internet connection|fetch failed|ERR_NETWORK/i.test(m);
}

export function reload(): Promise<void> {
  return (loading ??= (async () => {
    try {
      for (;;) {
        const n = writes;
        const data = await withTimeout(backend.loadAll(), 30000);
        if (n !== writes) continue;
        set({ data, offline: false, loaded: true });
        saveCache();
        return;
      }
    } catch (e) {
      if (isNetErr(e)) set({ offline: true });
      throw e;
    } finally { loading = null; }
  })());
}
export const refresh = () => reload().catch(() => {});

// ── 書き込み ──
const KEY = { trips: "trips", trip_items: "items", expenses: "expenses" } as const;
function put<T extends Table>(table: T, row: Rows[T]) {
  writes++;
  const k = KEY[table];
  const list = state.data[k] as Rows[T][];
  const gone = "deleted_at" in row && row.deleted_at;
  const next = gone ? list.filter((r) => r.id !== row.id) : list.some((r) => r.id === row.id) ? list.map((r) => (r.id === row.id ? row : r)) : [...list, row];
  set({ data: { ...state.data, [k]: next } });
  saveCache();
}
/** つながらない時は、間を空けて2回までやり直す */
async function retry<T>(f: () => Promise<T>): Promise<T> {
  for (let i = 0; ; i++) {
    try { const v = await withTimeout(f()); if (state.offline) set({ offline: false }); return v; }
    catch (e) {
      if (!isNetErr(e) || i >= 2 || (typeof navigator !== "undefined" && navigator.onLine === false)) { if (isNetErr(e)) set({ offline: true }); throw e; }
      await new Promise((r) => setTimeout(r, 800 * (i + 1)));
    }
  }
}
export class ConflictError<T extends Table = Table> extends Error {
  constructor(public latest: Rows[T], public fields: string[]) { super("conflict"); }
}
/** そのまま画面に出す文 */
export class NoticeError extends Error {}
export class GoneError extends Error { constructor() { super("gone"); } }

export async function insert<T extends "trip_items" | "expenses">(table: T, row: Partial<Rows[T]> & { id: string }) {
  put(table, await retry(() => backend.insert(table, row)));
}
/**
 * base を見て書いた変更を保存する。先に誰かが直していた時は、別の項目なら両方を残し、
 * 同じ項目なら ConflictError を投げて本人に選んでもらう。
 */
export async function save<T extends Table>(table: T, base: Rows[T], patch: Partial<Rows[T]>): Promise<Rows[T]> {
  let cur = base;
  for (let i = 0; i < 4; i++) {
    const row = await retry(() => backend.update(table, base.id, patch, cur.updated_at));
    if (row) { put(table, row); return row; }
    const latest = await retry(() => backend.fetchOne(table, base.id));
    if (!latest || ("deleted_at" in latest && latest.deleted_at)) { refresh(); throw new GoneError(); }
    const fields = (Object.keys(patch) as (keyof Rows[T])[]).filter((k) => latest[k] !== base[k] && latest[k] !== patch[k]);
    if (fields.length) { put(table, latest); throw new ConflictError(latest, fields as string[]); }
    cur = latest;
  }
  throw new Error("保存が重なりました。もう一度お試しください");
}
export async function run(f: (b: Backend) => Promise<void>) { await retry(() => f(backend)); writes++; await reload(); }

/** 自分のマップの変更。先に画面へ出し、後から順に送る(続けて押したら最後の値だけ) */
type Mark = { pref: number; count: number } | { trip_id: string; went: boolean };
const marks = new Map<string, Mark>();
let sending = false;
function show(m: Mark) {
  const d = state.data;
  writes++;
  set({ data: "pref" in m ? { ...d, visits: [...d.visits.filter((v) => v.pref !== m.pref), m] } : { ...d, went: [...d.went.filter((w) => w.trip_id !== m.trip_id), m] } });
  saveCache();
}
export async function mark(m: Mark) {
  marks.set("pref" in m ? "p" + m.pref : "t" + m.trip_id, m);
  show(m);
  if (sending) return;
  sending = true;
  try {
    for (let next; (next = marks.entries().next().value); ) {
      const [k, x] = next;
      marks.delete(k);
      await retry(() => ("pref" in x ? backend.setVisit(x.pref, x.count) : backend.setWent(x.trip_id, x.went)));
      if (!marks.has(k)) show(x); // 送っている間の読み込みで、前の値に戻っていることがある
    }
  } catch (e) { marks.clear(); toast(errText(e)); refresh(); }
  finally { sending = false; }
}

export function errText(e: unknown): string {
  if (e instanceof NoticeError) return e.message;
  if (e instanceof GoneError) return "ほかの人が先に削除しました";
  if (/last admin/.test(String((e as Error)?.message))) return "ほかに利用者がいる間は、管理者のアカウントを削除できません";
  if (isNetErr(e)) return "通信できず、保存できませんでした。電波のよい所でもう一度お試しください";
  return "保存できませんでした。もう一度お試しください";
}
