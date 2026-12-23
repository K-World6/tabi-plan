import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { months, onDay } from "../lib/calendar";
import { dayTone, md, today, wd } from "../lib/dates";
import { isPast } from "../lib/logic";
import { useStore } from "../lib/store";
import { HomeHead, HomeNav } from "../ui/home";
import { Icon } from "../ui/icon";
import { Sheet } from "../ui/sheet";
import { Row } from "./Trip";

export function CalendarScreen() {
  const s = useStore(), now = today(), box = useRef<HTMLElement>(null);
  const [day, setDay] = useState<string | null>(null);
  const ms = useMemo(() => months(s.data, now), [s.data, now]);
  useLayoutEffect(() => { // 今月から見せる。前の月は上へたどれる
    const el = box.current?.querySelector<HTMLElement>(`[data-ym="${now.slice(0, 7)}"]`);
    if (box.current && el) box.current.scrollTop = el.offsetTop - box.current.offsetTop;
  }, []);
  const go = (id: string) => { location.hash = `#/trip/${id}/plan/${day}`; };
  return (
    <>
      <HomeHead title="カレンダー" />
      <main className="scroll cal" data-scroll ref={box}>
        {ms.map((m) => (
          <section key={m.ym} data-ym={m.ym}>
            <h2 className="brush">{+m.ym.slice(0, 4)}年 {+m.ym.slice(5)}月</h2>
            <div className="glass month">
              <div className="dow" aria-hidden="true">{[..."日月火水木金土"].map((d, i) => <span key={d} className={i === 0 ? "sun" : i === 6 ? "sat" : ""}>{d}</span>)}</div>
              {m.weeks.map((w, i) => (
                <div className="week" key={i}>
                  {w.days.map((d, x) => !d ? <span key={x} className="cell" style={{ gridColumn: x + 1 }} /> : (
                    <button key={x} className="cell" style={{ gridColumn: x + 1 }} disabled={!d.any} onClick={() => setDay(d.date)} aria-label={`${md(d.date)} ${wd(d.date)}`}>
                      <b className={dayTone(d.date) + (d.date === now ? " now" : "")}>{+d.date.slice(8)}</b>
                      {d.more > 0 && <small>+{d.more}</small>}
                      <span className="tags">{d.move && <Icon n="move" s={15} />}{d.stay && <Icon n="stay" s={15} />}</span>
                    </button>))}
                  {w.bands.map((b) => <span key={b.trip.id} className={"band" + (b.head ? " head" : "") + (b.tail ? " tail" : "") + (isPast(b.trip, now) ? " past" : "")}
                    style={{ gridColumn: `${b.from + 1} / ${b.to + 2}`, gridRow: b.lane + 2 }}>{b.trip.title}</span>)}
                </div>))}
            </div>
          </section>))}
      </main>
      <HomeNav tab="cal" />
      {day && <Sheet title={`${md(day)}(${wd(day)})`} onClose={() => setDay(null)}>
        {onDay(s.data, day).map(({ trip, items }) => (
          <section key={trip.id} className="dayof">
            <h3>{trip.title}</h3>
            {items.map((i) => <Row key={i.id} i={i} onClick={() => go(trip.id)} />)}
            {!items.length && <p className="hint">この日の予定はまだありません。</p>}
            <button className="btn quiet wide" onClick={() => go(trip.id)}>この日の行程を開く</button>
          </section>))}
      </Sheet>}
    </>
  );
}
