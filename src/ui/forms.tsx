import { useState } from "react";
import { addDays, isUrl, md, range, tidyUrl, today, wd } from "../lib/dates";
import { CATEGORY, KIND, mapQuery, RIDE, dayItems, inRange, costKind, itemExpenses, nameOf, sortFor, tripDays, tripItems, yen } from "../lib/logic";
import { ConflictError, get, NoticeError, insert, run as call, save, toast } from "../lib/store";
import { PREFS } from "../lib/japan";
import { prefsOf } from "../lib/prefs";
import type { Category, Expense, Item, Kind, Ride, Rows, Table, Trip } from "../lib/types";
import { Ext, MapLinks } from "./ext";
import { Icon } from "./icon";
import { Chips, DangerButton, ErrorLine, Field, Grow, Sheet, useBusy } from "./sheet";

export const newId = () => crypto.randomUUID();
const diff = <T extends object>(a: T, b: T) =>
  Object.fromEntries((Object.keys(b) as (keyof T)[]).filter((k) => a[k] !== b[k]).map((k) => [k, b[k]])) as Partial<T>;

const LABEL: Record<string, string> = {
  team_id: "チーム", title: "題名", destination: "行き先", start_date: "開始日", end_date: "終了日", note: "メモ", memo: "メモ", kind: "種類", ride: "乗り物", day: "日付", start_time: "開始時刻",
  end_time: "終了時刻", place: "場所", url: "リンク", category: "種類", amount: "金額", paid_on: "支払った日", paid_by: "支払った人", private: "見せる範囲", deleted_at: "削除", done: "完了",
};
function show(k: string, v: unknown): string {
  if (v === null || v === "" || v === undefined) return "なし";
  if (k === "kind") return KIND[v as Kind];
  if (k === "ride") return RIDE[v as Ride];
  if (k === "category") return CATEGORY[v as Category];
  if (k === "amount") return yen(v as number);
  if (k === "team_id") return get().data.teams.find((t) => t.id === v)?.name ?? "別のチーム";
  if (k === "paid_by") return nameOf(get().data.profiles, v as string, get().me);
  if (k === "private") return v ? "自分だけ" : "全員";
  if (/date|day|paid_on/.test(k)) return `${md(v as string)}(${wd(v as string)})`;
  return String(v);
}

/** ほかの人が先に同じ所を直していた時に、どちらを残すか選んでもらう */
function Conflict<T extends Table>({ c, patch, mine, theirs, busy }: {
  c: ConflictError<T>; patch: Partial<Rows[T]>; mine: () => void; theirs: () => void; busy: boolean;
}) {
  const row = c.latest as unknown as Record<string, unknown>;
  const who = "updated_by" in row ? nameOf(get().data.profiles, row.updated_by as string, get().me) : "ほかの人";
  return (
    <div className="notice" role="alert">
      <span>{who === "自分" ? "別の端末で" : `${who}が`}先に直していました。どちらを残しますか？</span>
      <table className="cmp"><thead><tr><th></th><th>先の変更</th><th>この入力</th></tr></thead><tbody>
        {c.fields.filter((f) => LABEL[f]).map((f) => <tr key={f}><th>{f === "note" && "memo" in row ? "一言コメント" : LABEL[f]}</th><td>{show(f, row[f])}</td><td>{show(f, (patch as Record<string, unknown>)[f])}</td></tr>)}
      </tbody></table>
      <div className="row"><button className="btn quiet" disabled={busy} onClick={theirs}>先の変更を残す</button><button className="btn quiet" disabled={busy} onClick={mine}>この入力で保存</button></div>
    </div>
  );
}

