import { useMemo, useState } from "react";
import { APP_NAME } from "../config";
import { dayTone, md, today, wd } from "../lib/dates";
import { countdown, lengthLabel, memberNames, splitTrips, tripExpenses, tripItems, tripStats } from "../lib/logic";
import { useStore } from "../lib/store";
import type { Trip } from "../lib/types";
import { TripForm } from "../ui/forms";
import { HomeHead, HomeNav, useTeamView } from "../ui/home";
import { Icon } from "../ui/icon";
import { TeamForm } from "../ui/team";

export function ListScreen() {
  const s = useStore(), data = useTeamView(), teams = s.data.teams, one = teams.length < 2 || teams.some((t) => t.id === s.team);
  const [naming, setNaming] = useState(false);
  const [adding, setAdding] = useState(false);
  const now = today();
  const { up, past } = useMemo(() => splitTrips(data.trips, now), [data.trips, now]);
  const card = (t: Trip) => {
    const items = tripItems(s.data, t.id), left = countdown(t, now) || (t.start_date && t.start_date.slice(0, 4) < now.slice(0, 4) ? `${t.start_date.slice(0, 4)}年` : "");
    return (
      <a key={t.id} className="trip glass" href={`#/trip/${t.id}`}>
        {t.start_date
          ? <span className="plate"><b>{md(t.start_date)}</b><i className={dayTone(t.start_date)}>{wd(t.start_date)}</i><small>{lengthLabel(t)}</small></span>
          : <span className="plate none"><i>日程</i><i>未定</i></span>}
        <span className="trip-main">
          <span className="trip-top"><strong>{t.title}</strong>{left && <em>{left}</em>}</span>
          <span className="sub clip">{!one && <b className="tag">{teams.find((x) => x.id === t.team_id)?.name}</b>}{memberNames(s.data, t.team_id, s.me).join("・")}</span>
          <span className="stats">{tripStats(t, items, tripExpenses(s.data, t.id), now).map((x) => <span key={x.kind} className={x.warn ? "warn" : ""}><Icon n={x.kind} s={15} />{x.text}</span>)}</span>
        </span>
      </a>
    );
  };
  return (
    <>
      <HomeHead title={APP_NAME} />
      <main className="scroll fabpad" data-scroll>
        {up.length > 0 && <h2 className="sec">これから</h2>}{up.map(card)}
        {past.length > 0 && <h2 className="sec">過去</h2>}{past.map(card)}
        {!teams.length ? <div className="empty">{s.admin ? <><p>はじめに、家族や友人などのチームを作ります。旅行はチームごとに分かれます。</p><button className="btn main" onClick={() => setNaming(true)}>チームを作る</button></>
          : <p>まだどのチームにも入っていません。管理者に招待リンクをもらってください。</p>}</div>
          : !data.trips.length && <div className="empty"><p>まだ旅行がありません。</p><button className="btn main" onClick={() => setAdding(true)}>最初の旅行を作る</button></div>}
      </main>
      {data.trips.length > 0 && <button className="btn main fab" onClick={() => setAdding(true)}><Icon n="plus" />旅行を作る</button>}
      <HomeNav tab="list" />
      {naming && <TeamForm team={null} close={() => setNaming(false)} />}
      {adding && <TripForm trip={null} close={() => setAdding(false)} created={(id) => { location.hash = `#/trip/${id}`; }} />}
    </>
  );
}
