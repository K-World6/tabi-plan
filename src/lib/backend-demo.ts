import type { AdminProfile, Backend, Category, Expense, Invite, Item, Kind, Member, Ride, Rows, Table, Team, Trip, Visit, Went } from "./types";

export const ME = "me";
const people: Record<string, string> = { me: "はる", mi: "みさき", ke: "けんた", ha: "母", chi: "父", yu: "ゆうと" };
let n = 0;
const stamp = () => new Date(Date.UTC(2026, 11, 23) + ++n).toISOString();

/** 見本のデータだけで動く保存先。閉じると元に戻る */
export function demoBackend(): Backend {
  const trips: Trip[] = [], members: Member[] = [], items: Item[] = [], expenses: Expense[] = [];
  const names = { ...people };
  const teams: Team[] = [{ id: "fam", name: "家族", created_at: "1" }, { id: "fri", name: "友人", created_at: "2" }];
  const join = (team_id: string, ...who: string[]) => who.forEach((user_id, i) => members.push({ team_id, user_id, joined_at: String(i) }));
  join("fam", "me", "mi", "ha", "chi"); join("fri", "me", "ke", "yu");
  const trip = (id: string, team_id: string, title: string, destination: string, s: string | null, e: string | null, by = ME) =>
    void trips.push({ id, team_id, title, destination, start_date: s, end_date: e, note: "", created_by: by, updated_at: stamp() });
  const item = (t: string, kind: Kind, day: string | null, time: string, title: string, note = "", place = "", ride: Ride | null = null) => {
    const [a, b] = time.split("-");
    items.push({ id: "i" + ++n, trip_id: t, kind, ride, day, start_time: a || null, end_time: b || null, title, note, memo: "", place, url: "", done: false,
      sort: n * 1024, updated_by: "mi", updated_at: stamp(), deleted_at: null });
  };
  const cost = (t: string, category: Category, title: string, amount: number, by: string, on: string | null, priv = false, plan = "") =>
    expenses.push({ id: "e" + ++n, trip_id: t, item_id: items.find((i) => i.trip_id === t && i.title === plan)?.id ?? null, category, title, amount, paid_by: by, paid_on: on, private: priv, created_by: by,
      updated_by: by, updated_at: stamp(), deleted_at: null });

  trip("k", "fam", "金沢と加賀温泉", "石川県", "2027-01-09", "2027-01-11");
  const [d1, d2, d3] = ["2027-01-09", "2027-01-10", "2027-01-11"];
  item("k", "move", d1, "07:20-09:50", "東京 → 金沢", "北陸新幹線 かがやき 7号車", "", "shinkansen");
  item("k", "spot", d1, "10:30-12:00", "兼六園", "雪吊りを見る", "兼六園");
  item("k", "meal", d1, "12:15", "近江町市場で海鮮丼", "混んでいたら先に美術館へ", "近江町市場");
  item("k", "spot", d1, "14:00-16:00", "金沢21世紀美術館", "母が予約済み", "金沢21世紀美術館");
  item("k", "meal", d1, "18:30", "ひがし茶屋街で夕食", "店は「行きたい場所」から選ぶ");
  item("k", "stay", d1, "", "金沢駅前のホテル", "15時から入れる 2部屋");
  item("k", "spot", d2, "09:30-11:00", "長町武家屋敷跡を散歩", "荷物はホテルに預ける");
  item("k", "meal", d2, "11:30", "金沢おでん", "みさきが店を探し中");
  item("k", "move", d2, "13:30-13:50", "金沢 → 加賀温泉", "北陸新幹線 自由席", "", "shinkansen");
  item("k", "onsen", d2, "14:30-16:00", "山代温泉 古総湯", "タオルを持っていく", "山代温泉 古総湯");
  item("k", "stay", d2, "", "山代温泉の旅館", "夕食は18時半 送迎あり");
  item("k", "spot", d3, "10:00-11:30", "那谷寺", "宿からタクシー", "那谷寺");
  item("k", "meal", d3, "12:30", "加賀温泉駅の近くで昼食", "店は未定");
  item("k", "move", d3, "14:30-17:40", "加賀温泉 → 東京", "北陸新幹線 指定席4枚", "", "shinkansen");
  item("k", "meal", null, "", "のどぐろの店", "ひがし茶屋街の近く");
  item("k", "spot", null, "", "金箔貼りの体験", "1時間くらい");
  item("k", "spot", null, "", "妙立寺", "見学は予約が必要");
  items.find((i) => i.title === "金沢21世紀美術館")!.url = "https://www.kanazawa21.jp/";
  items.find((i) => i.title === "近江町市場で海鮮丼")!.memo = "お店の候補\n・入口の近くの店(早い時間から並ぶ)\n・2階の食堂(席が広い)\n\n母は生ものが苦手なので、焼き魚もある店にする。カニを送るなら、住所のメモを忘れずに。\n保冷バッグを持っていく。";
  for (const t of ["新幹線の指定席を受け取る", "旅館に夕食の人数を連絡", "カイロと折りたたみ傘", "モバイルバッテリー"]) item("k", "todo", null, "", t);
  items[items.length - 4].done = true;
  cost("k", "move", "新幹線 行き 4人分", 56720, "me", "2026-12-10", false, "東京 → 金沢");
  cost("k", "stay", "金沢駅前のホテル", 29680, "mi", "2026-12-12", false, "金沢駅前のホテル");
  cost("k", "other", "おみやげ代の予算", 5000, "me", null, true);

  trip("s", "fam", "春の京都", "京都府", "2027-03-27", "2027-03-28");
  item("s", "move", "2027-03-27", "08:00-10:15", "東京 → 京都", "東海道新幹線", "", "shinkansen");
  cost("s", "move", "新幹線", 27800, "mi", "2026-12-20");
  trip("o", "fam", "沖縄 家族旅行", "沖縄県", "2027-07-17", "2027-07-20");
  item("o", "move", "2027-07-17", "09:30-12:15", "羽田 → 那覇", "", "", "plane");
  for (const d of ["2027-07-17", "2027-07-18", "2027-07-19"]) item("o", "stay", d, "", "恩納村のホテル");
  cost("o", "stay", "ホテル 前払い", 112000, "chi", "2026-12-18");
  trip("h", "fri", "北海道ドライブ", "北海道", null, null);
  for (const t of ["美瑛の丘", "小樽運河", "旭山動物園", "積丹ブルー", "札幌で味噌ラーメン", "富良野のラベンダー", "登別温泉", "函館の朝市"]) item("h", "spot", null, "", t);
  trip("b", "fam", "箱根", "神奈川県", "2026-10-10", "2026-10-12");
  item("b", "move", "2026-10-10", "09:00", "新宿 → 箱根湯本", "ロマンスカー", "", "train");
  for (const d of ["2026-10-10", "2026-10-11"]) item("b", "stay", d, "", "強羅の宿");
  item("b", "move", "2026-10-12", "15:00", "箱根湯本 → 新宿", "", "", "train");
  cost("b", "stay", "宿 2泊", 94300, "chi", "2026-10-12");

  trip("m", "fam", "尾道と宮島", "広島県", "2026-05-03", "2026-05-05");
  item("m", "move", "2026-05-03", "08:10-12:00", "東京 → 福山", "東海道・山陽新幹線", "", "shinkansen");
  item("m", "move", "2026-05-03", "12:20-12:40", "福山 → 尾道", "", "", "train");
  item("m", "move", "2026-05-04", "09:00-12:00", "しまなみ海道", "レンタサイクル", "", "bike");
  item("m", "move", "2026-05-04", "13:30-14:40", "今治 → 尾道", "高速バス", "", "bus");
  for (const d of ["2026-05-03", "2026-05-04"]) item("m", "stay", d, "", "尾道の宿");
  item("m", "move", "2026-05-05", "08:30-10:00", "尾道 → 宮島口", "レンタカー", "", "car");
  item("m", "move", "2026-05-05", "10:15-10:25", "宮島口 → 宮島", "", "", "ship");
  item("m", "move", "2026-05-05", "16:00", "広島 → 東京", "", "", "shinkansen");
  trip("n", "fri", "弘前の桜と盛岡", "青森、岩手", "2026-04-18", "2026-04-19", "ke");
  item("n", "move", "2026-04-18", "07:30", "東京 → 新青森", "東北新幹線", "", "shinkansen");
  item("n", "stay", "2026-04-18", "", "弘前のホテル");
  item("n", "move", "2026-04-19", "17:00", "盛岡 → 東京", "", "", "shinkansen");

  // マップの段階が見えるように、何度か行った所を足す
  for (let y = 2016; y <= 2025; y++) trip("se" + y, "fam", "仙台に帰省", "宮城県", `${y}-08-12`, `${y}-08-15`);
  for (const [i, d] of ["2022-11-19", "2023-11-25", "2024-04-06", "2025-11-22"].entries()) trip("ky" + i, "fam", "京都さんぽ", "京都府", d, d);
  for (const [i, d] of ["2024-02-10", "2025-02-08"].entries()) trip("na" + i, "fri", "白馬でスキー", "長野県", d, d);

  // このアプリを使う前の分(大阪、北海道、福岡、長崎)
  const visits: Visit[] = [{ pref: 27, count: 12 }, { pref: 1, count: 2 }, { pref: 40, count: 5 }, { pref: 42, count: 1 }], went: Went[] = [];

  const later = (n: number) => new Date(Date.now() + n * 86400000).toISOString();
  const invites: Invite[] = [
    { token: "mihon1", team_id: "fam", label: "おばあちゃん", expires_at: later(11), used_by: null, used_at: null },
    { token: "mihon2", team_id: "fam", label: "いとこのゆい", expires_at: later(-2), used_by: null, used_at: null },
    { token: "mihon3", team_id: "fam", label: "お父さん", expires_at: later(-5), used_by: "chi", used_at: later(-8) }];

  const list = (t: Table) => ({ trips, trip_items: items, expenses })[t] as Rows[Table][];
  const wait = () => new Promise((r) => setTimeout(r, 120));
  return {
    async loadAll() {
      return structuredClone({ teams, trips, members, profiles: Object.entries(names).map(([user_id, display_name]) => ({ user_id, display_name, is_admin: user_id === ME })),
        items: items.filter((i) => !i.deleted_at), expenses: expenses.filter((e) => !e.deleted_at), visits, went, invites });
    },
    async insert(table, row) {
      await wait();
      const base = table === "trip_items"
        ? { ride: null, day: null, start_time: null, end_time: null, title: "", place: "", url: "", note: "", memo: "", done: false, sort: 0 }
        : { item_id: null, category: "other", title: "", paid_on: null, paid_by: null, private: false, created_by: ME };
      const r = { ...base, ...row, updated_by: ME, updated_at: stamp(), deleted_at: null } as unknown as Rows[typeof table];
      list(table).push(r);
      return structuredClone(r);
    },
    async update(table, id, patch, expected) {
      await wait();
      const r = list(table).find((x) => x.id === id);
      if (!r || r.updated_at !== expected) return null;
      Object.assign(r, patch, { updated_by: ME, updated_at: stamp() });
      return structuredClone(r) as Rows[typeof table];
    },
    async fetchOne(table, id) { return structuredClone(list(table).find((x) => x.id === id) ?? null) as Rows[typeof table] | null; },
    async createTrip(t) { trips.push({ ...t, note: "", created_by: ME, updated_at: stamp() }); },
    async deleteTrip(id) { trips.splice(trips.findIndex((t) => t.id === id), 1); },
    async createInvite(team_id, label) { const token = "mihon" + Math.random().toString(36).slice(2, 10); invites.push({ token, team_id, label, expires_at: later(14), used_by: null, used_at: null }); return token; },
    async renameInvite(token, label) { invites.find((i) => i.token === token)!.label = label; },
    async deleteInvite(token) { invites.splice(invites.findIndex((i) => i.token === token), 1); },
    async createTeam(id, name) { teams.push({ id, name, created_at: stamp() }); join(id, ME); },
    async renameTeam(id, name) { teams.find((t) => t.id === id)!.name = name; },
    async deleteTeam(id) { teams.splice(teams.findIndex((t) => t.id === id), 1); },
    async removeMember(t, u) { members.splice(members.findIndex((m) => m.team_id === t && m.user_id === u), 1); },
    async setVisit(pref, count) { await wait(); const v = visits.find((x) => x.pref === pref); if (v) v.count = count; else visits.push({ pref, count }); },
    async setWent(trip_id, w) { await wait(); const v = went.find((x) => x.trip_id === trip_id); if (v) v.went = w; else went.push({ trip_id, went: w }); },
    async setName(name) { names.me = name; },
    async listAllMembers(): Promise<AdminProfile[]> { return Object.entries(names).map(([user_id, display_name]) => ({ user_id, display_name, approved: true, blocked: false, is_admin: user_id === ME })); },
    async setBlocked() { await wait(); },
    async deleteAccount() { await wait(); },
    async shareInvite() { return "cancelled"; },
  };
}