/** 変更の保存。重なった時の選び直しまで面倒を見る */
function useSave<T extends Table>(table: T, row: Rows[T] | null, close: () => void | Promise<void>) {
  const b = useBusy();
  const [base, setBase] = useState(row);
  const [clash, setClash] = useState<{ c: ConflictError<T>; patch: Partial<Rows[T]> } | null>(null);
  const put = (from: Rows[T], patch: Partial<Rows[T]>) =>
    b.run(async () => { await save(table, from, patch); await close(); }, (e) => {
      if (!(e instanceof ConflictError)) return false;
      setClash({ c: e as unknown as ConflictError<T>, patch }); setBase(e.latest as Rows[T]);
      return true;
    });
  const view = clash && <Conflict c={clash.c} patch={clash.patch} busy={b.busy} theirs={() => {
    // 重なっていない自分の変更は残して保存する
    const rest = Object.fromEntries(Object.entries(clash.patch).filter(([k]) => !clash.c.fields.includes(k))) as Partial<Rows[T]>;
    if (Object.keys(rest).length) void put(clash.c.latest, rest); else void b.run(async () => close());
  }} mine={() => void put(clash.c.latest, clash.patch)} />;
  return { ...b, base, put, view, clashing: !!clash };
}
const SaveBtn = ({ b, text = "保存" }: { b: { busy: boolean; slow: boolean }; text?: string }) => (
  <button type="submit" className="btn main wide" disabled={b.busy}>{b.slow ? "保存中…" : text}</button>
);

// ── 旅行 ──
export function TripForm({ trip, close, created }: { trip: Trip | null; close: () => void; created?: (id: string) => void }) {
  const { data, me, admin, team: seen } = get(), teams = data.teams;
  const own = !trip || admin || trip.created_by === me; // 消す、別のチームへ移すのは、作った人と管理者
  const init = { team_id: trip?.team_id ?? (teams.length === 1 ? teams[0].id : teams.some((t) => t.id === seen) ? seen : ""), title: trip?.title ?? "", destination: trip?.destination ?? "", start_date: trip?.start_date ?? null, end_date: trip?.end_date ?? null, note: trip?.note ?? "" };
  const [first] = useState(init), [v, setV] = useState(init), [id] = useState(trip?.id ?? newId());
  const [shift, setShift] = useState(true);
  const s = useSave("trips", trip, close);
  const up = (p: Partial<typeof v>) => setV({ ...v, ...p });
  const items = trip ? tripItems(get().data, trip.id).filter((i) => i.day && i.kind !== "todo") : [];
  const moved = trip?.start_date && v.start_date && v.start_date !== trip.start_date && items.length > 0;
  const prefs = prefsOf(v, trip ? tripItems(get().data, trip.id) : []);
  const submit = () => {
    const title = v.title.trim();
    if (!title) return s.setError("旅行の名前を入れてください");
    if (!v.team_id) return s.setError("チームを選んでください");
    if (v.end_date && !v.start_date) return s.setError("開始日を入れてください");
    if (v.start_date && v.end_date && v.end_date < v.start_date) return s.setError("終了日は、開始日と同じか後の日にしてください");
    if (range(v.start_date, v.end_date).length > 60) return s.setError("期間は60日までにしてください");
    const next = { ...v, title, destination: v.destination.trim(), note: v.note.trim(), end_date: v.start_date ? v.end_date ?? v.start_date : null };
    if (!trip) return void s.run(async () => {
      await call((b) => b.createTrip({ id, team_id: v.team_id, title, destination: next.destination, start_date: next.start_date, end_date: next.end_date }));
      close(); created?.(id);
    });
    const patch = diff(first, next);
    if (!Object.keys(patch).length) return close();
    if (!moved || !shift) return void s.put(s.base ?? trip, patch);
    void s.run(async () => {
      const n = Math.round((Date.parse(v.start_date!) - Date.parse(trip.start_date!)) / 86400000);
      await save("trips", s.base ?? trip, patch);
      close();
      let miss = 0;
      for (const i of items) await save("trip_items", i, { day: addDays(i.day!, n) }).catch(() => miss++);
      if (miss) toast(`${miss}件の予定は日付を変えられませんでした`);
    });
  };
  return (
    <form onSubmit={(e) => { e.preventDefault(); submit(); }}>
      <Sheet title={trip ? "旅行の編集" : "旅行を作る"} onClose={close} dirty={Object.keys(diff(first, v)).length > 0} foot={!s.clashing && <SaveBtn b={s} text={trip ? "保存" : "作る"} />}>
        {s.view}
        <Field label="旅行の名前"><input value={v.title} maxLength={80} placeholder="春の京都" onChange={(e) => up({ title: e.target.value })} /></Field>
        <div className="field"><Field label="行き先"><input value={v.destination} maxLength={80} placeholder="京都、奈良" onChange={(e) => up({ destination: e.target.value })} /></Field>
          {(v.destination || v.title) && <p className="hint">{prefs.length ? `マップでの都道府県: ${prefs.map((p) => PREFS[p]).join("、")}` : "都道府県を入れると、マップに色がつきます"}</p>}</div>
        <div className="two">
          <Field label="開始日"><input type="date" value={v.start_date ?? ""} onChange={(e) => {
            const d = e.target.value || null;
            up({ start_date: d, end_date: d && v.end_date && v.end_date < d ? d : d ? v.end_date : null });
          }} /></Field>
          <Field label="終了日"><input type="date" value={v.end_date ?? ""} min={v.start_date ?? undefined} onChange={(e) => up({ end_date: e.target.value || null })} /></Field>
        </div>
        {own && teams.length > 1 && <Chips label="チーム" value={v.team_id} options={teams.map((t) => ({ v: t.id, text: t.name }))} onPick={(team_id) => up({ team_id })} />}
        {trip && v.team_id !== trip.team_id && <p className="hint">保存すると、「{teams.find((t) => t.id === v.team_id)?.name}」のメンバーに見えるようになり、今のチームだけの人は見られなくなります。</p>}
        {!trip && <p className="hint">日程は、決まってからでも入れられます。</p>}
        {moved && <label className="check"><input type="checkbox" checked={shift} onChange={(e) => setShift(e.target.checked)} />予定の日付も同じ日数だけずらす</label>}
        {trip && <Field label="メモ"><Grow rows={3} maxLength={2000} value={v.note} onChange={(e) => up({ note: e.target.value })} /></Field>}
        <ErrorLine text={s.error} />
        {trip && own && <DangerButton label="旅行を削除" ask="行程も費用も、全員の画面から消えます。元に戻せません。" yes="削除する" busy={s.busy}
          onYes={() => void s.run(async () => { await call((b) => b.deleteTrip(trip.id)); close(); location.hash = "#/"; })} />}
      </Sheet>
    </form>
  );
}

