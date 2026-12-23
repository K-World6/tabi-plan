import { useEffect, useRef, useState } from "react";
import { inviteUrl } from "../config";
import { dayTone, isUrl, md, today, wd } from "../lib/dates";
import { CATEGORY, KIND, dayItems, inRange, itineraryText, memberNames, moveSort, myRole, nameOf, sortFor, todos, tripDays, tripExpenses, tripItems, wishes, yen } from "../lib/logic";
import { api, errText, insert, run as call, save, toast, useStore } from "../lib/store";
import type { Category, Expense, Item, Trip } from "../lib/types";
import { ExpenseForm, ItemForm, newId, TripForm } from "../ui/forms";
import { homeHref } from "../ui/home";
import { Icon } from "../ui/icon";
import { DangerButton, ErrorLine, Sheet, useBusy } from "../ui/sheet";

export type Tab = "plan" | "wish" | "todo" | "cost";
type Open = { k: "trip" } | { k: "people" } | { k: "item"; item: Item | null; day: string | null } | { k: "cost"; e: Expense | null } | null;

export async function copyText(t: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(t); return true; } catch { /* 古い方法で試す */ }
  const a = document.createElement("textarea");
  a.value = t; a.readOnly = true; a.style.cssText = "position:fixed;opacity:0;font-size:16px";
  document.body.append(a); a.select(); a.setSelectionRange(0, t.length);
  let ok = false;
  try { ok = document.execCommand("copy"); } catch { /* 下で知らせる */ }
  a.remove();
  return ok;
}

export function TripScreen({ id, tab, day }: { id: string; tab: Tab; day: string | null }) {
  const s = useStore();
  const [open, setOpen] = useState<Open>(null);
  const trip = s.data.trips.find((t) => t.id === id);
  if (!trip) return <main className="gate"><p>{s.loaded ? "この旅行は見つかりません。削除されたか、メンバーから外れています。" : "読み込んでいます"}</p><a className="btn main" href={homeHref()}>一覧へ戻る</a></main>;
  const items = tripItems(s.data, id), owner = myRole(s.data.members, id, s.me) === "owner";
  const close = () => setOpen(null);
  const edit = (item: Item) => setOpen({ k: "item", item, day: item.day });
  const NAV: { t: Tab; icon: "list" | "spot" | "check" | "yen"; text: string }[] = [
    { t: "plan", icon: "list", text: "行程" }, { t: "wish", icon: "spot", text: "行きたい場所" }, { t: "todo", icon: "check", text: "やること" }, { t: "cost", icon: "yen", text: "費用" }];
  return (
    <>
      <header className="top trip-head">
        <a className="ibtn" href={homeHref()} aria-label="戻る"><Icon n="back" s={24} /></a>
        <button className="title" onClick={() => setOpen({ k: "trip" })} aria-label={`${trip.title} を編集`}>
          <span className="line"><span className="brush clip" role="heading" aria-level={1}>{trip.title}</span><Icon n="edit" s={15} /></span>
          <span className="small clip">{memberNames(s.data, id, s.me).join("・")}</span>
        </button>
        <button className="btn glass" onClick={() => setOpen({ k: "people" })}><Icon n={owner ? "invite" : "user"} s={19} />{owner ? "招待" : "メンバー"}</button>
      </header>
      {tab === "plan" && <Plan trip={trip} items={items} edit={edit} add={(day) => setOpen({ k: "item", item: null, day })} dates={() => setOpen({ k: "trip" })} me={s.me} first={day} />}
      {tab === "wish" && <main className="scroll" data-scroll>
        {wishes(items).map((i) => <Row key={i.id} i={i} onClick={() => edit(i)} />)}
        {!wishes(items).length && <p className="empty">日付を決めていない、行ってみたい場所を入れておけます。</p>}
        <div className="acts end"><button className="btn main" onClick={() => setOpen({ k: "item", item: null, day: null })}><Icon n="plus" s={19} />追加</button></div>
      </main>}
      {tab === "todo" && <Todos trip={trip} items={items} edit={edit} />}
      {tab === "cost" && <Costs trip={trip} me={s.me} open={(e) => setOpen({ k: "cost", e })} />}
      <nav className="nav">{NAV.map((n) => <a key={n.t} href={`#/trip/${id}/${n.t}`} onClick={(e) => { e.preventDefault(); location.replace(`#/trip/${id}/${n.t}`); }} aria-current={n.t === tab ? "page" : undefined}><Icon n={n.icon} s={21} />{n.text}</a>)}</nav>
      {open?.k === "trip" && <TripForm trip={trip} owner={owner} close={close} />}
      {open?.k === "item" && <ItemForm trip={trip} item={open.item} day={open.day} close={close} />}
      {open?.k === "cost" && <ExpenseForm trip={trip} expense={open.e} close={close} />}
      {open?.k === "people" && <People trip={trip} owner={owner} close={close} />}
    </>
  );
}

