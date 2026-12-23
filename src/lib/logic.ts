import { addDays, diffDays, md, range, wd } from "./dates";
import type { Category, Expense, Item, Kind, Profile, Ride, Snapshot, Trip } from "./types";

export const KIND: Record<Kind, string> = { move: "移動", stay: "宿泊", spot: "観光", onsen: "温泉", meal: "食事", other: "その他", todo: "やること" };
export const RIDE: Record<Ride, string> = { shinkansen: "新幹線", train: "電車", bus: "バス", plane: "飛行機", car: "車", bike: "自転車", ship: "船" };
/** 予定のアイコンと、その読み上げ。移動は選んだ乗り物になる */
export const itemIcon = (i: Item) => (i.kind === "todo" ? "check" : i.kind === "move" && i.ride ? i.ride : i.kind);
export const itemLabel = (i: Item) => (i.kind === "move" && i.ride ? RIDE[i.ride] : KIND[i.kind]);
/** 地図で探す言葉。場所がなければ名前で探す。「金沢」のような短い地名だけなら、名前も足して絞る */
export function mapQuery(v: { kind: Kind; title: string; place: string }): string {
  const t = v.title.trim(), p = v.place.trim();
  if (!p) return v.kind === "move" || v.kind === "todo" ? "" : t;
  return p.length <= 4 && t && !t.includes(p) && v.kind !== "move" ? `${t} ${p}` : p;
}
export const mapUrl = (q: string) => "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(q);
export const CATEGORY: Record<Category, string> = { move: "移動", stay: "宿泊", meal: "食事", spot: "観光", other: "その他" };
export const yen = (n: number) => "¥" + n.toLocaleString("ja-JP");

const bySort = (a: Item, b: Item) => a.sort - b.sort || (a.id < b.id ? -1 : 1);
export const tripItems = (s: Snapshot, id: string) => s.items.filter((i) => i.trip_id === id && !i.deleted_at);
export const dayItems = (items: Item[], day: string) => items.filter((i) => i.day === day && i.kind !== "todo").sort(bySort);
export const wishes = (items: Item[]) => items.filter((i) => !i.day && i.kind !== "todo").sort(bySort);
export const todos = (items: Item[]) => items.filter((i) => i.kind === "todo").sort(bySort);
export const tripExpenses = (s: Snapshot, id: string) => s.expenses.filter((e) => e.trip_id === id && !e.deleted_at);

/** その予定から入れた費用 */
export const itemExpenses = (s: Snapshot, id: string) => s.expenses.filter((e) => e.item_id === id && !e.deleted_at);
export const costKind = (k: Kind): Category => (k === "onsen" || k === "todo" ? (k === "onsen" ? "spot" : "other") : k);
/** 旅行の期間と、期間の外に残っている予定の日 */
export function tripDays(t: Trip, items: Item[]): string[] {
  const set = new Set(range(t.start_date, t.end_date));
  for (const i of items) if (i.day && i.kind !== "todo") set.add(i.day);
  return [...set].sort();
}
export const inRange = (t: Trip, d: string) => !t.start_date || (d >= t.start_date && d <= (t.end_date ?? t.start_date));
export const nights = (t: Trip) => (t.start_date ? diffDays(t.start_date, t.end_date ?? t.start_date) : 0);
export const lengthLabel = (t: Trip) => (nights(t) ? `${nights(t)}泊${nights(t) + 1}日` : "日帰り");
export const isPast = (t: Trip, now: string) => !!t.start_date && (t.end_date ?? t.start_date) < now;

export function countdown(t: Trip, now: string): string {
  if (!t.start_date || isPast(t, now)) return "";
  const n = diffDays(now, t.start_date);
  if (n > 0) return n === 1 ? "明日から" : `あと${n}日`;
  return nights(t) ? `${-n + 1}日目` : "今日";
}
export function splitTrips(trips: Trip[], now: string) {
  const key = (t: Trip) => t.start_date ?? "9999";
  const up = trips.filter((t) => !isPast(t, now)).sort((a, b) => key(a).localeCompare(key(b)) || a.title.localeCompare(b.title));
  const past = trips.filter((t) => isPast(t, now)).sort((a, b) => key(b).localeCompare(key(a)));
  return { up, past };
}

export interface Stat { kind: "move" | "stay" | "spot" | "yen"; text: string; warn?: boolean }
export function tripStats(t: Trip, items: Item[], expenses: Expense[], now: string): Stat[] {
  const out: Stat[] = [];
  const open = !isPast(t, now);
  const planned = items.filter((i) => i.day);
  const moves = planned.filter((i) => i.kind === "move").length;
  const stays = new Set(planned.filter((i) => i.kind === "stay").map((i) => i.day)).size;
  if (t.start_date) {
    if (moves) out.push({ kind: "move", text: `${moves}件` });
    else if (open) out.push({ kind: "move", text: "移動が未定", warn: true });
    if (open && nights(t) > stays) out.push({ kind: "stay", text: stays ? `宿があと${nights(t) - stays}泊` : "宿が未定", warn: true });
    else if (stays) out.push({ kind: "stay", text: `${stays}泊` });
  }
  const w = wishes(items).length;
  if (!t.start_date && w) out.push({ kind: "spot", text: `行きたい場所 ${w}件` });
  const sum = expenses.filter((e) => !e.private).reduce((a, e) => a + e.amount, 0);
  if (sum) out.push({ kind: "yen", text: yen(sum) });
  return out;
}

