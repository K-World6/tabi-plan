import { useMemo, useState } from "react";
import { APP_NAME } from "../config";
import { dayTone, md, today, wd } from "../lib/dates";
import { countdown, lengthLabel, memberNames, splitTrips, tripExpenses, tripItems, tripStats } from "../lib/logic";
import { useStore } from "../lib/store";
import type { Trip } from "../lib/types";
import { TripForm } from "../ui/forms";
import { Icon } from "../ui/icon";

export function ListScreen() {
  const s = useStore();
  const [adding, setAdding] = useState(false);
  const now = today();
  const { up, past } = useMemo(() => splitTrips(s.data.trips, now), [s.data.trips, now]);
  const card = (t: Trip) => {
    const items = tripItems(s.data, t.id), left = countdown(t, now);
    return (
      <a key={t.id} className="trip glass" href={`#/trip/${t.id}`}>
        {t.start_date
          ? <span className="plate"><b>{md(t.start_date)}</b><i className={dayTone(t.start_date)}>{wd(t.start_date)}</i><small>{lengthLabel(t)}</small></span>
          : <span className="plate none"><i>日程</i><i>未定</i></span>}
        <span className="trip-main">
          <span className="trip-top"><strong>{t.title}</strong>{left && <em>{left}</em>}</span>
          <span className="sub clip">{memberNames(s.data, t.id, s.me).join("・")}</span>
          <span className="stats">{tripStats(t, items, tripExpenses(s.data, t.id), now).map((x) => <span key={x.kind} className={x.warn ? "warn" : ""}><Icon n={x.kind} s={15} />{x.text}</span>)}</span>
        </span>
      </a>
    );
  };
  return (
    <>
      <header className="top"><h1 className="brush big">{APP_NAME}</h1><a className="ibtn glass" href="#/me" aria-label="マイページ"><Icon n="user" s={21} /></a></header>
      <main className="scroll fabpad" data-scroll>
        {up.length > 0 && <h2 className="sec">これから</h2>}{up.map(card)}
        {past.length > 0 && <h2 className="sec">過去</h2>}{past.map(card)}
        {!s.data.trips.length && <div className="empty"><p>まだ旅行がありません。</p><button className="btn main" onClick={() => setAdding(true)}>最初の旅行を作る</button></div>}
      </main>
      {s.data.trips.length > 0 && <button className="btn main fab" onClick={() => setAdding(true)}><Icon n="plus" />旅行を作る</button>}
      {adding && <TripForm trip={null} owner close={() => setAdding(false)} created={(id) => { location.hash = `#/trip/${id}`; }} />}
    </>
  );
}