export function Row({ i, onClick, move }: { i: Item; onClick: () => void; move?: (d: -1 | 1) => void }) {
  const note = i.note.split("\n")[0] || (i.title ? i.place : "");
  const inner = <>
    {i.day && <span className="time">{i.start_time ? <b>{i.start_time.replace(/^0/, "")}</b> : i.kind === "stay" ? <b>泊</b> : null}{i.end_time && <small>{i.end_time.replace(/^0/, "")}</small>}</span>}
    <span className={"kind " + (i.kind === "move" || i.kind === "stay" ? "hot" : "")}><Icon n={i.kind === "todo" ? "check" : i.kind} s={19} /><span className="sr">{KIND[i.kind]}</span></span>
    <span className="row-main"><strong>{i.title || i.place}</strong>{note && <span className="sub clip">{note}</span>}</span>
    {!move && isUrl(i.url) && <span className="sub"><Icon n="link" s={16} /></span>}
  </>;
  if (!move) return <button className="item glass" onClick={onClick}>{inner}</button>;
  return <div className="item glass">{inner}<button className="ibtn" aria-label={`${i.title}を上へ`} onClick={() => move(-1)}><Icon n="up" /></button><button className="ibtn" aria-label={`${i.title}を下へ`} onClick={() => move(1)}><Icon n="down" /></button></div>;
}

function Plan({ trip, items, edit, add, dates, me, first }: { trip: Trip; items: Item[]; edit: (i: Item) => void; add: (day: string | null) => void; dates: () => void; me: string; first: string | null }) {
  const s = useStore(), days = tripDays(trip, items), now = today();
  const [picked, setPicked] = useState(first);
  const [sorting, setSorting] = useState(false);
  const b = useBusy(), tabs = useRef<HTMLDivElement>(null);
  const day = picked && days.includes(picked) ? picked : days.includes(now) ? now : days[0]; // 旅行中は今日を開く
  useEffect(() => {
    const box = tabs.current, on = box?.querySelector<HTMLElement>("[aria-pressed=true]");
    if (box && on) box.scrollLeft = on.offsetLeft - (box.clientWidth - on.clientWidth) / 2;
  }, [day]);
  if (!day) return <main className="scroll" data-scroll><div className="empty"><p>日程を決めると、日ごとの行程を作れます。</p><button className="btn main" onClick={dates}><Icon n="cal" s={19} />日程を決める</button></div></main>;
  const list = dayItems(items, day);
  const move = (i: Item, d: -1 | 1) => {
    const sort = moveSort(list, i.id, d);
    if (sort !== null) void b.run(() => save("trip_items", i, { sort }));
  };
  return (
    <>
      <div className={"days glass" + (days.length > 4 ? " many" : "")} ref={tabs}>{days.map((d) => (
        <button key={d} aria-pressed={d === day} className={inRange(trip, d) ? "" : "outside"} onClick={() => { setPicked(d); setSorting(false); }}><b>{md(d)}</b><span className={dayTone(d)}>{wd(d)}</span></button>
      ))}</div>
      <main className="scroll" data-scroll key={day}>
        {!inRange(trip, day) && <p className="hint">旅行の期間の外にある予定です。</p>}
        {list.map((i) => <Row key={i.id} i={i} onClick={() => edit(i)} move={sorting ? (d) => move(i, d) : undefined} />)}
        {!list.length && <p className="empty">この日の予定はまだありません。</p>}
        <ErrorLine text={b.error} />
        <div className="acts">
          {sorting ? <button className="btn glass" onClick={() => setSorting(false)}>並べ替えを終える</button> : <>
            <button className="btn glass" onClick={async () => toast(await copyText(itineraryText(trip, s.data, me)) ? "しおりをコピーしました" : "コピーできませんでした")}><Icon n="copy" s={17} />しおりをコピー</button>
            {list.length > 1 && <button className="ibtn glass" aria-label="並べ替え" onClick={() => setSorting(true)}><Icon n="sort" s={19} /></button>}
            <span className="grow" /><button className="btn main" onClick={() => add(day)}><Icon n="plus" s={19} />予定を追加</button></>}
        </div>
      </main>
    </>
  );
}