// ── 予定 ──
const HINT: Partial<Record<Kind, string>> = { move: "東京 → 金沢", stay: "駅前のホテル", spot: "兼六園", onsen: "道後温泉", meal: "市場で海鮮丼" };
const NOTE: Partial<Record<Kind, string>> = { move: "新幹線 7号車 など", stay: "チェックインの時刻など" };
export function ItemForm({ trip, item, day, close }: { trip: Trip; item: Item | null; day: string | null; close: () => void }) {
  const init = { kind: (item?.kind ?? "spot") as Kind, ride: item?.ride ?? null, title: item?.title ?? "", day: item ? item.day : day, start_time: item?.start_time ?? null, end_time: item?.end_time ?? null,
    place: item?.place ?? "", url: item?.url ?? "", note: item?.note ?? "", memo: item?.memo ?? "" };
  const [first] = useState(init), [v, setV] = useState(init), [ids] = useState(() => Array.from({ length: 60 }, newId));
  const [stay, setStay] = useState(1);
  // 費用。1件なら、ここで直せる。2件以上は費用の画面で直す
  const [bills] = useState(() => (item ? itemExpenses(get().data, item.id) : [])), bill = bills.length === 1 ? bills[0] : null;
  const money = { amount: bill?.amount ?? -1, paid_by: bill ? bill.paid_by : get().me };
  const [cost0] = useState(money), [cost, setCost] = useState(money), [costId] = useState(newId);
  const saveCost = async (itemId: string) => {
    const patch: Partial<Expense> = diff(cost0, cost);
    if (bills.length > 1 || !Object.keys(patch).length) return;
    if (bill) {
      try { await save("expenses", bill, cost.amount < 0 ? { deleted_at: new Date().toISOString() } : patch); }
      catch (e) { throw e instanceof ConflictError ? new NoticeError("費用は、ほかの人が先に直していました。費用の画面で確かめてください") : e; }
    } else if (cost.amount > 0) await insert("expenses", { id: costId, trip_id: trip.id, item_id: itemId, title: v.title.trim() || v.place.trim(), category: costKind(v.kind), ...cost, paid_on: today(), private: false });
  };
  const s = useSave("trip_items", item, async () => { await saveCost(item!.id); close(); });
  const up = (p: Partial<typeof v>) => setV({ ...v, ...p });
  const all = tripItems(get().data, trip.id);
  const days = tripDays(trip, all);
  if (v.day && !days.includes(v.day)) days.push(v.day);
  const todo = v.kind === "todo", find = mapQuery(v);
  const end = trip.end_date ?? trip.start_date;
  const rest = v.day && end ? range(v.day, end).length - 1 : 0; // その日から何泊できるか
  const submit = () => {
    const title = v.title.trim(), url = tidyUrl(v.url);
    if (!title && !v.place.trim()) return s.setError(todo ? "やることを入れてください" : "予定の名前を入れてください");
    if (url && !isUrl(url)) return s.setError("リンクを読み取れませんでした。https:// から始まるURLを入れてください");
    if (v.start_time && v.end_time && v.end_time < v.start_time && v.kind !== "move" && v.kind !== "stay") return s.setError("終了時刻が開始時刻より前になっています");
    const next = { ...v, ride: v.kind === "move" ? v.ride : null, title, url, place: v.place.trim(), note: v.note.trim(), memo: v.memo.trimEnd(), ...(v.day ? {} : { start_time: null, end_time: null }) };
    const list = next.day ? dayItems(all, next.day) : all.filter((i) => !i.day && (i.kind === "todo") === todo).sort((a, b) => a.sort - b.sort);
    if (!item) return void s.run(async () => {
      const n = v.kind === "stay" && next.day ? Math.min(stay, Math.max(rest, 1)) : 1;
      for (let k = 0; k < n; k++) {
        const d = next.day ? addDays(next.day, k) : null;
        await insert("trip_items", { ...next, day: d, id: ids[k], trip_id: trip.id, sort: sortFor(k ? dayItems(all, d!) : list, next) });
      }
      await saveCost(ids[0]); // 何泊かまとめて入れた時は、最初の日につける
      close();
    });
    const patch: Partial<Item> = diff(first, next);
    if (!Object.keys(patch).length) return void s.run(async () => { await saveCost(item.id); close(); });
    if (patch.day !== undefined || patch.start_time !== undefined) patch.sort = sortFor(list, { ...next, id: item.id });
    void s.put(s.base ?? item, patch);
  };
  return (
    <form onSubmit={(e) => { e.preventDefault(); submit(); }}>
      <Sheet title={todo ? "やること" : item ? "予定の編集" : v.day ? "予定を追加" : "行きたい場所を追加"} onClose={close} dirty={Object.keys({ ...diff(first, v), ...diff(cost0, cost) }).length > 0} foot={!s.clashing && <SaveBtn b={s} text={item ? "保存" : "追加"} />}>
        {s.view}
        {!todo && <Chips label="種類" value={v.kind} onPick={(kind) => up({ kind })} options={(["move", "stay", "spot", "onsen", "meal", "other"] as Kind[]).map((k) => ({ v: k, text: KIND[k], icon: <Icon n={k as "move"} s={17} /> }))} />}
        <div className={v.kind === "move" ? "ride-row" : undefined}>
          {v.kind === "move" && <Field label="乗り物"><span className="ride"><Icon n={v.ride ?? "move"} s={20} /><select value={v.ride ?? ""} onChange={(e) => up({ ride: (e.target.value || null) as Ride | null })}>
            <option value="">未定</option>{(Object.keys(RIDE) as Ride[]).map((k) => <option key={k} value={k}>{RIDE[k]}</option>)}</select></span></Field>}
          <Field label={todo ? "内容" : v.kind === "move" ? "どこから どこへ" : "名前"}><input value={v.title} maxLength={120} placeholder={HINT[v.kind]} onChange={(e) => up({ title: e.target.value })} /></Field></div>
        {!todo && <>
          {days.length > 0
            ? <Field label="日付"><select value={v.day ?? ""} onChange={(e) => up({ day: e.target.value || null })}>
                {days.map((d) => <option key={d} value={d}>{md(d)}({wd(d)}){inRange(trip, d) ? "" : " 期間外"}</option>)}
                <option value="">未定(行きたい場所)</option></select></Field>
            : <Field label="日付"><input type="date" value={v.day ?? ""} onChange={(e) => up({ day: e.target.value || null })} /></Field>}
          {v.day && <div className="two">
            <Field label={v.kind === "move" ? "出発" : v.kind === "stay" ? "チェックイン" : "開始"}><input type="time" value={v.start_time ?? ""} onChange={(e) => up({ start_time: e.target.value || null })} /></Field>
            {v.kind === "stay" && !item && rest > 1
              ? <Field label="泊数"><select value={stay} onChange={(e) => setStay(+e.target.value)}>{Array.from({ length: rest }, (_, i) => <option key={i} value={i + 1}>{i + 1}泊</option>)}</select></Field>
              : <Field label={v.kind === "move" ? "到着" : v.kind === "stay" ? "チェックアウト" : "終了"}><input type="time" value={v.end_time ?? ""} onChange={(e) => up({ end_time: e.target.value || null })} /></Field>}
          </div>}
          {bills.length > 1 ? <div className="field"><span>費用</span><p className="cost-note">{bills.length}件　{yen(bills.reduce((a, e) => a + e.amount, 0))}　(費用の画面で直せます)</p></div>
            : <div className="two"><Field label={bill?.private ? "費用(自分だけ)" : "費用(円)"}><Amount value={cost.amount} set={(amount) => setCost({ ...cost, amount })} /></Field>
              <Field label="支払った人"><select value={cost.paid_by ?? ""} disabled={bill?.private} onChange={(e) => setCost({ ...cost, paid_by: e.target.value || null })}>
                {cost.paid_by === null && <option value="">以前のメンバー</option>}{payers(trip, cost.paid_by).map((p) => <option key={p} value={p}>{nameOf(get().data.profiles, p, get().me)}</option>)}</select></Field></div>}
        </>}
        <Field label="一言コメント"><input maxLength={100} placeholder={NOTE[v.kind]} value={v.note} onChange={(e) => up({ note: e.target.value })} /></Field>
        {!todo && <>
          <div className="field"><Field label="場所"><input value={v.place} maxLength={200} placeholder="施設の名前か住所" onChange={(e) => up({ place: e.target.value })} /></Field>
            <MapLinks q={find} /></div>
          <Field label="リンク"><input inputMode="url" autoCapitalize="off" autoCorrect="off" value={v.url} maxLength={1000} placeholder="https://" onChange={(e) => up({ url: e.target.value })} /></Field>
          {isUrl(tidyUrl(v.url)) && <Ext className="btn quiet center" href={tidyUrl(v.url)}><Icon n="link" s={17} />リンクを開く</Ext>}
        </>}
        <Field label="メモ"><Grow rows={4} maxLength={10000} value={v.memo} onChange={(e) => up({ memo: e.target.value })} /></Field>
        <ErrorLine text={s.error} />
        {item && <DangerButton label="削除" ask={bills.length ? "全員の画面から消えます。入れた費用は、費用の一覧に残ります。" : "全員の画面から消えます。"} yes="削除する" busy={s.busy} onYes={() => void s.run(async () => { await save("trip_items", s.base ?? item, { deleted_at: new Date().toISOString() }); close(); })} />}
      </Sheet>
    </form>
  );
}

