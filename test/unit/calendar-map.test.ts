import { expect, it } from "vitest";
import { months, onDay } from "../../src/lib/calendar";
import { PREFS, SHAPES } from "../../src/lib/japan";
import { teamView } from "../../src/lib/logic";
import { levelOf, prefRows, prefsIn, prefsOf, undecided } from "../../src/lib/prefs";
import { EMPTY, type Item, type Snapshot, type Trip } from "../../src/lib/types";

const names = (s: string) => prefsIn(s).map((i) => PREFS[i]);
const trip = (id: string, title: string, destination: string, a: string | null, b: string | null): Trip => ({ id, team_id: "t", title, destination, start_date: a, end_date: b, note: "", created_by: "me", updated_at: "" });
const item = (trip_id: string, kind: Item["kind"], day: string | null, place = ""): Item => ({ id: trip_id + kind + day, trip_id, kind, ride: null, day, place, title: "", url: "", note: "", memo: "", start_time: null, end_time: null, done: false, sort: 0, updated_by: null, updated_at: "", deleted_at: null });
const snap = (trips: Trip[], items: Item[] = []): Snapshot => ({ ...EMPTY, trips, items });

it("都道府県の形が47そろっている", () => { expect(PREFS.length).toBe(47); expect(SHAPES.length).toBe(47); expect(PREFS[46]).toBe("沖縄"); });
it("行き先の文字から都道府県を読む", () => {
  expect(names("京都、奈良")).toEqual(["京都", "奈良"]);
  expect(names("東京都")).toEqual(["東京"]); // 中の「京都」は拾わない
  expect(names("和歌山")).toEqual(["和歌山"]);
  expect(names("神奈川県")).toEqual(["神奈川"]);
  expect(names("金沢と加賀温泉")).toEqual(["石川"]);
  expect(names("しまなみ海道")).toEqual(["広島", "愛媛"]);
  expect(names("富士山")).toEqual(["山梨", "静岡"]);
  expect(names("家族旅行")).toEqual([]);
});
it("予定の場所は正式な名前だけを読み、移動は数えない", () => {
  const t = trip("a", "旅行", "", null, null);
  expect(prefsOf(t, [item("a", "spot", null, "福井県勝山市"), item("a", "move", null, "東京都"), item("a", "meal", null, "大阪王将")]).map((i) => PREFS[i])).toEqual(["福井"]);
});
it("同じ県に行った旅行と予定があれば、行ったを優先する", () => {
  const r = prefRows(snap([trip("a", "", "石川", "2026-01-01", "2026-01-02"), trip("b", "", "石川", "2027-01-01", null), trip("c", "", "福井", null, null)]), "me", "2026-12-23");
  expect(r.map((x) => [PREFS[x.pref], x.state, x.trips.length])).toEqual([["石川", "done", 2], ["福井", "idea", 1]]);
});
it("行った回数で段階を分け、これからの旅行は数えない", () => {
  expect([1, 2, 3, 4, 9, 10, 25].map(levelOf)).toEqual(["l1", "l2", "l2", "l4", "l4", "l10", "l10"]);
  const past = ["2024-01-01", "2025-01-01", "2026-01-01"].map((d, i) => trip("p" + i, "", "石川", d, d));
  expect(prefRows(snap([...past, trip("n", "", "石川", "2027-01-01", null)]), "me", "2026-12-23")[0]).toMatchObject({ count: 3, level: "l2", state: "done" });
});
it("選んだチームの旅行と予定だけにする", () => {
  const s = { ...snap([trip("a", "", "", null, null), { ...trip("b", "", "", null, null), team_id: "u" }], [item("a", "spot", null), item("b", "spot", null)]), teams: [{ id: "t", name: "家族", created_at: "" }, { id: "u", name: "友人", created_at: "" }] };
  expect(teamView(s, "u").trips.map((t) => t.id)).toEqual(["b"]); expect(teamView(s, "u").items.length).toBe(1);
  expect(teamView(s, "").trips.length).toBe(2); expect(teamView(s, "消えたチーム").trips.length).toBe(2);
});
it("カレンダーは今月と旅行のある月だけを出し、週と月をまたぐ帯を切る", () => {
  const s = snap([trip("a", "年越し", "", "2026-12-30", "2027-01-03"), trip("b", "別", "", "2027-01-03", "2027-01-04")], [item("a", "stay", "2026-12-30"), item("a", "todo", "2026-12-05")]);
  const m = months(s, "2026-10-15");
  expect(m.map((x) => x.ym)).toEqual(["2026-10", "2026-12", "2027-01"]);
  const dec = m[1].weeks[m[1].weeks.length - 1].bands[0];
  expect([dec.from, dec.to, dec.head, dec.tail]).toEqual([3, 4, true, false]);
  const w1 = m[2].weeks[0].bands[0], w2 = m[2].weeks[1].bands;
  expect([w1.from, w1.to, w1.head, w1.tail]).toEqual([5, 6, false, false]);
  expect(w2.map((b) => [b.trip.id, b.lane, b.from, b.to])).toEqual([["a", 0, 0, 0], ["b", 1, 0, 1]]);
  expect(m[2].weeks.flatMap((w) => w.days).filter(Boolean).length).toBe(31);
  expect(m[1].weeks.flatMap((w) => w.days).find((d) => d?.date === "2026-12-30")).toMatchObject({ stay: true, any: true });
  expect(m[1].weeks.flatMap((w) => w.days).find((d) => d?.date === "2026-12-05")?.any).toBe(false);
  expect(onDay(s, "2027-01-03").length).toBe(2);
});
it("3つ以上重なる日は、残りの数を出す", () => {
  const s = snap(["a", "b", "c"].map((i) => trip(i, i, "", "2027-01-05", "2027-01-06")));
  const w = months(s, "2027-01-01")[0].weeks[1];
  expect(w.bands.length).toBe(2);
  expect(w.days[2]?.more).toBe(1);
});
it("前に行った回数を足し、旅行がない県にも色をつける", () => {
  const s = { ...snap([trip("a", "", "石川", "2026-01-01", null), trip("b", "", "福井", null, null)]), visits: [{ pref: 17, count: 3 }, { pref: 18, count: 1 }, { pref: 47, count: 10 }, { pref: 1, count: 0 }] };
  expect(prefRows(s, "me", "2026-12-23").map((r) => [PREFS[r.pref], r.count, r.level])).toEqual([["沖縄", 10, "l10"], ["石川", 4, "l4"], ["福井", 1, "l1"]]);
});
it("ほかの人が作った旅行は、選ぶまで数えない", () => {
  const mine = trip("a", "", "石川", "2026-01-01", null), other = { ...trip("b", "", "福井", "2026-01-01", null), created_by: "x" };
  const s = snap([mine, other]), n = (x: typeof s) => prefRows(x, "me", "2026-12-23").map((r) => PREFS[r.pref]);
  expect(n(s)).toEqual(["石川"]); expect(undecided(s, "me").map((t) => t.id)).toEqual(["b"]);
  const t = { ...s, went: [{ trip_id: "a", went: false }, { trip_id: "b", went: true }] };
  expect(n(t)).toEqual(["福井"]); expect(undecided(t, "me")).toEqual([]);
});