/** まだ参加していない招待。期限切れは後ろ */
export function openInvites(s: Snapshot, team: string, now = Date.now()) {
  return s.invites.filter((i) => i.team_id === team && !i.used_at).map((i) => ({ ...i, dead: Date.parse(i.expires_at) <= now }))
    .sort((a, b) => Number(a.dead) - Number(b.dead) || a.expires_at.localeCompare(b.expires_at));
}
/** 名前の並び。自分は最後に「自分」と出す */
export const teamMembers = (s: Snapshot, team: string) => s.members.filter((m) => m.team_id === team).sort((a, b) => a.joined_at.localeCompare(b.joined_at) || (a.user_id < b.user_id ? -1 : 1));
export function memberNames(s: Snapshot, team: string, me: string): string[] {
  const ms = teamMembers(s, team);
  return [...ms.filter((m) => m.user_id !== me), ...ms.filter((m) => m.user_id === me)].map((m) => nameOf(s.profiles, m.user_id, me));
}
export function nameOf(ps: Profile[], id: string | null, me: string): string {
  if (id && id === me) return "自分";
  const p = ps.find((x) => x.user_id === id);
  return p ? p.display_name || "名前なし" : "以前のメンバー";
}
/** 選んだチームの旅行と予定だけにする。空なら全部 */
export function teamView(s: Snapshot, team: string): Snapshot {
  if (!s.teams.some((t) => t.id === team)) return s;
  const trips = s.trips.filter((t) => t.team_id === team), ids = new Set(trips.map((t) => t.id));
  return { ...s, trips, items: s.items.filter((i) => ids.has(i.trip_id)), expenses: s.expenses.filter((e) => ids.has(e.trip_id)) };
}

/** その日の並びの中で、時刻に合う位置を返す。時刻がなければ最後(宿泊は常に最後)、宿泊以外は宿泊の前 */
export function sortFor(list: Item[], self: { id?: string; kind: Kind; start_time: string | null }): number {
  const rows = list.filter((i) => i.id !== self.id);
  let at = rows.length;
  if (self.start_time) {
    const n = rows.findIndex((i) => (i.start_time ? i.start_time > self.start_time! : i.kind === "stay"));
    if (n >= 0) at = n;
  } else if (self.kind !== "stay") {
    while (at > 0 && rows[at - 1].kind === "stay" && !rows[at - 1].start_time) at--;
  }
  return between(rows, at);
}
function between(rows: Item[], at: number): number {
  const a = rows[at - 1]?.sort, b = rows[at]?.sort;
  if (a === undefined && b === undefined) return 0;
  if (a === undefined) return b - 1024;
  if (b === undefined) return a + 1024;
  return (a + b) / 2;
}
/** 1つ上(-1)か下(+1)へ動かした時の並び順の値。端なら null */
export function moveSort(list: Item[], id: string, dir: -1 | 1): number | null {
  const i = list.findIndex((x) => x.id === id);
  const to = i + dir;
  if (i < 0 || to < 0 || to >= list.length) return null;
  return between(list.filter((x) => x.id !== id), to);
}

/** LINEに貼る「旅のしおり」 */
export function itineraryText(t: Trip, s: Snapshot, me: string): string {
  const items = tripItems(s, t.id);
  const out = [`【${t.title}】`];
  if (t.start_date) {
    const e = t.end_date ?? t.start_date;
    out.push(`${md(t.start_date)}(${wd(t.start_date)})` + (e !== t.start_date ? `〜${md(e)}(${wd(e)}) ${lengthLabel(t)}` : ""));
  }
  if (t.destination) out.push(`行き先 ${t.destination}`);
  out.push(memberNames(s, t.team_id, "").join("・"));
  void me;
  for (const d of tripDays(t, items)) {
    const list = dayItems(items, d);
    if (!list.length) continue;
    out.push("", `■ ${md(d)}(${wd(d)})`);
    for (const i of list) {
      const time = i.start_time ? i.start_time + (i.end_time ? `〜${i.end_time}` : "") + " " : i.kind === "stay" ? "泊 " : "・";
      const ride = i.kind === "move" && i.ride ? RIDE[i.ride] : "";
      out.push(time + (i.title || KIND[i.kind]) + (ride && !i.title.includes(ride) ? ` (${ride})` : ""));
      for (const x of [i.place, i.note, i.url]) if (x) out.push("  " + x.replace(/\n/g, "\n  "));
    }
  }
  const w = wishes(items);
  if (w.length) out.push("", "■ 行きたい場所", ...w.map((i) => "・" + (i.title || i.place)));
  return out.join("\n");
}

/** 期間をずらした時に、予定も同じ日数だけずらした日付 */
export const shifted = (day: string, n: number) => addDays(day, n);
export { md, wd };