// ── 費用 ──
const payers = (trip: Trip, now: string | null) => {
  const { data, me } = get(), list = data.members.filter((m) => m.team_id === trip.team_id).map((m) => m.user_id).sort((a) => (a === me ? -1 : 0));
  return now && !list.includes(now) ? [...list, now] : list;
};
/** 金額の欄。空は -1 */
const Amount = ({ value, set, big }: { value: number; set: (n: number) => void; big?: boolean }) => (
  <input className={big ? "amount" : undefined} inputMode="numeric" value={value < 0 ? "" : value.toLocaleString("ja-JP")} placeholder="0" onChange={(e) => {
    const n = e.target.value.normalize("NFKC").replace(/\D/g, "").slice(0, 8);
    set(n ? +n : -1);
  }} />
);
export function ExpenseForm({ trip, expense, close }: { trip: Trip; expense: Expense | null; close: () => void }) {
  const st = get();
  const init = { amount: expense?.amount ?? -1, title: expense?.title ?? "", category: (expense?.category ?? "meal") as Category,
    paid_by: expense ? expense.paid_by : st.me, paid_on: expense ? expense.paid_on : today(), private: expense?.private ?? false };
  const [first] = useState(init), [v, setV] = useState(init), [id] = useState(newId);
  const s = useSave("expenses", expense, close);
  const up = (p: Partial<typeof v>) => setV({ ...v, ...p });
  const people = payers(trip, v.paid_by);
  const mine = !expense || expense.created_by === st.me;
  const submit = () => {
    if (v.amount < 0) return s.setError("金額を入れてください");
    const next = { ...v, title: v.title.trim(), paid_by: v.private ? st.me : v.paid_by };
    if (!expense) return void s.run(async () => { await insert("expenses", { ...next, id, trip_id: trip.id }); close(); });
    const patch = diff(first, next);
    if (!Object.keys(patch).length) return close();
    void s.put(s.base ?? expense, patch);
  };
  return (
    <form onSubmit={(e) => { e.preventDefault(); submit(); }}>
      <Sheet title={expense ? "費用の編集" : "費用を追加"} onClose={close} dirty={Object.keys(diff(first, v)).length > 0} foot={!s.clashing && <SaveBtn b={s} text={expense ? "保存" : "追加"} />}>
        {s.view}
        <Field label="金額(円)"><Amount big value={v.amount} set={(amount) => up({ amount })} /></Field>
        <Field label="内容"><input value={v.title} maxLength={120} placeholder="夕食" onChange={(e) => up({ title: e.target.value })} /></Field>
        <Chips label="種類" value={v.category} onPick={(category) => up({ category })} options={(Object.keys(CATEGORY) as Category[]).map((k) => ({ v: k, text: CATEGORY[k], icon: <Icon n={k} s={17} /> }))} />
        {!v.private && <Chips label="支払った人" value={v.paid_by ?? ""} onPick={(paid_by) => up({ paid_by })} options={people.map((p) => ({ v: p, text: nameOf(st.data.profiles, p, st.me) }))} />}
        <Field label="支払った日"><input type="date" value={v.paid_on ?? ""} onChange={(e) => up({ paid_on: e.target.value || null })} /></Field>
        {mine && <label className="check"><input type="checkbox" checked={v.private} onChange={(e) => up({ private: e.target.checked })} />自分だけに見せる</label>}
        <ErrorLine text={s.error} />
        {expense && <DangerButton label="削除" ask={expense.private ? "この費用を消します。" : "全員の画面から消えます。"} yes="削除する" busy={s.busy} onYes={() => void s.put(s.base ?? expense, { deleted_at: new Date().toISOString() })} />}
      </Sheet>
    </form>
  );
}
