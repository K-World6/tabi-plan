import { useEffect, useRef, useState } from "react";
import { dayTone, isUrl, md, today, wd } from "../lib/dates";
import { CATEGORY, dayItems, inRange, itemExpenses, itemIcon, itemLabel, itineraryText, memberNames, moveSort, nameOf, sortFor, todos, tripDays, tripExpenses, tripItems, wishes, yen } from "../lib/logic";
import { errText, get, insert, save, toast, useStore } from "../lib/store";
import { Book } from "./Book";
import type { Category, Expense, Item, Trip } from "../lib/types";
import { ExpenseForm, ItemForm, newId, TripForm } from "../ui/forms";
import { copyText } from "../ui/copy";
import { homeHref } from "../ui/home";
import { Ext } from "../ui/ext";
import { Icon } from "../ui/icon";
import { ErrorLine, useBusy } from "../ui/sheet";
import { TeamSheet } from "../ui/team";

export type Tab = "book" | "plan" | "wish" | "todo" | "cost";
type Open = { k: "trip" } | { k: "people" } | { k: "item"; item: Item | null; day: string | null } | { k: "cost"; e: Expense | null } | null;

export function TripScreen({ id, tab, day }: { id: string; tab: Tab; day: string | null }) {
  const s = useStore();
  const [open, setOpen] = useState<Open>(null);
  const trip = s.data.trips.find((t) => t.id === id);
  if (!trip) return <main className="gate"><p>{s.loaded ? "この旅行は見つかりません。削除されたか、メンバーから外れています。" : "読み込んでいます"}</p><a className="btn main" href={homeHref()}>一覧へ戻る</a></main>;
  const items = tripItems(s.data, id), team = s.data.teams.find((t) => t.id === trip.team_id);
  if (tab === "book") return <Book trip={trip} items={items} day={day} />;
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
          <span className="small clip">{memberNames(s.data, trip.team_id, s.me).join("・")}</span>
        </button>
        <button className="btn glass" onClick={() => setOpen({ k: "people" })}><Icon n={s.admin ? "invite" : "user"} s={19} />{s.admin ? "招待" : "メンバー"}</button>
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
      {open?.k === "trip" && <TripForm trip={trip} close={close} />}
      {open?.k === "item" && <ItemForm trip={trip} item={open.item} day={open.day} close={close} />}
      {open?.k === "cost" && <ExpenseForm trip={trip} expense={open.e} close={close} />}
      {open?.k === "people" && team && <TeamSheet team={team} close={close} />}
    </>
  );
}

export function Row({ i, onClick, move }: { i: Item; onClick: () => void; move?: (d: -1 | 1) => void }) {
  const note = [i.title && i.place !== i.title && i.place, i.note.split("\n")[0]].filter(Boolean).join("　");
  const cost = itemExpenses(get().data, i.id).reduce((a, e) => a + e.amount, 0);
  const inner = <>
    {i.day && <span className="time">{i.start_time ? <b>{i.start_time.replace(/^0/, "")}</b> : i.kind === "stay" ? <b>泊</b> : null}{i.end_time && <small>{i.end_time.replace(/^0/, "")}</small>}</span>}
    <span className={"kind " + (i.kind === "move" || i.kind === "stay" ? "hot" : "")}><Icon n={itemIcon(i)} s={18} /><span className="sr">{itemLabel(i)}</span></span>
    <span className="row-main"><strong>{i.title || i.place}</strong>{note && <span className="sub clip">{note}</span>}</span>
    {!move && cost > 0 && <span className="price">{yen(cost)}</span>}
  </>;
  if (move) return <div className="item glass"><span className="item-in">{inner}</span><button className="ibtn" aria-label={`${i.title}を上へ`} onClick={() => move(-1)}><Icon n="up" /></button><button className="ibtn" aria-label={`${i.title}を下へ`} onClick={() => move(1)}><Icon n="down" /></button></div>;
  return <div className="item glass"><button className="item-in" onClick={onClick}>{inner}</button>
    {isUrl(i.url) && <Ext className="ibtn open" href={i.url} label={`${i.title || i.place}のリンクを開く`}><Icon n="link" s={19} /></Ext>}</div>;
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
      <div className="dayrow"><button className="glass" onClick={() => location.replace(`#/trip/${trip.id}/book/${day}`)}><Icon n="book" s={20} />しおり</button>
      <div className={"days glass" + (days.length > 3 ? " many" : "")} ref={tabs}>{days.map((d) => (
        <button key={d} aria-pressed={d === day} className={inRange(trip, d) ? "" : "outside"} onClick={() => { setPicked(d); setSorting(false); }}><b>{md(d)}</b><span className={dayTone(d)}>{wd(d)}</span></button>
      ))}</div></div>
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
