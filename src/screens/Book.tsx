import { useLayoutEffect, useRef, useState } from "react";
import { dayTone, isUrl, md, wd } from "../lib/dates";
import { dayItems, inRange, itemIcon, itemLabel, lengthLabel, memberNames, tripDays } from "../lib/logic";
import { useStore } from "../lib/store";
import type { Item, Trip } from "../lib/types";
import { Ext } from "../ui/ext";
import { Icon } from "../ui/icon";

/** 詰め方。上から試して、1画面に収まった最初のものを使う(列の数、文字の大きさ、メモを出すか、長い名前を1行で切るか) */
const FITS: [cols: 1 | 2, size: number, notes: boolean, clip?: boolean][] = [
  [1, 14, true], [1, 13.5, true], [1, 13, true], [1, 12.5, true], [1, 12, true], [1, 14, false], [1, 13, false], [1, 12, false],
  [2, 12, true], [2, 12, false], [2, 11, false], [2, 11, false, true], [2, 10, false, true],
];
const hm = (t: string) => t.replace(/^0/, "");

/** 全日程を1画面にまとめた「しおり」。スクリーンショットで残せるように、操作は閉じるボタンだけにする */
export function Book({ trip, items, day }: { trip: Trip; items: Item[]; day: string | null }) {
  const s = useStore(), box = useRef<HTMLElement>(null), [over, setOver] = useState(false);
  const days = tripDays(trip, items);
  useLayoutEffect(() => {
    const el = box.current!;
    const fit = () => {
      let ok = false;
      for (const [cols, size, notes, clip] of FITS) {
        el.dataset.cols = String(cols); el.dataset.notes = String(notes); el.dataset.clip = String(!!clip); el.style.fontSize = size + "px";
        ok = el.scrollHeight <= el.clientHeight + 1;
        if (ok) break;
      }
      setOver(!ok);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el.parentElement!);
    void document.fonts?.ready.then(fit);
    return () => ro.disconnect();
  }, [items, trip]);
  const end = trip.end_date ?? trip.start_date;
  return (
    <>
      <header className="top book-head">
        <div className="grow"><h1 className="brush">{trip.title}</h1>
          <p className="small">{trip.start_date && <>{+trip.start_date.slice(0, 4)}年 {md(trip.start_date)}({wd(trip.start_date)}){end !== trip.start_date && `〜${md(end!)}(${wd(end!)})`}　{lengthLabel(trip)}</>}</p>
          <p className="small clip">{memberNames(s.data, trip.team_id, "").join("・")}</p></div>
        <button className="ibtn" aria-label="しおりを閉じる" onClick={() => location.replace(`#/trip/${trip.id}/plan${day ? "/" + day : ""}`)}><Icon n="close" /></button>
      </header>
      {over && <p className="hint book-over">予定が多いため、下へ続きます。</p>}
      <main className="book glass" ref={box} data-scroll>
        <div className="book-days">{days.map((d) => { const list = dayItems(items, d); return (
          <section key={d}>
            <h2><b>{md(d)}</b><span className={dayTone(d)}>{wd(d)}</span>{trip.start_date && inRange(trip, d) && <small>{days.filter((x) => inRange(trip, x)).indexOf(d) + 1}日目</small>}</h2>
            {list.length ? <ul>{list.map((i) => <li key={i.id}>
              <time>{i.start_time ? hm(i.start_time) : i.kind === "stay" ? "泊" : ""}{i.end_time && <small>{hm(i.end_time)}</small>}</time>
              <Icon n={itemIcon(i)} s={16} /><span className="sr">{itemLabel(i)}</span>
              <span className="book-main"><strong>{isUrl(i.url) ? <Ext href={i.url}>{i.title || i.place}</Ext> : i.title || i.place}{i.end_time && <small className="till">　〜{hm(i.end_time)}</small>}</strong>{i.note && <span className="note">{i.note.split("\n")[0]}</span>}</span></li>)}</ul>
              : <p className="sub">予定はまだありません</p>}
          </section>); })}</div>
      </main>
    </>
  );
}