function Todos({ trip, items, edit }: { trip: Trip; items: Item[]; edit: (i: Item) => void }) {
  const list = todos(items), b = useBusy();
  const [text, setText] = useState(""), [id, setId] = useState(newId);
  const [flip, setFlip] = useState<Record<string, boolean>>({}); // 押した瞬間に印を変え、失敗したら戻す
  const toggle = async (i: Item) => {
    const done = !(flip[i.id] ?? i.done);
    setFlip((f) => ({ ...f, [i.id]: done }));
    try { await save("trip_items", i, { done }); } catch (e) { toast(errText(e)); }
    setFlip(({ [i.id]: _, ...rest }) => rest);
  };
  const add = () => {
    const title = text.trim();
    if (!title) return;
    void b.run(async () => {
      await insert("trip_items", { id, trip_id: trip.id, kind: "todo", title, sort: sortFor(list, { kind: "todo", start_time: null }) });
      setText(""); setId(newId());
    });
  };
  return (
    <main className="scroll" data-scroll>
      <form className="quick" onSubmit={(e) => { e.preventDefault(); add(); }}>
        <input aria-label="やることを追加" placeholder="持ち物、予約、買うもの" maxLength={120} value={text} onChange={(e) => setText(e.target.value)} />
        <button className="btn main" disabled={b.busy || !text.trim()}>{b.slow ? "追加中…" : "追加"}</button>
      </form>
      <ErrorLine text={b.error} />
      {list.length > 0 && <div className="glass group">{list.map((i) => {
        const done = flip[i.id] ?? i.done;
        return <div key={i.id} className={"todo" + (done ? " done" : "")}>
          <button className="tick" role="checkbox" aria-checked={done} aria-label={i.title} onClick={() => void toggle(i)}><span>{done && <Icon n="tick" s={16} />}</span></button>
          <button className="todo-text" onClick={() => edit(i)}>{i.title}{i.note && <span className="sub clip">{i.note.split("\n")[0]}</span>}</button>
        </div>;
      })}</div>}
      {!list.length && <p className="empty">持ち物や予約など、みんなで確認したいことを入れておけます。</p>}
    </main>
  );
}

