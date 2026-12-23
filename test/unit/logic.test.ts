import { expect, test, vi } from "vitest";
import { inviteIn } from "../../src/lib/auth";
import { addDays, isHoliday, isUrl, range, tidyUrl, wd } from "../../src/lib/dates";
import { countdown, itineraryText, mapQuery, moveSort, sortFor, splitTrips, tripStats } from "../../src/lib/logic";
import { ConflictError, get, GoneError, save, set, setBackend, setPersist } from "../../src/lib/store";
import { EMPTY, type Backend, type Item, type Trip } from "../../src/lib/types";

const trip = (p: Partial<Trip> = {}): Trip => ({ id: "t", team_id: "t", created_by: null, title: "旅", destination: "", start_date: "2027-01-09", end_date: "2027-01-11", note: "", updated_at: "1", ...p });
const item = (p: Partial<Item> = {}): Item => ({ id: "i", trip_id: "t", kind: "spot", ride: null, day: "2027-01-09", start_time: null, end_time: null, title: "x", place: "", url: "", note: "", memo: "", done: false, sort: 0, updated_by: "b", updated_at: "1", deleted_at: null, ...p });

test("日付と曜日と祝日", () => {
  expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  expect(range("2028-02-28", "2028-03-01")).toEqual(["2028-02-28", "2028-02-29", "2028-03-01"]);
  expect(wd("2027-01-11")).toBe("月祝");
  // 内閣府が公表している日付(振替休日・国民の休日を含む)
  for (const d of ["2026-03-20", "2026-05-06", "2026-09-21", "2026-09-22", "2026-09-23", "2027-03-21", "2027-03-22", "2027-07-19", "2027-09-23", "2024-02-12", "2024-08-12", "2024-11-04"]) expect(isHoliday(d), d).toBe(true);
  for (const d of ["2026-12-23", "2026-05-07", "2027-01-12", "2027-03-20", "2025-10-14"]) expect(isHoliday(d), d).toBe(false);
});
test("これからと過去、残り日数", () => {
  const l = [trip({ id: "past", start_date: "2026-01-01", end_date: "2026-01-02" }), trip({ id: "none", start_date: null, end_date: null }), trip({ id: "next" })];
  expect(splitTrips(l, "2027-01-11").up.map((t) => t.id)).toEqual(["next", "none"]);
  expect(splitTrips(l, "2027-01-12").past.map((t) => t.id)).toEqual(["next", "past"]);
  expect([countdown(trip(), "2026-12-23"), countdown(trip(), "2027-01-08"), countdown(trip(), "2027-01-09"), countdown(trip(), "2027-01-11"), countdown(trip(), "2027-01-12")]).toEqual(["あと17日", "明日から", "1日目", "3日目", ""]);
});
test("並び順は時刻に合わせ、宿泊は最後に置く", () => {
  const l = [item({ id: "a", start_time: "09:00", sort: 0 }), item({ id: "b", start_time: "12:00", sort: 1024 }), item({ id: "s", kind: "stay", sort: 2048 })];
  const at = (s: number) => [...l.map((i) => i.sort), s].sort((a, b) => a - b).indexOf(s);
  expect(at(sortFor(l, { kind: "spot", start_time: "10:00" }))).toBe(1);
  expect(at(sortFor(l, { kind: "spot", start_time: "18:00" }))).toBe(2);
  expect(at(sortFor(l, { kind: "spot", start_time: null }))).toBe(2);
  expect(at(sortFor(l, { kind: "stay", start_time: null }))).toBe(3);
  expect(moveSort(l, "a", -1)).toBeNull();
  expect(moveSort(l, "a", 1)).toBeGreaterThan(1024);
  expect(moveSort(l, "s", -1)).toBeLessThan(1024);
});
test("足りない宿と移動を知らせる", () => {
  expect(tripStats(trip(), [item({ kind: "stay" })], [], "2026-12-23").map((s) => s.text)).toEqual(["移動が未定", "宿があと1泊"]);
  expect(tripStats(trip(), [], [], "2028-01-01")).toEqual([]);
});
test("しおりの文章", () => {
  const t = itineraryText(trip({ title: "金沢" }), { ...EMPTY, items: [item({ start_time: "10:30", end_time: "12:00", title: "兼六園", note: "雪吊り" }), item({ id: "w", day: null, title: "寿司" }), item({ id: "d", kind: "todo", day: null, title: "傘" })],
    teams: [], members: [{ team_id: "t", user_id: "a", joined_at: "1" }], profiles: [{ user_id: "a", display_name: "はる", is_admin: false }] }, "a");
  expect(t).toBe("【金沢】\n1/9(土)〜1/11(月祝) 2泊3日\nはる\n\n■ 1/9(土)\n10:30〜12:00 兼六園\n  雪吊り\n\n■ 行きたい場所\n・寿司");
});
test("危ないリンクは開かせない", () => { expect(isUrl("javascript:alert(1)")).toBe(false); expect(isUrl("https://example.com/a?b=1")).toBe(true); });
test("招待番号はLINE経由の形からも取り出す", () => {
  expect(inviteIn("?invite=abc")).toBe("abc");
  expect(inviteIn("?liff.state=" + encodeURIComponent("?invite=abc"))).toBe("abc");
  expect(inviteIn("?liff.state=" + encodeURIComponent("/?x=1&invite=abc"))).toBe("abc");
  expect(inviteIn("?code=1")).toBeNull();
});
test("別々の項目の変更は両方残し、同じ項目なら知らせる", async () => {
  setPersist(false);
  let row = item({ title: "元", note: "元" });
  const b = { update: vi.fn(async (_t, _i, patch, at) => (at === row.updated_at && !row.deleted_at ? (row = { ...row, ...patch, updated_at: row.updated_at + "1" }) : null)), fetchOne: async () => row, loadAll: async () => EMPTY };
  setBackend(b as unknown as Backend);
  const old = row;
  set({ data: { ...EMPTY, items: [old] } });
  row = { ...row, note: "相手", updated_at: "2" };
  await save("trip_items", old, { title: "自分" });
  expect(row).toMatchObject({ title: "自分", note: "相手" });
  await expect(save("trip_items", old, { note: "自分" })).rejects.toBeInstanceOf(ConflictError);
  expect(row.note).toBe("相手");
  expect(get().data.items[0].note).toBe("相手");
  row = { ...row, deleted_at: "x", updated_at: "9" };
  await expect(save("trip_items", old, { title: "z" })).rejects.toBeInstanceOf(GoneError);
});
test("しおりの文章に乗り物を添える", () => {
  const mv = (o: Partial<Item>) => itineraryText(trip(), { ...EMPTY, items: [item({ kind: "move", ...o })] }, "a");
  expect(mv({ title: "東京 → 金沢", ride: "shinkansen" })).toContain("東京 → 金沢 (新幹線)");
  expect(mv({ title: "空港バス", ride: "bus" })).not.toContain("(バス)");
});
test("地図で探す言葉", () => {
  const q = (kind: Item["kind"], title: string, place: string) => mapQuery({ kind, title, place });
  expect(q("stay", "駅前ホテル", "金沢")).toBe("駅前ホテル 金沢");
  expect(q("spot", "昼の散歩", "長町武家屋敷跡")).toBe("長町武家屋敷跡");
  expect(q("onsen", "道後温泉", "")).toBe("道後温泉");
  expect(q("move", "東京 → 金沢", "")).toBe(""); expect(q("move", "東京 → 金沢", "東京駅")).toBe("東京駅");
});
test("貼りつけた文からURLを取り出す", () => {
  expect(tidyUrl("宿の予約 https://example.com/a?b=1 です")).toBe("https://example.com/a?b=1");
  expect(tidyUrl(" www.example.com/x ")).toBe("https://www.example.com/x"); expect(tidyUrl("example.co.jp")).toBe("https://example.co.jp");
  expect(isUrl(tidyUrl("予約済み"))).toBe(false); expect(isUrl(tidyUrl("javascript:alert(1)"))).toBe(false);
});