function Costs({ trip, me, open }: { trip: Trip; me: string; open: (e: Expense | null) => void }) {
  const s = useStore(), all = tripExpenses(s.data, trip.id).sort((a, b) => (a.paid_on ?? "9999").localeCompare(b.paid_on ?? "9999") || (a.id < b.id ? -1 : 1));
  const shared = all.filter((e) => !e.private), priv = all.filter((e) => e.private);
  const sum = (l: Expense[]) => l.reduce((a, e) => a + e.amount, 0), total = sum(shared);
  const by = <K extends string>(key: (e: Expense) => K) => { const m = new Map<K, number>(); shared.forEach((e) => m.set(key(e), (m.get(key(e)) ?? 0) + e.amount)); return [...m].sort((a, b) => b[1] - a[1]); };
  const row = (e: Expense) => (
    <button key={e.id} className="cost" onClick={() => open(e)}>
      <span className="kind"><Icon n={e.category} s={18} /></span>
      <span className="row-main"><strong>{e.title || CATEGORY[e.category]}</strong><span className="sub">{[e.paid_on && md(e.paid_on), !e.private && nameOf(s.data.profiles, e.paid_by, me)].filter(Boolean).join("　")}</span></span>
      <b>{yen(e.amount)}</b>
    </button>
  );
  return (
    <main className="scroll" data-scroll>
      <section className="glass sum">
        <div className="total"><span>合計</span><b>{yen(total)}</b></div>
        {total > 0 && <>
          <div className="pay">{by((e) => e.paid_by ?? "").map(([p, n]) => <span key={p}><span>{nameOf(s.data.profiles, p, me)}が支払い</span><b>{yen(n)}</b></span>)}</div>
          <div className="stats wrap">{by((e) => e.category).map(([c, n]) => <span key={c}><Icon n={c as Category} s={15} />{CATEGORY[c as Category]} {yen(n)}</span>)}</div>
        </>}
      </section>
      {shared.length > 0 && <div className="glass group">{shared.map(row)}</div>}
      {priv.length > 0 && <><h2 className="sec with"><Icon n="lock" s={15} />自分だけに見える費用　{yen(sum(priv))}</h2><div className="glass group">{priv.map(row)}</div></>}
      <div className="acts end"><button className="btn main" onClick={() => open(null)}><Icon n="plus" s={19} />費用を追加</button></div>
    </main>
  );
}

function People({ trip, owner, close }: { trip: Trip; owner: boolean; close: () => void }) {
  const s = useStore(), b = useBusy();
  const [url, setUrl] = useState("");
  const ms = s.data.members.filter((m) => m.trip_id === trip.id).sort((x, y) => x.joined_at.localeCompare(y.joined_at));
  const text = `「${trip.title}」の計画を一緒に作りませんか？\n下のリンクから参加できます。1人だけが使えて、期限は14日です。\n${url}`;
  const kick = (u: string) => b.run(async () => { await call((x) => x.removeMember(trip.id, u)); if (u === s.me) { close(); location.hash = "#/"; } });
  return (
    <Sheet title={owner ? "招待とメンバー" : "メンバー"} onClose={close}>
      {owner && <div className="invite">
        {!url ? <><button className="btn main wide" disabled={b.busy} onClick={() => void b.run(async () => setUrl(inviteUrl(await api().createInvite(trip.id))))}>{b.slow ? "作成中…" : "招待リンクを作る"}</button>
          <p className="hint">1本のリンクで1人が参加できます。期限は14日です。</p></>
          : <><p className="url">{url}</p><div className="row">
            <button className="btn main" onClick={() => void b.run(async () => { if ((await api().shareInvite(text)) === "sent") toast("送りました"); })}>LINEで送る</button>
            <button className="btn quiet" onClick={async () => toast(await copyText(text) ? "コピーしました" : "コピーできませんでした")}><Icon n="copy" s={17} />コピー</button></div>
            <button className="btn quiet center" onClick={() => setUrl("")}>もう1人招待する</button></>}
      </div>}
      <ErrorLine text={b.error} />
      <ul className="people">{ms.map((m) => <li key={m.user_id}><span>{nameOf(s.data.profiles, m.user_id, s.me)}{m.role === "owner" && <small className="sub">　作成者</small>}</span>
        {owner && m.user_id !== s.me && <DangerButton label="外す" ask="この旅行を見られなくなります。" yes="外す" busy={b.busy} onYes={() => void kick(m.user_id)} />}</li>)}</ul>
      {!owner && <DangerButton label="この旅行から抜ける" ask="戻るには、もう一度招待が必要です。" yes="抜ける" busy={b.busy} onYes={() => void kick(s.me)} />}
    </Sheet>
  );
}
